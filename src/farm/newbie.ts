// Первый вход (задание 12): новичок сначала проходит уровни 1 и 2, потом впервые попадает на ферму, где идёт урок
// «Знакомство с фермой», а в следующий заход — «Как двигать постройки». Пока знакомство не пройдено, ферма молчит: ни
// окон, ни временных кнопок. Дальше новое появляется по одному за заход. Чистые функции — тест tests/newbie.test.ts.

import type { SaveData } from '../state/save';

type Known = Pick<SaveData, 'level' | 'flags'>;

/** Уровни, которые идут подряд до первого захода на ферму. */
export const NEWBIE_LEVELS = 2;
/** Предложения покупок — не раньше этого уровня (и урока про перестановку). */
export const MONEY_LEVEL = 5;

export const introDone = (d: Known) => !!d.flags.tut_farm_intro;
/** Облёт карты — один раз, в первый приход на ферму после знакомства с ней. */
export const tourDue = (d: Known) => introDone(d) && !d.flags.farm_tour;
export const moveDone = (d: Known) => !!d.flags.tut_move;
/** Игра открывается сразу уровнем, а не фермой. */
export const startsOnLevel = (d: Known) => !introDone(d) && d.level <= NEWBIE_LEVELS;
/** Уже можно предлагать покупки и спрашивать про рекламу. */
export const moneyTime = (d: Known) => introDone(d) && moveDone(d) && d.level >= MONEY_LEVEL;

/** Куда ведёт победа на уровне: первый — сразу на второй, второй — на ферму, остальные — выбор игрока. */
export function afterWin(d: Known, level: number): 'next' | 'farm' | 'both' {
  if (introDone(d) || level > NEWBIE_LEVELS) return 'both';
  return level < NEWBIE_LEVELS ? 'next' : 'farm';
}

/** Новое на ферме, что появляется само: окна и временные кнопки. */
export const NEWS = ['login', 'pass', 'daily', 'market', 'starter', 'offer', 'noads'] as const;
export type News = (typeof NEWS)[number];

/** Отметки тому, кто играл до этих уроков: ферму он знает, заново не учим. */
export function knownFlags(level: number, flags: Record<string, unknown>): Record<string, true> {
  const old = level > 6;
  const out: Record<string, true> = {};
  if (old || flags.tut_shop === true) out.tut_farm_intro = true;
  if (old || flags.tut_build === true) out.tut_move = true;
  if (level >= MONEY_LEVEL) for (const k of NEWS) out[`met_${k}`] = true;
  return out;
}
