// Покупки (этап 9.2). Сцены знают только `Store`; продаёт «поставщик» — RevenueCat в приложении. Пока ключей нет,
// поставщика нет и ничего платного игрок не видит. В разработке `?store=fake` — заглушка: покупка сразу подтверждена,
// денег не списывает. Что внутри покупок и защита от повторной выдачи — rules.ts.
//
// Подключить RevenueCat: пакет @revenuecat/purchases-capacitor, адаптер `StoreProvider` и `setStoreProvider` в main.ts.

import { track } from '../analytics';
import type { Reward } from '../data/chests';
import { SaveService } from '../state/save';
import { applyPurchase, applyRestore, PRODUCTS } from './rules';

export const PRODUCT_KEYS = ['starter', 'noads', 'boosts_s', 'boosts_l', 'coins_s', 'coins_l'] as const;
export type ProductKey = (typeof PRODUCT_KEYS)[number];

export const productId = (key: ProductKey) => `com.severgames.harvestloop.${key}`;
export const ENTITLEMENT_NO_ADS = 'no_ads';

export interface StoreProvider {
  /** Цена из магазина в валюте игрока; null — ещё не загружена. */
  price(id: string): string | null;
  /** tx — номер операции в магазине, приходит только после подтверждения оплаты. */
  purchase(id: string): Promise<{ ok: true; tx: string } | { ok: false; cancelled: boolean }>;
  /** ID разовых покупок, которые числятся за игроком. */
  restore(): Promise<string[]>;
}

const fakeOwned = new Set<string>();
let fakeTx = 0;
const FAKE: StoreProvider = {
  price: () => null,
  purchase: async (id) => (fakeOwned.add(id), { ok: true, tx: `fake-${Date.now()}-${++fakeTx}` }),
  restore: async () => [...fakeOwned],
};
const fake = import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('store') === 'fake';

let provider: StoreProvider | null = fake ? FAKE : null;
export const setStoreProvider = (p: StoreProvider | null) => void (provider = p);

export type PurchaseResult = { ok: true; reward: Reward } | { ok: false; reason: 'unavailable' | 'cancelled' | 'failed' };
let busy = false;

export const Store = {
  available: () => !!provider,
  price: (key: ProductKey) => provider?.price(productId(key)) ?? PRODUCTS[key].price,

  /** Купить: награда — только после подтверждения магазином. */
  async purchase(key: ProductKey): Promise<PurchaseResult> {
    if (!provider) return { ok: false, reason: 'unavailable' };
    if (busy) return { ok: false, reason: 'cancelled' };
    busy = true;
    track('iap_start', { product: key });
    try {
      const r = await provider.purchase(productId(key));
      if (!r.ok) {
        track('iap_fail', { product: key, cancelled: r.cancelled });
        return { ok: false, reason: r.cancelled ? 'cancelled' : 'failed' };
      }
      let reward: Reward | null = null;
      SaveService.update((d) => void (reward = applyPurchase(d, key, r.tx)));
      track('iap_done', { product: key });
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
      SaveService.update((d) => void (n = applyRestore(d, PRODUCT_KEYS.filter((k) => ids.includes(productId(k))))));
      track('iap_restore', { restored: n });
      return n;
    } catch {
      return -1;
    }
  },
};
