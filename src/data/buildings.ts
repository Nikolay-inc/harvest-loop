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
  /** Цена: у построек в урожае, у остального — в монетах. */
  price: number;
  /** У построек — основа цены улучшений в монетах и опыта фермера: от цены в урожае они не зависят. */
  coinBase?: number;
  /** С какого уровня игрока продаётся. */
  level: number;
  /** Сколько строится, с; улучшения — от него же (src/farm/build.ts). */
  build?: number;
  /** Уют за уровень предмета. */
  cozy?: number;
  booster?: BoosterKind;
  /** Длина цикла, с. */
  period?: number;
  /** Сколько таких можно иметь (со складом); нет — сколько угодно. */
  max?: number;
  /** Только награда события «Рынок», не продаётся. */
  event?: boolean;
  /** Цена в клевере: декор сезона. */
  gems?: number;
  /** Нельзя убрать на склад и купить (дом, амбар, лавка, доска заказов). */
  fixed?: boolean;
}

const MIN = 60;
const HOUR = 3600;
const deco = (price: number, cozy: number, level: number, size: 1 | 2 = 1): ItemDef => ({ kind: 'deco', size, price, cozy, level });

export const ITEMS = {
  house: { kind: 'home', size: 2, price: 150, coinBase: 150, level: 1, build: HOUR, cozy: 5, max: 1, fixed: true },
  barn: { kind: 'home', size: 2, price: 180, coinBase: 180, level: 1, build: 30 * MIN, max: 1, fixed: true },
  stall: { kind: 'trade', size: 2, price: 0, level: 1, max: 1, fixed: true },
  orders: { kind: 'trade', size: 1, price: 0, level: 6, max: 1, fixed: true },
  // Постройки — по уровню, с которого продаются: новая каждые 5–7 уровней
  coop: { kind: 'pen', size: 2, price: 300, coinBase: 120, level: 1, build: 5 * MIN, max: 2 },
  cottage: { kind: 'civic', size: 2, price: 250, coinBase: 100, level: 4, build: 15 * MIN, cozy: 8, max: 3 },
  cowshed: { kind: 'pen', size: 2, price: 350, coinBase: 140, level: 6, build: 30 * MIN, max: 2 },
  mill: { kind: 'craft', size: 2, price: 400, coinBase: 160, level: 9, build: HOUR, max: 2 },
  garage: { kind: 'work', size: 2, price: 450, coinBase: 180, level: 13, build: 2 * HOUR, booster: 'tow', period: 24 * HOUR, max: 1 },
  sheepfold: { kind: 'pen', size: 2, price: 380, coinBase: 150, level: 18, build: 3 * HOUR, max: 2 },
  smithy: { kind: 'work', size: 2, price: 480, coinBase: 190, level: 23, build: 4 * HOUR, booster: 'shed', period: 24 * HOUR, max: 1 },
  pigsty: { kind: 'pen', size: 2, price: 450, coinBase: 180, level: 28, build: 5 * HOUR, max: 2 },
  bakery: { kind: 'craft', size: 2, price: 530, coinBase: 210, level: 33, build: 6.5 * HOUR, max: 2 },
  dairy: { kind: 'craft', size: 2, price: 600, coinBase: 240, level: 38, build: 8 * HOUR, max: 2 },
  weaving: { kind: 'craft', size: 2, price: 580, coinBase: 230, level: 44, build: 9 * HOUR, max: 2 },
  market: { kind: 'civic', size: 2, price: 800, coinBase: 320, level: 50, build: 11 * HOUR, cozy: 20, max: 1 },
  apiary: { kind: 'pen', size: 2, price: 750, coinBase: 300, level: 57, build: 13 * HOUR, max: 2 },
  cheese: { kind: 'craft', size: 2, price: 950, coinBase: 380, level: 64, build: 15 * HOUR, max: 2 },
  workshop: { kind: 'work', size: 2, price: 950, coinBase: 380, level: 71, build: 17 * HOUR, booster: 'turn', period: 24 * HOUR, max: 1 },
  townhall: { kind: 'civic', size: 2, price: 1400, coinBase: 560, level: 78, build: 20 * HOUR, cozy: 40, max: 1 },
  // Обновление 23.12.2026: новинка — постройка или растение — каждые несколько уровней до самого конца
  snackbar: { kind: 'craft', size: 2, price: 500, coinBase: 200, level: 25, build: 4.5 * HOUR, max: 2 },
  duckpond: { kind: 'pen', size: 2, price: 480, coinBase: 190, level: 31, build: 6 * HOUR, max: 2 },
  oilmill: { kind: 'craft', size: 2, price: 530, coinBase: 210, level: 36, build: 7 * HOUR, max: 2 },
  goatshed: { kind: 'pen', size: 2, price: 550, coinBase: 220, level: 41, build: 8 * HOUR, max: 2 },
  jamhouse: { kind: 'craft', size: 2, price: 580, coinBase: 230, level: 47, build: 10 * HOUR, max: 2 },
  rabbitry: { kind: 'pen', size: 2, price: 630, coinBase: 250, level: 54, build: 12 * HOUR, max: 2 },
  juicebar: { kind: 'craft', size: 2, price: 650, coinBase: 260, level: 61, build: 14 * HOUR, max: 2 },
  icecream: { kind: 'craft', size: 2, price: 730, coinBase: 290, level: 68, build: 16 * HOUR, max: 2 },
  fishpond: { kind: 'pen', size: 2, price: 780, coinBase: 310, level: 75, build: 18 * HOUR, max: 2 },
  tailor: { kind: 'craft', size: 2, price: 850, coinBase: 340, level: 84, build: 21 * HOUR, max: 2 },
  restaurant: { kind: 'craft', size: 2, price: 1200, coinBase: 480, level: 92, build: 22 * HOUR, max: 2 },
  school: { kind: 'civic', size: 2, price: 1400, coinBase: 560, level: 102, build: 24 * HOUR, cozy: 40, max: 1 },
  florist: { kind: 'craft', size: 2, price: 1600, coinBase: 640, level: 112, build: 25 * HOUR, max: 2 },
  observatory: { kind: 'civic', size: 2, price: 1900, coinBase: 760, level: 124, build: 27 * HOUR, cozy: 50, max: 1 },
  ferris: { kind: 'civic', size: 2, price: 2400, coinBase: 960, level: 136, build: 29 * HOUR, cozy: 60, max: 1 },
  // Долгая дорога (уровни 151–300): по одной — места на карте уже немного
  orchard: { kind: 'pen', size: 2, price: 1750, coinBase: 700, level: 144, build: 30 * HOUR, max: 1 },
  teahouse: { kind: 'craft', size: 2, price: 1850, coinBase: 740, level: 166, build: 32 * HOUR, max: 1 },
  alpacas: { kind: 'pen', size: 2, price: 1950, coinBase: 780, level: 176, build: 34 * HOUR, max: 1 },
  candleshop: { kind: 'craft', size: 2, price: 2050, coinBase: 820, level: 196, build: 36 * HOUR, max: 1 },
  chocolatery: { kind: 'craft', size: 2, price: 2150, coinBase: 860, level: 208, build: 37 * HOUR, max: 1 },
  museum: { kind: 'civic', size: 2, price: 2750, coinBase: 1100, level: 218, build: 38 * HOUR, cozy: 70, max: 1 },
  ostriches: { kind: 'pen', size: 2, price: 2300, coinBase: 920, level: 228, build: 40 * HOUR, max: 1 },
  toyshop: { kind: 'craft', size: 2, price: 2450, coinBase: 980, level: 248, build: 42 * HOUR, max: 1 },
  theatre: { kind: 'civic', size: 2, price: 3250, coinBase: 1300, level: 268, build: 45 * HOUR, cozy: 80, max: 1 },
  balloons: { kind: 'civic', size: 2, price: 4000, coinBase: 1600, level: 290, build: 48 * HOUR, cozy: 100, max: 1 },
  // Грядки, дорожки, заборы
  bed: { kind: 'bed', size: 1, price: 10, level: 1 },
  path: { kind: 'path', size: 1, price: 5, level: 1 },
  fence: { kind: 'fence', size: 1, price: 6, level: 2 },
  stonepath: { kind: 'path', size: 1, price: 15, level: 31 },
  // Декор: цена, уют, уровень
  flowers: deco(15, 1, 1),
  bush: deco(15, 1, 1),
  rock: deco(15, 1, 1),
  tree: deco(20, 2, 1),
  sign: deco(20, 1, 2),
  lamp: deco(25, 2, 3),
  scarecrow: deco(30, 3, 4),
  hay: deco(35, 3, 5),
  bench: deco(40, 3, 6),
  mailbox: deco(45, 4, 8),
  woodpile: deco(50, 4, 10),
  well: deco(60, 5, 12),
  beehive: deco(80, 6, 15),
  cart: deco(100, 7, 18),
  swing: deco(120, 8, 20),
  pond: deco(140, 10, 22, 2),
  pots: deco(60, 4, 24),
  birch: deco(70, 5, 25),
  fountain: deco(260, 16, 26, 2),
  pumpkins: deco(80, 5, 28),
  picnic: deco(90, 6, 30),
  birdhouse: deco(100, 6, 32),
  vane: deco(120, 7, 34),
  cafe: deco(130, 8, 36),
  rooster: deco(150, 9, 39),
  lanterns: deco(170, 10, 42),
  arch: deco(190, 11, 45),
  gazebo: deco(260, 14, 47, 2),
  stage: deco(300, 16, 49, 2),
  planter: deco(90, 5, 52),
  topiary: deco(100, 6, 54),
  citybench: deco(110, 6, 56),
  citylamp: deco(130, 7, 58),
  parasol: deco(140, 8, 61),
  column: deco(160, 9, 63),
  rosearch: deco(180, 10, 66),
  bust: deco(200, 11, 69),
  clock: deco(220, 12, 72),
  kiosk: deco(240, 13, 75),
  balloon: deco(280, 15, 80),
  bigfountain: deco(300, 16, 84, 2),
  // Долгая дорога: дорогие украшения на одну клетку.
  birdbath: deco(320, 12, 152),
  flowerbike: deco(360, 13, 170),
  sundial: deco(400, 14, 182),
  hammock: deco(450, 15, 200),
  telescope: deco(500, 16, 212),
  gramophone: deco(550, 17, 222),
  dovecote: deco(650, 19, 242),
  treehouse: deco(800, 22, 262),
  goldhen: deco(1200, 28, 284),
  // Награды события «Рынок»
  fairtent: { ...deco(300, 15, 1), event: true },
  garland: { ...deco(300, 15, 1), event: true },
  giantpumpkin: { ...deco(300, 15, 1), event: true },
  // Декор сезона «Ярмарки»: в пропуске или в магазине за клевер (src/data/pass.ts)
  scarecrow_gold: { ...deco(0, 14, 1), event: true, gems: 120, max: 1 },
  fair_arch: { ...deco(0, 18, 1), event: true, gems: 160, max: 1 },
  carousel: { ...deco(0, 24, 1, 2), event: true, gems: 200, max: 1 },
  // Только в большом персональном предложении (src/monetization/offers.ts)
  giftstall: { ...deco(0, 24, 1, 2), event: true, max: 1 },
} satisfies Record<string, ItemDef>;

