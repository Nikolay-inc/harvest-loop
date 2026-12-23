// AdMob в приложении. Порядок запуска: согласие Google UMP (GDPR, пояснение IDFA) → на iOS системный запрос ATT →
// SDK рекламы → загрузка роликов. До ответа о согласии ни одного рекламного запроса не уходит. Правила показа — ads.ts и
// rules.ts, ID — config.ts. В debug-сборке — тестовые блоки Google и форма, как в ЕЭЗ.

import type { AdMobPlugin } from '@capacitor-community/admob';
import { needsConsent, syncStatsConsent } from '../analytics/firebase';
import { audioAfterDialog } from '../audio/sfx';
import { isNative, platform } from '../platform';
import { setAdProvider, type AdProvider } from './ads';
import { adUnits, debugBuild, type Os } from './config';

type Sdk = typeof import('@capacitor-community/admob');

/** Сколько ждём ответ о согласии: без сети запрос может висеть. Саму форму не торопим — игрок её читает. */
const INFO_MS = 10_000;
/** Повтор после неудачи: загрузка ролика и сам запуск. */
const RETRY_MS = 45_000;

/** Плагин — только внутри объекта: у «голого» await спросит .then, и ответа не будет никогда. */
let sdk: Promise<{ m: Sdk; a: AdMobPlugin }> | null = null;
const load = () => (sdk ??= import('@capacitor-community/admob').then((m) => ({ m, a: m.AdMob })));

const within = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

let formAgain = false;
/** Нужна ли в настройках кнопка «Выбор рекламы»: Google требует её там, где показывали форму согласия. */
export const adPrivacyAvailable = () => formAgain;

/** Согласие. true — рекламу можно запрашивать. */
async function consent(zone: string | undefined): Promise<boolean> {
  const { m, a } = await load();
  let can: boolean;
  try {
    const info = await within(a.requestConsentInfo(debugBuild() ? { debugGeography: m.AdmobConsentDebugGeography.EEA } : {}), INFO_MS);
    formAgain = String(info.privacyOptionsRequirementStatus) === 'REQUIRED';
    can = info.canRequestAds;
    if (info.isConsentFormAvailable && info.status === m.AdmobConsentStatus.REQUIRED) {
      const after = await a.showConsentForm().finally(audioAfterDialog); // внутри — loadAndShowConsentFormIfRequired
      formAgain = String(after.privacyOptionsRequirementStatus) === 'REQUIRED';
      can = after.canRequestAds;
    }
  } catch {
    // Ответа нет. Где согласие не нужно, реклама возможна и так; в Европе — ждём следующей попытки.
    can = !needsConsent(zone);
  }
  await syncStatsConsent(zone);
  return can;
}

/** Системный запрос отслеживания на iOS — после формы согласия. Отказ рекламу не выключает, только персонализацию. */
async function askTracking() {
  if (platform() !== 'ios') return;
  const { a } = await load();
  try {
    if ((await a.trackingAuthorizationStatus()).status === 'notDetermined') await a.requestTrackingAuthorization().finally(audioAfterDialog);
  } catch {
    // Нет ATT — считаем, что не разрешено.
  }
}

/** Один вид рекламы: держит загруженный ролик, после показа и неудачи грузит следующий. */
function slot(prepare: () => Promise<unknown>) {
  let loaded = false;
  let loading = false;
  const warm = async () => {
    if (loaded || loading) return;
    loading = true;
    try {
      await prepare();
      loaded = true;
    } catch {
      setTimeout(() => void warm(), RETRY_MS);
    } finally {
      loading = false;
    }
  };
  return { ready: () => loaded, warm, used: () => void (loaded = false) };
}

/** Показать и дождаться закрытия: `done` из событий SDK. Слушатели снимаются в любом случае. */
async function played(events: { closed: string; failed: string; reward?: string }, run: (a: AdMobPlugin) => Promise<unknown>): Promise<boolean> {
  const { a } = await load();
  const listen = a.addListener.bind(a) as unknown as (e: string, fn: () => void) => Promise<{ remove(): Promise<void> }>;
  const handles: Promise<{ remove(): Promise<void> }>[] = [];
  let ok = !events.reward;
  try {
    return await new Promise<boolean>((resolve) => {
      if (events.reward) handles.push(listen(events.reward, () => (ok = true)));
      // Награда иногда приходит чуть позже закрытия.
      handles.push(listen(events.closed, () => setTimeout(() => resolve(ok), events.reward ? 300 : 0)));
      handles.push(listen(events.failed, () => resolve(false)));
      void Promise.all(handles).then(() => run(a)).catch(() => resolve(false));
    });
  } finally {
    for (const h of handles) void h.then((x) => x.remove()).catch(() => undefined);
  }
}

async function provider(os: Os): Promise<AdProvider> {
  const { m, a } = await load();
  await a.initialize({ maxAdContentRating: m.MaxAdContentRating.ParentalGuidance, tagForChildDirectedTreatment: false, tagForUnderAgeOfConsent: false });
  const unit = adUnits(os);
  const rewarded = slot(() => a.prepareRewardVideoAd({ adId: unit.rewarded }));
  const inter = slot(() => a.prepareInterstitial({ adId: unit.interstitial }));
  void rewarded.warm();
  void inter.warm();
  const show = async (s: typeof rewarded, run: () => Promise<boolean>) => {
    s.used();
    try {
      return await run();
    } finally {
      void s.warm();
    }
  };
  const R = m.RewardAdPluginEvents;
  const I = m.InterstitialAdPluginEvents;
  return {
    rewardedLoaded: rewarded.ready,
    interstitialLoaded: inter.ready,
    showRewarded: () => show(rewarded, () => played({ closed: R.Dismissed, failed: R.FailedToShow, reward: R.Rewarded }, (x) => x.showRewardVideoAd())),
    showInterstitial: () => show(inter, () => played({ closed: I.Dismissed, failed: I.FailedToShow }, (x) => x.showInterstitial())),
  };
}

let state: 'off' | 'busy' | 'on' = 'off';
let retryAt = 0;

/**
 * Запустить рекламу. Зовёт ферма, когда экран свободен и первые уроки позади: форма согласия не должна закрывать обучение.
 * Повторный вызов ничего не делает; не вышло — следующая попытка не раньше чем через RETRY_MS.
 */
export async function startAds(now = Date.now(), zone = Intl.DateTimeFormat().resolvedOptions().timeZone): Promise<void> {
  if (!isNative() || state !== 'off' || now < retryAt) return;
  state = 'busy';
  try {
    if (!(await consent(zone))) throw new Error('no consent');
    await askTracking();
    setAdProvider(await provider(platform() as Os));
    state = 'on';
  } catch {
    state = 'off';
    retryAt = Date.now() + RETRY_MS;
  }
}

/** «Выбор рекламы» в настройках: снова форма UMP. false — форма не открылась. */
export async function openAdPrivacy(zone = Intl.DateTimeFormat().resolvedOptions().timeZone): Promise<boolean> {
  try {
    const { a } = await load();
    await a.showPrivacyOptionsForm().finally(audioAfterDialog);
    await syncStatsConsent(zone);
    return true;
  } catch {
    return false;
  }
}
