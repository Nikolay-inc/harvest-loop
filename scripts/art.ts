// npm run art (этап 1Б.1): листы из art-src/ → WebP в public/art/<папка>/<имя>.webp по art-src/manifest.json.
//
//   npm run art                    — все листы, что лежат в art-src/ (отсутствующие пропускаются)
//   npm run art -- crops tractors  — только эти листы (имя файла без .png)
//   npm run art -- --debug         — разметку в art-src/_debug/ писать для всех листов, а не только для проблемных
//   --src <папка> --out <папка>    — другие папки (для проверки скрипта)
//
// Лист спрайтов режется, только если объектов ровно столько, сколько имён в таблице: иначе имена съедут. Тогда
// лист пропускается, а в art-src/_debug/<лист>.png — найденные объекты с номерами.

import { existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import sharp from 'sharp';
import { ART_SHEETS, type ArtSheet } from '../src/ui/artSheets';
import { alignFrames, cropObject, cutGlow, cutGrass, cutLines, ensureAlpha, findObjects, groupRows, mirrorTile, opaqueBox, seamScore, sheetScale, trim, type Found, type Img } from './art/slice';

const WEBP = { quality: 86, alphaQuality: 100, effort: 5 } as const;
/** Шов плитки, после которого она укладывается зеркально (seamScore). */
const SEAM_MAX = 1.6;

function args() {
  const a = process.argv.slice(2);
  const opt = (k: string, d: string) => {
    const i = a.indexOf(k);
    if (i < 0) return d;
    const v = a[i + 1];
    a.splice(i, 2);
    return v;
  };
  const src = opt('--src', 'art-src');
  const out = opt('--out', 'public/art');
  const debug = a.includes('--debug');
  const only = a.filter((x) => !x.startsWith('--')).map((x) => x.replace(/\.png$/i, ''));
  return { src, out, debug, only };
}

async function readRgba(file: string): Promise<Img> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data.buffer, data.byteOffset, data.length), width: info.width, height: info.height };
}

async function writeWebp(file: string, img: Img, scale: number): Promise<number> {
  const w = Math.max(1, Math.round(img.width * scale));
  const h = Math.max(1, Math.round(img.height * scale));
  let s = sharp(Buffer.from(img.data), { raw: { width: img.width, height: img.height, channels: 4 } });
  if (w !== img.width || h !== img.height) s = s.resize(w, h, { kernel: 'lanczos3' });
  await s.webp(WEBP).toFile(file);
  return statSync(file).size;
}

/** Разметка: рамки найденных объектов с номерами и именами, соринки — серым. */
async function writeDebug(dir: string, sheet: ArtSheet, file: string, objs: Found[], specks: Found[]) {
  mkdirSync(dir, { recursive: true });
  const meta = await sharp(file).metadata();
  const W = meta.width ?? 0;
  const H = meta.height ?? 0;
  const fs = Math.max(18, Math.round(Math.min(W, H) / 40));
  const esc = (s: string) => s.replace(/[<&>]/g, (c) => `&#${c.charCodeAt(0)};`);
  const rects = objs.map((o, i) => {
    const name = sheet.names?.[i] ?? '?';
    const bad = i >= (sheet.names?.length ?? 0);
    const col = bad ? '#ff2d2d' : '#00c2ff';
    return (
      `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="none" stroke="${col}" stroke-width="4"/>` +
      `<rect x="${o.x}" y="${o.y}" width="${Math.min(o.w, fs * (name.length * 0.62 + 2.2))}" height="${fs * 1.4}" fill="${col}"/>` +
      `<text x="${o.x + 6}" y="${o.y + fs * 1.05}" font-family="Arial, sans-serif" font-size="${fs}" font-weight="700" fill="#fff">${i + 1} ${esc(name)}</text>`
    );
  });
  const gray = specks.map((o) => `<rect x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" fill="none" stroke="#888" stroke-width="2" stroke-dasharray="6 4"/>`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${gray.join('')}${rects.join('')}</svg>`;
  const out = join(dir, basename(file));
  // Шахматка под листом — видно, где прозрачно.
  const checker = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs><pattern id="c" width="32" height="32" patternUnits="userSpaceOnUse"><rect width="32" height="32" fill="#f2f2f2"/><rect width="16" height="16" fill="#d9d9d9"/><rect x="16" y="16" width="16" height="16" fill="#d9d9d9"/></pattern></defs><rect width="100%" height="100%" fill="url(#c)"/></svg>`,
  );
  await sharp(checker)
    .composite([{ input: file }, { input: Buffer.from(svg) }])
    .png()
    .toFile(out);
  return out;
}

