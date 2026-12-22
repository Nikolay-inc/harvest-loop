// Каталог фермы (план, «Каталог построек» и «Правила»; этап 5): постройки за урожай, декор, дорожки и грядки за монеты.
// Производство даёт товары, а не монеты (задание 2): загоны и рецепты — src/data/goods.ts. Цены построек сверяет
// модель (docs/economy.md): к 90-му уровню урожая должно хватить на все. Название предмета — ключ i18n `item_<type>`. Картинка — src/ui/itemArt.ts. Цифры проверяет npm run sim-economy.

import type { BoosterKind } from './boosters';

/** home — дом и амбар, pen — животные, craft — рецепты, work — бустер по времени, trade — лавка и доска заказов, civic — уют или событие. */
export type ItemKind = 'home' | 'pen' | 'craft' | 'trade' | 'work' | 'civic' | 'deco' | 'path' | 'fence' | 'bed';

export interface ItemDef {
  kind: ItemKind;
  /** Сторона в клетках. */
  size: 1 | 2 | 3;
  /** Этап игры: 1 — Хутор, 2 — Деревня, 3 — Городок. */
  era: 1 | 2 | 3;
  /** Цена: у построек в урожае, у остального — в монетах. У дома и амбара — основа цены улучшения. */
  price: number;
  /** С какого уровня игрока продаётся. */
  level: number;
  /** С какого уровня фермера продаётся (крупный декор). */
  farmer?: number;
  /** Уют за уровень предмета. */
  cozy?: number;
  booster?: BoosterKind;
  /** Длина цикла, с. */
  period?: number;
  /** Сколько таких можно иметь (со складом); нет — сколько угодно. */
  max?: number;
  /** Только награда события «Рынок», не продаётся. */
  event?: boolean;
  /** Нельзя убрать на склад и купить (дом, амбар, лавка, доска заказов). */
  fixed?: boolean;
}

const MIN = 60;
const HOUR = 3600;
const deco = (era: 1 | 2 | 3, price: number, cozy: number, level: number, size: 1 | 2 = 1, farmer?: number): ItemDef => ({ kind: 'deco', size, era, price, cozy, level, ...(farmer ? { farmer } : {}) });

export const ITEMS = {
  house: { kind: 'home', size: 2, era: 1, price: 150, level: 1, cozy: 5, max: 1, fixed: true },
  barn: { kind: 'home', size: 2, era: 1, price: 180, level: 1, max: 1, fixed: true },
  stall: { kind: 'trade', size: 2, era: 1, price: 0, level: 1, max: 1, fixed: true },
  orders: { kind: 'trade', size: 1, era: 1, price: 0, level: 6, max: 1, fixed: true },
  // Хутор
  coop: { kind: 'pen', size: 2, era: 1, price: 120, level: 1, max: 2 },
  cottage: { kind: 'civic', size: 2, era: 1, price: 100, level: 4, cozy: 8, max: 3 },
  cowshed: { kind: 'pen', size: 2, era: 1, price: 140, level: 6, max: 2 },
  mill: { kind: 'craft', size: 2, era: 1, price: 160, level: 8, max: 2 },
  sheepfold: { kind: 'pen', size: 2, era: 1, price: 170, level: 15, max: 2 },
  garage: { kind: 'work', size: 2, era: 1, price: 210, level: 12, booster: 'tow', period: 3 * HOUR, max: 1 },
  // Деревня
  smithy: { kind: 'work', size: 2, era: 2, price: 240, level: 31, booster: 'shed', period: 4 * HOUR, max: 1 },
  pigsty: { kind: 'pen', size: 2, era: 2, price: 210, level: 33, max: 2 },
  bakery: { kind: 'craft', size: 2, era: 2, price: 260, level: 35, max: 2 },
  dairy: { kind: 'craft', size: 3, era: 2, price: 300, level: 40, max: 2 },
  weaving: { kind: 'craft', size: 2, era: 2, price: 260, level: 46, max: 2 },
  market: { kind: 'civic', size: 3, era: 2, price: 360, level: 50, cozy: 20, max: 1 },
  // Городок
  workshop: { kind: 'work', size: 2, era: 3, price: 380, level: 71, booster: 'turn', period: 4 * HOUR, max: 1 },
  cheese: { kind: 'craft', size: 3, era: 3, price: 380, level: 63, max: 2 },
  apiary: { kind: 'pen', size: 2, era: 3, price: 300, level: 67, max: 2 },
  townhall: { kind: 'civic', size: 3, era: 3, price: 560, level: 78, cozy: 40, max: 1 },
  // Грядки, дорожки, заборы
  bed: { kind: 'bed', size: 1, era: 1, price: 10, level: 1 },
  path: { kind: 'path', size: 1, era: 1, price: 5, level: 1 },
  fence: { kind: 'fence', size: 1, era: 1, price: 6, level: 2 },
  stonepath: { kind: 'path', size: 1, era: 2, price: 15, level: 31 },
  // Декор Хутора
  flowers: deco(1, 15, 1, 1),
  bush: deco(1, 15, 1, 1),
  rock: deco(1, 15, 1, 1),
  tree: deco(1, 20, 2, 1),
  sign: deco(1, 20, 1, 2),
  lamp: deco(1, 25, 2, 3),
  scarecrow: deco(1, 30, 3, 4),
  hay: deco(1, 35, 3, 5),
  bench: deco(1, 40, 3, 6),
  mailbox: deco(1, 45, 4, 8),
  woodpile: deco(1, 50, 4, 10),
  well: deco(1, 60, 5, 12),
  beehive: deco(1, 80, 6, 15),
  cart: deco(1, 100, 7, 18),
  swing: deco(1, 120, 8, 15, 1, 9),
  pond: deco(1, 140, 10, 15, 2, 11),
  fountain: deco(1, 260, 16, 15, 2, 13),
  // Декор Деревни
  pots: deco(2, 60, 4, 31),
  birch: deco(2, 70, 5, 31),
  pumpkins: deco(2, 80, 5, 32),
  picnic: deco(2, 90, 6, 34),
  birdhouse: deco(2, 100, 6, 36),
  vane: deco(2, 120, 7, 38),
  cafe: deco(2, 130, 8, 40),
  rooster: deco(2, 150, 9, 43),
  lanterns: deco(2, 170, 10, 46),
  arch: deco(2, 190, 11, 49),
  gazebo: deco(2, 260, 14, 31, 2, 17),
  stage: deco(2, 300, 16, 31, 2, 19),
  // Декор Городка
  planter: deco(3, 90, 5, 61),
  topiary: deco(3, 100, 6, 61),
  citybench: deco(3, 110, 6, 62),
  citylamp: deco(3, 130, 7, 64),
  parasol: deco(3, 140, 8, 66),
  column: deco(3, 160, 9, 68),
  rosearch: deco(3, 180, 10, 71),
  bust: deco(3, 200, 11, 74),
  clock: deco(3, 220, 12, 77),
  kiosk: deco(3, 240, 13, 61, 1, 23),
  balloon: deco(3, 280, 15, 61, 1, 24),
  bigfountain: deco(3, 300, 16, 61, 2, 26),
  // Награды события «Рынок»
  fairtent: { ...deco(2, 300, 15, 31), event: true },
  garland: { ...deco(2, 300, 15, 31), event: true },
  giantpumpkin: { ...deco(2, 300, 15, 31), event: true },
} satisfies Record<string, ItemDef>;

