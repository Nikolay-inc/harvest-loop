// Награда за уровень (план, «Доход с уровня»): урожай = грядки поля × 2,3 × бонус амбара, монеты = 20 + 4 × номер уровня и
// +5 за каждый оставшийся ход. Повторное прохождение (ради звёзд) — пятая часть, чтобы уровни не «фармили».

/** Доля награды за уже пройденный уровень. */
export const REPLAY_SHARE = 0.2;
/**
 * Числа награды (Remote Config, src/analytics/remoteConfig.ts). perBed — урожая за грядку: постройки подорожали в 2,5
 * раза, и без прибавки игрок отставал бы от новых построек на десятки уровней (docs/economy.md).
 */
export const REWARD = { perBed: 2.3, harvestMult: 1, base: 20, perLevel: 4, moveBonus: 5 };

export function levelReward(level: number, beds: number, movesLeft: number, barn: number, replay: boolean): { harvest: number; coins: number; bonus: number; xp: number } {
  const k = replay ? REPLAY_SHARE : 1;
  const bonus = Math.round(REWARD.moveBonus * movesLeft * k);
  // Опыт фермера — по собранным грядкам: от щедрости урожая он не зависит.
  const xp = Math.round(beds * barn * k);
  return { xp, harvest: Math.round(beds * barn * REWARD.perBed * REWARD.harvestMult * k), coins: Math.round((REWARD.base + REWARD.perLevel * level) * k) + bonus, bonus };
}
