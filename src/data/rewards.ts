// Награда за уровень (план, «Доход с уровня»): урожай = грядки поля × бонус амбара, монеты = 20 + 4 × номер уровня и
// +5 за каждый оставшийся ход. Повторное прохождение (ради звёзд) — пятая часть, чтобы уровни не «фармили».

/** Доля награды за уже пройденный уровень. */
export const REPLAY_SHARE = 0.2;
/** Числа награды (Remote Config, src/analytics/remoteConfig.ts). */
export const REWARD = { harvestMult: 1, base: 20, perLevel: 4, moveBonus: 5 };

export function levelReward(level: number, beds: number, movesLeft: number, barn: number, replay: boolean): { harvest: number; coins: number; bonus: number } {
  const k = replay ? REPLAY_SHARE : 1;
  const bonus = Math.round(REWARD.moveBonus * movesLeft * k);
  return { harvest: Math.round(beds * barn * REWARD.harvestMult * k), coins: Math.round((REWARD.base + REWARD.perLevel * level) * k) + bonus, bonus };
}
