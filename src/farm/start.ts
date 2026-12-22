// Стартовая ферма (план, шаг 5.1; расстановка — из прототипа, `fresh`): дом, амбар, 2 яблони, клумба, четыре грядки,
// дорожка от крыльца к главной дороге (она под последним рядом), кусты, камень и табличка. Кладётся в новое сохранение и в сохранения первой версии.

import { def, isItem, type ItemType, type Seed } from '../data/buildings';
import { isOpen, MAP_COLS, roadRow } from './map';

export interface StartItem {
  type: ItemType;
  x: number;
  y: number;
  crop?: Seed;
}

export const START_FARM: readonly StartItem[] = [
  { type: 'house', x: 1, y: 6 },
  { type: 'barn', x: 3, y: 6 },
  { type: 'tree', x: 0, y: 6 },
  { type: 'tree', x: 5, y: 6 },
  { type: 'flowers', x: 5, y: 7 },
  { type: 'bed', x: 0, y: 8, crop: 'carrot' },
  { type: 'bed', x: 1, y: 8, crop: 'wheat' },
  { type: 'bed', x: 0, y: 9, crop: 'wheat' },
  { type: 'bed', x: 1, y: 9, crop: 'cabbage' },
  { type: 'bush', x: 0, y: 7 },
  { type: 'rock', x: 5, y: 8 },
  { type: 'stall', x: 0, y: 10 },
  { type: 'orders', x: 5, y: 11 },
  { type: 'sign', x: 3, y: 11 },
  { type: 'path', x: 2, y: 8 },
  { type: 'path', x: 2, y: 9 },
  { type: 'path', x: 2, y: 10 },
  { type: 'path', x: 2, y: 11 },
];

/** Запас нового игрока (план 7.2: урожая хватает на курятник; буксир и навес — попробовать). */
export const START_HARVEST = 120;
export const START_COINS = 100;
export const START_BOOSTERS = { tow: 1, shed: 1, turn: 0 } as const;

/** Постройки сохранения; t0 = 0 — грядки сразу созрели: первый сбор ждёт игрока. */
export const startBuildings = () => START_FARM.map((b, i) => ({ id: `s${i + 1}`, type: b.type, x: b.x, y: b.y, lv: 1, t0: 0, ...(b.crop ? { crop: b.crop } : {}) }));

/**
 * Старая ферма → ферма у дороги: участки 9 и 10 открываются в подарок, если были закрыты, и дорожка от крыльца
 * продолжается до главной дороги (по свободным клеткам).
 */
export function toRoad(buildings: unknown, plots: unknown): { buildings: unknown; plots: unknown } {
  if (!Array.isArray(buildings) || !Array.isArray(plots)) return { buildings, plots };
  const list = buildings as { id: string; type: string; x: number; y: number; lv: number; t0: number }[];
  const open = plots.map((p, i) => p === true || ((i === 9 || i === 10) && plots[6] === true));
  const busy = (x: number, y: number) => list.some((b) => ((n) => x >= b.x && x < b.x + n && y >= b.y && y < b.y + n)(isItem(b.type) ? def(b.type).size : 1));
  const add = [8, 9, 10, 11].filter((y) => open[Math.floor(y / 3) * 3] && !busy(2, y)).map((y) => ({ id: `r${y}`, type: 'path', x: 2, y, lv: 1, t0: 0 }));
  return { buildings: list.some((b) => b.type === 'house' && b.x === 1 && b.y === 4) ? [...list, ...add] : list, plots: open };
}

/** Старая ферма → лавка и доска заказов на свободном месте у дороги; тесно — ждут на складе. */
export function withTrade(d: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(d.buildings) || !Array.isArray(d.plots)) return d;
  const buildings = [...(d.buildings as { id: string; type: string; x: number; y: number; lv: number; t0: number }[])];
  const inventory = Array.isArray(d.inventory) ? [...d.inventory] : [];
  const free = (x: number, y: number) => isOpen(d.plots as boolean[], x, y) && !buildings.some((b) => ((n) => x >= b.x && x < b.x + n && y >= b.y && y < b.y + n)(isItem(b.type) ? def(b.type).size : 1));
  for (const [type, id, at] of [['stall', 'trade1', 0], ['orders', 'trade2', 5]] as const) {
    if (buildings.some((b) => b.type === type)) continue;
    const n = def(type).size;
    const spots: [number, number][] = [];
    for (let y = 0; y <= roadRow(0) - n; y++) for (let x = 0; x <= MAP_COLS - n; x++) if (Array.from({ length: n * n }, (_, i) => free(x + (i % n), y + Math.floor(i / n))).every(Boolean)) spots.push([x, y]);
    const dist = ([x, y]: [number, number]) => Math.hypot(x - at, y + n - roadRow(0));
    const best = spots.sort((a, b) => dist(a) - dist(b))[0];
    if (best) buildings.push({ id, type, x: best[0], y: best[1], lv: 1, t0: 0 });
    else inventory.push({ type, lv: 1 });
  }
  return { ...d, buildings, inventory };
}