export type ItemType = keyof typeof ITEMS;
export const ITEM_TYPES = Object.keys(ITEMS) as ItemType[];
export const isItem = (t: string): t is ItemType => Object.prototype.hasOwnProperty.call(ITEMS, t);
export const def = (t: ItemType): ItemDef => ITEMS[t];

/** Вкладки магазина: постройки за урожай; декор, дорожки и грядки за монеты. */
export const SHOP_BUILD = ITEM_TYPES.filter((t) => !def(t).fixed && ['pen', 'craft', 'work', 'civic'].includes(def(t).kind));
export const SHOP_DECO = ['bed', 'path', 'fence', 'stonepath', ...ITEM_TYPES.filter((t) => def(t).kind === 'deco' && !def(t).event)] as ItemType[];

export const MAX_LEVEL = 3;
/** Улучшать можно всё, кроме декора, дорожек и грядок. */
export const canUpgrade = (t: ItemType) => ['home', 'pen', 'craft', 'work', 'civic'].includes(def(t).kind);
/** Постройки платят урожаем, остальное — монетами. */
export const currency = (t: ItemType): 'harvest' | 'coins' => (canUpgrade(t) ? 'harvest' : 'coins');

/** Культуры грядок фермы: время роста (с), опыт, с какого уровня. Пшеница — корм кур, поэтому с самого начала. */
export const SEEDS = {
  carrot: { time: 15 * MIN, xp: 1, level: 1 },
  cabbage: { time: 20 * MIN, xp: 1, level: 1 },
  wheat: { time: 20 * MIN, xp: 1, level: 1 },
  tomato: { time: 40 * MIN, xp: 2, level: 6 },
  eggplant: { time: 50 * MIN, xp: 2, level: 10 },
  blueberry: { time: 60 * MIN, xp: 2, level: 15 },
};
export type Seed = keyof typeof SEEDS;
export const isSeed = (s: unknown): s is Seed => typeof s === 'string' && Object.prototype.hasOwnProperty.call(SEEDS, s);

/** Пороги уюта: 8 на этап — уют и награда в монетах. Последний участок района ждёт пятого порога своего этапа. */
export const COZY_STEPS: readonly (readonly [number, number])[] = [
  [18, 40], [26, 60], [38, 80], [50, 100], [70, 130], [90, 160], [115, 200], [140, 260],
  [170, 220], [200, 240], [235, 260], [270, 280], [310, 300], [350, 320], [390, 350], [430, 400],
  [480, 420], [530, 440], [580, 460], [630, 480], [680, 500], [730, 550], [780, 600], [840, 800],
];
export const COZY_PER_ERA = 8;
export const lastPlotCozy = (district: number) => COZY_STEPS[district * COZY_PER_ERA + 4][0];
