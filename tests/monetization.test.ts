import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hurry, waitLeft } from '../src/farm/farm';
import { Ads, setAdProvider, type AdProvider } from '../src/monetization/ads';
import { productId, setStoreProvider, Store, type ProductKey, type StoreProvider } from '../src/monetization/iap';
import { AD_RULES, applyPurchase, applyRestore, interstitialDue, noAdsOfferDue, onSale, PRODUCTS, recordInterstitial, recordRewarded, recordWin, rewardedLeft, SHOP_RULES, startStarter } from '../src/monetization/rules';
import { mergeSaves, toCloudPayload } from '../src/state/merge';
import { emptySave, migrate, SaveService } from '../src/state/save';

const NOW = Date.parse('2026-12-22T12:00:00Z');
const DAY = '2026-12-22';

describe('ролики за награду', () => {
  it('лимит места и общий лимит дня, на следующий день — снова', () => {
    const d = emptySave();
    expect(rewardedLeft(d, 'free_booster', DAY)).toBe(1);
    recordRewarded(d, 'free_booster', DAY, NOW);
    expect(rewardedLeft(d, 'free_booster', DAY)).toBe(0);
    expect(rewardedLeft(d, 'free_booster', '2026-12-23')).toBe(1);
    for (let i = 0; i < 5; i++) recordRewarded(d, 'continue', DAY, NOW);
    for (let i = 0; i < 5; i++) recordRewarded(d, 'speed_up', DAY, NOW);
    expect(rewardedLeft(d, 'double_harvest', DAY)).toBe(AD_RULES.daily - 11);
  });
  it('клевер за ролик — раз в день', () => {
    const d = emptySave();
    const left = [0, 1].map(() => {
      const n = rewardedLeft(d, 'gems', DAY);
      if (n) recordRewarded(d, 'gems', DAY, NOW);
      return n;
    });
    expect(left).toEqual([1, 0]);
    expect(rewardedLeft(d, 'gems', '2026-12-23')).toBe(1);
  });
});

describe('межуровневая реклама', () => {
  const ready = () => {
    const d = emptySave();
    for (let i = 0; i < 3; i++) recordWin(d);
    return d;
  };
  it('с 15-го уровня, раз в 3 победы и 3 минуты, не сразу после входа и ролика', () => {
    const d = ready();
    expect(interstitialDue(d, 14, NOW, 0)).toBe(false);
    expect(interstitialDue(d, 15, NOW, 0)).toBe(true);
    expect(interstitialDue(d, 15, NOW, NOW - 60_000), 'начало захода').toBe(false);
    recordInterstitial(d, NOW);
    expect(interstitialDue(d, 16, NOW + 10 * 60_000, 0), 'побед ещё нет').toBe(false);
    for (let i = 0; i < 3; i++) recordWin(d);
    expect(interstitialDue(d, 18, NOW + 60_000, 0), 'рано').toBe(false);
    expect(interstitialDue(d, 18, NOW + 3 * 60_000, 0)).toBe(true);
    recordRewarded(d, 'continue', DAY, NOW + 2.5 * 60_000);
    expect(interstitialDue(d, 18, NOW + 3 * 60_000, 0), 'после ролика').toBe(false);
  });
  it('флаг и покупка «Без рекламы» её выключают', () => {
    const d = ready();
    AD_RULES.interstitials_enabled = false;
    expect(interstitialDue(d, 20, NOW, 0)).toBe(false);
    AD_RULES.interstitials_enabled = true;
    d.shop.starter = true;
    expect(interstitialDue(d, 20, NOW, 0)).toBe(false);
  });
  it('«Без рекламы» предлагаем после 3-й, не чаще раза в 2 дня', () => {
    const d = emptySave();
    d.shop.ads.shown = 2;
    expect(noAdsOfferDue(d, NOW)).toBe(false);
    d.shop.ads.shown = 3;
    expect(noAdsOfferDue(d, NOW)).toBe(true);
    d.shop.offerAt = NOW;
    expect(noAdsOfferDue(d, NOW + SHOP_RULES.offerEveryMs - 1)).toBe(false);
    expect(noAdsOfferDue(d, NOW + SHOP_RULES.offerEveryMs)).toBe(true);
  });
});

