import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const log: string[] = [];
  const on = new Map<string, () => void>();
  const call = (name: string, value?: unknown) => vi.fn(async () => (log.push(name), value));
  const h = {
    log,
    on,
    os: 'ios' as 'ios' | 'android' | 'web',
    debug: false as boolean | undefined,
    tcf: { purposeConsents: '1111111111', gdprApplies: 1 },
    ad: {
      getTcfConsent: async () => h.tcf,
      requestConsentInfo: vi.fn(),
      showConsentForm: vi.fn(),
      showPrivacyOptionsForm: call('options'),
      trackingAuthorizationStatus: vi.fn(async () => ({ status: 'notDetermined' })),
      requestTrackingAuthorization: call('att'),
      initialize: call('init'),
      prepareRewardVideoAd: vi.fn(async (o: { adId: string }) => void log.push(`load ${o.adId}`)),
      prepareInterstitial: vi.fn(async (o: { adId: string }) => void log.push(`load ${o.adId}`)),
      showRewardVideoAd: vi.fn(async (): Promise<void> => undefined),
      showInterstitial: vi.fn(async () => undefined),
      addListener: vi.fn(async (e: string, fn: () => void) => (on.set(e, fn), { remove: async () => void on.delete(e) })),
    },
    setEnabled: vi.fn(async () => undefined),
  };
  return h;
});
vi.mock('@capacitor/core', () => ({ Capacitor: { get DEBUG() { return h.debug; } }, registerPlugin: () => ({ setEnabled: h.setEnabled, logEvent: async () => undefined }) }));
vi.mock('../src/platform', () => ({ isNative: () => h.os !== 'web', platform: () => h.os, WEB_URL: '', LEGAL_URL: '' }));
vi.mock('@capacitor-community/admob', () => ({
  AdMob: h.ad,
  AdmobConsentStatus: { REQUIRED: 'REQUIRED' },
  AdmobConsentDebugGeography: { EEA: 1 },
  MaxAdContentRating: { ParentalGuidance: 'PG' },
  RewardAdPluginEvents: { Dismissed: 'r-closed', FailedToShow: 'r-failed', Rewarded: 'r-reward' },
  InterstitialAdPluginEvents: { Dismissed: 'i-closed', FailedToShow: 'i-failed' },
}));

import { LANGS } from '../src/i18n';
import { ADMOB, ADMOB_TEST, adUnits, ATT_TEXT_KEY, REVENUECAT_KEY } from '../src/monetization/config';
import { statsFromTcf } from '../src/monetization/consent';
import { productId, setStoreProvider, Store } from '../src/monetization/iap';
import { isOld, ownedFrom } from '../src/monetization/revenuecat';
import { adsRemoved, applyPending, onSale, setNoAdsRight } from '../src/monetization/rules';
import { emptySave, migrate, SaveService } from '../src/state/save';

const read = (p: string) => readFileSync(p, 'utf8');
const NOW = Date.parse('2026-12-23T12:00:00Z');

describe('ID и ключи', () => {
  it('ID приложений AdMob в нативных проектах — те же, что в коде', () => {
    // Генератор иконок переносит атрибуты по строкам — пробелы не важны.
    expect(read('android/app/src/main/AndroidManifest.xml').replace(/\s+/g, ' ')).toContain(`android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="${ADMOB.android.app}"`);
    expect(read('ios/App/App/Info.plist')).toMatch(new RegExp(`GADApplicationIdentifier</key>\\s*<string>${ADMOB.ios.app}<`));
    expect(read('ios/App/App/Info.plist').match(/\.skadnetwork<\/string>/g)!.length).toBeGreaterThanOrEqual(50);
  });
  it('боевая реклама — только в сборке для магазина; тестировщикам, в debug и неизвестной сборке — тестовая', () => {
    for (const os of ['android', 'ios'] as const) {
      h.debug = false;
      for (const v of [undefined, '', '1']) {
        vi.stubEnv('VITE_ADMOB_TEST', v);
        expect(adUnits(os)).toBe(ADMOB_TEST[os]);
      }
      vi.stubEnv('VITE_ADMOB_TEST', '0');
      expect(adUnits(os)).toBe(ADMOB[os]);
      for (const d of [true, undefined]) {
        h.debug = d;
        expect(adUnits(os)).toBe(ADMOB_TEST[os]);
      }
      expect(ADMOB_TEST[os].rewarded).toContain('3940256099942544');
    }
    vi.unstubAllEnvs();
  });
  it('ключи RevenueCat — публичные; удалённых и секретных в репозитории нет', () => {
    expect(REVENUECAT_KEY.android).toMatch(/^goog_\w{20,}$/);
    expect(REVENUECAT_KEY.ios).toMatch(/^appl_\w{20,}$/);
    // Искомое собрано из частей, чтобы тест не нашёл сам себя.
    const bad = [['sb_sec', 'ret_[A-Za-z0-9]{8}'], ['BEGIN PRIV', 'ATE KEY']].map((p) => p.join('')).join('|');
    const found = execSync(`git grep -lE "${bad}" -- . ":!package-lock.json" || true`).toString().trim();
    expect(found).toBe('');
    // Ключи RevenueCat в репозитории — только действующие.
    const keys = execSync(`git grep -hoE "(goog|appl)_[A-Za-z0-9]{20,}" -- . ":!package-lock.json" || true`).toString().trim().split('\n');
    expect([...new Set(keys)].sort()).toEqual([REVENUECAT_KEY.ios, REVENUECAT_KEY.android].sort());
  });
  it('запрос отслеживания переведён на все языки игры', () => {
    const { strings } = JSON.parse(read('ios/App/App/InfoPlist.xcstrings'));
    const loc = strings.NSUserTrackingUsageDescription.localizations;
    for (const l of LANGS) expect(loc[l]?.stringUnit.value, l).toBe(JSON.parse(read(`src/i18n/${l}.json`))[ATT_TEXT_KEY]);
    expect(read('ios/App/App/Info.plist')).toContain(loc.en.stringUnit.value);
  });
});

