// Карта фермы (задание 3, пункт 4): одна поляна 6×8 участков по 3×3 клетки. Поперёк неё — граница в два ряда: главная
// дорога на северном берегу (на всю ширину, часть карты) и река с мостом; за мостом ещё четыре ряда участков (два южных — со 147-го уровня). Старт —
// четыре участка в середине, у дороги. Без Phaser — тест tests/farm.test.ts. Старая карта из трёх районов — legacy.ts.

export const PLOT_COLS = 6;
export const PLOT_ROWS = 8;
export const PLOT_CELLS = 3;
export const PLOT_COUNT = PLOT_COLS * PLOT_ROWS;
/** Рядов участков до реки. */
const NORTH = 4;
export const MAP_COLS = PLOT_COLS * PLOT_CELLS;
/** Ряд главной дороги; река — следующий. */
export const ROAD_Y = NORTH * PLOT_CELLS;
export const RIVER_Y = ROAD_Y + 1;
export const MAP_ROWS = PLOT_ROWS * PLOT_CELLS + 2;
/** Столбец моста: дорожка с этой клетки первого ряда за рекой связана с дорогой. */
export const BRIDGE_X = 10;

/** Клетка дорожки касается главной дороги или съезда с моста. */
export const touchesRoad = (x: number, y: number) => y + 1 === ROAD_Y || (x === BRIDGE_X && y === RIVER_Y + 1);

/** С какого уровня продаётся участок (1 — открыт с начала): от середины во все стороны, соседние пары — вместе. */
export const PLOT_LEVELS: readonly number[] = [
  140, 110, 62, 62, 78, 126,
  86, 20, 7, 7, 17, 43,
  54, 12, 1, 1, 2, 32,
  54, 12, 1, 1, 4, 32,
  94, 38, 27, 23, 27, 70,
  133, 118, 48, 48, 70, 102,
  212, 182, 155, 147, 168, 200,
  292, 264, 236, 228, 250, 278,
];
export const START_PLOTS = PLOT_LEVELS.flatMap((l, p) => (l === 1 ? [p] : []));

/** Цена участка по счёту: от 300 монет, каждый следующий дороже на 77, а с 10-го — растёт быстрее, как и доход большой фермы (sim-economy); южные (с 33-го) — ещё круче. */
export const PLOT_PRICES: number[] = Array.from({ length: PLOT_COUNT - START_PLOTS.length }, (_, k) => (k < 9 ? 300 + 77 * k : k === 9 ? 1050 : Math.round((300 + 77 * k + 24 * (k - 8) ** 1.5 + 110 * Math.max(0, k - 31)) / 50) * 50));

/** Участок клетки; −1 — за краем карты, на дороге или реке. */
export function plotOf(x: number, y: number): number {
  if (x < 0 || y < 0 || x >= MAP_COLS || y >= MAP_ROWS || y === ROAD_Y || y === RIVER_Y) return -1;
  return Math.floor((y > RIVER_Y ? y - 2 : y) / PLOT_CELLS) * PLOT_COLS + Math.floor(x / PLOT_CELLS);
}

/** Левая верхняя клетка участка. */
export function plotCell(p: number): { x: number; y: number } {
  const row = Math.floor(p / PLOT_COLS);
  return { x: (p % PLOT_COLS) * PLOT_CELLS, y: row * PLOT_CELLS + (row >= NORTH ? 2 : 0) };
}

/** Соседние участки; через реку — только по мосту. */
export function neighbours(p: number): number[] {
  const [x, y] = [p % PLOT_COLS, Math.floor(p / PLOT_COLS)];
  const bridge = Math.floor(BRIDGE_X / PLOT_CELLS);
  return [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => [x + dx, y + dy])
    .filter(([a, b]) => a >= 0 && a < PLOT_COLS && b >= 0 && b < PLOT_ROWS && (x === bridge || (y < NORTH) === (b < NORTH)))
    .map(([a, b]) => b * PLOT_COLS + a);
}

export const startPlots = (): boolean[] => PLOT_LEVELS.map((l) => l === 1);
export const isOpen = (plots: readonly boolean[], x: number, y: number) => {
  const p = plotOf(x, y);
  return p >= 0 && plots[p] === true;
};
/** Закрытый участок рядом с открытым. */
export const onEdge = (plots: readonly boolean[], p: number) => !plots[p] && neighbours(p).some((q) => plots[q]);

/** Что нужно, чтобы открыть участок: цена растёт с каждым открытым, уровень — свой у участка. */
export function plotOffer(plots: readonly boolean[], p: number): { price: number; level: number } {
  const k = plots.filter(Boolean).length - START_PLOTS.length;
  return { price: PLOT_PRICES[Math.min(Math.max(0, k), PLOT_PRICES.length - 1)], level: PLOT_LEVELS[p] };
}

/** Соседние участки с одинаковой подписью — одной группой: табличка на всех одна. */
export function groupPlots(list: readonly number[], label: (p: number) => string): number[][] {
  const left = new Set(list);
  const out: number[][] = [];
  for (const p of list) {
    if (!left.delete(p)) continue;
    const group = [p];
    for (const q of group) for (const n of neighbours(q)) if (left.has(n) && label(n) === label(p) && left.delete(n)) group.push(n);
    out.push(group);
  }
  return out;
}
