// npm run icons — иконка и заставка из нарисованной картинки assets/src/app_icon.jpg (трактор с сеном на сиянии).
// Трактор вырезается по тёмному контуру, фон с лучами рисуется заново: картинка не квадратная, а слоям Android нужны
// отдельно фон и предмет. Пишет assets/*.png (их нарезает `capacitor-assets generate`), значок вкладки в public/ и
// иконку для Google Play в artifacts/store/.

import { mkdirSync } from 'node:fs';
import sharp from 'sharp';

const SRC = 'assets/src/app_icon.jpg';
/** Светлее этого — фон или сено; контур темнее и останавливает заливку. */
const LIGHT = 150;
/** Разрывы контура до стольких px закрываются. */
const GAP = 7;

/** Залить снаружи всё, что не стена; вернуть залитое. */
function outside(wall: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  const stack: number[] = [];
  const go = (i: number) => {
    if (wall[i] || out[i]) return;
    out[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < w; x++) (go(x), go((h - 1) * w + x));
  for (let y = 0; y < h; y++) (go(y * w), go(y * w + w - 1));
  for (let i = stack.pop(); i !== undefined; i = stack.pop()) {
    const x = i % w;
    if (x) go(i - 1);
    if (x < w - 1) go(i + 1);
    if (i >= w) go(i - w);
    if (i < w * (h - 1)) go(i + w);
  }
  return out;
}

/** Всё ближе r px к отмеченному (круглая кисть). */
function grow(m: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const out = new Uint8Array(m);
  const brush: [number, number][] = [];
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) brush.push([x, y]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!m[y * w + x]) continue;
      for (const [dx, dy] of brush) if (x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h) out[(y + dy) * w + x + dx] = 1;
    }
  }
  return out;
}

/** Трактор с прозрачным фоном, обрезанный по краям. */
async function cutTractor(): Promise<Buffer> {
  const { data, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const dark = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) dark[i] = 0.3 * data[i * 3] + 0.59 * data[i * 3 + 1] + 0.11 * data[i * 3 + 2] > LIGHT ? 0 : 1;
  // Контур сена местами прерван: утолщаем стены, заливаем снаружи и возвращаем край на место.
  const far = grow(outside(grow(dark, w, h, GAP), w, h), w, h, GAP);
  const wall = new Uint8Array(w * h);
  for (let i = 0; i < wall.length; i++) wall[i] = dark[i] || !far[i] ? 1 : 0;
  const bg = outside(wall, w, h);
  const mask = Buffer.alloc(w * h);
  for (let i = 0; i < mask.length; i++) mask[i] = bg[i] ? 0 : 255;
  // Край чуть внутрь и мягкий: снаружи контура — отсвет сияния.
  const alpha = await sharp(mask, { raw: { width: w, height: h, channels: 1 } }).blur(1.1).linear(1.9, -150).extractChannel(0).raw().toBuffer();
  const png = await sharp(data, { raw: { width: w, height: h, channels: 3 } }).joinChannel(alpha, { raw: { width: w, height: h, channels: 1 } }).png().toBuffer();
  return sharp(png).trim({ background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
}

/** Солнечный фон с лучами, как на картинке. */
const backdrop = (size: number) => {
  const rays = Array.from({ length: 14 }, (_, i) => {
    const [a, d] = [(i / 14) * Math.PI * 2 + 0.12, 0.11];
    const p = (t: number) => `${512 + Math.cos(t) * 900},${520 + Math.sin(t) * 900}`;
    return `<polygon points="512,520 ${p(a - d)} ${p(a + d)}" fill="url(#r)"/>`;
  }).join('');
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024"><defs>
<radialGradient id="b" gradientUnits="userSpaceOnUse" cx="512" cy="520" r="730"><stop offset="0" stop-color="#fff0a0"/><stop offset=".38" stop-color="#ffd64d"/><stop offset=".68" stop-color="#cfd84e"/><stop offset="1" stop-color="#7cc142"/></radialGradient>
<radialGradient id="r" gradientUnits="userSpaceOnUse" cx="512" cy="520" r="730"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity=".1"/></radialGradient></defs>
<rect width="1024" height="1024" fill="url(#b)"/>${rays}</svg>`);
};

const cut = await cutTractor();
/** Трактор шириной share от стороны посередине прозрачного квадрата. */
const layer = async (size: number, share: number) => {
  const pic = await sharp(cut).resize({ width: Math.round(size * share) }).png().toBuffer({ resolveWithObject: true });
  return sharp({ create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: pic.data, left: Math.round((size - pic.info.width) / 2), top: Math.round((size - pic.info.height) / 2) }])
    .png()
    .toBuffer();
};
const icon = async (size: number, share: number) => sharp(backdrop(size)).composite([{ input: await layer(size, share) }]).removeAlpha().png().toBuffer();
const save = async (file: string, png: Buffer | sharp.Sharp) => {
  await sharp(Buffer.isBuffer(png) ? png : await png.png().toBuffer()).png({ compressionLevel: 9 }).toFile(file);
  console.log(file);
};

mkdirSync('artifacts/store', { recursive: true });
const full = await icon(1024, 0.9);
await save('assets/icon-only.png', full);
await save('assets/icon-background.png', sharp(backdrop(1024)));
// Слой Android телефон обрезает кругом: углы картинки пропадут.
await save('assets/icon-foreground.png', await layer(1024, 0.8));
const splash = sharp({ create: { width: 2732, height: 2732, channels: 3, background: '#6fbf4f' } }).composite([{ input: await layer(2732, 0.3) }]);
const sheet = await splash.png().toBuffer();
await save('assets/splash.png', sheet);
await save('assets/splash-dark.png', sheet);
await save('artifacts/store/icon-512.png', sharp(full).resize(512));
// Вкладка браузера: крупнее и со скруглением; значок «На экран „Домой“» скругляет сам телефон.
const round = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" rx="210"/></svg>');
const tab = await sharp(await icon(1024, 0.97)).composite([{ input: round, blend: 'dest-in' }]).png().toBuffer();
await save('public/favicon.png', sharp(tab).resize(96));
await save('public/apple-touch-icon.png', sharp(full).resize(180));
