// Реклама — заглушка до этапа 9 (AdMob: ролики за награду и межуровневая с 15-го уровня, флаг Remote Config).
// Интерфейс уже тот, которым будут пользоваться сцены: ролик вернёт true, если игрок досмотрел до награды.
// В разработке ?ads=fake даёт «ролик», который сразу награждает, — чтобы проверять кнопки без SDK.

export type RewardPlace = 'double_harvest' | 'continue' | 'speed_up' | 'free_booster';

export interface AdsApi {
  /** Можно ли сейчас показать ролик за награду (кнопку без ролика не показываем). */
  rewardedReady(): boolean;
  /** Показать ролик; true — награда положена. */
  showRewarded(place: RewardPlace): Promise<boolean>;
  /** Межуровневая реклама (правила частоты — этап 9.1). */
  showInterstitial(): Promise<void>;
}

const fake = (): boolean => import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('ads') === 'fake';

export const Ads: AdsApi = {
  rewardedReady: () => fake(),
  showRewarded: async () => fake(),
  showInterstitial: async () => undefined,
};
