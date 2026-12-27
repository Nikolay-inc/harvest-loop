// Сохранение игры: формат, миграции по version и SaveService — единая точка load/save.
// Данные лежат в localStorage (в приложении — Preferences, preferencesBackend.ts), в облако уходят через
// src/cloud/sync.ts. Формат — по плану (шаг 1.2); поля этапов 2–10 пока пустые и заполняются своими шагами.
// Логика без Phaser — покрыта тестами (tests/save.test.ts).

import { isLang, type Lang } from '../i18n';
import { isItem, isSeed, maxLevel, shopItemsAt, type ItemType, type Seed } from '../data/buildings';
import { BARN, GOODS, isGood, START_GOODS, type Good } from '../data/goods';
import { PLOT_COUNT, startPlots } from '../farm/map';
import { OLD_GROW, oldStart, toOneFarm, toRoad, toTwoByTwo, toWideMap, withTrade } from '../farm/legacy';
import type { Reward } from '../data/chests';
import { START_BOOSTERS, START_COINS, START_HARVEST, startBuildings } from '../farm/start';
import { knownFlags } from '../farm/newbie';

export const SAVE_VERSION = 19;
export const SAVE_KEY = 'harvest-loop.save';

export type Stars = 1 | 2 | 3;
/** '' — язык устройства. */
export type SavedLang = '' | Lang;

/** Постройка на карте фермы (этап 5): id — уникальный, type — из каталога, x/y — клетка, lv — 1–3, t0 — начало цикла, мс. */
export interface Building {
  id: string;
  type: string;
  x: number;
  y: number;
  lv: number;
  t0: number;
  /** Что растёт на грядке (t0 — когда посажено). */
  crop?: Seed;
  /** Сколько это растёт, с: записано при посадке. */
  grow?: number;
  /** Повёрнут (зеркально). */
  flip?: boolean;
  /** Что делается: товар, сколько, когда готово (src/farm/chain.ts). */
  jobs?: Job[];
  /** Идёт стройка: новая постройка или (up) улучшение; мс. */
  build?: { from: number; end: number; up?: true };
}
export interface Job {
  g: Good;
  n: number;
  end: number;
}

/** Заказ на доске (src/farm/orders.ts); want пуст — место ждёт нового до at. */
export interface Order {
  at: number;
  want: [Good, number][];
  coins: number;
  xp: number;
}

/** Постройка на складе (этап 5.1). */
export interface InventoryItem {
  type: string;
  lv: number;
}

/** Задания дня (этап 6.3). */
export interface Quests {
  /** День заданий по местному времени, YYYY-MM-DD; пусто — заданий ещё не было. */
  day: string;
  list: { id: string; goal: number; progress: number; claimed: boolean }[];
  /** Сундук за все три забран. */
  chestClaimed: boolean;
}

/** Настройки устройства: в облако не уходят и при слиянии не меняются. */
export interface Settings {
  /** Язык интерфейса; пусто — как в системе. */
  lang: SavedLang;
  sound: boolean;
  music: boolean;
  vibration: boolean;
  /** Уменьшить движение: без тряски, отскоков и частиц (ещё учитывается prefers-reduced-motion системы). */
  reduceMotion: boolean;
  /** Напоминания (только в приложении, с разрешения). */
  notify: boolean;
  /** Последняя посаженная культура: в пузыре она первая. */
  lastCrop: string;
}

/** Покупки и реклама (этап 9): правила — src/monetization/rules.ts. */
export interface ShopState {
  noAds: boolean;
  starter: boolean;
  /** До какого времени продаётся стартовый набор, мс; 0 — ещё не предлагали. */
  starterUntil: number;
  /** Когда последний раз предлагали «Без рекламы». */
  offerAt: number;
  /** Выданные операции магазина (последние 100). */
  tx: string[];
  /** Начатые покупки без итога: приложение закрыли во время оплаты или её подтвердят позже. */
  pending: { key: string; at: number; /** Что обещано (персональное предложение). */ reward?: Reward }[];
  /** Клевер по операциям магазина: при слиянии устройств купленное не теряется (merge.ts). */
  gems: Record<string, number>;
  ads: { day: string; places: Record<string, number>; wins: number; shown: number; lastInter: number; lastRewarded: number };
}

