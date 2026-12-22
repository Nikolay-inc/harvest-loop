// Награда за уровень (план, «Доход с уровня»): урожай = грядки поля × бонус амбара, монеты = 20 + 4 × номер уровня и
// +5 за каждый оставшийся ход. Повторное прохождение (ради звёзд) — пятая часть, чтобы уровни не «фармили».

/** Доля награды за уже пройденный уровень. */
export const REPLAY_SHARE = 0.2;
export const MOVE_BONUS = 5;

export function levelReward(level: number, beds: number, movesLeft: number, barn: number, replay: boolean): { harvest: number; coins: number; bonus: number } {
  const k = replay ? REPLAY_SHARE : 1;
  const bonus = Math.round(MOVE_BONUS * movesLeft * k);
  return { harvest: Math.round(beds * barn * k), coins: Math.round((20 + 4 * level) * k) + bonus, bonus };
}