describe('согласие и запуск рекламы', () => {
  const info = (over = {}) => ({ status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false, privacyOptionsRequirementStatus: 'REQUIRED', ...over });
  const start = async (zone: string) => {
    vi.resetModules();
    const ads = await import('../src/monetization/ads');
    const admob = await import('../src/monetization/admob');
    await admob.startAds(Date.now(), zone);
    return { ads, admob };
  };
  beforeEach(() => {
    vi.clearAllMocks();
    h.log.length = 0;
    h.os = 'ios';
    h.debug = false;
    h.tcf = { purposeConsents: '1111111111', gdprApplies: 1 };
    h.ad.requestConsentInfo.mockImplementation(async () => (h.log.push('info'), info()));
    h.ad.showConsentForm.mockImplementation(async () => (h.log.push('form'), info({ status: 'OBTAINED', canRequestAds: true })));
  });

  it('порядок: согласие, форма, ATT, SDK, загрузка боевых блоков', async () => {
    vi.stubEnv('VITE_ADMOB_TEST', '0'); // сборка для магазина
    const { ads, admob } = await start('Europe/Berlin');
    await vi.waitFor(() => expect(ads.Ads.rewardedReady('continue')).toBe(true));
    expect(h.log).toEqual(['info', 'form', 'att', 'init', `load ${ADMOB.ios.rewarded}`, `load ${ADMOB.ios.interstitial}`]);
    expect(admob.adPrivacyAvailable()).toBe(true);
    expect(h.setEnabled).toHaveBeenLastCalledWith({ enabled: true });
    await admob.startAds();
    expect(h.ad.initialize, 'второй раз не запускается').toHaveBeenCalledTimes(1);
    vi.unstubAllEnvs();
  });
  it('согласия нет — ни одного рекламного запроса', async () => {
    h.ad.showConsentForm.mockResolvedValue(info());
    h.tcf = { purposeConsents: '0000000000', gdprApplies: 1 };
    const { ads } = await start('Europe/Berlin');
    expect(h.log).toEqual(['info']);
    expect(ads.Ads.rewardedReady('continue')).toBe(false);
  });
  it('ответ о согласии не пришёл: в Европе ждём, в остальных странах реклама работает', async () => {
    h.ad.requestConsentInfo.mockRejectedValue(new Error('offline'));
    await start('Europe/Berlin');
    expect(h.ad.initialize).not.toHaveBeenCalled();
    h.os = 'android';
    await start('Asia/Almaty');
    expect(h.ad.initialize).toHaveBeenCalledTimes(1);
    expect(h.log, 'на Android ATT нет').not.toContain('att');
  });
  it('в вебе рекламы нет', async () => {
    h.os = 'web';
    await start('Asia/Almaty');
    expect(h.ad.requestConsentInfo).not.toHaveBeenCalled();
  });
  it('награда — только если ролик досмотрен; потом грузится следующий', async () => {
    const { ads } = await start('Asia/Almaty');
    await vi.waitFor(() => expect(ads.Ads.rewardedReady('continue')).toBe(true));
    h.ad.showRewardVideoAd.mockImplementation(async () => void h.on.get('r-closed')!());
    expect(await ads.Ads.showRewarded('continue')).toBe(false);
    h.ad.showRewardVideoAd.mockImplementation(async () => (h.on.get('r-reward')!(), h.on.get('r-closed')!()));
    await vi.waitFor(() => expect(ads.Ads.rewardedReady('continue')).toBe(true));
    expect(await ads.Ads.showRewarded('continue')).toBe(true);
    h.ad.showRewardVideoAd.mockImplementation(async () => void h.on.get('r-failed')!());
    await vi.waitFor(() => expect(ads.Ads.rewardedReady('continue')).toBe(true));
    expect(await ads.Ads.showRewarded('continue')).toBe(false);
    expect(h.on.size, 'слушатели сняты').toBe(0);
  });
  it('статистика: нужны хранение и измерение контента; GDPR не действует — можно', () => {
    expect(statsFromTcf({ purposeConsents: '1000000100', gdprApplies: 1 })).toBe(true);
    expect(statsFromTcf({ purposeConsents: '1000000000', gdprApplies: 1 })).toBe(false);
    expect(statsFromTcf({ purposeConsents: '', gdprApplies: 0 })).toBe(true);
    expect(statsFromTcf({ purposeConsents: '', gdprApplies: 1 })).toBeNull();
    expect(statsFromTcf({ purposeConsents: '', gdprApplies: -1 })).toBeNull();
  });
});