export type ItemType = keyof typeof ITEMS;
export const ITEM_TYPES = Object.keys(ITEMS) as ItemType[];
export const isItem = (t: string): t is ItemType => Object.prototype.hasOwnProperty.call(ITEMS, t);
export const def = (t: ItemType): ItemDef => ITEMS[t];

/**
 * После последней новинки (290-й) строить есть что: каждые `step` уровней — ещё одна такая же постройка из загонов и
 * переработок, по порядку открытия. Цены — по кругам: на них уходит урожай, который иначе копился бы без дела.
 */
export const EXTRA = { from: 305, step: 12, price: [2500, 2600], xp: 110 };
const EXTRA_TYPES = ITEM_TYPES.filter((t) => def(t).kind === 'pen' || def(t).kind === 'craft').sort((a, b) => def(a).level - def(b).level);
/** С каких уровней можно поставить ещё одну; пусто — больше `max` не бывает. */
export function extraLevels(t: ItemType): number[] {
  const i = EXTRA_TYPES.indexOf(t);
  return i < 0 ? [] : EXTRA.price.map((_, k) => EXTRA.from + EXTRA.step * (k * EXTRA_TYPES.length + i));
}

/** Вкладки магазина: постройки за урожай; декор, дорожки и грядки за монеты. */
export const SHOP_BUILD = ITEM_TYPES.filter((t) => !def(t).fixed && ['bed', 'pen', 'craft', 'work', 'civic'].includes(def(t).kind));
export const SHOP_DECO = ['path', 'fence', 'stonepath', ...ITEM_TYPES.filter((t) => def(t).kind === 'deco' && !def(t).event)] as ItemType[];
/** Что продаётся с этого уровня и раньше. */
export const shopItemsAt = (level: number): ItemType[] => [...SHOP_BUILD, ...SHOP_DECO].filter((t) => def(t).level <= level);