describe('покупки', () => {
  it('набор: содержимое плана, один раз, выключает рекламу', () => {
    const d = emptySave();
    const was = structuredClone(d);
    expect(applyPurchase(d, 'starter', 't1')).not.toBeNull();
    expect(d.coins - was.coins).toBe(1000);
    expect(d.gems - was.gems).toBe(150);
    expect(d.boosters).toEqual(was.boosters);
    expect(d.tractorsOwned).toContain('red');
    expect(applyPurchase(d, 'starter', 't2')).toBeNull();
    expect(onSale(d, 'noads', NOW)).toBe(false);
  });
  it('одна операция выдаётся один раз, расходуемые — сколько куплено', () => {
    const d = emptySave();
    applyPurchase(d, 'gems_s', 'a');
    expect(applyPurchase(d, 'gems_s', 'a')).toBeNull();
    applyPurchase(d, 'gems_s', 'b');
    expect(d.gems).toBe(120);
  });
  it('наборы клевера: 60, 200 и 500, чем больше — тем дешевле штука', () => {
    const rate = (['gems_s', 'gems_m', 'gems_l'] as const).map((k) => PRODUCTS[k].reward.gems! / Number(PRODUCTS[k].price.slice(1)));
    expect((['gems_s', 'gems_m', 'gems_l'] as const).map((k) => PRODUCTS[k].reward.gems)).toEqual([60, 200, 500]);
    expect(rate[0] < rate[1] && rate[1] < rate[2]).toBe(true);
  });
  it('товар старой версии ничего не ломает', () => {
    const d = emptySave();
    const was = structuredClone(d);
    expect(applyPurchase(d, 'coins_s' as ProductKey, 'x')).toBeNull();
    expect([d.coins, d.gems, d.boosters]).toEqual([was.coins, was.gems, was.boosters]);
  });
  it('восстановление возвращает права и модель, но не монеты', () => {
    const d = emptySave();
    const c = d.coins;
    expect(applyRestore(d, ['starter', 'gems_l'])).toBe(1);
    expect([d.coins, d.gems]).toEqual([c, 0]);
    expect(d.shop.starter && d.tractorsOwned.includes('red')).toBe(true);
    expect(applyRestore(d, ['starter'])).toBe(0);
  });
  it('таймер набора: с 6-го уровня, 48 часов, один раз', () => {
    const d = emptySave();
    d.level = 5;
    expect(startStarter(d, NOW)).toBe(false);
    d.level = 6;
    expect(startStarter(d, NOW)).toBe(true);
    expect(onSale(d, 'starter', NOW + 47 * 3_600_000)).toBe(true);
    expect(onSale(d, 'starter', NOW + 48 * 3_600_000)).toBe(false);
    expect(startStarter(d, NOW + 1e10)).toBe(false);
  });
  it('купленное переживает миграцию и слияние со старым облаком', () => {
    const local = emptySave(new Date(NOW));
    applyPurchase(local, 'noads', 't1');
    const cloud = { ...emptySave(new Date(NOW + 1000)) };
    const m = mergeSaves(local, toCloudPayload(cloud));
    expect(m.shop.noAds).toBe(true);
    expect(m.shop.tx).toContain('t1');
    expect(migrate({ version: 3, level: 4 }).shop).toEqual(emptySave().shop);
    expect(migrate(JSON.parse(JSON.stringify(local))).shop).toEqual(local.shop);
  });
});

describe('поставщики SDK', () => {
  beforeEach(() => {
    SaveService.replace(emptySave());
    setAdProvider(null);
    setStoreProvider(null);
  });
  it('без ключей ничего платного и рекламного нет', async () => {
    expect(Ads.rewardedReady('continue')).toBe(false);
    expect(await Ads.showRewarded('continue')).toBe(false);
    expect(await Ads.afterWin(50)).toBe(false);
    expect(Store.available()).toBe(false);
    expect(await Store.purchase('gems_s')).toEqual({ ok: false, reason: 'unavailable' });
  });
  it('недосмотренный или упавший ролик награды не даёт и лимит не тратит', async () => {
    const p: AdProvider = { rewardedLoaded: () => true, showRewarded: vi.fn().mockResolvedValueOnce(false).mockRejectedValueOnce(new Error('sdk')).mockResolvedValue(true), interstitialLoaded: () => true, showInterstitial: async () => true };
    setAdProvider(p);
    expect(await Ads.showRewarded('free_booster')).toBe(false);
    expect(await Ads.showRewarded('free_booster')).toBe(false);
    expect(await Ads.showRewarded('free_booster')).toBe(true);
    expect(Ads.rewardedReady('free_booster')).toBe(false);
  });
  it('строка с роликом: нет загруженного — не показываем, лимит вышел — показываем «завтра»', async () => {
    let loaded = false;
    expect(Ads.offered('free_booster')).toBe(false);
    setAdProvider({ rewardedLoaded: () => loaded, showRewarded: async () => true, interstitialLoaded: () => false, showInterstitial: async () => false });
    expect(Ads.offered('free_booster')).toBe(false);
    loaded = true;
    expect(Ads.offered('free_booster')).toBe(true);
    expect(await Ads.showRewarded('free_booster')).toBe(true);
    loaded = false;
    expect(Ads.offered('free_booster')).toBe(true);
    expect(Ads.rewardedReady('free_booster')).toBe(false);
  });
  it('отмена оплаты ничего не выдаёт, подтверждение — выдаёт', async () => {
    const p: StoreProvider = { sells: () => true, price: () => '3,99 €', purchase: vi.fn().mockResolvedValueOnce({ ok: false, reason: 'cancelled' }).mockResolvedValue({ ok: true, tx: 'x1' }), restore: async () => [productId('noads')] };
    setStoreProvider(p);
    expect(await Store.purchase('gems_l')).toEqual({ ok: false, reason: 'cancelled' });
    expect(SaveService.load().gems).toBe(0);
    expect((await Store.purchase('gems_l')).ok).toBe(true);
    expect(SaveService.load().gems).toBe(500);
    expect(Store.price('starter')).toBe('3,99 €');
    expect(await Store.restore()).toBe(1);
    expect(SaveService.load().shop.noAds).toBe(true);
  });
});

it('ускорение: текущий цикл готов сразу, пустой грядке нечего ускорять', () => {
  const d = emptySave();
  d.buildings.push({ id: 'b1', type: 'coop', x: 6, y: 6, lv: 1, t0: 0, jobs: [{ g: 'egg', n: 3, end: NOW + 600_000 }] });
  const b = d.buildings[d.buildings.length - 1];
  expect(waitLeft(b, NOW + 1000)).toBeGreaterThan(0);
  expect(hurry(d, 'b1', NOW + 1000)).toBe(true);
  expect(hurry(d, 's1', NOW)).toBe(false);
  expect(waitLeft(b, NOW + 1000)).toBe(0);
});
