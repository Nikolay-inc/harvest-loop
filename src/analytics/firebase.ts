// Firebase в приложениях: статистика (Analytics) и настройки с сервера (Remote Config). Ключи — google-services.json
// и GoogleService-Info.plist в нативных проектах (не в git). В вебе не работает: там статистики нет (site/privacy.html).
// Сбор выключен в AndroidManifest.xml и Info.plist, включает его только эта страница кода: там, где согласие не нужно, —
// сразу, в ЕЭЗ, Британии и Швейцарии — после «да» в форме Google UMP (src/monetization/admob.ts).

import type { FirebaseAnalyticsPlugin } from '@capacitor-firebase/analytics';
import type { FirebaseRemoteConfigPlugin } from '@capacitor-firebase/remote-config';
import { registerPlugin } from '@capacitor/core';
import { setAnalyticsProvider, type EventName, type Params } from '.';
import { statsConsent } from '../monetization/consent';
import { isNative } from '../platform';
import { REMOTE, setRemoteProvider } from './remoteConfig';

// Из пакетов — только типы: их веб-часть тянет npm-пакет firebase, а он нам не нужен.
const FirebaseAnalytics = registerPlugin<FirebaseAnalyticsPlugin>('FirebaseAnalytics');
const FirebaseRemoteConfig = registerPlugin<FirebaseRemoteConfigPlugin>('FirebaseRemoteConfig');

/** Пояса Europe/* вне ЕЭЗ, Британии и Швейцарии — остальные Europe/* требуют согласия. */
const EUROPE_FREE = new Set(
  'Astrakhan Belgrade Chisinau Istanbul Kaliningrad Kiev Kirov Kyiv Minsk Moscow Podgorica Samara Sarajevo Saratov Simferopol Skopje Tirane Tiraspol Ulyanovsk Uzhgorod Volgograd Zaporozhye'.split(' ').map((c) => `Europe/${c}`),
);
/** Части ЕЭЗ с поясами вне Europe/*. */
const EEA_ELSEWHERE = new Set([
  'Africa/Ceuta', 'America/Cayenne', 'America/Guadeloupe', 'America/Marigot', 'America/Martinique', 'Arctic/Longyearbyen', 'Asia/Famagusta', 'Asia/Nicosia',
  'Atlantic/Azores', 'Atlantic/Canary', 'Atlantic/Jan_Mayen', 'Atlantic/Madeira', 'Atlantic/Reykjavik', 'Indian/Mayotte', 'Indian/Reunion',
]);

/** Нужно ли согласие на статистику. Страну берём по часовому поясу; пояс неизвестен — считаем, что нужно. */
export function needsConsent(zone: string | undefined): boolean {
  if (!zone || !zone.includes('/') || zone.startsWith('Etc/')) return true;
  return zone.startsWith('Europe/') ? !EUROPE_FREE.has(zone) : EEA_ELSEWHERE.has(zone);
}

/** Событие игры → событие Firebase; null — не отправлять (`session_start` Firebase считает сама, имя занято). */
export function toFirebase(name: EventName, params: Params): { name: string; params: Record<string, string | number> } | null {
  if (name === 'session_start') return null;
  // Флагов у Firebase нет — 1 и 0; строки длиннее 100 знаков она отбрасывает целиком.
  return { name, params: Object.fromEntries(Object.entries(params).map(([k, v]) => [k, typeof v === 'boolean' ? Number(v) : typeof v === 'string' ? v.slice(0, 100) : v])) };
}

/** Значения, заданные на сервере; остальные ключи не возвращаются — для них числа из кода. */
async function fetchRemote(): Promise<Record<string, unknown>> {
  await FirebaseRemoteConfig.fetchAndActivate();
  const got = await Promise.all(Object.keys(REMOTE).map(async (key) => ({ key, ...(await FirebaseRemoteConfig.getString({ key })) })));
  return Object.fromEntries(got.filter((v) => v.source === 2).map((v) => [v.key, v.value])); // 2 — GetValueSource.Remote
}

/** До `initRemote` и `sessionStart`. Ошибки SDK игре не мешают. */
export function initFirebase(zone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  if (!isNative()) return;
  setRemoteProvider(fetchRemote);
  setStats(!needsConsent(zone));
  // Ответ, данный в прошлые запуски, лежит на устройстве.
  void syncStatsConsent(zone);
}

/** Сверить сбор статистики с ответом в форме согласия; формы ещё не было — решает часовой пояс. */
export async function syncStatsConsent(zone: string | undefined): Promise<void> {
  if (!isNative()) return;
  const answer = await statsConsent().catch(() => null);
  setStats(answer ?? !needsConsent(zone));
}

let stats: boolean | null = null;
function setStats(enabled: boolean) {
  if (stats === enabled) return;
  stats = enabled;
  void FirebaseAnalytics.setEnabled({ enabled }).catch(() => undefined);
  setAnalyticsProvider(
    enabled
      ? (name, params) => {
          const e = toFirebase(name, params);
          if (e) void FirebaseAnalytics.logEvent(e).catch(() => undefined);
        }
      : null,
  );
}
