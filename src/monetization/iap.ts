// Покупки — заглушка до этапа 9.2 (RevenueCat, entitlement no_ads). ID продуктов — из плана, раздел «Монетизация».
// Пока магазин «недоступен»: покупка не проходит, восстанавливать нечего.

export const PRODUCT_KEYS = ['starter', 'noads', 'boosts_s', 'boosts_l', 'coins_s', 'coins_l'] as const;
export type ProductKey = (typeof PRODUCT_KEYS)[number];

export const productId = (key: ProductKey) => `com.severgames.harvestloop.${key}`;
export const ENTITLEMENT_NO_ADS = 'no_ads';

export type PurchaseResult = { ok: true } | { ok: false; reason: 'unavailable' | 'cancelled' | 'failed' };

export interface StoreApi {
  available(): boolean;
  purchase(key: ProductKey): Promise<PurchaseResult>;
  restore(): Promise<ProductKey[]>;
}

export const Store: StoreApi = {
  available: () => false,
  purchase: async () => ({ ok: false, reason: 'unavailable' }),
  restore: async () => [],
};
