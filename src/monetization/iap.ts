// Покупки (этап 9.2). Сцены знают только `Store`; продаёт «поставщик» — RevenueCat в приложении (revenuecat.ts). В вебе
// и без ответа магазина ничего платного игрок не видит. В разработке `?store=fake` — заглушка: покупка сразу подтверждена,
// денег не списывает. Что внутри покупок и защита от повторной выдачи — rules.ts.

import { track } from '../analytics';
import type { Reward } from '../data/chests';
import { SaveService } from '../state/save';
import { isOffer, shownReward } from './offers';
import { applyPending, applyPurchase, applyRestore, PRODUCTS, setNoAdsRight, type Arrived, type StoreTx } from './rules';

export const PRODUCT_KEYS = ['starter', 'noads', 'gems_s', 'gems_m', 'gems_l', 'offer_s', 'offer_m', 'offer_l'] as const;
export type ProductKey = (typeof PRODUCT_KEYS)[number];

export const productId = (key: ProductKey) => `com.severgames.harvestloop.${key}`;
export const ENTITLEMENT_NO_ADS = 'no_ads';

/** pending — оплату подтвердят позже (наличные, разрешение родителей): выдадим, когда магазин сообщит. */
export type BuyFail = 'cancelled' | 'pending' | 'failed';

export interface StoreProvider {
  /** Есть ли товар в магазине. */
  sells(id: string): boolean;
  /** Цена из магазина в валюте игрока; null — ещё не загружена. */
  price(id: string): string | null;
  /** tx — номер операции в магазине, приходит только после подтверждения оплаты; old — это прежняя разовая покупка. */
  purchase(id: string): Promise<{ ok: true; tx: string; old?: boolean } | { ok: false; reason: BuyFail }>;
  /** ID покупок, которые числятся за игроком. */
  restore(): Promise<string[]>;
}

const fakeOwned = new Set<string>();
let fakeTx = 0;
const FAKE: StoreProvider = {
  sells: () => true,
  price: () => null,
  purchase: async (id) => (fakeOwned.add(id), { ok: true, tx: `fake-${Date.now()}-${++fakeTx}` }),
  restore: async () => [...fakeOwned],
};
const fake = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('store') === 'fake';

let provider: StoreProvider | null = fake ? FAKE : null;
export const setStoreProvider = (p: StoreProvider | null) => void (provider = p);

export type PurchaseResult = { ok: true; reward: Reward } | { ok: false; reason: 'unavailable' | BuyFail };
let busy = false;
const listeners = new Set<() => void>();
/** Выдано не сразу после оплаты — ферма ещё покажет это игроку. */
const arrived: Arrived[] = [];
const keysOf = (ids: string[]) => PRODUCT_KEYS.filter((k) => ids.includes(productId(k)));

export const Store = {
  /** Магазин ответил и в нём есть хоть один товар. */
  available: () => PRODUCT_KEYS.some((k) => Store.sells(k)),
  sells: (key: ProductKey) => !!provider?.sells(productId(key)),
  price: (key: ProductKey) => provider?.price(productId(key)) ?? PRODUCTS[key].price,

  /** Магазин ответил или поменялись права — перерисовать кнопки. Возвращает отписку. */
  onChange(fn: () => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  changed: () => listeners.forEach((fn) => fn()),
  nextArrived: () => arrived.shift(),

  /** Ответ магазина о покупках игрока: право «Без рекламы», модель из набора и то, что оплатили, но не успели выдать. */
  owned(o: { noAds: boolean; ids: string[]; tx: StoreTx[] }) {
    setNoAdsRight(o.noAds);
    const d = SaveService.load();
    // Пока идёт покупка, её выдаёт purchase().
    if (!busy && d.shop.pending.length) SaveService.update((s) => void arrived.push(...applyPending(s, o.tx, Date.now())));
    if (!busy && o.noAds && o.ids.includes(productId('starter')) && !d.shop.starter) SaveService.update((s) => void applyRestore(s, ['starter']));
    Store.changed();
  },

  /** Купить: награда — только после подтверждения магазином. */
  async purchase(key: ProductKey): Promise<PurchaseResult> {
    if (!provider) return { ok: false, reason: 'unavailable' };
    if (busy) return { ok: false, reason: 'cancelled' };
    busy = true;
    track('iap_start', { product: key });
    // Отметка на случай, если приложение закроют во время оплаты или её подтвердят позже.
    // Состав предложения запоминается: таймер может кончиться, пока открыта оплата.
    const at = Date.now();
    const saved = SaveService.load();
    const promised = isOffer(key) ? shownReward(saved, key) : undefined;
    SaveService.update((d) => void (d.shop.pending = [...d.shop.pending.filter((p) => p.key !== key), { key, at, ...(promised ? { reward: promised } : {}) }]));
    const settle = () => SaveService.update((d) => void (d.shop.pending = d.shop.pending.filter((p) => p.key !== key || p.at !== at)));
    try {
      const r = await provider.purchase(productId(key));
      if (!r.ok) {
        if (r.reason !== 'pending') settle();
        track('iap_fail', { product: key, cancelled: r.reason === 'cancelled', pending: r.reason === 'pending' });
        return { ok: false, reason: r.reason };
      }
      let reward: Reward | null = null;
      SaveService.update((d) => {
        if (r.old) {
          applyRestore(d, [key]);
          reward = { coins: 0, boosters: [], tractor: PRODUCTS[key].reward.tractor };
        } else reward = applyPurchase(d, key, r.tx, promised);
      });
      settle();
      track(r.old ? 'iap_restore' : 'iap_done', r.old ? { restored: 1 } : { product: key });
      return reward ? { ok: true, reward } : { ok: false, reason: 'failed' };
    } catch {
      track('iap_fail', { product: key, cancelled: false });
      return { ok: false, reason: 'failed' };
    } finally {
      busy = false;
    }
  },

  /** Восстановить покупки: сколько вернулось; −1 — магазин не ответил. */
  async restore(): Promise<number> {
    if (!provider) return -1;
    try {
      const ids = await provider.restore();
      let n = 0;
      SaveService.update((d) => void (n = applyRestore(d, keysOf(ids))));
      track('iap_restore', { restored: n });
      return n;
    } catch {
      return -1;
    }
  },
};
