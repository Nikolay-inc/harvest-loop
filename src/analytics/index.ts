// Аналитика (этап 11.1): события пишутся через track(); поставщик в приложениях — Firebase (firebase.ts), ставится
// `setAnalyticsProvider`. Последние 200 событий есть и в памяти, в разработке они выводятся в консоль.
// Имена — таблица EVENTS: новое событие сначала сюда (тест tests/remote.test.ts сверяет с кодом).

export type Params = Record<string, string | number | boolean>;
export interface TrackedEvent {
  name: string;
  params: Params;
  t: number;
}

const MAX = 200;
const buffer: TrackedEvent[] = [];

export const EVENTS = [
  // Запуск и дни
  'session_start', 'session_day', 'art_fallback', 'webgl_lost', 'signup', 'login', 'logout', 'language',
  // Уровень
  'level_start', 'level_win', 'level_fail', 'booster_use', 'booster_buy', 'continue_used', 'level_undo', 'level_restart', 'level_pick', 'tutorial_step',
  // Ферма и прокачка
  'building_buy', 'building_upgrade', 'building_done', 'plot_unlock', 'farm_plant', 'farm_collect', 'farm_feed', 'farm_craft', 'goods_sell', 'order_fill', 'order_drop', 'cozy_step',
  'chest_open', 'quest_done', 'farmer_level', 'tractor_unlock', 'tractor_pick', 'unlock_shown', 'unlock_to_shop',
  // Ежедневное и «Рынок»
  'login_reward', 'daily_start', 'daily_win', 'daily_fail', 'market_start', 'market_win', 'market_fail', 'market_help',
  // Реклама и покупки
  'ad_rewarded_start', 'ad_rewarded_done', 'ad_rewarded_skip', 'ad_interstitial', 'store_open', 'starter_show', 'noads_offer',
  'iap_start', 'iap_done', 'iap_fail', 'iap_restore',
  // Клевер и пропуск «Ярмарка»
  'gems_earn', 'gems_spend', 'pass_open', 'pass_tier', 'pass_claim', 'pass_premium_buy',
  // Персональные предложения
  'offer_show', 'offer_open', 'offer_buy', 'offer_dismiss', 'offer_expire',
] as const;
export type EventName = (typeof EVENTS)[number];

export type AnalyticsProvider = (name: EventName, params: Params) => void;
let provider: AnalyticsProvider | null = null;
export const setAnalyticsProvider = (p: AnalyticsProvider | null) => void (provider = p);

const DAY_KEY = 'harvest-loop.days';

/** Запуск игры; первый за день — ещё и session_day: какой это день от первого запуска на устройстве (0, 1, 2…). */
export function sessionStart(now = new Date()) {
  track('session_start');
  try {
    const today = Math.floor((now.getTime() - now.getTimezoneOffset() * 60_000) / 86_400_000);
    const [first, last] = (localStorage.getItem(DAY_KEY) ?? `${today},-1`).split(',').map(Number);
    if (last === today) return;
    localStorage.setItem(DAY_KEY, `${first},${today}`);
    track('session_day', { day: Math.max(0, today - first) });
  } catch {
    // Хранилища нет — без дней.
  }
}

export function track(name: EventName, params: Params = {}) {
  buffer.push({ name, params, t: Date.now() });
  if (buffer.length > MAX) buffer.splice(0, buffer.length - MAX);
  try {
    provider?.(name, params);
  } catch {
    // Аналитика не мешает игре.
  }
  if (import.meta.env.DEV && import.meta.env.MODE !== 'test') console.debug('[analytics]', name, params);
}

/** Последние события (отладка, тесты). */
export const recentEvents = (): readonly TrackedEvent[] => buffer;
