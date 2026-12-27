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
  /** Цена: у построек в урожае, у остального — в монетах. У дома и амбара — основа цены улучшения. */
  price: number;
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
  house: { kind: 'home', size: 2, price: 150, level: 1, build: HOUR, cozy: 5, max: 1, fixed: true },
  barn: { kind: 'home', size: 2, price: 180, level: 1, build: 30 * MIN, max: 1, fixed: true },
  stall: { kind: 'trade', size: 2, price: 0, level: 1, max: 1, fixed: true },
  orders: { kind: 'trade', size: 1, price: 0, level: 6, max: 1, fixed: true },
  // Постройки — по уровню, с которого продаются: новая каждые 5–7 уровней
  coop: { kind: 'pen', size: 2, price: 120, level: 1, build: 5 * MIN, max: 2 },
  cottage: { kind: 'civic', size: 2, price: 100, level: 4, build: 10 * MIN, cozy: 8, max: 3 },
  cowshed: { kind: 'pen', size: 2, price: 140, level: 6, build: 20 * MIN, max: 2 },
  mill: { kind: 'craft', size: 2, price: 160, level: 9, build: 30 * MIN, max: 2 },
  garage: { kind: 'work', size: 2, price: 180, level: 13, build: 45 * MIN, booster: 'tow', period: 24 * HOUR, max: 1 },
  sheepfold: { kind: 'pen', size: 2, price: 150, level: 18, build: HOUR, max: 2 },
  smithy: { kind: 'work', size: 2, price: 190, level: 23, build: 1.5 * HOUR, booster: 'shed', period: 24 * HOUR, max: 1 },
  pigsty: { kind: 'pen', size: 2, price: 180, level: 28, build: 2 * HOUR, max: 2 },
  bakery: { kind: 'craft', size: 2, price: 210, level: 33, build: 2.5 * HOUR, max: 2 },
  dairy: { kind: 'craft', size: 2, price: 240, level: 38, build: 3 * HOUR, max: 2 },
  weaving: { kind: 'craft', size: 2, price: 230, level: 44, build: 4 * HOUR, max: 2 },
  market: { kind: 'civic', size: 2, price: 320, level: 50, build: 5 * HOUR, cozy: 20, max: 1 },
  apiary: { kind: 'pen', size: 2, price: 300, level: 57, build: 5 * HOUR, max: 2 },
  cheese: { kind: 'craft', size: 2, price: 380, level: 64, build: 6 * HOUR, max: 2 },
  workshop: { kind: 'work', size: 2, price: 380, level: 71, build: 6 * HOUR, booster: 'turn', period: 24 * HOUR, max: 1 },
  townhall: { kind: 'civic', size: 2, price: 560, level: 78, build: 8 * HOUR, cozy: 40, max: 1 },
  // Обновление 23.12.2026: новинка — постройка или растение — каждые несколько уровней до самого конца
  snackbar: { kind: 'craft', size: 2, price: 200, level: 25, build: 1.5 * HOUR, max: 2 },
  duckpond: { kind: 'pen', size: 2, price: 190, level: 31, build: 2 * HOUR, max: 2 },
  oilmill: { kind: 'craft', size: 2, price: 210, level: 36, build: 2.5 * HOUR, max: 2 },
  goatshed: { kind: 'pen', size: 2, price: 220, level: 41, build: 3.5 * HOUR, max: 2 },
  jamhouse: { kind: 'craft', size: 2, price: 230, level: 47, build: 4 * HOUR, max: 2 },
  rabbitry: { kind: 'pen', size: 2, price: 250, level: 54, build: 5 * HOUR, max: 2 },
  juicebar: { kind: 'craft', size: 2, price: 260, level: 61, build: 5 * HOUR, max: 2 },
  icecream: { kind: 'craft', size: 2, price: 290, level: 68, build: 6 * HOUR, max: 2 },
  fishpond: { kind: 'pen', size: 2, price: 310, level: 75, build: 6 * HOUR, max: 2 },
  tailor: { kind: 'craft', size: 2, price: 340, level: 84, build: 8 * HOUR, max: 2 },
  restaurant: { kind: 'craft', size: 2, price: 480, level: 92, build: 8 * HOUR, max: 2 },
  school: { kind: 'civic', size: 2, price: 560, level: 102, build: 8 * HOUR, cozy: 40, max: 1 },
  florist: { kind: 'craft', size: 2, price: 640, level: 112, build: 10 * HOUR, max: 2 },
  observatory: { kind: 'civic', size: 2, price: 760, level: 124, build: 10 * HOUR, cozy: 50, max: 1 },
  ferris: { kind: 'civic', size: 2, price: 960, level: 136, build: 12 * HOUR, cozy: 60, max: 1 },
  // Долгая дорога (уровни 151–300): по одной — места на карте уже немного
  orchard: { kind: 'pen', size: 2, price: 700, level: 144, build: 10 * HOUR, max: 1 },
  teahouse: { kind: 'craft', size: 2, price: 740, level: 166, build: 10 * HOUR, max: 1 },
  alpacas: { kind: 'pen', size: 2, price: 780, level: 176, build: 12 * HOUR, max: 1 },
  candleshop: { kind: 'craft', size: 2, price: 820, level: 196, build: 12 * HOUR, max: 1 },
  chocolatery: { kind: 'craft', size: 2, price: 860, level: 208, build: 12 * HOUR, max: 1 },
  museum: { kind: 'civic', size: 2, price: 1100, level: 218, build: 14 * HOUR, cozy: 70, max: 1 },
  ostriches: { kind: 'pen', size: 2, price: 920, level: 228, build: 14 * HOUR, max: 1 },
  toyshop: { kind: 'craft', size: 2, price: 980, level: 248, build: 14 * HOUR, max: 1 },
  theatre: { kind: 'civic', size: 2, price: 1300, level: 268, build: 16 * HOUR, cozy: 80, max: 1 },
  balloons: { kind: 'civic', size: 2, price: 1600, level: 290, build: 18 * HOUR, cozy: 100, max: 1 },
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
export const EXTRA = { from: 305, step: 12, price: [1100, 1150] };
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

