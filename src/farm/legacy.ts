// Старые карты фермы — только для переноса сохранений (src/state/save.ts, MIGRATIONS). До 8-й версии ферма была из трёх
// районов 3×4 участка один под другим: ряды клеток 0–11, 14–25, 28–39, между ними дорога и река. С 8-й по 17-ю — одна
// поляна 6×8 участков (MID ниже); её числа здесь свои, чтобы новая карта их не меняла. Тест — tests/save.test.ts.

import { def, isItem } from '../data/buildings';
import { PLOT_COLS, PLOT_COUNT } from './map';
import { startBuildings } from './start';

interface Item {
  id: string;
  type: string;
  x: number;
  y: number;
  lv: number;
  t0: number;
}
type Raw = Record<string, unknown>;

// ── Поляна 6×8 участков (версии 8–17): дорога — ряд 12, река — 13, мост — столбец 10 ──
const MID_COLS = 6;
const MID_PLOTS = 48;
const MID_LEVELS = [
  140, 110, 62, 62, 78, 126,
  86, 20, 7, 7, 17, 43,
  54, 12, 1, 1, 2, 32,
  54, 12, 1, 1, 4, 32,
  94, 38, 27, 23, 27, 70,
  133, 118, 48, 48, 70, 102,
  212, 182, 155, 147, 168, 200,
  292, 264, 236, 228, 250, 278,
];
const midPlot = (x: number, y: number) => (x < 0 || y < 0 || x > 17 || y > 25 || y === 12 || y === 13 ? -1 : Math.floor((y > 13 ? y - 2 : y) / 3) * MID_COLS + Math.floor(x / 3));
const midCell = (p: number) => ({ x: (p % MID_COLS) * 3, y: Math.floor(p / MID_COLS) * 3 + (p >= 24 ? 2 : 0) });
const midEdge = (plots: readonly boolean[], p: number) => {
  const [x, y] = [p % MID_COLS, Math.floor(p / MID_COLS)];
  const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => a >= 0 && a < MID_COLS && b >= 0 && b < 8 && (x === 3 || y < 4 === b < 4));
  return !plots[p] && near.some(([a, b]) => plots[b * MID_COLS + a]);
};

/** Столько столбцов участков добавлено слева в 18-й версии. */
const WEST = 5;
/** Сколько росли культуры до версии 19, с. */
export const OLD_GROW: Record<string, number> = {
  carrot: 900, cabbage: 1200, wheat: 1200, tomato: 2400, eggplant: 3000, blueberry: 3600, corn: 2700, sunflower: 3600,
  potato: 4500, strawberry: 3600, pumpkin: 7200, grape: 9000, pepper: 5400, rose: 10_800, lavender: 14_400, cucumber: 5400,
  tea: 7200, cotton: 10_800, cocoa: 14_400, watermelon: 10_800, coffee: 14_400, pineapple: 18_000, grass: 600, oats: 1800,
};

/**
 * v17 → v18: карта шире — по пять столбцов участков с каждой стороны. Всё, что стоит на ферме, остаётся на своих
 * местах относительно дома: участки получают новые номера, постройки сдвигаются на 15 клеток. Склад не меняется, диких
 * предметов и камеры в сохранении нет. Облёт карты — только новичкам: кто ферму уже видел, играет дальше.
 */
export function toWideMap(d: Raw): Raw {
  const flags = d.flags && typeof d.flags === 'object' ? (d.flags as Raw) : {};
  const plots = Array.isArray(d.plots) ? Array.from({ length: PLOT_COUNT }, (_, p) => ((c) => c >= 0 && c < MID_COLS && (d.plots as unknown[])[Math.floor(p / PLOT_COLS) * MID_COLS + c] === true)((p % PLOT_COLS) - WEST)) : d.plots;
  const buildings = Array.isArray(d.buildings) ? d.buildings.map((b: unknown) => (b && typeof b === 'object' && Number.isInteger((b as Item).x) ? { ...b, x: (b as Item).x + WEST * 3 } : b)) : d.buildings;
  return { ...d, plots, buildings, flags: { ...flags, ...(flags.tut_farm_intro === true ? { farm_tour: true } : {}) } };
}

