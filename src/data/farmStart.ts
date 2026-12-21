// Стартовая ферма (план, шаг 5.1; расстановка — из прототипа docs/prototype/index.html, `fresh`): район 3×4 участка
// по 3×3 клетки на одной сетке клеток, открыты 4 средних участка слева, на них дом, амбар, 2 яблони, клумба, четыре
// грядки с морковью и капустой (план: «стартовая ферма уже с четырьмя грядками»), кусты, камень и табличка. Пока в
// сохранении нет построек (до этапа 5), ферма рисуется по этой расстановке; этап 5.1 положит её в новое сохранение.

import type { Crop } from '../ui/art';

/** Район: 3 участка в ширину, 4 в высоту, участок — 3×3 клетки (портрет, как в прототипе). */
export const PLOT_COLS = 3;
export const PLOT_ROWS = 4;
export const PLOT_CELLS = 3;
export const MAP_COLS = PLOT_COLS * PLOT_CELLS;
export const MAP_ROWS = PLOT_ROWS * PLOT_CELLS;

/** Открытые на старте участки (номер = ряд × 3 + столбец). */
export const START_PLOTS = [3, 4, 6, 7];

export type FarmItem = 'house' | 'barn' | 'tree' | 'flowers' | 'bed' | 'bush' | 'rock' | 'sign';

export interface Placed {
  type: FarmItem;
  /** Что растёт на грядке. */
  crop?: Crop;
  /** Левая верхняя клетка. */
  x: number;
  y: number;
  /** Сторона в клетках. */
  size: number;
  lv: number;
}

export const START_FARM: Placed[] = [
  { type: 'house', x: 1, y: 4, size: 2, lv: 1 },
  { type: 'barn', x: 3, y: 4, size: 2, lv: 1 },
  { type: 'tree', x: 0, y: 3, size: 1, lv: 1 },
  { type: 'tree', x: 5, y: 3, size: 1, lv: 1 },
  { type: 'flowers', x: 5, y: 7, size: 1, lv: 1 },
  { type: 'bed', x: 0, y: 6, size: 1, lv: 1, crop: 'carrot' },
  { type: 'bed', x: 1, y: 6, size: 1, lv: 1, crop: 'cabbage' },
  { type: 'bed', x: 0, y: 7, size: 1, lv: 1, crop: 'cabbage' },
  { type: 'bed', x: 1, y: 7, size: 1, lv: 1, crop: 'carrot' },
  { type: 'bush', x: 5, y: 5, size: 1, lv: 1 },
  { type: 'bush', x: 0, y: 8, size: 1, lv: 1 },
  { type: 'rock', x: 4, y: 8, size: 1, lv: 1 },
  { type: 'sign', x: 5, y: 8, size: 1, lv: 1 },
];

/** Участок клетки. */
export const plotOf = (x: number, y: number) => Math.floor(y / PLOT_CELLS) * PLOT_COLS + Math.floor(x / PLOT_CELLS);

/** Открытые участки: из сохранения, а в новом сохранении (пустой список) — стартовые. */
export function openPlots(saved: boolean[]): boolean[] {
  if (saved.some(Boolean)) return Array.from({ length: PLOT_COLS * PLOT_ROWS }, (_, i) => saved[i] === true);
  return Array.from({ length: PLOT_COLS * PLOT_ROWS }, (_, i) => START_PLOTS.includes(i));
}

/** Уют фермы (план: дом +5 за уровень; декор добавит этап 5). */
export function cozyOf(items: Placed[]): number {
  return items.reduce((z, b) => z + (b.type === 'house' ? 5 * b.lv : 0), 0);
}

/** Середина открытой земли в клетках — по ней ферма встаёт в центр экрана. */
export function openCenter(plots: boolean[]): { x: number; y: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  plots.forEach((open, p) => {
    if (!open) return;
    const px = (p % PLOT_COLS) * PLOT_CELLS;
    const py = Math.floor(p / PLOT_COLS) * PLOT_CELLS;
    x0 = Math.min(x0, px);
    y0 = Math.min(y0, py);
    x1 = Math.max(x1, px + PLOT_CELLS);
    y1 = Math.max(y1, py + PLOT_CELLS);
  });
  if (x0 === Infinity) return { x: MAP_COLS / 2, y: MAP_ROWS / 2 };
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
}