/** Ежедневное (этап 10): правила — src/data/daily.ts. Дни — «ГГГГ-ММ-ДД» по местному времени. */
export interface DailyState {
  /** Когда забрана последняя награда за вход и какой это был день серии (1–7). */
  day: string;
  streak: number;
  /** Когда пройден последний уровень дня и сколько их всего (звёзды в счёт сундука). */
  level: string;
  stars: number;
  /** В какой день уже было напоминание. */
  note: string;
}
/** Событие «Рынок» (этап 10.3): номер события, пройдено этапов, грядок до помощи и запас помощи. */
export interface MarketState {
  event: number;
  stage: number;
  beds: number;
  help: number;
}

/** Персональное предложение (задание 7): правила — src/monetization/offers.ts. */
export interface OfferState {
  /** Номер последнего предложения. */
  id: number;
  /** Товар идущего предложения; пусто — сейчас его нет. */
  key: string;
  segment: string;
  /** Что в нём показано игроку — то и выдаст покупка. */
  reward: Reward | null;
  shownAt: number;
  expiresAt: number;
  /** Сколько предложений подряд закончились без покупки. */
  dismissStreak: number;
  lastAutoShowDay: string;
  /** Последняя покупка за деньги, мс, и всего потрачено, центы. */
  lastPurchaseAt: number;
  spent: number;
  /** Первый и последний день в игре. */
  firstDay: string;
  lastDay: string;
  /** Последнее виденное время: часы перевели назад — предложение снимается. */
  seen: number;
}

/** Пропуск «Ярмарка» (задание 6): правила — src/data/pass.ts. */
export interface PassState {
  /** Номер идущего сезона; 0 — ещё не начинался. */
  season: number;
  /** День, от которого считаются сезоны, если дату не прислал сервер. */
  start: string;
  points: number;
  /** Платная дорожка открыта. */
  premium: boolean;
  /** Забранные ступени дорожек. */
  free: number[];
  paid: number[];
  /** Понедельник недели заданий и сами задания; claimed — очки начислены. */
  week: string;
  tasks: Quests['list'];
  /** Самое позднее время, которое видел сезон: назад часы его не вернут. */
  seen: number;
}

export interface SaveData {
  version: number;
  /** Время последнего изменения (ISO) — по нему сливаются устройство и облако (merge.ts). */
  updatedAt: string;
  /** Урожай: только с уровней, тратится на постройки. */
  harvest: number;
  coins: number;
  /** Клевер — премиальная валюта (src/data/gems.ts). */
  gems: number;
  /** Следующий уровень для кнопки «Играть» (первый непройденный), с 1. */
  level: number;
  /** Лучший результат уровня: номер → 1–3 звезды. */
  stars: Record<number, Stars>;
  /** Запас бустеров: «Буксир», «Навес +2», «Разворот». */
  boosters: { tow: number; shed: number; turn: number };
  buildings: Building[];
  /** Открытые участки карты по номеру (этап 5.1). */
  plots: boolean[];
  inventory: InventoryItem[];
  /** Амбар: сколько каких товаров. */
  barn: Partial<Record<Good, number>>;
  orders: { list: Order[]; done: number };
  /** Сколько порогов уюта уже выдали награду (этап 5.2). */
  cozyClaimed: number;
  farmerXp: number;
  /** До какого уровня фермера выданы награды (этап 6.1). */
  farmerSeen: number;
  /** Сколько сундуков за звёзды открыто. */
  chests: number;
  /** Модели тракторов из коллекции (этап 6.2), tractorSkin — выбранная. */
  tractorsOwned: string[];
  tractorSkin: string;
  quests: Quests;
  shop: ShopState;
  daily: DailyState;
  market: MarketState;
  /** Товар дня в лавке: какой уже продавали и в какой день. */
  stall: { day: string; good: string };
  pass: PassState;
  offer: OfferState;
  /** До какого уровня головоломки игроку показано, что открылось на ферме (farm/unlocks.ts). */
  unlocksSeenLevel: number;
  /** Предметы магазина, которые игрок уже видел: у остальных открытых — метка «NEW». */
  shopSeen: ItemType[];
  /** Разовые отметки: обучение показано, аккаунт предложен и т. п. */
  flags: Record<string, boolean>;
  settings: Settings;
}