/** Дом старой карты стоял на столько клеток левее. */
const SHIFT = 6;
const OLD_COLS = 9;
const OLD_ROAD = 12;
const oldPlot = (x: number, y: number) => (y % 14 > 11 ? -1 : Math.floor(y / 14) * 12 + Math.floor((y % 14) / 3) * 3 + Math.floor(x / 3));
/** До 13-й версии большие постройки занимали 3×3. */
const WIDE: readonly string[] = ['dairy', 'market', 'cheese', 'townhall', 'restaurant', 'school', 'ferris'];
const side = (t: string) => (WIDE.includes(t) ? 3 : isItem(t) ? def(t).size : 1);
const covers = (b: Item, x: number, y: number) => x >= b.x && x < b.x + side(b.type) && y >= b.y && y < b.y + side(b.type);
const isList = (v: unknown): v is Item[] => Array.isArray(v) && v.every((b) => typeof b === 'object' && b !== null && Number.isInteger((b as Item).x) && Number.isInteger((b as Item).y));

/** Стартовая ферма на старой карте: сохранение первой версии. */
export const oldStart = () => ({ buildings: startBuildings().map((b) => ({ ...b, x: b.x - WEST * 3 - SHIFT })), plots: Array.from({ length: 36 }, (_, i) => [6, 7, 9, 10].includes(i)) });

/**
 * v5 → v6: участки 9 и 10 открываются в подарок, если были закрыты, и дорожка от крыльца продолжается до главной дороги
 * (по свободным клеткам).
 */
export function toRoad(buildings: unknown, plots: unknown): { buildings: unknown; plots: unknown } {
  if (!isList(buildings) || !Array.isArray(plots)) return { buildings, plots };
  const open = plots.map((p, i) => p === true || ((i === 9 || i === 10) && plots[6] === true));
  const add = [8, 9, 10, 11].filter((y) => open[Math.floor(y / 3) * 3] && !buildings.some((b) => covers(b, 2, y))).map((y) => ({ id: `r${y}`, type: 'path', x: 2, y, lv: 1, t0: 0 }));
  return { buildings: buildings.some((b) => b.type === 'house' && b.x === 1 && b.y === 4) ? [...buildings, ...add] : buildings, plots: open };
}

/** v6 → v7: лавка и доска заказов на свободном месте у дороги; тесно — ждут на складе. */
export function withTrade(d: Raw): Raw {
  if (!isList(d.buildings) || !Array.isArray(d.plots)) return d;
  const buildings = [...d.buildings];
  const inventory = Array.isArray(d.inventory) ? [...d.inventory] : [];
  const free = (x: number, y: number) => (d.plots as boolean[])[oldPlot(x, y)] === true && !buildings.some((b) => covers(b, x, y));
  for (const [type, id, at] of [['stall', 'trade1', 0], ['orders', 'trade2', 5]] as const) {
    if (buildings.some((b) => b.type === type)) continue;
    const n = side(type);
    const best = spots(OLD_COLS, OLD_ROAD, n, free).sort((a, b) => Math.hypot(a.x - at, a.y + n - OLD_ROAD) - Math.hypot(b.x - at, b.y + n - OLD_ROAD))[0];
    if (best) buildings.push({ id, type, ...best, lv: 1, t0: 0 });
    else inventory.push({ type, lv: 1 });
  }
  return { ...d, buildings, inventory };
}

/** Все места, куда встанет предмет со стороной n. */
function spots(cols: number, rows: number, n: number, free: (x: number, y: number) => boolean): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let y = 0; y <= rows - n; y++) for (let x = 0; x <= cols - n; x++) if (Array.from({ length: n * n }, (_, i) => free(x + (i % n), y + Math.floor(i / n))).every(Boolean)) out.push({ x, y });
  return out;
}

/** Участок старой карты на новой: Хутор и начало Деревни — на том же месте относительно дома; дальше места нет. */
function samePlace(p: number): number | null {
  const [k, row, col] = [Math.floor(p / 12), Math.floor((p % 12) / 3), (p % 12) % 3];
  return k === 0 ? row * 6 + col + 2 : k === 1 && row < 2 ? (4 + row) * 6 + col + 2 : null;
}

