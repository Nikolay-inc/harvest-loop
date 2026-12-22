// Карта фермы (этап 5): одна сетка клеток, на ней три района один под другим — Хутор, Деревня, Городок. Район —
// 3×4 участка по 3×3 клетки (портрет, как в прототипе), между районами ряд-граница: река с мостом и площадь.
// Без Phaser — тест tests/farm.test.ts.

export const PLOT_COLS = 3;
export const PLOT_ROWS = 4;
export const PLOT_CELLS = 3;
export const PLOTS_PER_DISTRICT = PLOT_COLS * PLOT_ROWS;
export const DISTRICTS = 3;
export const MAP_COLS = PLOT_COLS * PLOT_CELLS;
/** Рядов клеток в районе и вместе с границей под ним. */
export const DISTRICT_ROWS = PLOT_ROWS * PLOT_CELLS;
export const DISTRICT_STEP = DISTRICT_ROWS + 1;
export const MAP_ROWS = DISTRICTS * DISTRICT_STEP - 1;
export const PLOT_COUNT = DISTRICTS * PLOTS_PER_DISTRICT;

export type District = 0 | 1 | 2;
/** Условия района: номер уровня игрока и звёзды (план, шаг 5.3). */
export const DISTRICT_RULES = [
  { level: 1, stars: 0 },
  { level: 31, stars: 60 },
  { level: 61, stars: 150 },
] as const;

/** Открытые на старте участки (дом, амбар, грядки) и два первых участка нового района — у моста. */
export const START_PLOTS = [3, 4, 6, 7];
export const districtPlots = (d: District) => [d * PLOTS_PER_DISTRICT + 1, d * PLOTS_PER_DISTRICT + 4];

/** Цена участка по счёту в районе (всего их 8 в Хуторе и по 10 дальше) и с какого уровня он продаётся. */
export const PLOT_PRICES: readonly (readonly number[])[] = [
  [90, 140, 200, 270, 350, 440, 540, 650],
  [500, 600, 700, 820, 950, 1100, 1250, 1400, 1600, 1800],
  [1200, 1400, 1600, 1850, 2100, 2400, 2700, 3000, 3400, 3800],
];
const PLOT_LEVELS: readonly (readonly number[])[] = [
  [2, 4, 7, 10, 14, 18, 22, 26],
  [31, 32, 34, 36, 39, 42, 45, 48, 52, 56],
  [61, 62, 64, 66, 69, 72, 75, 78, 82, 86],
];

export const districtOf = (p: number): District => Math.floor(p / PLOTS_PER_DISTRICT) as District;

/** Участок клетки; −1 — за краем карты или на границе районов. */
export function plotOf(x: number, y: number): number {
  if (x < 0 || y < 0 || x >= MAP_COLS || y >= MAP_ROWS) return -1;
  const d = Math.floor(y / DISTRICT_STEP);
  const r = y - d * DISTRICT_STEP;
  if (r >= DISTRICT_ROWS) return -1;
  return d * PLOTS_PER_DISTRICT + Math.floor(r / PLOT_CELLS) * PLOT_COLS + Math.floor(x / PLOT_CELLS);
}

/** Левая верхняя клетка участка. */
export function plotCell(p: number): { x: number; y: number } {
  const k = p % PLOTS_PER_DISTRICT;
  return { x: (k % PLOT_COLS) * PLOT_CELLS, y: districtOf(p) * DISTRICT_STEP + Math.floor(k / PLOT_COLS) * PLOT_CELLS };
}

/** Соседние участки того же района. */
export function neighbours(p: number): number[] {
  const d = districtOf(p) * PLOTS_PER_DISTRICT;
  const k = p - d;
  const [x, y] = [k % PLOT_COLS, Math.floor(k / PLOT_COLS)];
  return [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => [x + dx, y + dy])
    .filter(([a, b]) => a >= 0 && a < PLOT_COLS && b >= 0 && b < PLOT_ROWS)
    .map(([a, b]) => d + b * PLOT_COLS + a);
}

export const startPlots = (): boolean[] => Array.from({ length: PLOT_COUNT }, (_, i) => START_PLOTS.includes(i));
export const districtOpen = (plots: readonly boolean[], d: District) => plots.slice(d * PLOTS_PER_DISTRICT, (d + 1) * PLOTS_PER_DISTRICT).some(Boolean);
export const isOpen = (plots: readonly boolean[], x: number, y: number) => {
  const p = plotOf(x, y);
  return p >= 0 && plots[p] === true;
};

/** Что нужно, чтобы открыть участок: цена, уровень игрока, последний ли он в районе (тогда нужен ещё уют). */
export function plotOffer(plots: readonly boolean[], p: number): { price: number; level: number; last: boolean } {
  const d = districtOf(p);
  const from = d * PLOTS_PER_DISTRICT;
  const open = plots.slice(from, from + PLOTS_PER_DISTRICT).filter(Boolean).length;
  const free = d === 0 ? START_PLOTS.length : districtPlots(d).length;
  const k = Math.min(Math.max(0, open - free), PLOT_PRICES[d].length - 1);
  return { price: PLOT_PRICES[d][k], level: PLOT_LEVELS[d][k], last: open === PLOTS_PER_DISTRICT - 1 };
}