export const DEFAULT_TRACTOR = 'classic';

export const defaultSettings = (): Settings => ({ lang: '', sound: true, music: true, vibration: true, reduceMotion: false, notify: false, lastCrop: '' });

export const emptyShop = (): ShopState => ({ noAds: false, starter: false, starterUntil: 0, offerAt: 0, tx: [], pending: [], gems: {}, ads: { day: '', places: {}, wins: 0, shown: 0, lastInter: 0, lastRewarded: 0 } });

export const emptyPass = (): PassState => ({ season: 0, start: '', points: 0, premium: false, free: [], paid: [], week: '', tasks: [], seen: 0 });

export const emptyOffer = (): OfferState => ({ id: 0, key: '', segment: '', reward: null, shownAt: 0, expiresAt: 0, dismissStreak: 0, lastAutoShowDay: '', lastPurchaseAt: 0, spent: 0, firstDay: '', lastDay: '', seen: 0 });

export const emptySave = (now = new Date()): SaveData => ({
  version: SAVE_VERSION,
  updatedAt: now.toISOString(),
  harvest: START_HARVEST,
  coins: START_COINS,
  gems: 0,
  level: 1,
  stars: {},
  boosters: { ...START_BOOSTERS },
  buildings: startBuildings(),
  plots: startPlots(),
  inventory: [],
  barn: { ...START_GOODS },
  orders: { list: [], done: 0 },
  cozyClaimed: 0,
  farmerXp: 0,
  farmerSeen: 1,
  chests: 0,
  tractorsOwned: [DEFAULT_TRACTOR],
  tractorSkin: DEFAULT_TRACTOR,
  quests: { day: '', list: [], chestClaimed: false },
  shop: emptyShop(),
  daily: { day: '', streak: 0, level: '', stars: 0, note: '' },
  market: { event: -1, stage: 0, beds: 0, help: 0 },
    stall: { day: '', good: '' },
  pass: emptyPass(),
  offer: emptyOffer(),
  unlocksSeenLevel: 1,
  shopSeen: shopItemsAt(1),
  flags: {},
  settings: defaultSettings(),
});

// ---------------------------------------------------------------------------
// Приведение сырых данных к формату

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
/** Целое ≥ 0 (иначе fallback). */
const count = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback);
const str = (v: unknown, max = 64): string | null => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null);
const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isDate = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

