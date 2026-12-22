// Стартовая ферма (план, шаг 5.1; расстановка — из прототипа, `fresh`): дом, амбар, 2 яблони, клумба, четыре грядки,
// дорожка от крыльца, кусты, камень и табличка. Кладётся в новое сохранение и в сохранения первой версии.

import type { ItemType, Seed } from '../data/buildings';

export interface StartItem {
  type: ItemType;
  x: number;
  y: number;
  crop?: Seed;
}

export const START_FARM: readonly StartItem[] = [
  { type: 'house', x: 1, y: 4 },
  { type: 'barn', x: 3, y: 4 },
  { type: 'tree', x: 0, y: 3 },
  { type: 'tree', x: 5, y: 3 },
  { type: 'flowers', x: 5, y: 7 },
  { type: 'bed', x: 0, y: 6, crop: 'carrot' },
  { type: 'bed', x: 1, y: 6, crop: 'cabbage' },
  { type: 'bed', x: 0, y: 7, crop: 'cabbage' },
  { type: 'bed', x: 1, y: 7, crop: 'carrot' },
  { type: 'bush', x: 5, y: 5 },
  { type: 'bush', x: 0, y: 8 },
  { type: 'rock', x: 4, y: 8 },
  { type: 'sign', x: 5, y: 8 },
  { type: 'path', x: 2, y: 6 },
  { type: 'path', x: 2, y: 7 },
  { type: 'path', x: 2, y: 8 },
];

/** Запас нового игрока (план 7.2: урожая хватает на курятник; буксир и навес — попробовать). */
export const START_HARVEST = 120;
export const START_COINS = 100;
export const START_BOOSTERS = { tow: 1, shed: 1, turn: 0 } as const;

/** Постройки сохранения; t0 = 0 — грядки сразу созрели: первый сбор ждёт игрока. */
export const startBuildings = () => START_FARM.map((b, i) => ({ id: `s${i + 1}`, type: b.type, x: b.x, y: b.y, lv: 1, t0: 0, ...(b.crop ? { crop: b.crop } : {}) }));
