// Стартовая ферма (план, шаг 5.1; расстановка — из прототипа, `fresh`): дом, амбар, 2 яблони, клумба, четыре грядки,
// дорожка от крыльца к главной дороге (она под последним рядом), кусты, камень и табличка. Кладётся в новое сохранение.

import type { ItemType, Seed } from '../data/buildings';

export interface StartItem {
  type: ItemType;
  x: number;
  y: number;
  crop?: Seed;
}

export const START_FARM: readonly StartItem[] = [
  { type: 'house', x: 22, y: 6 },
  { type: 'barn', x: 24, y: 6 },
  { type: 'tree', x: 21, y: 6 },
  { type: 'tree', x: 26, y: 6 },
  { type: 'flowers', x: 26, y: 7 },
  { type: 'bed', x: 21, y: 8, crop: 'carrot' },
  { type: 'bed', x: 22, y: 8, crop: 'wheat' },
  { type: 'bed', x: 21, y: 9, crop: 'wheat' },
  { type: 'bed', x: 22, y: 9, crop: 'cabbage' },
  { type: 'bush', x: 21, y: 7 },
  { type: 'rock', x: 26, y: 8 },
  { type: 'stall', x: 21, y: 10 },
  { type: 'orders', x: 26, y: 11 },
  { type: 'sign', x: 24, y: 11 },
  { type: 'path', x: 23, y: 8 },
  { type: 'path', x: 23, y: 9 },
  { type: 'path', x: 23, y: 10 },
  { type: 'path', x: 23, y: 11 },
];

/** Запас нового игрока (план 7.2: урожая хватает на курятник; буксир и навес — попробовать). */
export const START_HARVEST = 120;
export const START_COINS = 100;
export const START_BOOSTERS = { tow: 1, shed: 1, turn: 0 } as const;

/** Постройки сохранения; t0 = 0 — грядки сразу созрели: первый сбор ждёт игрока. */
export const startBuildings = () => START_FARM.map((b, i) => ({ id: `s${i + 1}`, type: b.type, x: b.x, y: b.y, lv: 1, t0: 0, ...(b.crop ? { crop: b.crop } : {}) }));
