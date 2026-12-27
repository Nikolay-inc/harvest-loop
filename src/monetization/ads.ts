// Реклама (этап 9.1). Сцены знают только `Ads`; показывает её «поставщик» — AdMob в приложении (admob.ts).
// Пока он не запущен (и всегда в вебе), кнопок роликов игрок не видит, межуровневой рекламы не бывает. В разработке `?ads=fake` —
// поставщик-заглушка: ролик сразу «досмотрен». Правила частоты и лимиты — rules.ts.

import { track } from '../analytics';
import { holdAudio, releaseAudio } from '../audio/sfx';
import { restoreSession } from '../audio/session';
import { dayKey } from '../data/quests';
import { SaveService } from '../state/save';
import { interstitialDue, recordInterstitial, recordRewarded, recordWin, rewardedLeft, type RewardPlace } from './rules';

export type { RewardPlace } from './rules';

export interface AdProvider {
  rewardedLoaded(): boolean;
  /** true — досмотрен до награды. */
  showRewarded(): Promise<boolean>;
  interstitialLoaded(): boolean;
  showInterstitial(): Promise<boolean>;
}

const FAKE: AdProvider = { rewardedLoaded: () => true, showRewarded: async () => true, interstitialLoaded: () => true, showInterstitial: async () => true };
/** `?ads=empty` — реклама запущена, но роликов нет: так отвечает AdMob, пока игра не прошла его проверку. */
const EMPTY: AdProvider = { ...FAKE, rewardedLoaded: () => false, interstitialLoaded: () => false };
const mode = import.meta.env.DEV && typeof location !== 'undefined' ? new URLSearchParams(location.search).get('ads') : null;

let provider: AdProvider | null = mode === 'fake' ? FAKE : mode === 'empty' ? EMPTY : null;
export const setAdProvider = (p: AdProvider | null) => void (provider = p);

const sessionStart = Date.now();
let busy = false;
/** Ролик закрывает игру целиком: касание игры позже этого срока значит, что ролика на экране нет, а SDK промолчал. */
const STUCK_MS = 5000;
let shownAt = 0;
let giveUp: (() => void) | null = null;

/** Игрок коснулся игры (main.ts). Ответа от SDK нет, а ролика уже не видно — отпустить звук и кнопки. */
export function adTouched(now = Date.now()) {
  if (giveUp && now - shownAt > STUCK_MS) giveUp();
}

/** Показ со звуком на паузе; ошибка SDK — как «не показали». */
async function show(run: () => Promise<boolean>): Promise<boolean> {
  if (busy) return false;
  busy = true;
  shownAt = Date.now();
  holdAudio('ad');
  try {
    return await Promise.race([run(), new Promise<boolean>((r) => (giveUp = () => r(false)))]);
  } catch {
    return false;
  } finally {
    busy = false;
    giveUp = null;
    await restoreSession();
    releaseAudio('ad');
  }
}

export const Ads = {
  /** Реклама в этой сборке работает (на сайте — нет). */
  on: (): boolean => !!provider,

  /** Сколько роликов ещё можно сегодня в этом месте. */
  left: (place: RewardPlace): number => (provider ? rewardedLeft(SaveService.load(), place, dayKey(Date.now())) : 0),

  /** Показывать ли строку с роликом: ролик загружен или на сегодня уже всё. Роликов нет — серая кнопка только путает. */
  offered: (place: RewardPlace): boolean => !!provider && (provider.rewardedLoaded() || Ads.left(place) === 0),

  /** Есть ли ролик для этого места (загружен и дневной лимит не вышел); нет — кнопку не показываем. */
  rewardedReady: (place: RewardPlace): boolean => !!provider?.rewardedLoaded() && rewardedLeft(SaveService.load(), place, dayKey(Date.now())) > 0,

  /** Показать ролик; true — награда положена. */
  async showRewarded(place: RewardPlace): Promise<boolean> {
    if (!Ads.rewardedReady(place)) return false;
    track('ad_rewarded_start', { place });
    const ok = await show(() => provider!.showRewarded());
    if (ok) SaveService.update((d) => recordRewarded(d, place, dayKey(Date.now()), Date.now()));
    track(ok ? 'ad_rewarded_done' : 'ad_rewarded_skip', { place });
    return ok;
  },

  /** После победы, на выходе из уровня: показать межуровневую, если пора. */
  async afterWin(level: number, now = Date.now()): Promise<boolean> {
    if (!provider) return false;
    SaveService.update(recordWin);
    if (!interstitialDue(SaveService.load(), level, now, sessionStart) || !provider.interstitialLoaded()) return false;
    const ok = await show(() => provider!.showInterstitial());
    if (ok) {
      SaveService.update((d) => recordInterstitial(d, now));
      track('ad_interstitial', { level });
    }
    return ok;
  },
};
