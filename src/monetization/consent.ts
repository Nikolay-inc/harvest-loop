// Решение о статистике из формы согласия Google UMP. Форма хранит ответ строками IAB TCF v2; их отдаёт метод
// getTcfConsent из patches/@capacitor-community+admob.

export interface Tcf {
  /** «0101…»: символ i−1 — согласие на цель i. */
  purposeConsents: string;
  /** 1 — действует GDPR, 0 — нет, −1 — форма ещё не спрашивала. */
  gdprApplies: number;
}

/**
 * true / false — можно ли собирать статистику, null — форма об этом ещё не знает. Нужны хранение на устройстве (цель 1)
 * и измерение эффективности контента (цель 8).
 */
export function statsFromTcf({ purposeConsents, gdprApplies }: Tcf): boolean | null {
  if (gdprApplies === 0) return true;
  if (gdprApplies !== 1 || !/^[01]+$/.test(purposeConsents)) return null;
  return purposeConsents[0] === '1' && purposeConsents[7] === '1';
}

/** Сохранённый на устройстве ответ, без сети. */
export async function statsConsent(): Promise<boolean | null> {
  const { AdMob } = await import('@capacitor-community/admob');
  return statsFromTcf(await (AdMob as unknown as { getTcfConsent(): Promise<Tcf> }).getTcfConsent());
}
