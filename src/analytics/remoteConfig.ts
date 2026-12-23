// Настройки баланса с сервера (этап 11, Firebase Remote Config). Значения по умолчанию — здесь и в правилах игры;
// сервер может прислать другие. Применяются один раз при запуске (`applyRemote`), до первой сцены: полученное сейчас
// хранится на устройстве и действует со следующего запуска — цены не меняются под пальцем. Чистая логика —
// тест tests/remote.test.ts. Проверить в разработке: ?rc=price_booster_tow:10,market_every:1

import { BOOSTER_PRICE, CONTINUE } from '../data/boosters';
import { ITEMS, SEEDS, type ItemDef, type ItemType } from '../data/buildings';
import { PENS, PRICE, RECIPES, type Good } from '../data/goods';
import { CHEST } from '../data/chests';
import { setMovesExtra } from '../data/levels';
import { MARKET } from '../data/market';
import { REWARD } from '../data/rewards';
import { PLOT_PRICES } from '../farm/map';
import { AD_RULES, SHOP_RULES } from '../monetization/rules';

/** Ключ → [по умолчанию, от, до]; true/false — флаг; строка — как описано рядом. Вне границ — по умолчанию. */
export const REMOTE = {
  // Награды за уровень.
  reward_harvest_mult: [1, 0.2, 5],
  reward_coins_base: [20, 0, 500],
  reward_coins_per_level: [4, 0, 100],
  reward_move_bonus: [5, 0, 100],
  // Запас ходов: «уровни:добавка» через запятую, например 8:1,31-40:2,55:-1.
  level_moves_extra: '',
  // Цены.
  price_buildings_mult: [1, 0.2, 5],
  price_decor_mult: [1, 0.2, 5],
  price_plots_mult: [1, 0.2, 5],
  price_booster_tow: [60, 1, 5000],
  price_booster_shed: [50, 1, 5000],
  price_booster_turn: [70, 1, 5000],
  // Продолжение после проигрыша: цена на 1–30, 31–60 и 61–90; множитель второго и третьего; ходы и с какого уровня их меньше.
  price_continue: [60, 1, 5000],
  price_continue_mid: [90, 1, 5000],
  price_continue_late: [120, 1, 5000],
  continue_second_mult: [2, 1, 20],
  continue_third_mult: [4, 1, 50],
  continue_moves: [5, 1, 50],
  continue_moves_late: [3, 1, 50],
  continue_late_from: [13, 1, 999],
  // Производство: время цикла построек и грядок, монеты за цикл.
  farm_time_mult: [1, 0.1, 10],
  farm_coins_mult: [1, 0.1, 10],
  // Сундуки: вероятности.
  chest_second_booster: [0.4, 0, 1],
  chest_decor: [0.2, 0, 1],
  chest_tractor: [0.12, 0, 1],
  // Реклама и наборы.
  ads_interstitial_enabled: true,
  ads_interstitial_from_level: [15, 1, 999],
  ads_interstitial_every_wins: [3, 1, 50],
  ads_interstitial_gap_sec: [180, 30, 86_400],
  ads_rewarded_daily: [12, 0, 100],
  starter_hours: [48, 1, 720],
  // «Рынок»: включён, первая дата, шаг и длина в днях.
  market_enabled: true,
  market_anchor: '2026-01-02',
  market_every: [14, 1, 365],
  market_days: [3, 1, 365],
} as const satisfies Record<string, readonly [number, number, number] | boolean | string>;

export type RemoteKey = keyof typeof REMOTE;
type Value<T> = T extends boolean ? boolean : T extends string ? string : number;
export type RemoteValues = { [K in RemoteKey]: Value<(typeof REMOTE)[K]> };

export const remoteDefaults = (): RemoteValues => Object.fromEntries(Object.entries(REMOTE).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as RemoteValues;

/** «8:1,31-40:2» → добавка по уровню; непонятные куски пропускаются. */
export function parseMoves(s: string): Record<number, number> {
  const out: Record<number, number> = {};
  for (const part of s.split(',')) {
    const m = /^\s*(\d+)(?:-(\d+))?\s*:\s*(-?\d+)\s*$/.exec(part);
    if (!m || Math.abs(+m[3]) > 20) continue;
    for (let l = +m[1]; l <= Math.min(+(m[2] ?? m[1]), 999); l++) out[l] = +m[3];
  }
  return out;
}

/** Сырые значения (строки Firebase, числа, флаги) → типы по умолчанию; неизвестное и неверное отброшено. */
export function parseRemote(raw: Record<string, unknown>): RemoteValues {
  const out = remoteDefaults() as Record<string, unknown>;
  for (const [k, spec] of Object.entries(REMOTE)) {
    const v = raw[k];
    if (v === undefined || v === null || v === '') continue;
    if (typeof spec === 'boolean') {
      if (['true', '1'].includes(String(v))) out[k] = true;
      else if (['false', '0'].includes(String(v))) out[k] = false;
    } else if (typeof spec === 'string') {
      const s = String(v).trim();
      if (k !== 'market_anchor' || (/^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)))) out[k] = s;
    } else {
      const n = Number(v);
      if (Number.isFinite(n) && n >= spec[1] && n <= spec[2]) out[k] = n;
    }
  }
  return out as RemoteValues;
}