/** Убрать прежние картинки листа (с любым расширением), чтобы переименованное не оставалось лежать. */
function clearOld(dir: string, names: readonly string[]) {
  if (!existsSync(dir)) return;
  for (const f of readdirSync(dir)) if (names.includes(f.replace(/\.[^.]+$/, ''))) rmSync(join(dir, f));
}

const kb = (b: number) => `${Math.round(b / 1024)} КБ`;

async function cutSheet(sheet: ArtSheet, file: string, outRoot: string, debugDir: string, debugAll: boolean): Promise<{ ok: boolean; bytes: number }> {
  const names = sheet.names ?? [];
  const dir = join(outRoot, sheet.folder ?? '');
  const size = sheet.size ?? 512;

  if (sheet.kind === 'single') {
    mkdirSync(dir, { recursive: true });
    clearOld(dir, names);
    let img = await readRgba(file);
    // Плитка (tex_*): заметный шов на стыке — укладываем зеркально 2×2, тогда стык невидим.
    const tile = names[0].startsWith('tex_');
    const seam = tile ? seamScore(img) : 0;
    if (seam > SEAM_MAX) {
      img = mirrorTile(img);
      console.warn(`  ! ${sheet.file}: шов на стыке (${seam.toFixed(1)}) — плитка уложена зеркально`);
    }
    const scale = Math.min(1, size / Math.max(img.width, img.height));
    const bytes = await writeWebp(join(dir, `${names[0]}.webp`), img, scale);
    console.log(`  ✓ ${sheet.file}: ${sheet.folder}/${names[0]}.webp ${Math.round(img.width * scale)}×${Math.round(img.height * scale)}, ${kb(bytes)}`);
    return { ok: true, bytes };
  }

  const raw = await readRgba(file);
  if (sheet.glow) {
    let cut = cutGlow(raw, sheet.glow, sheet.holes);
    // Без сияния остаются отдельные искры с контуром — их отбрасывает поиск объектов.
    if (sheet.glow === 'drop') {
      const { objects, labels } = findObjects(cut, { expected: 1 });
      cut = cropObject(cut, labels, objects[0]);
    }
    cut = trim(cut);
    mkdirSync(dir, { recursive: true });
    clearOld(dir, names);
    const scale = Math.min(1, size / Math.max(cut.width, cut.height));
    const bytes = await writeWebp(join(dir, `${names[0]}.webp`), cut, scale);
    console.log(`  ✓ ${sheet.file}: ${sheet.folder}/${names[0]}.webp ${Math.round(cut.width * scale)}×${Math.round(cut.height * scale)}, ${kb(bytes)}`);
    return { ok: true, bytes };
  }
  // Где искать тени и просветы, видно только по самим объектам: сначала находим их, потом убираем фон начисто.
  const zones = sheet.ground
    ? findObjects(ensureAlpha(raw).img, { expected: names.length }).objects.map((o, i) => ({ ...o, ground: o.y + o.h * (sheet.grounds?.[names[i]] ?? sheet.ground!), solid: sheet.solid?.includes(names[i]) }))
    : undefined;
  const { img: clean, kind } = ensureAlpha(raw, { ...sheet, zones });
  const img = sheet.frames ? cutLines(clean) : clean;
  if (kind !== 'alpha') {
    console.warn(
      kind === 'checker'
        ? `  ! ${sheet.file}: фон — нарисованная «шахматка», а не прозрачность. Убрал по цвету краёв; лучше попросить ChatGPT настоящий прозрачный фон.`
        : `  ! ${sheet.file}: фон не прозрачный. Убрал по цвету краёв; светлые детали у края могли пострадать — лучше перегенерировать с прозрачным фоном.`,
    );
  }
  const { objects, labels, specks } = findObjects(img, { expected: names.length });
  if (objects.length !== names.length) {
    const dbg = await writeDebug(debugDir, sheet, file, objects, specks);
    console.error(`  ✗ ${sheet.file}: найдено объектов ${objects.length}, а в таблице ${names.length} — лист не нарезан. Разметка: ${dbg}`);
    console.error('    Если объекты слиплись или их не столько — попросите ChatGPT переделать лист.');
    return { ok: false, bytes: 0 };
  }
  // Ряды как в сетке таблицы: иначе имена могли встать не на свои объекты — режем, но просим проверить глазами.
  const cols = sheet.grid?.[0] ?? names.length;
  const want = Array.from({ length: Math.ceil(names.length / cols) }, (_, r) => Math.min(cols, names.length - r * cols));
  const got = groupRows(objects).map((r) => r.length);
  const layoutOk = want.join(',') === got.join(',');
  if (!layoutOk || debugAll) {
    const dbg = await writeDebug(debugDir, sheet, file, objects, specks);
    if (!layoutOk) console.warn(`  ! ${sheet.file}: по рядам ${got.join('+')}, а по сетке ${want.join('+')} — проверьте имена на разметке: ${dbg}`);
  }
  mkdirSync(dir, { recursive: true });
  clearOld(dir, names);
  clearOld(dir, Object.keys(sheet.big ?? {}).map((n) => `${n}_big`));
  const scale = sheetScale(objects, size);
  let bytes = 0;
  const cuts = objects.map((o) => cropObject(img, labels, o));
  if (sheet.frames) cuts.splice(0, cuts.length, ...alignFrames(cuts));
  for (let i = 0; i < objects.length; i++) {
    const cut = cuts[i];
    bytes += await writeWebp(join(dir, `${names[i]}.webp`), sheet.noGrass?.includes(names[i]) ? cutGrass(cut) : cut, scale);
    const large = sheet.big?.[names[i]];
    if (large) bytes += await writeWebp(join(dir, `${names[i]}_big.webp`), cut, Math.min(1, large / Math.max(cut.width, cut.height)));
  }
  const big = Math.max(...objects.map((o) => Math.max(o.w, o.h)));
  console.log(`  ✓ ${sheet.file}: ${objects.length} шт. → ${sheet.folder}/, масштаб ${scale.toFixed(2)} (крупнейший ${Math.round(big * scale)} px), ${kb(bytes)}`);
  return { ok: true, bytes };
}

