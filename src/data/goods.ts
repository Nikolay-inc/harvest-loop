// Товары фермы (задание 2, «Цепочки производства»): культуры и продукты, цены лавки, загоны с животными и рецепты.
// Чистые данные; правила — src/farm/chain.ts и src/farm/orders.ts. Числа проверяет `npm run sim-economy`.
// Название товара — ключ i18n `crop_<культура>` или `good_<товар>`, рисунок — src/ui/goodArt.ts.

import { ITEMS, SEEDS, type ItemType, type Seed } from './buildings';

const MIN = 60;
const HOUR = 3600;

/** Цена лавки за единицу, монет; сырьё дешевле переработки, культуры — по часам роста. Порядок — как в амбаре. */
export const PRICE = {
  grass: 3,
  carrot: 3,
  cabbage: 4,
  wheat: 3,
  tomato: 5,
  oats: 5,
  eggplant: 7,
  blueberry: 9,
  corn: 7,
  sunflower: 11,
  potato: 13,
  strawberry: 11,
  pumpkin: 19,
  grape: 23,
  pepper: 15,
  rose: 19,
  lavender: 23,
  cucumber: 15,
  tea: 19,
  cotton: 23,
  cocoa: 28,
  watermelon: 23,
  coffee: 28,
  pineapple: 28,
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
  pie: 58,
  cake: 48,
  milk_bottle: 38,
  butter: 56,
  sweater: 85,
  cheese: 95,
  popcorn: 35,
  veg_stew: 39,
  oil: 51,
  chips: 125,
  jam: 52,
  carrot_juice: 24,
  grape_juice: 96,
  icecream: 70,
  pillow: 88,
  hat: 116,
  pumpkin_soup: 90,
  fish_dish: 128,
  pizza: 155,
  bouquet: 118,
  perfume: 176,
  apple: 26,
  alpaca_wool: 40,
  big_egg: 52,
  apple_pie: 106,
  pickles: 77,
  tea_cup: 84,
  honey_tea: 122,
  scarf: 142,
  tshirt: 107,
  candle: 142,
  soap: 98,
  chocolate: 112,
  omelette: 196,
  smoothie: 104,
  teddy: 152,
  coffee_cup: 146,
  sorbet: 130,
};
export type Good = keyof typeof PRICE;
export const GOODS = Object.keys(PRICE) as Good[];
export const isGood = (g: unknown): g is Good => typeof g === 'string' && Object.prototype.hasOwnProperty.call(PRICE, g);
export const isCrop = (g: Good): g is Seed => Object.prototype.hasOwnProperty.call(SEEDS, g);

/**
 * Загон: каждое животное съедает одну единицу корма (любого из feed) и даёт одну единицу товара. Хотя бы один корм
 * открывается не позже самого загона (тест tests/content.test.ts). Корма нет в списке — загон работает сам.
 */
