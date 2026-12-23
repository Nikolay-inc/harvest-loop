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
  egg: 7,
  milk: 12,
  wool: 15,
  truffle: 26,
  honey: 45,
  flour: 10,
  bread: 28,
  pie: 52,
  cake: 48,
  milk_bottle: 38,
  butter: 56,
  sweater: 85,
  cheese: 95,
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
