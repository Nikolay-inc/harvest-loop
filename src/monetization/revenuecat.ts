// Покупки в приложении через RevenueCat: цены и оплата — App Store и Google Play. Что выдать — iap.ts и rules.ts.
// Нет ключа платформы (config.ts) или магазин не ответил — покупок просто нет, игра работает.
// «Без рекламы» решает право `no_ads` из ответа RevenueCat (он помнит его и без сети), а не отметка в сохранении.

import type { CustomerInfo, PurchasesStoreProduct } from '@revenuecat/purchases-capacitor';
import { Account } from '../cloud/account';
import { isNative, platform } from '../platform';
import { ENTITLEMENT_NO_ADS, PRODUCT_KEYS, productId, setStoreProvider, Store, type StoreProvider } from './iap';
import { REVENUECAT_KEY, type Os } from './config';
import { PRODUCTS } from './rules';

type Sdk = typeof import('@revenuecat/purchases-capacitor');
type Info = Pick<CustomerInfo, 'entitlements' | 'allPurchasedProductIdentifiers' | 'nonSubscriptionTransactions'>;

/** Часы телефона и магазина расходятся: покупка на столько раньше нажатия — ещё новая. */
const SLACK_MS = 2 * 60_000;
const RETRY_MS = 60_000;

/** Google Play может добавить вариант: `…noads:base`. */
const bare = (id: string) => id.split(':')[0];
const keyOf = (id: string) => PRODUCT_KEYS.find((k) => productId(k) === bare(id)) ?? null;

export const ownedFrom = (info: Info) => ({
  noAds: !!info.entitlements.active[ENTITLEMENT_NO_ADS],
  ids: info.allPurchasedProductIdentifiers.map(bare),
  tx: info.nonSubscriptionTransactions.map((x) => ({ id: bare(x.productIdentifier), tx: x.transactionIdentifier, at: Date.parse(x.purchaseDate) || 0 })),
});

/** Магазин отдал прежнюю разовую покупку, а не продал новую (Apple и Google второй раз денег не берут). */
export function isOld(id: string, startedAt: number, info: Info): boolean {
  const key = keyOf(id);
  return !!key && PRODUCTS[key].once && ownedFrom(info).tx.some((x) => x.id === bare(id) && x.at > 0 && x.at < startedAt - SLACK_MS);
}

export function revenueCat(m: Sdk): StoreProvider & { refresh(): Promise<void> } {
  let list: PurchasesStoreProduct[] = [];
  const find = (id: string) => list.find((p) => bare(p.identifier) === id);
  return {
    async refresh() {
      const r = await m.Purchases.getProducts({ productIdentifiers: PRODUCT_KEYS.map(productId), type: m.PRODUCT_CATEGORY.NON_SUBSCRIPTION });
      list = r.products;
    },
    sells: (id) => !!find(id),
    price: (id) => find(id)?.priceString ?? null,
    async purchase(id) {
      const product = find(id);
      if (!product) return { ok: false, reason: 'failed' };
      const at = Date.now();
      try {
        const r = await m.Purchases.purchaseStoreProduct({ product });
        Store.owned(ownedFrom(r.customerInfo));
        const tx = r.transaction?.transactionIdentifier;
        return tx ? { ok: true, tx, old: isOld(id, at, r.customerInfo) } : { ok: false, reason: 'failed' };
      } catch (e) {
        const err = e as { code?: string; userCancelled?: boolean | null };
        if (err.code === m.PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) return { ok: false, reason: 'pending' };
        return { ok: false, reason: err.userCancelled || err.code === m.PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR ? 'cancelled' : 'failed' };
      }
    },
    async restore() {
      const o = ownedFrom((await m.Purchases.restorePurchases()).customerInfo);
      Store.owned(o);
      return o.ids;
    },
  };
}

/** Покупки игрока — под его id из Supabase: вошёл на другом телефоне — «Без рекламы» уже там. */
function followAccount(m: Sdk) {
  let last: string | null = null;
  const sync = async () => {
    const id = Account.user?.id ?? null;
    if (id === last) return;
    last = id;
    try {
      if (id) Store.owned(ownedFrom((await m.Purchases.logIn({ appUserID: id })).customerInfo));
      // Гость при запуске остаётся как есть: выходим, только если игрок вышел сам.
      else if (!(await m.Purchases.isAnonymous()).isAnonymous) Store.owned(ownedFrom((await m.Purchases.logOut()).customerInfo));
    } catch {
      last = id ? null : last; // не вышло — повторим при следующем событии аккаунта
    }
  };
  Account.on((e) => e.type === 'changed' && void sync());
  void sync();
}

/** Вызывать после загрузки сохранения и Account.init(). */
export async function initPurchases(): Promise<void> {
  const os = platform();
  const apiKey = isNative() && os !== 'web' ? REVENUECAT_KEY[os as Os] : '';
  if (!apiKey) return;
  try {
    const m = await import('@revenuecat/purchases-capacitor');
    await m.Purchases.configure({ apiKey });
    await m.Purchases.addCustomerInfoUpdateListener((info) => Store.owned(ownedFrom(info)));
    void m.Purchases.getCustomerInfo().then((r) => Store.owned(ownedFrom(r.customerInfo))).catch(() => undefined);
    followAccount(m);
    const p = revenueCat(m);
    setStoreProvider(p);
    // Товаров нет (нет сети или ещё не заведены в магазине) — лавка скрыта, спрашиваем ещё.
    const ask = async () => {
      await p.refresh().catch(() => undefined);
      if (Store.available()) Store.changed();
      else setTimeout(() => void ask(), RETRY_MS);
    };
    await ask();
  } catch {
    // Магазин не запустился — игра без покупок.
  }
}