function normalizeStars(raw: unknown): Record<number, Stars> {
  const out: Record<number, Stars> = {};
  if (!isObj(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    const id = Number(k);
    if (Number.isInteger(id) && id >= 1 && (v === 1 || v === 2 || v === 3)) out[id] = v;
  }
  return out;
}

/** Выше какого уровня сохранение не верит. */
const topLevel = (type: string) => (type === 'barn' ? BARN.max : isItem(type) ? maxLevel(type) : 1);

/** Дольше не растёт ничего, с: защита от мусора. */
const MAX_GROW = 7 * 86_400;

function normalizeBuilding(raw: unknown): Building | null {
  if (!isObj(raw)) return null;
  const id = str(raw.id);
  const type = str(raw.type);
  if (!id || !type || !Number.isInteger(raw.x) || !Number.isInteger(raw.y)) return null;
  const jobs = Array.isArray(raw.jobs) ? raw.jobs.filter((j): j is Raw => isObj(j) && isGood(j.g) && count(j.n) > 0).map((j) => ({ g: j.g as Good, n: count(j.n), end: count(j.end) })) : [];
  return { id, type, x: raw.x as number, y: raw.y as number, lv: Math.min(topLevel(type), Math.max(1, count(raw.lv, 1))), t0: count(raw.t0), ...(isSeed(raw.crop) ? { crop: raw.crop, ...(count(raw.grow) ? { grow: Math.min(MAX_GROW, count(raw.grow)) } : {}) } : {}), ...(raw.flip === true ? { flip: true } : {}), ...(jobs.length ? { jobs } : {}), ...(isObj(raw.build) && count(raw.build.end) ? { build: { from: count(raw.build.from), end: count(raw.build.end), ...(raw.build.up === true ? { up: true as const } : {}) } } : {}) };
}

function normalizeOrder(raw: unknown): Order {
  const o: Order = { at: 0, want: [], coins: 0, xp: 0 };
  if (!isObj(raw)) return o;
  o.at = count(raw.at);
  if (Array.isArray(raw.want)) for (const w of raw.want) if (Array.isArray(w) && isGood(w[0]) && count(w[1])) o.want.push([w[0], count(w[1])]);
  return { ...o, coins: count(raw.coins), xp: count(raw.xp) };
}

function normalizeTasks(raw: unknown): Quests['list'] {
  const out: Quests['list'] = [];
  if (!Array.isArray(raw)) return out;
  for (const it of raw) {
    const id = isObj(it) ? str(it.id) : null;
    const goal = isObj(it) ? count(it.goal) : 0;
    if (id && goal) out.push({ id, goal, progress: Math.min(goal, count((it as Raw).progress)), claimed: (it as Raw).claimed === true });
  }
  return out;
}

function normalizePass(raw: unknown): PassState {
  const p = emptyPass();
  if (!isObj(raw)) return p;
  for (const k of ['season', 'points', 'seen'] as const) p[k] = count(raw[k]);
  for (const k of ['start', 'week'] as const) if (isDay(raw[k])) p[k] = raw[k] as string;
  p.premium = raw.premium === true;
  for (const k of ['free', 'paid'] as const) if (Array.isArray(raw[k])) p[k] = [...new Set((raw[k] as unknown[]).map((n) => count(n)).filter((n) => n > 0))].sort((a, b) => a - b);
  p.tasks = normalizeTasks(raw.tasks);
  return p;
}

/** Обещанная награда: монеты, бустеры, клевер, украшение. */
function normalizeReward(raw: unknown): Reward | null {
  if (!isObj(raw)) return null;
  const boosters = Array.isArray(raw.boosters) ? raw.boosters.filter((b): b is Reward['boosters'][number] => b === 'tow' || b === 'shed' || b === 'turn').slice(0, 200) : [];
  return { coins: count(raw.coins), boosters, ...(count(raw.gems) ? { gems: count(raw.gems) } : {}), ...(typeof raw.item === 'string' && isItem(raw.item) ? { item: raw.item } : {}) };
}

function normalizeOffer(raw: unknown): OfferState {
  const o = emptyOffer();
  if (!isObj(raw)) return o;
  for (const k of ['id', 'shownAt', 'expiresAt', 'dismissStreak', 'lastPurchaseAt', 'spent', 'seen'] as const) o[k] = count(raw[k]);
  for (const k of ['lastAutoShowDay', 'firstDay', 'lastDay'] as const) if (isDay(raw[k])) o[k] = raw[k] as string;
  o.reward = normalizeReward(raw.reward);
  // Предложение без состава или с незнакомым товаром не продаётся.
  if (o.reward && ['offer_s', 'offer_m', 'offer_l'].includes(String(raw.key))) Object.assign(o, { key: String(raw.key), segment: str(raw.segment, 10) ?? 'new' });
  else o.reward = null;
  return o;
}

function normalizeQuests(raw: unknown): Quests {
  const q: Quests = { day: '', list: [], chestClaimed: false };
  if (!isObj(raw)) return q;
  if (isDay(raw.day)) q.day = raw.day;
  q.list = normalizeTasks(raw.list);
  q.chestClaimed = raw.chestClaimed === true;
  return q;
}

function normalizeShop(raw: unknown): ShopState {
  const s = emptyShop();
  if (!isObj(raw)) return s;
  s.noAds = raw.noAds === true;
  s.starter = raw.starter === true;
  s.starterUntil = count(raw.starterUntil);
  s.offerAt = count(raw.offerAt);
  if (Array.isArray(raw.tx)) s.tx = raw.tx.map((x) => str(x, 200)).filter((x): x is string => !!x).slice(-100);
  if (Array.isArray(raw.pending)) s.pending = raw.pending.flatMap((p: unknown) => (isObj(p) && typeof p.key === 'string' && count(p.at) ? [{ key: p.key.slice(0, 20), at: count(p.at), ...(normalizeReward(p.reward) ? { reward: normalizeReward(p.reward)! } : {}) }] : [])).slice(-10);
  if (isObj(raw.gems)) for (const [tx, n] of Object.entries(raw.gems).slice(-100)) if (count(n)) s.gems[tx.slice(0, 200)] = count(n);
  if (isObj(raw.ads)) {
    const a = raw.ads;
    if (typeof a.day === 'string') s.ads.day = a.day.slice(0, 10);
    if (isObj(a.places)) for (const [k, v] of Object.entries(a.places)) s.ads.places[k] = count(v);
    for (const k of ['wins', 'shown', 'lastInter', 'lastRewarded'] as const) s.ads[k] = count(a[k]);
  }
  return s;
}

function normalizeSettings(raw: unknown): Settings {
  const s = defaultSettings();
  if (!isObj(raw)) return s;
  if (isLang(raw.lang) || raw.lang === '') s.lang = raw.lang;
  for (const k of ['sound', 'music', 'vibration', 'reduceMotion', 'notify'] as const) if (typeof raw[k] === 'boolean') s[k] = raw[k] as boolean;
  if (isSeed(raw.lastCrop)) s.lastCrop = raw.lastCrop;
  return s;
}

/** Данные текущей версии в правильном виде: неизвестное отбрасывается, битое — значение по умолчанию. */
export function normalize(raw: Raw): SaveData {
  const d = emptySave();
  if (isDate(raw.updatedAt)) d.updatedAt = new Date(raw.updatedAt).toISOString();
  d.harvest = count(raw.harvest);
  d.coins = count(raw.coins);
  d.gems = count(raw.gems);
  d.boosters = { tow: 0, shed: 0, turn: 0 };
  d.level = Math.max(1, count(raw.level, 1));
  d.stars = normalizeStars(raw.stars);
  if (isObj(raw.boosters)) d.boosters = { tow: count(raw.boosters.tow), shed: count(raw.boosters.shed), turn: count(raw.boosters.turn) };
  // Ферма без единой постройки — повреждённая: остаётся стартовая.
  if (Array.isArray(raw.buildings) && raw.buildings.some(normalizeBuilding)) {
    d.buildings = [];
    const seen = new Set<string>();
    for (const b of raw.buildings.map(normalizeBuilding)) {
      if (!b || seen.has(b.id)) continue;
      seen.add(b.id);
      d.buildings.push(b);
    }
  }
  if (Array.isArray(raw.plots) && raw.plots.includes(true)) {
    const plots = raw.plots;
    d.plots = Array.from({ length: PLOT_COUNT }, (_, i) => plots[i] === true);
  }
  if (Array.isArray(raw.inventory)) {
    for (const it of raw.inventory) {
      const type = isObj(it) ? str(it.type) : null;
      if (type) d.inventory.push({ type, lv: Math.min(topLevel(type), Math.max(1, count((it as Raw).lv, 1))) });
    }
  }
  d.barn = {};
  if (isObj(raw.barn)) for (const g of GOODS) if (count(raw.barn[g])) d.barn[g] = count(raw.barn[g]);
  if (isObj(raw.orders)) {
    d.orders.done = count(raw.orders.done);
    if (Array.isArray(raw.orders.list)) d.orders.list = raw.orders.list.slice(0, 5).map(normalizeOrder);
  }
  d.cozyClaimed = count(raw.cozyClaimed);
  d.farmerXp = count(raw.farmerXp);
  d.farmerSeen = Math.max(1, count(raw.farmerSeen, 1));
  d.chests = count(raw.chests);
  if (Array.isArray(raw.tractorsOwned)) d.tractorsOwned = [...new Set([DEFAULT_TRACTOR, ...raw.tractorsOwned.map((x) => str(x)).filter((x): x is string => !!x)])];
  const skin = str(raw.tractorSkin);
  d.tractorSkin = skin && d.tractorsOwned.includes(skin) ? skin : DEFAULT_TRACTOR;
  d.quests = normalizeQuests(raw.quests);
  d.shop = normalizeShop(raw.shop);
  if (isObj(raw.daily)) {
    for (const k of ['day', 'level', 'note'] as const) if (/^\d{4}-\d\d-\d\d$/.test(String(raw.daily[k]))) d.daily[k] = String(raw.daily[k]);
    d.daily.streak = Math.min(7, count(raw.daily.streak));
    d.daily.stars = count(raw.daily.stars);
  }
  if (isObj(raw.stall) && typeof raw.stall.day === 'string' && GOODS.includes(raw.stall.good as Good)) d.stall = { day: raw.stall.day, good: raw.stall.good as Good };
  if (isObj(raw.market)) {
    d.market = { event: raw.market.event === -1 ? -1 : count(raw.market.event), stage: Math.min(15, count(raw.market.stage)), beds: count(raw.market.beds), help: count(raw.market.help) };
  }
  d.pass = normalizePass(raw.pass);
  d.offer = normalizeOffer(raw.offer);
  // Поля нет — считаем, что всё открытое уже показано: лучше промолчать, чем вывалить список.
  d.unlocksSeenLevel = Math.min(d.level, Math.max(1, count(raw.unlocksSeenLevel, d.level)));
  d.shopSeen = Array.isArray(raw.shopSeen) ? [...new Set(raw.shopSeen.filter((x): x is ItemType => typeof x === 'string' && isItem(x)))] : shopItemsAt(d.level);
  if (isObj(raw.flags)) for (const [k, v] of Object.entries(raw.flags)) if (v === true) d.flags[k] = true;
  d.settings = normalizeSettings(raw.settings);
  return d;
}

// ---------------------------------------------------------------------------
// Миграции

/** Шаг миграции: данные версии N → данные версии N + 1. Ключ — N. */
export type Migration = (data: Raw) => Raw;

/**
 * Миграции по version. Каждое изменение формата: SAVE_VERSION + 1, шаг сюда (`[старая]: (d) => …`) и тест в
 * tests/save.test.ts. Шаги идут цепочкой, поэтому сохранение любой старой версии доходит до текущей.
 * v1 — первый формат (шаг 1.2), фермы в нём ещё не было.
 * v2 — ферма в сохранении (этап 5): стартовая расстановка, участки и запас нового игрока сверх накопленного.
 * v3 — прокачка (этап 6): `farmerSeen`, `chests`, у заданий — `goal`; новых полей нет — значения по умолчанию.
 * v4 — покупки и реклама (этап 9): `shop`.
 * v5 — ежедневное и «Рынок» (этап 10): `daily`, `market`.
 * v6 — главная дорога (задание 2): граница районов стала на ряд шире, старая ферма получает подъезд.
 * v7 — цепочки производства: `barn`, `orders`, `jobs` у построек; лавка и доска заказов встают на свободное место.
 * v8 — одна ферма вместо трёх районов (задание 3): новая карта.
 * v9 — незавершённые покупки (задание 5): `shop.pending`.
 * v10 — клевер и пропуск «Ярмарка» (задание 6): `gems`, `shop.gems`, `pass`; у старых сохранений клевера 0.
 * v11 — персональные предложения (задание 7): `offer`. Траты до него — по отметкам покупок; у кого пройдено 30 уровней,
 *   первые дни в игре уже позади.
 * v12 — стройка по времени: `build` у построек.
 * v13 — все постройки 2×2: бывшие 3×3 встают у переднего края своего места.
 * v14 — 48 участков и 5-й уровень построек: формат прежний, но старая версия игры обрезала бы и то и другое.
 * v15 — первый вход (задание 12): кто играл раньше, ферму знает — новые уроки ему не показываем (`knownFlags`).
 * v16 — товар дня в лавке: `stall`.
 * v17 — «что открылось» (задача 18): `unlocksSeenLevel` и `shopSeen` — всё открытое на этот день уже показано.
 * v18 — широкая карта (задача 20): 16 столбцов участков вместо 6, постройки сдвинуты на 15 клеток (legacy.ts, toWideMap).
 * v19 — у грядки записан срок роста (задача 23): посаженное дозревает по числам, с которыми посажено.
 */
export const MIGRATIONS: Record<number, Migration> = {
  1: (d) => {
    const b = isObj(d.boosters) ? d.boosters : {};
    return {
      ...d,
      harvest: count(d.harvest) + START_HARVEST,
      coins: count(d.coins) + START_COINS,
      boosters: { tow: count(b.tow) + START_BOOSTERS.tow, shed: count(b.shed) + START_BOOSTERS.shed, turn: count(b.turn) },
      ...oldStart(),
      inventory: [],
    };
  },
  2: (d) => d,
  3: (d) => d,
  4: (d) => d,
  5: (d) => {
    const buildings = Array.isArray(d.buildings) ? d.buildings.map((b: unknown) => (isObj(b) && Number.isInteger(b.y) ? { ...b, y: (b.y as number) + Math.floor((b.y as number) / 13) } : b)) : d.buildings;
    return { ...d, ...toRoad(buildings, d.plots) };
  },
  6: (d) => ({ ...withTrade(d), barn: { ...START_GOODS } }),
  7: toOneFarm,
  8: (d) => d,
  9: (d) => ({ ...d, gems: 0 }),
  10: (d) => {
    const s = isObj(d.shop) ? d.shop : {};
    const packs = isObj(s.gems) ? Object.values(s.gems).reduce((n: number, g) => n + (count(g) <= 60 ? 99 : count(g) <= 200 ? 299 : 699), 0) : 0;
    const spent = (s.starter === true ? 399 : packs) + (s.noAds === true ? 499 : 0);
    return { ...d, offer: { ...emptyOffer(), spent, firstDay: count(d.level) > 30 ? '2026-01-01' : '' } };
  },
  11: (d) => d,
  12: toTwoByTwo,
  13: (d) => d,
  14: (d) => ({ ...d, flags: { ...(isObj(d.flags) ? d.flags : {}), ...knownFlags(count(d.level, 1), isObj(d.flags) ? d.flags : {}) } }),
  15: (d) => ({ ...d, stall: { day: '', good: '' } }),
  16: (d) => ({ ...d, unlocksSeenLevel: count(d.level, 1), shopSeen: shopItemsAt(count(d.level, 1)) }),
  17: toWideMap,
  // Культуры растут дольше: посаженное раньше дозревает по прежнему сроку.
  18: (d) => ({ ...d, buildings: Array.isArray(d.buildings) ? d.buildings.map((b: unknown) => (isObj(b) && typeof b.crop === 'string' && OLD_GROW[b.crop] ? { ...b, grow: OLD_GROW[b.crop] } : b)) : d.buildings }),
};

/**
 * Приводит сырые данные любой версии к текущей. Мусор и сохранения без версии — новое сохранение;
 * сохранение более новой версии (игру откатили) — читаются известные поля, остальные теряются.
 */
export function migrate(raw: unknown, migrations: Record<number, Migration> = MIGRATIONS, target = SAVE_VERSION): SaveData {
  if (!isObj(raw) || typeof raw.version !== 'number' || !Number.isInteger(raw.version) || raw.version < 1) return emptySave();
  let data: Raw = { ...raw };
  for (let v = raw.version; v < target; v++) {
    const step = migrations[v];
    if (!step) throw new Error(`save: no migration from v${v}`);
    data = { ...step(data), version: v + 1 };
  }
  return normalize(data);
}

// ---------------------------------------------------------------------------
// Хранилище

/** Хранилище «ключ → строка». */
export interface SaveBackend {
  read(key: string): string | null;
  write(key: string, value: string): void;
  remove(key: string): void;
  /** Дописать отложенные записи на диск (Preferences в приложении); у остальных — нечего. */
  flush?(): Promise<void>;
}

/** localStorage; если он недоступен или бросает (приватный режим, квота) — игра работает без сохранения. */
export const localStorageBackend: SaveBackend = {
  read(key) {
    try {
      return globalThis.localStorage?.getItem(key) ?? null;
    } catch {
      return null;
    }
  },
  write(key, value) {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      /* хранилище недоступно — продолжаем в памяти */
    }
  },
  remove(key) {
    try {
      globalThis.localStorage?.removeItem(key);
    } catch {
      /* ничего */
    }
  },
};