/**
 * Стройка: общий множитель срока (сервер), доля срока на улучшение, первый курятник (с), на сколько сокращает ролик (мс)
 * и самый долгий срок (с) — столько же строится каждая постройка сверх обычного числа (EXTRA).
 */
export const BUILD = { mult: 1, upgrade: 0.5, first: 15, adMs: HOUR * 1000, max: 48 * HOUR };

/** До какого уровня растут мастерские бустеров, а у амбара — цены `BARN.early` и бонус к урожаю. */
export const MAX_LEVEL = 3;
/** Остальные постройки — до 5-го: два последних уровня открываются на долгой дороге (UPGRADE_FROM). */
export const TOP_LEVEL = 5;
export const maxLevel = (t: ItemType) => (def(t).kind === 'work' || t === 'barn' ? MAX_LEVEL : TOP_LEVEL);
/** Строим за урожай, улучшаем за монеты: `coinBase` постройки × столько за 2-й, 3-й, 4-й и 5-й уровень. */
export const UPGRADE_COINS: readonly number[] = [4, 10, 18, 30];
/** С какого уровня игрока доступно улучшение до 2-го, 3-го, 4-го и 5-го уровня. */
export const UPGRADE_FROM: readonly number[] = [1, 1, 100, 160];
/** Улучшать можно всё, кроме декора, дорожек и грядок. */
export const canUpgrade = (t: ItemType) => ['home', 'pen', 'craft', 'work', 'civic'].includes(def(t).kind);
/** Постройки — за урожай, декор сезона — за клевер, остальное — за монеты. */
export const currency = (t: ItemType): 'harvest' | 'coins' | 'gems' => (def(t).gems ? 'gems' : canUpgrade(t) ? 'harvest' : 'coins');

