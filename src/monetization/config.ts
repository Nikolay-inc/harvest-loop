// Публичные ID рекламы и покупок. Их можно хранить в коде: они и так лежат внутри приложения. Секретные ключи (sk_…, .p8,
// JSON сервисного аккаунта) сюда не класть. ID приложений AdMob — в AndroidManifest.xml и Info.plist, тест
// tests/sdk.test.ts сверяет их с `ADMOB`.

import { Capacitor } from '@capacitor/core';

export type Os = 'android' | 'ios';

export const ADMOB: Record<Os, { app: string; rewarded: string; interstitial: string }> = {
  android: { app: 'ca-app-pub-3850971552291763~7996965855', rewarded: 'ca-app-pub-3850971552291763/6154410303', interstitial: 'ca-app-pub-3850971552291763/5436225006' },
  ios: { app: 'ca-app-pub-3850971552291763~2706119884', rewarded: 'ca-app-pub-3850971552291763/4457351101', interstitial: 'ca-app-pub-3850971552291763/1831187761' },
};
/** Тестовые блоки Google: https://developers.google.com/admob/android/test-ads, …/ios/test-ads. */
export const ADMOB_TEST: Record<Os, { rewarded: string; interstitial: string }> = {
  android: { rewarded: 'ca-app-pub-3940256099942544/5224354917', interstitial: 'ca-app-pub-3940256099942544/1033173712' },
  ios: { rewarded: 'ca-app-pub-3940256099942544/1712485313', interstitial: 'ca-app-pub-3940256099942544/4411468910' },
};

/**
 * Сборка для разработки. Веб-часть у Debug и Release одна, поэтому спрашиваем само приложение: Capacitor ставит `DEBUG`
 * по флагу debuggable (Android) и CAPACITOR_DEBUG из debug.xcconfig (iOS). Боевая реклама в debug-сборке — риск блокировки
 * аккаунта AdMob за «свои» показы.
 */
export const debugBuild = () => Capacitor.DEBUG !== false;

/**
 * Тестовая реклама Google вместо боевой. Включена всегда, кроме сборки для выпуска в магазин (`VITE_ADMOB_TEST=0`:
 * `npm run android:bundle -- --store`, `npm run cap:ios:store`): тестировщики смотрят ролики и нажимают на них, а AdMob
 * считает это недействительным трафиком. Забыли флаг — потеряем показы, а не аккаунт.
 */
export const testAds = () => import.meta.env.VITE_ADMOB_TEST !== '0' || debugBuild();

export const adUnits = (os: Os, test = testAds()) => (test ? ADMOB_TEST : ADMOB)[os];

/** Публичные ключи RevenueCat. Пустой ключ — покупок на этой платформе нет, остальное работает. */
export const REVENUECAT_KEY: Record<Os, string> = {
  android: 'goog_crFATKTDuVccoonFKJbqaAkcfEc',
  ios: 'appl_OMxInGZgbMmBWvNhRWtyRCRgfWI',
};

/** Текст системного запроса ATT на языках игры: `npm run ios:strings` пишет его в ios/App/App/InfoPlist.xcstrings. */
export const ATT_TEXT_KEY = 'att_description';