export interface Pen {
  animals: number;
  feed: readonly Good[];
  out: Good;
  time: number;
}
export const PENS: Partial<Record<ItemType, Pen>> = {
  coop: { animals: 3, feed: ['wheat', 'corn'], out: 'egg', time: 20 * MIN },
  cowshed: { animals: 2, feed: ['grass', 'corn'], out: 'milk', time: HOUR },
  sheepfold: { animals: 2, feed: ['grass', 'oats'], out: 'wool', time: 1.5 * HOUR },
  pigsty: { animals: 2, feed: ['corn', 'potato', 'pumpkin', 'apple'], out: 'truffle', time: 2 * HOUR },
  duckpond: { animals: 3, feed: ['corn', 'wheat'], out: 'feather', time: HOUR },
  goatshed: { animals: 2, feed: ['grass', 'cabbage'], out: 'goat_milk', time: 2 * HOUR },
  rabbitry: { animals: 3, feed: ['carrot', 'cabbage'], out: 'fluff', time: 2.5 * HOUR },
  fishpond: { animals: 3, feed: ['wheat', 'corn'], out: 'fish', time: 2 * HOUR },
  // Пчёлам — цветы; рядом с клумбами мёд готов быстрее.
  apiary: { animals: 1, feed: ['sunflower', 'lavender', 'rose'], out: 'honey', time: 3 * HOUR },
  // Сад — единственный без корма.
  orchard: { animals: 3, feed: [], out: 'apple', time: 3 * HOUR },
  alpacas: { animals: 2, feed: ['grass', 'oats'], out: 'alpaca_wool', time: 3 * HOUR },
  ostriches: { animals: 2, feed: ['corn', 'wheat'], out: 'big_egg', time: 4 * HOUR },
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
  veg_stew: { at: 'snackbar', need: [['eggplant', 2], ['tomato', 1]], time: 40 * MIN },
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
  apple_pie: { at: 'bakery', need: [['flour', 1], ['apple', 2], ['egg', 1]], time: 1.25 * HOUR },
  pickles: { at: 'jamhouse', need: [['cucumber', 3]], time: HOUR },
  tea_cup: { at: 'teahouse', need: [['tea', 3]], time: 45 * MIN },
  honey_tea: { at: 'teahouse', need: [['tea', 2], ['honey', 1]], time: 1.25 * HOUR },
  scarf: { at: 'weaving', need: [['alpaca_wool', 2], ['wool', 1]], time: 2 * HOUR },
  tshirt: { at: 'tailor', need: [['cotton', 3]], time: 1.5 * HOUR },
  candle: { at: 'candleshop', need: [['honey', 1], ['lavender', 2]], time: 2 * HOUR },
  soap: { at: 'candleshop', need: [['goat_milk', 1], ['rose', 2]], time: 1.25 * HOUR },
  chocolate: { at: 'chocolatery', need: [['cocoa', 2], ['milk', 1]], time: 1.5 * HOUR },
  omelette: { at: 'restaurant', need: [['big_egg', 1], ['tomato', 2], ['cheese', 1]], time: 1.25 * HOUR },
  smoothie: { at: 'juicebar', need: [['watermelon', 2], ['strawberry', 2]], time: 45 * MIN },
  teddy: { at: 'toyshop', need: [['fluff', 2], ['cotton', 2]], time: 2.5 * HOUR },
  coffee_cup: { at: 'teahouse', need: [['coffee', 3], ['milk', 1]], time: HOUR },
  sorbet: { at: 'icecream', need: [['pineapple', 2], ['grape', 1]], time: 1.25 * HOUR },
};
/** С какого уровня товар можно получить: грядка, загон или рецепт — вместе со всем сырьём. */
export function levelOf(g: Good): number {
  if (isCrop(g)) return SEEDS[g].level;
  const pen = (Object.keys(PENS) as ItemType[]).find((t) => PENS[t]!.out === g);
  if (pen) return Math.max(ITEMS[pen].level, PENS[pen]!.feed.length ? Math.min(...PENS[pen]!.feed.map(levelOf)) : 1);
  const r = RECIPES[g]!;
  return Math.max(ITEMS[r.at].level, ...r.need.map(([k]) => levelOf(k)));
}
export const recipesOf = (t: string) => GOODS.filter((g) => RECIPES[g]?.at === t);

/** Грядка даёт столько единиц культуры. */
export const BED_YIELD = { n: 2 };
/**
 * Амбар: мест на 1-м уровне и за улучшение, цены 2-го и 3-го уровня — early. Дальше — без потолка: more мест за раз,
 * цена coins, каждое следующее дороже на step. max — только защита сохранения от мусора.
 */
export const BARN = { base: 150, perLevel: 40, more: 50, early: [300, 400], coins: 500, step: 250, max: 999 };
/** Лавка: товар дня дороже обычного во столько раз. */
export const STALL = { mult: 1.5 };
/** Подъезд и клумбы у пасеки ускоряют: доля времени. */
export const ROAD_TIME = 0.9;
export const FLOWERS = { count: 2, near: 2, time: 0.75, types: ['flowers', 'pots', 'planter'] as readonly string[] };

/** Доска заказов: с какого уровня, мест до 30-го, до 60-го, до 150-го, до 220-го уровня и дальше (на широкой карте хозяйство больше — и заказов больше), награда к цене лавки, когда приходит новый заказ (мс). */
export const ORDERS = {
  from: 6,
  slots: [3, 4, 5, 7, 9] as readonly number[],
  bonus: [1.4, 1.7] as readonly [number, number],
  next: [15 * MIN * 1000, 25 * MIN * 1000] as readonly [number, number],
  dropped: 30 * MIN * 1000,
  /** Культур в заказе; долгих (растут от long секунд) — меньше: за один сбор их не набрать. */
  crops: [3, 6] as readonly [number, number],
  long: 4 * HOUR,
  longCrops: [2, 4] as readonly [number, number],
  cozy: 1,
  /** Большая ферма — большие заказы: с какого уровня игрока во сколько раз больше просят. */
  grow: [[1, 1], [90, 1.3], [150, 1.6], [220, 2]] as readonly (readonly [number, number])[],
};

/** Победа на уровне: единица культуры за каждый полный прицеп, не больше стольких; за повтор — меньше. */
export const LEVEL_GOODS = { max: 3, replay: 1 };

/** Запас нового игрока: два раза покормить кур. */
export const START_GOODS: Partial<Record<Good, number>> = { wheat: 6 };