/**
 * Культуры грядок фермы: время роста (с), опыт, с какого уровня. Пшеница — корм кур, поэтому с самого начала. Опыт и
 * цена (PRICE) растут по часам: долгая культура выгоднее за посадку, быстрая — за частоту (тест tests/content.test.ts).
 */
export const SEEDS = {
  carrot: { time: 15 * MIN, xp: 1, level: 1 },
  cabbage: { time: 20 * MIN, xp: 1, level: 1 },
  wheat: { time: 10 * MIN, xp: 1, level: 1 },
  tomato: { time: 45 * MIN, xp: 2, level: 6 },
  eggplant: { time: HOUR, xp: 2, level: 10 },
  blueberry: { time: 1.5 * HOUR, xp: 3, level: 15 },
  // Только на ферме: у поездов по-прежнему шесть культур (CROPS). Новые — в конец списка.
  corn: { time: HOUR, xp: 2, level: 20 },
  sunflower: { time: 2 * HOUR, xp: 4, level: 30 },
  potato: { time: 2.5 * HOUR, xp: 5, level: 39 },
  strawberry: { time: 2 * HOUR, xp: 4, level: 46 },
  pumpkin: { time: 4 * HOUR, xp: 7, level: 58 },
  grape: { time: 5 * HOUR, xp: 8, level: 72 },
  pepper: { time: 3 * HOUR, xp: 5, level: 88 },
  rose: { time: 4 * HOUR, xp: 7, level: 98 },
  lavender: { time: 5 * HOUR, xp: 8, level: 118 },
  cucumber: { time: 3 * HOUR, xp: 5, level: 154 },
  tea: { time: 4 * HOUR, xp: 7, level: 164 },
  cotton: { time: 5 * HOUR, xp: 8, level: 186 },
  cocoa: { time: 6 * HOUR, xp: 10, level: 206 },
  watermelon: { time: 5 * HOUR, xp: 8, level: 238 },
  coffee: { time: 6 * HOUR, xp: 10, level: 258 },
  pineapple: { time: 6 * HOUR, xp: 10, level: 278 },
  // Корм: grass — «Сено» (не путать со стогом-помехой hay на уровнях), oats — «Овёс».
  grass: { time: 10 * MIN, xp: 1, level: 5 },
  oats: { time: 40 * MIN, xp: 2, level: 16 },
};
export type Seed = keyof typeof SEEDS;
export const isSeed = (s: unknown): s is Seed => typeof s === 'string' && Object.prototype.hasOwnProperty.call(SEEDS, s);

/** Пороги уюта: сколько уюта и награда в монетах. */
export const COZY_STEPS: readonly (readonly [number, number])[] = [
  [18, 25], [26, 35], [38, 50], [50, 60], [70, 80], [90, 95], [115, 120], [140, 155],
  [170, 130], [200, 145], [235, 155], [270, 170], [310, 180], [350, 190], [390, 210], [430, 240],
  [480, 250], [530, 265], [580, 275], [630, 290], [680, 300], [730, 330], [780, 360], [840, 480],
  [920, 500], [1010, 520], [1110, 540], [1220, 560], [1340, 600], [1470, 650],
  [1620, 700], [1780, 750], [1950, 800], [2130, 850], [2320, 900], [2520, 950], [2730, 1000], [2950, 1050],
];

/** Этап игры по номеру уровня, 1–3: щедрость сундуков и места на доске заказов. */
export const stageOf = (level: number): 1 | 2 | 3 => (level > 60 ? 3 : level > 30 ? 2 : 1);
