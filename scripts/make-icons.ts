// npm run icons — иконка-заглушка и заставка, нарисованные кодом (без внешних картинок): оранжевый трактор на поле.
// Пишет исходники в assets/ (icon-only, icon-foreground, icon-background, splash, splash-dark), дальше
// `capacitor-assets generate` нарезает их под Android и iOS. Настоящая иконка придёт с графикой (этап 8).

import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

type RGBA = [number, number, number, number];
type Shape = (x: number, y: number) => RGBA | null;

const rgb = (h: string, a = 255): RGBA => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), a];

const GRASS = rgb('#6fbf4f');
const SOIL = rgb('#8a5a32');
const ROW = rgb('#6b4426');
const ORANGE = rgb('#ff8a1f');
const GLASS = rgb('#d8f0fb');
const TYRE = rgb('#2b2f33');
const HUB = rgb('#ffcf26');

const rect = (x0: number, y0: number, x1: number, y1: number, c: RGBA, r = 0): Shape => (x, y) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return null;
  const dx = Math.max(x0 + r - x, 0, x - (x1 - r));
  const dy = Math.max(y0 + r - y, 0, y - (y1 - r));
  return dx * dx + dy * dy <= r * r ? c : null;
};
const circle = (cx: number, cy: number, r: number, c: RGBA): Shape => (x, y) => ((x - cx) ** 2 + (y - cy) ** 2 <= r * r ? c : null);

/** Трактор в единичном квадрате, сдвиг и масштаб вокруг центра. */
function tractor(k = 1): Shape[] {
  const t = (v: number) => 0.5 + (v - 0.5) * k;
  const s = (v: number) => v * k;
  return [
    rect(t(0.3), t(0.2), t(0.35), t(0.36), TYRE, s(0.015)),
    rect(t(0.2), t(0.34), t(0.66), t(0.58), ORANGE, s(0.05)),
    rect(t(0.46), t(0.16), t(0.7), t(0.44), ORANGE, s(0.04)),
    rect(t(0.49), t(0.19), t(0.67), t(0.36), GLASS, s(0.025)),
    circle(t(0.32), t(0.6), s(0.15), TYRE),
    circle(t(0.32), t(0.6), s(0.06), HUB),
    circle(t(0.69), t(0.64), s(0.105), TYRE),
    circle(t(0.69), t(0.64), s(0.042), HUB),
  ];
}

function field(): Shape[] {
  const rows: Shape[] = [];
  for (let i = 0; i < 4; i++) rows.push(rect(0, 0.7 + i * 0.08, 1, 0.715 + i * 0.08, ROW));
  return [rect(0, 0, 1, 1, GRASS), rect(0, 0.66, 1, 1, SOIL), ...rows];
}

/** Рисует слои в квадрат size×size; ss — сглаживание (подвыборок на сторону). */
function render(size: number, shapes: Shape[], bg: RGBA = [0, 0, 0, 0], ss = 3): Buffer {
  const px = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let pxi = 0; pxi < size; pxi++) {
      const acc = [0, 0, 0, 0];
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const x = (pxi + (sx + 0.5) / ss) / size;
          const y = (py + (sy + 0.5) / ss) / size;
          let c = bg;
          for (const sh of shapes) c = sh(x, y) ?? c;
          acc[0] += c[0] * c[3];
          acc[1] += c[1] * c[3];
          acc[2] += c[2] * c[3];
          acc[3] += c[3];
        }
      }
      const o = (py * size + pxi) * 4;
      const a = acc[3] / (ss * ss);
      px[o] = acc[3] ? Math.round(acc[0] / acc[3]) : 0;
      px[o + 1] = acc[3] ? Math.round(acc[1] / acc[3]) : 0;
      px[o + 2] = acc[3] ? Math.round(acc[2] / acc[3]) : 0;
      px[o + 3] = Math.round(a);
    }
  }
  return px;
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(buf: Buffer): number {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
/** RGBA-пиксели → PNG. */
export function png(size: number, rgba: Buffer): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

mkdirSync('assets', { recursive: true });
const out = (name: string, size: number, shapes: Shape[], ss?: number) => {
  writeFileSync(`assets/${name}.png`, png(size, render(size, shapes, [0, 0, 0, 0], ss)));
  console.log(`assets/${name}.png ${size}×${size}`);
};
out('icon-only', 1024, [...field(), ...tractor(0.92)]);
out('icon-background', 1024, field());
// Передний слой адаптивной иконки Android: всё важное — в центральных 66 %.
out('icon-foreground', 1024, tractor(0.62));
out('splash', 2732, [rect(0, 0, 1, 1, GRASS), ...tractor(0.22)], 1);
out('splash-dark', 2732, [rect(0, 0, 1, 1, GRASS), ...tractor(0.22)], 1);