/** Хранилище в памяти — для тестов. */
export function memoryBackend(initial: Record<string, string> = {}): SaveBackend & { dump(): Record<string, string> } {
  const mem = new Map(Object.entries(initial));
  return {
    read: (k) => mem.get(k) ?? null,
    write: (k, v) => void mem.set(k, v),
    remove: (k) => void mem.delete(k),
    dump: () => Object.fromEntries(mem),
  };
}

function parse(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

class SaveServiceImpl {
  private backend: SaveBackend = localStorageBackend;
  private cache: SaveData | null = null;
  private listeners = new Set<(data: SaveData) => void>();
  /** Часы (подменяются в тестах). */
  now: () => Date = () => new Date();

  /** Подписка на каждое сохранение (облачная синхронизация). Возвращает функцию отписки. */
  subscribe(fn: (data: SaveData) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Подменить хранилище (Preferences, тесты). Сбрасывает кэш. */
  setBackend(backend: SaveBackend) {
    this.backend = backend;
    this.cache = null;
  }

  /** Загружает сохранение (из кэша, если уже загружено). Старую версию сразу переписывает в новой. */
  load(): SaveData {
    if (this.cache) return this.cache;
    const raw = parse(this.backend.read(SAVE_KEY));
    let data: SaveData;
    try {
      data = migrate(raw);
    } catch (e) {
      // Нет шага миграции — не затираем данные игрока: играем с нуля в памяти, файл остаётся как был.
      console.error('[save]', e);
      this.cache = emptySave(this.now());
      return this.cache;
    }
    if (!isObj(raw) || raw.version !== SAVE_VERSION) this.write(data);
    this.cache = data;
    return data;
  }

  /** Записать сохранение; updatedAt — сейчас. */
  save(data: SaveData) {
    this.commit({ ...data, version: SAVE_VERSION, updatedAt: this.now().toISOString() });
  }

  /** Заменить сохранение целиком, не трогая updatedAt (результат слияния с облаком, выход из аккаунта). */
  replace(data: SaveData) {
    this.commit(migrate(clone(data)));
  }

  /** Изменить сохранение функцией и записать. */
  update(fn: (data: SaveData) => void): SaveData {
    const d = clone(this.load());
    fn(d);
    this.save(d);
    return this.load();
  }

  /** Дописать сохранение на диск сразу (приложение сворачивают, выход из игры). */
  flush(): Promise<void> {
    return this.backend.flush?.() ?? Promise.resolve();
  }

  private commit(d: SaveData) {
    this.cache = d;
    this.write(d);
    for (const fn of this.listeners) fn(d);
  }

  private write(d: SaveData) {
    this.backend.write(SAVE_KEY, JSON.stringify(d));
  }
}

export const SaveService = new SaveServiceImpl();
