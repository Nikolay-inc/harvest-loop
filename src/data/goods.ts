// Товары фермы (задание 2, «Цепочки производства»): культуры и продукты, цены лавки, загоны с животными и рецепты.
// Чистые данные; правила — src/farm/chain.ts и src/farm/orders.ts. Числа проверяет `npm run sim-economy`.
// Название товара — ключ i18n `crop_<культура>` или `good_<товар>`, рисунок — src/ui/goodArt.ts.

import { SEEDS, type ItemType, type Seed } from './buildings';

const MIN = 60;
const HOUR = 3600;

/** Цена лавки за единицу, монет; сырьё дешевле переработки. Порядок — как в амбаре. */
export const PRICE = {
  carrot: 3,
  cabbage: 3,
  wheat: 3,
  tomato: 4,
  eggplant: 5,
  blueberry: 6,
  corn: 6,
  sunflower: 8,
  potato: 9,
  strawberry: 9,
  pumpkin: 13,
  grape: 15,
  pepper: 13,
  rose: 19,
  lavender: 24,
  egg: 7,
  milk: 12,
  wool: 15,
  truffle: 26,
  honey: 45,
  feather: 14,
  goat_milk: 24,
  fluff: 26,
  fish: 24,
  flour: 10,
  bread: 28,
  pie: 52,
  cake: 48,
  milk_bottle: 38,
  butter: 56,
  sweater: 85,
  cheese: 95,
  popcorn: 32,
  oil: 42,
  chips: 104,
  jam: 46,
  carrot_juice: 24,
  grape_juice: 72,
  icecream: 66,
  pillow: 88,
  hat: 116,
  pumpkin_soup: 78,
  fish_dish: 118,
  pizza: 155,
  bouquet: 112,
  perfume: 170,
};
export type Good = keyof typeof PRICE;
export const GOODS = Object.keys(PRICE) as Good[];
export const isGood = (g: unknown): g is Good => typeof g === 'string' && Object.prototype.hasOwnProperty.call(PRICE, g);
export const isCrop = (g: Good): g is Seed => Object.prototype.hasOwnProperty.call(SEEDS, g);

/** Загон: каждое животное съедает одну единицу корма (любого из feed) и даёт одну единицу товара. */
export interface Pen {
  animals: number;
  feed: readonly Good[];
  out: Good;
  time: number;
}
export const PENS: Partial<Record<ItemType, Pen>> = {
  coop: { animals: 3, feed: ['wheat'], out: 'egg', time: 20 * MIN },
  cowshed: { animals: 2, feed: ['cabbage'], out: 'milk', time: HOUR },
  sheepfold: { animals: 2, feed: ['carrot'], out: 'wool', time: 1.5 * HOUR },
  pigsty: { animals: 2, feed: ['tomato', 'eggplant'], out: 'truffle', time: 2 * HOUR },
  duckpond: { animals: 3, feed: ['corn'], out: 'feather', time: HOUR },
  goatshed: { animals: 2, feed: ['potato', 'cabbage'], out: 'goat_milk', time: 2 * HOUR },
  rabbitry: { animals: 3, feed: ['carrot', 'cabbage'], out: 'fluff', time: 2.5 * HOUR },
  fishpond: { animals: 3, feed: ['wheat', 'corn'], out: 'fish', time: 2 * HOUR },
  // Пчёлам корм не нужен — мёд собирается сам, рядом с клумбами быстрее.
  apiary: { animals: 1, feed: [], out: 'honey', time: 3 * HOUR },
};

