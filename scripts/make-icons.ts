// npm run icons — иконки и заставка из нарисованной сцены assets/src/app_icon.jpg (квадрат: пёс на тракторе с урожаем).
// Сцена идёт целиком, без вырезания. Пишет assets/*.png (их нарезает `capacitor-assets generate`), значки сайта
// в public/ и иконку для Google Play в artifacts/store/.

import { mkdirSync } from 'node:fs';
import sharp from 'sharp';

const SRC = 'assets/src/app_icon.jpg';
/** Мордочка пса в долях стороны — для вкладки браузера: в 16 px вся сцена сливается. */
const FACE = { x: 0.27, y: 0.06, side: 0.46 };

const meta = await sharp(SRC).metadata();
if (meta.width !== meta.height) throw new Error(`${SRC}: нужна квадратная картинка, а не ${meta.width}×${meta.height}`);
const side = meta.width!;

const scene = (size: number) => sharp(SRC).resize(size, size).removeAlpha().png().toBuffer();
/** Скруглить углы: r — доля стороны. */
const round = (png: Buffer, size: number, r: number) =>
  sharp(png)
    .composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${size * r}"/></svg>`), blend: 'dest-in' }])
    .png()
    .toBuffer();
/** Слой Android: сцена на 76 % с мягким краем поверх своей же увеличенной размытой копии — под маской не режутся шляпа и колёса. */
const androidLayer = async (size: number) => {
  const [big, inner, edge] = [Math.round(size * 1.4), Math.round(size * 0.76), 14];
  const off = Math.round((big - size) / 2);
  const back = await sharp(await sharp(SRC).resize(big, big).blur(40).png().toBuffer()).extract({ left: off, top: off, width: size, height: size }).png().toBuffer();
  const soft = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${inner}" height="${inner}"><rect x="${edge}" y="${edge}" width="${inner - 2 * edge}" height="${inner - 2 * edge}" rx="${edge}" fill="#fff"/></svg>`))
    .blur(edge / 2)
    .png()
    .toBuffer();
  const front = await sharp(await scene(inner)).composite([{ input: soft, blend: 'dest-in' }]).png().toBuffer();
  const at = Math.round((size - inner) / 2);
  return sharp(back).composite([{ input: front, left: at, top: at }]).removeAlpha().png().toBuffer();
};
const save = async (file: string, png: Buffer | sharp.Sharp) => {
  await sharp(Buffer.isBuffer(png) ? png : await png.png().toBuffer()).png({ compressionLevel: 9 }).toFile(file);
  console.log(file);
};

mkdirSync('artifacts/store', { recursive: true });
const full = await scene(1024);
await save('assets/icon-only.png', full);
// Android складывает иконку из двух слоёв и обрезает кругом: вся картинка — нижний слой, верхний пустой.
await save('assets/icon-background.png', await androidLayer(1024));
await save('assets/icon-foreground.png', sharp({ create: { width: 1024, height: 1024, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }));
const tile = 820;
const splash = sharp({ create: { width: 2732, height: 2732, channels: 3, background: '#6fbf4f' } }).composite([{ input: await round(await scene(tile), tile, 0.22) }]);
const sheet = await splash.png().toBuffer();
await save('assets/splash.png', sheet);
await save('assets/splash-dark.png', sheet);
await save('artifacts/store/icon-512.png', sharp(full).resize(512));
const cut = Math.round(side * FACE.side);
const face = await sharp(SRC).extract({ left: Math.round(side * FACE.x), top: Math.round(side * FACE.y), width: cut, height: cut }).resize(384, 384).png().toBuffer();
await save('public/favicon.png', sharp(await round(face, 384, 0.22)).resize(96));
// Значок «На экран „Домой“» скругляет сам телефон.
await save('public/apple-touch-icon.png', sharp(full).resize(180));
