// Награда за уровень (план, «Доход с уровня»): урожай = грядки поля × множитель уровня × бонус амбара, монеты = 20 + 4 × номер уровня и
// +5 за каждый оставшийся ход. Повторное прохождение (ради звёзд) — пятая часть, чтобы уровни не «фармили».

/** Доля награды за уже пройденный уровень. */
export const REPLAY_SHARE = 0.2;
/**
 * Урожая за грядку по уровням: «уровень:множитель», между точками — по прямой. До 10-го щедро, чтобы курятник, домик и
 * коровник покупались сразу; потом меньше, чтобы на постройку приходилось копить; на 40–95-м постройки идут плотно, и
 * урожая снова больше. Одним числом не выходит: при ×1,5 постройки отстают на десятки уровней (docs/economy.md).
 */
export const HARVEST_CURVE = '10:2.3,12:1.6,30:1.7,40:2.3,95:2.3,105:1.8,200:2.2,250:2.4,300:2.4,310:2.3';
/** До этого уровня общий множитель с сервера не действует: урок курятника не должен застрять. */
export const HARVEST_SAFE = 10;

/** Разобрать «10:2.3,12:1.7»: уровни по возрастанию, множители 0,2–5; хоть что-то не так — null. */
export function parseCurve(s: string): [number, number][] | null {
  const out: [number, number][] = [];
  for (const part of s.split(',')) {
    const m = /^\s*(\d+)\s*:\s*(\d+(?:\.\d+)?)\s*$/.exec(part);
    if (!m || +m[2] < 0.2 || +m[2] > 5 || (out.length && +m[1] <= out[out.length - 1][0])) return null;
    out.push([+m[1], +m[2]]);
  }
  return out;
}

/** Числа награды (Remote Config, src/analytics/remoteConfig.ts). */
export const REWARD = { curve: parseCurve(HARVEST_CURVE)!, harvestMult: 1, base: 20, perLevel: 4, moveBonus: 5 };

/** Сколько урожая даёт грядка на уровне. */
export function harvestPerBed(level: number): number {
  const c = REWARD.curve;
  const k = c.findIndex(([l]) => l >= level);
  const [[a, x], [b, y]] = [c[k < 0 ? c.length - 1 : Math.max(0, k - 1)], c[k < 0 ? c.length - 1 : k]];
  return (a === b ? y : x + ((y - x) * (level - a)) / (b - a)) * (level > HARVEST_SAFE ? REWARD.harvestMult : 1);
}

export function levelReward(level: number, beds: number, movesLeft: number, barn: number, replay: boolean): { harvest: number; coins: number; bonus: number; xp: number } {
  const k = replay ? REPLAY_SHARE : 1;
  const bonus = Math.round(REWARD.moveBonus * movesLeft * k);
  // Опыт фермера — по собранным грядкам: от щедрости урожая он не зависит.
  const xp = Math.round(beds * barn * k);
  return { xp, harvest: Math.round(beds * barn * harvestPerBed(level) * k), coins: Math.round((REWARD.base + REWARD.perLevel * level) * k) + bonus, bonus };
}