/** Стройка: общий множитель срока (сервер), доля срока на улучшение, первый курятник (с) и на сколько сокращает ролик (мс). */
export const BUILD = { mult: 1, upgrade: 0.5, first: 15, adMs: HOUR * 1000 };

/** До какого уровня растут мастерские бустеров, а у амбара — цены `BARN.early` и бонус к урожаю. */
export const MAX_LEVEL = 3;
/** Остальные постройки — до 5-го: два последних уровня открываются на долгой дороге (UPGRADE_FROM). */
export const TOP_LEVEL = 5;
export const maxLevel = (t: ItemType) => (def(t).kind === 'work' || t === 'barn' ? MAX_LEVEL : TOP_LEVEL);
/** Строим за урожай, улучшаем за монеты: цена постройки × столько за 2-й, 3-й, 4-й и 5-й уровень. */
export const UPGRADE_COINS: readonly number[] = [4, 10, 18, 30];
/** С какого уровня игрока доступно улучшение до 2-го, 3-го, 4-го и 5-го уровня. */
export const UPGRADE_FROM: readonly number[] = [1, 1, 100, 160];
/** Улучшать можно всё, кроме декора, дорожек и грядок. */
export const canUpgrade = (t: ItemType) => ['home', 'pen', 'craft', 'work', 'civic'].includes(def(t).kind);
/** Постройки — за урожай, декор сезона — за клевер, остальное — за монеты. */
export const currency = (t: ItemType): 'harvest' | 'coins' | 'gems' => (def(t).gems ? 'gems' : canUpgrade(t) ? 'harvest' : 'coins');

/** Культуры грядок фермы: время роста (с), опыт, с какого уровня. Пшеница — корм кур, поэтому с самого начала. */
export const SEEDS = {
  carrot: { time: 15 * MIN, xp: 1, level: 1 },
  cabbage: { time: 20 * MIN, xp: 1, level: 1 },
  wheat: { time: 20 * MIN, xp: 1, level: 1 },
  tomato: { time: 40 * MIN, xp: 2, level: 6 },
  eggplant: { time: 50 * MIN, xp: 2, level: 10 },
  blueberry: { time: 60 * MIN, xp: 2, level: 15 },
  // Только на ферме: у поездов по-прежнему шесть культур (CROPS). Новые — в конец списка.
  corn: { time: 45 * MIN, xp: 2, level: 20 },
  sunflower: { time: HOUR, xp: 3, level: 30 },
  potato: { time: 1.25 * HOUR, xp: 3, level: 39 },
  strawberry: { time: HOUR, xp: 3, level: 46 },
  pumpkin: { time: 2 * HOUR, xp: 4, level: 58 },
  grape: { time: 2.5 * HOUR, xp: 4, level: 72 },
  pepper: { time: 1.5 * HOUR, xp: 4, level: 88 },
  rose: { time: 3 * HOUR, xp: 5, level: 98 },
  lavender: { time: 4 * HOUR, xp: 6, level: 118 },
  cucumber: { time: 1.5 * HOUR, xp: 5, level: 154 },
  tea: { time: 2 * HOUR, xp: 6, level: 164 },
  cotton: { time: 3 * HOUR, xp: 7, level: 186 },
  cocoa: { time: 4 * HOUR, xp: 8, level: 206 },
  watermelon: { time: 3 * HOUR, xp: 8, level: 238 },
  coffee: { time: 4 * HOUR, xp: 9, level: 258 },
  pineapple: { time: 5 * HOUR, xp: 10, level: 278 },
  // Корм: grass — «Сено» (не путать со стогом-помехой hay на уровнях), oats — «Овёс».
  grass: { time: 10 * MIN, xp: 1, level: 5 },
  oats: { time: 30 * MIN, xp: 2, level: 16 },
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
