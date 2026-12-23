// Правила рекламы и покупок без SDK и без Phaser (этап 9) — чистые функции над SaveData, тест tests/monetization.test.ts.
// Числа — AD_RULES и SHOP_RULES (этап 11 подменит их из Remote Config).

import { grant, type Reward } from '../data/chests';
import { GEMS } from '../data/gems';
import type { TractorId } from '../data/tractors';
import { farmNow } from '../farm/clock';
import type { SaveData } from '../state/save';
import type { ProductKey } from './iap';

export type RewardPlace = 'double_harvest' | 'continue' | 'speed_up' | 'free_booster' | 'gems';

const MIN = 60_000;
const HOUR = 60 * MIN;

export const AD_RULES = {
  /** Флаг Remote Config: межуровневую рекламу можно выключить без обновления. */
  interstitials_enabled: true,
  fromLevel: 15,
  /** С какого уровня запускается реклама и спрашивается согласие: раньше игроку мешали бы окна посреди обучения. */
  consentLevel: 5,
  /** Не чаще раза в столько побед и столько времени. */
  everyWins: 3,
  gapMs: 3 * MIN,
  /** После ролика за награду и в начале захода — без рекламы. */
  afterRewardedMs: 2 * MIN,
  graceMs: 3 * MIN,
  /** Роликов за награду в день: всего и по местам. */
  daily: 12,
  places: { double_harvest: 5, continue: 5, speed_up: 5, free_booster: 1, gems: 1 } as Record<RewardPlace, number>,
};

export const SHOP_RULES = {
  /** Стартовый набор: после 5-го уровня, на 48 часов. */
  starterLevel: 6,
  starterMs: 48 * HOUR,
  /** «Без рекламы» — мягкое предложение после 3-й межуровневой, не чаще раза в 2 дня. */
  offerAfter: 3,
  offerEveryMs: 48 * HOUR,
};

// ── Ролики за награду ─────────────────────────────────────────────────────────────────────────────────────────

const used = (d: SaveData, day: string) => (d.shop.ads.day === day ? d.shop.ads.places : {});

/** Сколько роликов ещё можно сегодня в этом месте. */
export function rewardedLeft(d: SaveData, place: RewardPlace, day: string): number {
  const u = used(d, day);
  const all = Object.values(u).reduce((s, n) => s + n, 0);
  return Math.max(0, Math.min(AD_RULES.daily - all, AD_RULES.places[place] - (u[place] ?? 0)));
}

export function recordRewarded(d: SaveData, place: RewardPlace, day: string, now: number) {
  const u = { ...used(d, day) };
  u[place] = (u[place] ?? 0) + 1;
  Object.assign(d.shop.ads, { day, places: u, lastRewarded: now });
}

// ── Межуровневая ──────────────────────────────────────────────────────────────────────────────────────────────

/** Право `no_ads` по ответу магазина; null — магазин ещё не отвечал (или его нет). */
let noAdsRight: boolean | null = null;
export const setNoAdsRight = (v: boolean | null) => void (noAdsRight = v);

/** Куплено ли «Без рекламы». Решает магазин; отметка в сохранении — только пока он не ответил. */
export const adsRemoved = (d: SaveData) => noAdsRight ?? (d.shop.noAds || d.shop.starter);

/** Уровень пройден (проигрыши не считаются — после них рекламы не бывает). */
export function recordWin(d: SaveData) {
  d.shop.ads.wins++;
}

export function interstitialDue(d: SaveData, level: number, now: number, sessionStart: number): boolean {
  const a = d.shop.ads;
  if (!AD_RULES.interstitials_enabled || adsRemoved(d) || level < AD_RULES.fromLevel || a.wins < AD_RULES.everyWins) return false;
  return now - a.lastInter >= AD_RULES.gapMs && now - a.lastRewarded >= AD_RULES.afterRewardedMs && now - sessionStart >= AD_RULES.graceMs;
}

export function recordInterstitial(d: SaveData, now: number) {
  Object.assign(d.shop.ads, { wins: 0, lastInter: now, shown: d.shop.ads.shown + 1 });
}

/** Пора ли мягко предложить «Без рекламы». */
export const noAdsOfferDue = (d: SaveData, now: number) => !adsRemoved(d) && d.shop.ads.shown >= SHOP_RULES.offerAfter && now - d.shop.offerAt >= SHOP_RULES.offerEveryMs;

// ── Покупки ───────────────────────────────────────────────────────────────────────────────────────────────────

