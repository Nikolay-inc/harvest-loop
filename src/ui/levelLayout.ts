// Раскладка экрана уровня по ключевому кадру docs/art-ref/key_level.png (этап 1Б.3), сверху вниз:
// шапка · поле N×N в деревянной рамке · кольцевая дорога вокруг поля · навес · машинный двор · ряд бустеров.
// Чистая функция (тест tests/levelLayout.test.ts): все блоки масштабируются одним множителем, чтобы влезть
// между шапкой и бустерами на экране любой высоты; лишняя высота делится поровну сверху и снизу.

import { W } from './theme';

/** Размеры блоков при масштабе 1 (в координатах раскладки 1080 по ширине). */
export const BASE = {
  fieldCell: 80,
  frame: 14,
  road: 92,
  gap: 14,
  shed: 150,
  yardCell: 112,
  yardPad: 16,
  /** Наибольший масштаб: на высоком экране блоки растут, но не раздуваются. */
  maxScale: 1.3,
  /** Поля по бокам экрана. */
  side: 20,
} as const;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LevelLayout {
  scale: number;
  /** Поле: левый верхний угол первой грядки, сторона грядки. */
  field: { x: number; y: number; cell: number; n: number };
  /** Деревянная рамка поля (внешний край) и её толщина. */
  frame: Rect & { t: number };
  /** Дорога: внешний прямоугольник кольца и ширина полосы. */
  road: Rect & { width: number };
  shed: Rect;
  /** Двор: левый верхний угол первой клетки, сторона клетки; area — гравий вместе с бортиком. */
  yard: { x: number; y: number; cell: number; cols: number; rows: number; area: Rect };
}

/** На больших полях (с 8×8, Деревня и Городок) дорога и навес уже — место отдано грядкам. */
const BIG = { fieldCell: 88, road: 68, shed: 118 } as const;
const sizes = (n: number) => (n >= 8 ? { ...BASE, ...BIG } : BASE);

/** Высота и ширина всех блоков при масштабе 1. */
function baseSize(n: number, cols: number, rows: number) {
  const BASE = sizes(n);
  const ring = n * BASE.fieldCell + 2 * BASE.frame + 2 * BASE.road;
  const yardW = cols * BASE.yardCell + 2 * BASE.yardPad;
  const h = ring + BASE.gap + BASE.shed + BASE.gap + rows * BASE.yardCell + 2 * BASE.yardPad;
  return { ring, yardW, h, w: Math.max(ring, yardW) };
}

/** Раскладка между top и bottom (координаты раскладки) для поля n×n и двора cols×rows. */
export function levelLayout(top: number, bottom: number, n: number, cols: number, rows: number): LevelLayout {
  const BASE = sizes(n);
  const b = baseSize(n, cols, rows);
  const scale = Math.min((bottom - top) / b.h, (W - 2 * BASE.side) / b.w, BASE.maxScale);
  const s = (v: number) => v * scale;
  let y = top + (bottom - top - s(b.h)) / 2;

  const ring = s(b.ring);
  const road = { x: W / 2 - ring / 2, y, w: ring, h: ring, width: s(BASE.road) };
  const frameW = s(n * BASE.fieldCell + 2 * BASE.frame);
  const frame = { x: W / 2 - frameW / 2, y: y + road.width, w: frameW, h: frameW, t: s(BASE.frame) };
  const cell = s(BASE.fieldCell);
  const field = { x: frame.x + frame.t, y: frame.y + frame.t, cell, n };
  y += ring + s(BASE.gap);

  const yardW = s(b.yardW);
  const shed = { x: W / 2 - yardW / 2, y, w: yardW, h: s(BASE.shed) };
  y += shed.h + s(BASE.gap);

  const yc = s(BASE.yardCell);
  const pad = s(BASE.yardPad);
  const area = { x: W / 2 - yardW / 2, y, w: yardW, h: rows * yc + 2 * pad };
  return { scale, field, frame, road, shed, yard: { x: area.x + pad, y: area.y + pad, cell: yc, cols, rows, area } };
}