/**
 * v7 → v8: три района → одна ферма. Участки и всё на них остаются на местах относительно дома; участки, которым места
 * на новой карте нет, переезжают целиком на ближайшую свободную землю. Постройка, которая стояла на границе таких
 * участков, встаёт рядом, а если тесно — ждёт на складе. Открытых участков столько же, сколько было.
 */
export function toOneFarm(d: Raw): Raw {
  if (!isList(d.buildings) || !Array.isArray(d.plots)) return d;
  const old = d.plots as unknown[];
  const plots: boolean[] = Array(MID_PLOTS).fill(false);
  const to = new Map<number, number>();
  const opened = old.flatMap((o, p) => (o === true ? [p] : []));
  for (const p of opened) {
    const q = samePlace(p);
    if (q !== null) (plots[q] = true), to.set(p, q);
  }
  for (const p of opened.filter((o) => !to.has(o))) {
    const free = plots.flatMap((o, q) => (o ? [] : [q]));
    const near = free.filter((q) => midEdge(plots, q));
    const q = (near.length ? near : free).sort((a, b) => MID_LEVELS[a] - MID_LEVELS[b])[0];
    plots[q] = true;
    to.set(p, q);
  }
  const buildings: Item[] = [];
  const lost: Item[] = [];
  for (const b of d.buildings) {
    const n = side(b.type);
    const cells = [oldPlot(b.x, b.y), oldPlot(b.x + n - 1, b.y), oldPlot(b.x, b.y + n - 1), oldPlot(b.x + n - 1, b.y + n - 1)];
    const p = cells[0];
    if (cells.every((c) => c < 0 || samePlace(c) !== null)) buildings.push({ ...b, x: b.x + SHIFT });
    else if (cells.every((c) => c === p) && to.has(p)) {
      const c = midCell(to.get(p)!);
      buildings.push({ ...b, x: c.x + (b.x % 3), y: c.y + (((b.y % 14) % 3) as number) });
    } else lost.push(b);
  }
  const inventory = Array.isArray(d.inventory) ? [...d.inventory] : [];
  // Дом и амбар — первыми: им место нужнее.
  for (const b of lost.sort((a, c) => Number(isItem(c.type) && !!def(c.type).fixed) - Number(isItem(a.type) && !!def(a.type).fixed) || side(c.type) - side(a.type))) {
    const free = (x: number, y: number) => plots[midPlot(x, y)] === true && !buildings.some((o) => covers(o, x, y));
    const at = spots(18, 26, side(b.type), free).sort((a, c) => Math.hypot(a.x - b.x - SHIFT, a.y - b.y) - Math.hypot(c.x - b.x - SHIFT, c.y - b.y))[0];
    if (at) buildings.push({ ...b, ...at });
    else inventory.push({ type: b.type, lv: b.lv });
  }
  return { ...d, buildings, plots, inventory };
}

/**
 * v12 → v13: все постройки — 2×2. Бывшие 3×3 остаются у переднего края своего места (там стоит и картинка); левее или
 * правее — туда, где рядом больше дорожек, чтобы подъезд не пропал.
 */
export function toTwoByTwo(d: Raw): Raw {
  if (!isList(d.buildings)) return d;
  const paths = new Set(d.buildings.filter((b) => b.type === 'path' || b.type === 'stonepath').map((b) => `${b.x},${b.y}`));
  const touch = (x: number, y: number) => [0, 1].flatMap((i) => [[x + i, y - 1], [x + i, y + 2], [x - 1, y + i], [x + 2, y + i]]).filter(([i, j]) => paths.has(`${i},${j}`)).length;
  const buildings = d.buildings.map((b) => {
    if (!WIDE.includes(b.type)) return b;
    const front = [{ x: b.x, y: b.y + 1 }, { x: b.x + 1, y: b.y + 1 }].sort((p, q) => touch(q.x, q.y) - touch(p.x, p.y))[0];
    const back = [{ x: b.x, y: b.y }, { x: b.x + 1, y: b.y }].find((p) => touch(p.x, p.y));
    // Дорога и мост клетками дорожек не считаются: сзади подъезд ищем, только если спереди и сбоку дорожек нет, а сзади есть.
    return { ...b, ...(!touch(front.x, front.y) && back ? back : front) };
  });
  return { ...d, buildings };
}