export const STARTER_TRACTOR: TractorId = 'red';
/** Что внутри покупки. */
export const PRODUCTS: Record<ProductKey, { price: string; once: boolean; reward: Reward; noAds?: boolean }> = {
  starter: { price: '$3.99', once: true, noAds: true, reward: { coins: 1000, boosters: [], gems: GEMS.packs.starter, tractor: STARTER_TRACTOR } },
  noads: { price: '$4.99', once: true, noAds: true, reward: { coins: 0, boosters: [] } },
  gems_s: { price: '$0.99', once: false, reward: { coins: 0, boosters: [], gems: GEMS.packs.gems_s } },
  gems_m: { price: '$2.99', once: false, reward: { coins: 0, boosters: [], gems: GEMS.packs.gems_m } },
  gems_l: { price: '$6.99', once: false, reward: { coins: 0, boosters: [], gems: GEMS.packs.gems_l } },
  // Персональные предложения: здесь — состав по умолчанию, настоящий приходит из offers.ts.
  offer_s: { price: '$0.99', once: false, reward: { coins: 500, boosters: [], gems: 100 } },
  offer_m: { price: '$2.99', once: false, reward: { coins: 1500, boosters: [], gems: 300 } },
  offer_l: { price: '$3.99', once: false, reward: { coins: 2500, boosters: [], gems: 450 } },
};

const owns = (d: SaveData, key: ProductKey) => (key === 'starter' ? d.shop.starter : key === 'noads' ? d.shop.noAds : false);

/** Продаётся ли сейчас: разовые — один раз, «Без рекламы» не нужна владельцу набора, набор — пока идёт таймер. */
export function onSale(d: SaveData, key: ProductKey, now: number): boolean {
  if (key === 'starter') return !d.shop.starter && d.shop.starterUntil > now;
  if (key === 'noads') return !adsRemoved(d);
  if (key.startsWith('offer_')) return d.offer.key === key && d.offer.expiresAt > now;
  return true;
}

/**
 * Выдать подтверждённую магазином покупку. Одна и та же операция (tx) выдаётся один раз — даже если подтверждение
 * пришло дважды или на другом устройстве. null — уже выдана. promised — состав, который видел игрок (предложение).
 */
export function applyPurchase(d: SaveData, key: ProductKey, tx: string, promised?: Reward, now = farmNow()): Reward | null {
  // «Без рекламы» после возврата денег можно купить снова, поэтому её отметка не мешает.
  if (d.shop.tx.includes(tx) || (key === 'starter' && d.shop.starter)) return null;
  d.shop.tx = [...d.shop.tx, tx].slice(-100);
  // Товар из старой версии (набор монет, оплаченный до обновления): выдавать нечего, но и падать нельзя.
  if (!PRODUCTS[key]) return null;
  const reward = promised ?? PRODUCTS[key].reward;
  // Любая покупка — пауза в предложениях; куплено само предложение — оно снято.
  Object.assign(d.offer, { lastPurchaseAt: now, spent: d.offer.spent + Math.round(Number(PRODUCTS[key].price.slice(1)) * 100), dismissStreak: 0 });
  if (d.offer.key === key) Object.assign(d.offer, { key: '', reward: null });
  if (key === 'starter') d.shop.starter = true;
  if (key === 'noads') d.shop.noAds = true;
  grant(d, reward, 'iap');
  if (reward.gems) d.shop.gems[tx] = reward.gems;
  return reward;
}

export interface StoreTx {
  id: string;
  tx: string;
  at: number;
}
export interface Arrived {
  key: ProductKey;
  reward: Reward;
}
/** Столько ждём подтверждения отложенной оплаты. */
const PENDING_MS = 30 * 24 * HOUR;

/**
 * Начатые покупки, итога которых игра не увидела: приложение закрыли во время оплаты или её подтвердили позже. Выдаём то,
 * что магазин записал после нажатия «Купить». Возвращает, что выдано.
 */
export function applyPending(d: SaveData, list: StoreTx[], now: number): Arrived[] {
  const got: Arrived[] = [];
  d.shop.pending = d.shop.pending.filter(({ key, at, reward }) => {
    const x = list.find((x) => x.id.endsWith(`.${key}`) && x.at >= at - 2 * MIN && !d.shop.tx.includes(x.tx));
    const r = x && applyPurchase(d, key as ProductKey, x.tx, reward);
    if (r) got.push({ key: key as ProductKey, reward: r });
    return !x && now - at < PENDING_MS;
  });
  return got;
}

/** Восстановление разовых покупок: права и модель возвращаются, монеты и клевер — нет. Сколько вернулось нового. */
export function applyRestore(d: SaveData, keys: ProductKey[]): number {
  let n = 0;
  for (const key of keys) {
    if (!PRODUCTS[key].once || owns(d, key)) continue;
    n++;
    if (key === 'starter') {
      d.shop.starter = true;
      if (!d.tractorsOwned.includes(STARTER_TRACTOR)) d.tractorsOwned.push(STARTER_TRACTOR);
    } else d.shop.noAds = true;
  }
  return n;
}

/** Запустить таймер стартового набора; true — запущен сейчас. */
export function startStarter(d: SaveData, now: number): boolean {
  if (d.shop.starterUntil || adsRemoved(d) || d.level < SHOP_RULES.starterLevel) return false;
  d.shop.starterUntil = now + SHOP_RULES.starterMs;
  return true;
}