describe('RevenueCat', () => {
  const customer = (ids: string[], noAds: boolean, at = NOW) =>
    ({ entitlements: { active: noAds ? { no_ads: {} } : {} }, allPurchasedProductIdentifiers: ids, nonSubscriptionTransactions: ids.map((id, i) => ({ productIdentifier: id, transactionIdentifier: `t${i}`, purchaseDate: new Date(at).toISOString(), purchaseToken: null })) }) as unknown as Parameters<typeof ownedFrom>[0];
  beforeEach(() => SaveService.replace(emptySave()));
  afterEach(() => (setNoAdsRight(null), setStoreProvider(null)));

  it('рекламу выключает право no_ads, а не отметка в сохранении', () => {
    const d = emptySave();
    d.shop.noAds = true;
    expect(adsRemoved(d), 'магазин ещё не ответил').toBe(true);
    Store.owned(ownedFrom(customer([], false)));
    expect(adsRemoved(d), 'деньги вернули').toBe(false);
    expect(onSale(d, 'noads', NOW)).toBe(true);
    Store.owned(ownedFrom(customer([productId('noads')], true)));
    expect(adsRemoved(emptySave())).toBe(true);
  });
  it('набор с другого устройства возвращает модель, но не монеты', () => {
    const c = SaveService.load().coins;
    Store.owned(ownedFrom(customer([`${productId('starter')}:base`], true)));
    expect(SaveService.load().tractorsOwned).toContain('red');
    expect(SaveService.load().coins).toBe(c);
  });
  it('оплата подтвердилась позже: выдаётся один раз, чужие и старые операции — нет', async () => {
    setStoreProvider({ sells: () => true, price: () => null, purchase: async () => ({ ok: false, reason: 'pending' }), restore: async () => [] });
    const c = SaveService.load().gems;
    expect(await Store.purchase('gems_s')).toEqual({ ok: false, reason: 'pending' });
    expect(SaveService.load().shop.pending).toHaveLength(1);
    Store.owned(ownedFrom(customer([productId('gems_s')], false, Date.now() - 3_600_000)));
    expect(SaveService.load().gems, 'старая покупка').toBe(c);
    for (let i = 0; i < 2; i++) Store.owned(ownedFrom(customer([productId('gems_s')], false, Date.now() + 1000)));
    expect(SaveService.load().gems).toBe(c + 60);
    expect(SaveService.load().shop.pending).toHaveLength(0);
    expect([Store.nextArrived()?.key, Store.nextArrived()]).toEqual(['gems_s', undefined]);
  });
  it('отмена снимает отметку, без ответа месяц — тоже', async () => {
    setStoreProvider({ sells: () => true, price: () => null, purchase: async () => ({ ok: false, reason: 'cancelled' }), restore: async () => [] });
    await Store.purchase('gems_s');
    expect(SaveService.load().shop.pending).toEqual([]);
    const d = emptySave();
    d.shop.pending = [{ key: 'gems_s', at: NOW }];
    applyPending(d, [], NOW + 86_400_000);
    expect(d.shop.pending).toHaveLength(1);
    expect(migrate(JSON.parse(JSON.stringify(d))).shop.pending).toEqual(d.shop.pending);
    applyPending(d, [], NOW + 31 * 86_400_000);
    expect(d.shop.pending).toHaveLength(0);
  });
  it('повторная разовая покупка — это восстановление: монеты набора второй раз не приходят', async () => {
    expect(isOld(productId('starter'), NOW, customer([productId('starter')], true, NOW - 86_400_000))).toBe(true);
    expect(isOld(productId('starter'), NOW, customer([productId('starter')], true, NOW + 5000))).toBe(false);
    expect(isOld(productId('gems_s'), NOW, customer([productId('gems_s')], false, NOW - 86_400_000)), 'расходуемая').toBe(false);
    setStoreProvider({ sells: () => true, price: () => null, purchase: async () => ({ ok: true, tx: 'old', old: true }), restore: async () => [] });
    const c = SaveService.load().coins;
    expect((await Store.purchase('starter')).ok).toBe(true);
    expect(SaveService.load().coins).toBe(c);
    expect(SaveService.load().shop.starter).toBe(true);
  });
  it('товара нет в магазине — он не продаётся, магазин пуст — лавки нет', () => {
    setStoreProvider({ sells: (id) => id === productId('gems_s'), price: () => null, purchase: async () => ({ ok: false, reason: 'failed' }), restore: async () => [] });
    expect([Store.available(), Store.sells('gems_s'), Store.sells('starter')]).toEqual([true, true, false]);
    setStoreProvider({ sells: () => false, price: () => null, purchase: async () => ({ ok: false, reason: 'failed' }), restore: async () => [] });
    expect(Store.available()).toBe(false);
  });
});