/** Рамки непрозрачной части картинок фермы: по ним предмет встаёт на клетки (src/ui/itemArt.ts, seat). */
async function writeBoxes(out: string) {
  const names = ['buildings', 'decor', 'map'].flatMap((d) => (existsSync(join(out, d)) ? readdirSync(join(out, d)) : []).filter((f) => f.endsWith('.webp')).map((f) => `${d}/${f.slice(0, -5)}`));
  const rows: string[] = [];
  for (const n of [...names, 'offer/offer_header'].sort()) rows.push(`  ${JSON.stringify(n)}: ${JSON.stringify(opaqueBox(await readRgba(join(out, `${n}.webp`))))}`);
  writeFileSync('src/ui/artBox.json', `{\n${rows.join(',\n')}\n}\n`);
}

async function main() {
  const { src, out, debug, only } = args();
  const debugDir = join(src, '_debug');
  if (existsSync(debugDir)) rmSync(debugDir, { recursive: true });
  const known = new Set(ART_SHEETS.map((s) => s.file.replace(/\.png$/i, '')));
  const unknown = only.filter((x) => !known.has(x));
  if (unknown.length) {
    console.error(`Нет таких листов в art-src/manifest.json: ${unknown.join(', ')}`);
    process.exit(1);
  }
  // Лишние файлы в art-src: опечатка в имени — лист молча не нарежется.
  const files = existsSync(src) ? readdirSync(src).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)) : [];
  for (const f of files) if (!ART_SHEETS.some((s) => s.file === f)) console.warn(`  ! ${f}: нет в таблице листов — проверьте имя (docs/ART.md, колонка «Файл»)`);

  let failed = 0;
  let done = 0;
  let total = 0;
  const missing: string[] = [];
  for (const sheet of ART_SHEETS) {
    if (sheet.kind === 'reference') continue;
    if (only.length && !only.includes(sheet.file.replace(/\.png$/i, ''))) continue;
    const file = join(src, sheet.file);
    if (!existsSync(file)) {
      missing.push(sheet.file);
      continue;
    }
    try {
      const r = await cutSheet(sheet, file, out, debugDir, debug);
      if (r.ok) done++;
      else failed++;
      total += r.bytes;
    } catch (e) {
      failed++;
      console.error(`  ✗ ${sheet.file}: ${(e as Error).message}`);
    }
  }
  console.log(`\nНарезано листов: ${done}, с ошибкой: ${failed}, ещё нет в ${src}/: ${missing.length}${missing.length ? ` (${missing.join(', ')})` : ''}. Вес: ${kb(total)}.`);
  if (done && out === 'public/art') await writeBoxes(out);
  if (done) console.log('Проверка: npm run dev → http://localhost:5173/?art=preview');
  if (failed) process.exit(1);
}

void main();