const baseItems = Object.fromEntries(Object.entries(ITEMS).map(([k, v]) => [k, { ...(v as ItemDef) }])) as Record<string, ItemDef>;
const baseSeeds = Object.fromEntries(Object.entries(SEEDS).map(([k, v]) => [k, { ...v }])) as Record<string, { time: number }>;
const basePrice = { ...PRICE };
const basePens = Object.fromEntries(Object.entries(PENS).map(([k, p]) => [k, { ...p! }]));
const baseRecipes = Object.fromEntries(Object.entries(RECIPES).map(([k, r]) => [k, { ...r! }]));
const basePlots = [...PLOT_PRICES];
const coins = (n: number, k: number) => Math.max(1, Math.round(n * k));

/** Разложить значения по правилам игры. Повторный вызов считает от исходных чисел. */
export function applyRemote(v: RemoteValues) {
  Object.assign(REWARD, { harvestMult: v.reward_harvest_mult, base: v.reward_coins_base, perLevel: v.reward_coins_per_level, moveBonus: v.reward_move_bonus });
  setMovesExtra(parseMoves(v.level_moves_extra));
  for (const [k, item] of Object.entries(ITEMS) as [string, ItemDef][]) {
    const b = baseItems[k];
    const deco = ['deco', 'path', 'fence', 'bed'].includes(b.kind);
    if (b.price) item.price = coins(b.price, deco ? v.price_decor_mult : v.price_buildings_mult);
    if (b.period) item.period = Math.round(b.period * v.farm_time_mult);
  }
  for (const [k, seed] of Object.entries(SEEDS) as [string, { time: number }][]) {
    seed.time = Math.round(baseSeeds[k].time * v.farm_time_mult);
  }
  for (const [g, p] of Object.entries(basePrice)) PRICE[g as Good] = coins(p, v.farm_coins_mult);
  for (const [k, p] of Object.entries(basePens)) PENS[k as ItemType]!.time = Math.round(p.time * v.farm_time_mult);
  for (const [k, r] of Object.entries(baseRecipes)) RECIPES[k as Good]!.time = Math.round(r.time * v.farm_time_mult);
  basePlots.forEach((p, i) => (PLOT_PRICES[i] = coins(p, v.price_plots_mult)));
  Object.assign(BOOSTER_PRICE, { tow: v.price_booster_tow, shed: v.price_booster_shed, turn: v.price_booster_turn });
  Object.assign(CONTINUE, { price: [v.price_continue, v.price_continue_mid, v.price_continue_late], mult: [1, v.continue_second_mult, v.continue_third_mult], moves: v.continue_moves, movesLate: v.continue_moves_late, lateFrom: v.continue_late_from });
  Object.assign(CHEST, { secondBooster: v.chest_second_booster, decor: v.chest_decor, tractor: v.chest_tractor });
  Object.assign(AD_RULES, { interstitials_enabled: v.ads_interstitial_enabled, fromLevel: v.ads_interstitial_from_level, everyWins: v.ads_interstitial_every_wins, gapMs: v.ads_interstitial_gap_sec * 1000, daily: v.ads_rewarded_daily });
  SHOP_RULES.starterMs = v.starter_hours * 3600_000;
  Object.assign(MARKET, { enabled: v.market_enabled, anchor: v.market_anchor, every: v.market_every, days: v.market_days });
}

// ── Откуда берутся ────────────────────────────────────────────────────────────────────────────────────────────

/** Поставщик (Firebase): вернуть все значения сервера. Ставится до `initRemote`. */
export type RemoteProvider = () => Promise<Record<string, unknown>>;
let provider: RemoteProvider | null = null;
export const setRemoteProvider = (p: RemoteProvider | null) => void (provider = p);

const KEY = 'harvest-loop.remote';

/** При запуске: применить сохранённое с прошлого раза и в фоне забрать новое. */
export function initRemote(search = '') {
  let raw: Record<string, unknown> = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
  } catch {
    // Мусор или хранилища нет — значения по умолчанию.
  }
  if (import.meta.env.DEV) for (const p of (new URLSearchParams(search).get('rc') ?? '').split(',')) if (p.includes(':')) raw[p.slice(0, p.indexOf(':'))] = p.slice(p.indexOf(':') + 1);
  applyRemote(parseRemote(raw && typeof raw === 'object' ? raw : {}));
  void provider?.()
    .then((got) => localStorage.setItem(KEY, JSON.stringify(got)))
    .catch(() => undefined);
}
