// Стартовая ферма (план, шаг 5.1; расстановка — из прототипа, `fresh`): дом, амбар, 2 яблони, клумба, четыре грядки,
// дорожка от крыльца к главной дороге (она под последним рядом), кусты, камень и табличка. Кладётся в новое сохранение и в сохранения первой версии.

import { def, isItem, type ItemType, type Seed } from '../data/buildings';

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
  { type: 'bed', x: 1, y: 8, crop: 'cabbage' },
  { type: 'bed', x: 0, y: 9, crop: 'cabbage' },
  { type: 'bed', x: 1, y: 9, crop: 'carrot' },
  { type: 'bush', x: 0, y: 7 },
  { type: 'bush', x: 5, y: 8 },
  { type: 'rock', x: 0, y: 10 },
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
