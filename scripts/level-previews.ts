// npm run level-previews — схемы всех уровней levels/*.json в docs/levels/NNN.png: поле культурами, двор с поездами и
// стрелками, подпись (номер, ходы, навес, дорога, доли проигрышей ботов). Замена скриншотов Playwright (его нет в
// проекте): видно раскладку и цвета без запуска игры.
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { YC } from '../src/core/level';
import type { LevelJson } from '../src/data/levels';

// Цвета культур как в теме: морковь, капуста, пшеница, помидоры, баклажаны, черника.
const CROP_COLOR = ['#FF8A1F', '#45B844', '#F0BF25', '#E8423F', '#8A4FD0', '#3B78E0'];
const ARROW = ['M0,-9 L7,3 L-7,3 Z', 'M9,0 L-3,7 L-3,-7 Z', 'M0,9 L7,-3 L-7,-3 Z', 'M-9,0 L3,7 L3,-7 Z'];
const STEP: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];

function svg(lv: LevelJson): string {
  const C = 40;
  const W = YC * C + 40;
  const fw = lv.N * C;
  const fx = (W - fw) / 2;
  const fy = 50;
  const yy = fy + fw + 30;
  const H = yy + (lv.rows) * C + 20;
  const out: string[] = [`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Helvetica, Arial" >`,
    `<rect width="${W}" height="${H}" fill="#9BCB5A"/>`,
    `<text x="${W / 2}" y="22" font-size="16" font-weight="bold" text-anchor="middle" fill="#4A2E1B">L${lv.L} · ${lv.N}×${lv.N} · moves ${lv.moves ?? '∞'} (best ${lv.best})</text>`,
    `<text x="${W / 2}" y="40" font-size="12" text-anchor="middle" fill="#4A2E1B">shed ${lv.SL} · road ${lv.RC} · random ${lv.rf ?? 0} · greedy ${lv.gf ?? 0}</text>`,
    `<rect x="${fx - 4}" y="${fy - 4}" width="${fw + 8}" height="${fw + 8}" rx="6" fill="#7A4A26"/>`];
  lv.g.forEach((row, y) => row.forEach((c, x) => {
    if (c === null) return;
    out.push(`<rect x="${fx + x * C + 2}" y="${fy + y * C + 2}" width="${C - 4}" height="${C - 4}" rx="7" fill="${CROP_COLOR[lv.cols[c]]}"/>`);
  }));
  const yx = 20;
  out.push(`<rect x="${yx}" y="${yy}" width="${YC * C}" height="${lv.rows * C}" rx="6" fill="#B9B2A4"/>`);
  for (const t of lv.trains) {
    const col = CROP_COLOR[lv.cols[t.c]];
    for (let i = 0; i < t.len; i++) {
      const x = t.x - STEP[t.d][0] * i;
      const y = t.y - STEP[t.d][1] * i;
      out.push(`<rect x="${yx + x * C + 3}" y="${yy + y * C + 3}" width="${C - 6}" height="${C - 6}" rx="${i ? 4 : 10}" fill="${col}" stroke="#4A2E1B" stroke-width="${i ? 1.5 : 3}"/>`);
    }
    out.push(`<path transform="translate(${yx + t.x * C + C / 2},${yy + t.y * C + C / 2})" d="${ARROW[t.d]}" fill="#fff" stroke="#4A2E1B" stroke-width="1"/>`);
  }
  out.push('</svg>');
  return out.join('');
}

mkdirSync('docs/levels', { recursive: true });
const files = readdirSync('levels').filter((f) => /^\d+\.json$/.test(f)).sort();
for (const f of files) {
  const lv = JSON.parse(readFileSync(`levels/${f}`, 'utf8')) as LevelJson;
  await sharp(Buffer.from(svg(lv))).png({ compressionLevel: 9, palette: true }).toFile(`docs/levels/${f.replace('.json', '.png')}`);
}
console.log(`${files.length} схем в docs/levels/`);