/** Рецепт: что берёт из амбара, где делается и сколько. Ключ — сам товар. */
export interface Recipe {
  at: ItemType;
  need: readonly (readonly [Good, number])[];
  time: number;
}
export const RECIPES: Partial<Record<Good, Recipe>> = {
  flour: { at: 'mill', need: [['wheat', 2]], time: 15 * MIN },
  bread: { at: 'bakery', need: [['flour', 1], ['egg', 1]], time: 30 * MIN },
  pie: { at: 'bakery', need: [['flour', 1], ['blueberry', 2], ['egg', 1]], time: HOUR },
  cake: { at: 'bakery', need: [['flour', 1], ['carrot', 2], ['egg', 1]], time: HOUR },
  milk_bottle: { at: 'dairy', need: [['milk', 2]], time: 30 * MIN },
  butter: { at: 'dairy', need: [['milk', 3]], time: 45 * MIN },
  sweater: { at: 'weaving', need: [['wool', 3]], time: 2 * HOUR },
  cheese: { at: 'cheese', need: [['milk', 4]], time: 1.5 * HOUR },
  popcorn: { at: 'snackbar', need: [['corn', 3]], time: 20 * MIN },
  chips: { at: 'snackbar', need: [['potato', 3], ['oil', 1]], time: HOUR },
  oil: { at: 'oilmill', need: [['sunflower', 3]], time: 45 * MIN },
  jam: { at: 'jamhouse', need: [['strawberry', 3]], time: 45 * MIN },
  carrot_juice: { at: 'juicebar', need: [['carrot', 4]], time: 20 * MIN },
  grape_juice: { at: 'juicebar', need: [['grape', 3]], time: HOUR },
  icecream: { at: 'icecream', need: [['milk', 2], ['strawberry', 2]], time: HOUR },
  pillow: { at: 'tailor', need: [['feather', 3], ['wool', 1]], time: 1.5 * HOUR },
  hat: { at: 'tailor', need: [['fluff', 3]], time: 2 * HOUR },
  pumpkin_soup: { at: 'restaurant', need: [['pumpkin', 2], ['goat_milk', 1]], time: HOUR },
  fish_dish: { at: 'restaurant', need: [['fish', 2], ['potato', 2], ['pepper', 1]], time: 1.5 * HOUR },
  pizza: { at: 'restaurant', need: [['flour', 1], ['tomato', 2], ['cheese', 1]], time: 1.25 * HOUR },
  bouquet: { at: 'florist', need: [['rose', 3], ['sunflower', 2]], time: HOUR },
  perfume: { at: 'florist', need: [['lavender', 3], ['oil', 1]], time: 3 * HOUR },
};
export const recipesOf = (t: string) => GOODS.filter((g) => RECIPES[g]?.at === t);

/** Грядка даёт столько единиц культуры. */
export const BED_YIELD = { n: 2 };
/**
 * Амбар: мест на 1-м уровне и за улучшение. До 3-го уровня — за урожай, как все постройки; дальше — за монеты и без
 * потолка: more мест за раз, цена coins, каждое следующее дороже на step. max — только защита сохранения от мусора.
 */
export const BARN = { base: 150, perLevel: 40, more: 50, coins: 500, step: 250, max: 999 };
/** Подъезд и клумбы у пасеки ускоряют: доля времени. */
export const ROAD_TIME = 0.9;
export const FLOWERS = { count: 2, near: 2, time: 0.75, types: ['flowers', 'pots', 'planter'] as readonly string[] };

/** Доска заказов: с какого уровня, мест до 30-го, до 60-го уровня и дальше, награда к цене лавки, когда приходит новый заказ (мс). */
export const ORDERS = {
  from: 6,
  slots: [3, 4, 5] as readonly number[],
  bonus: [1.3, 1.6] as readonly [number, number],
  next: [15 * MIN * 1000, 25 * MIN * 1000] as readonly [number, number],
  dropped: 30 * MIN * 1000,
  cozy: 1,
};

/** Победа на уровне: единица культуры за каждый полный прицеп, не больше стольких; за повтор — меньше. */
export const LEVEL_GOODS = { max: 5, replay: 2 };

/** Запас нового игрока: два раза покормить кур. */
export const START_GOODS: Partial<Record<Good, number>> = { wheat: 6 };
