// Бустеры уровня и продолжение после проигрыша (этап 2.3): цены и правила — чистые функции над сохранением, без
// Phaser (тест tests/boosters.test.ts). Сцена уровня проверяет, что бустер применим, и только потом списывает.
//
// - «Буксир» (tow) — любой поезд со двора вытаскивается краном поверх остальных (это выезд: тратит ход);
// - «Навес +2» (shed) — навес длиннее на 2 клетки до конца уровня, раз за уровень;
// - «Разворот» (turn) — поезд на дворе поворачивается на 90° по часовой, если хватает места; открыт с 71-го уровня.
// Запаса нет — бустер покупается за монеты. Проигрыш: «+N ходов» или «Расширить навес» за
// монеты или ролик; переполнился навес, а «Навес +2» есть в запасе — сначала предлагается он.

import type { SaveData } from '../state/save';
import { GEMS, spendGems } from './gems';

export type BoosterKind = 'tow' | 'shed' | 'turn';

export const BOOSTER_PRICE: Record<BoosterKind, number> = { tow: 60, shed: 50, turn: 70 };

/** Значок бустера (имена — ICONS в src/ui/art.ts). */
export const BOOSTER_ICON = { tow: 'tow', shed: 'shed_plus', turn: 'turn' } as const satisfies Record<BoosterKind, string>;

/** С какого уровня виден «Разворот» (механика поворотов — уровни 71–80). */
export const TURN_FROM = 71;

/**
 * Продолжение после проигрыша: цена по этапам (1–30 / 31–60 / 61–90), во сколько раз дороже второе и третье в той же
 * попытке, сколько ходов даёт (moves, а с уровня lateFrom — movesLate). Числа меняет Remote Config.
 */
export const CONTINUE = { price: [60, 90, 120], mult: [1, 2, 4], moves: 5, movesLate: 3, lateFrom: 13 };
/** bought — сколько раз уже продолжали в этой попытке (за монеты или ролик). */
export const continuePrice = (level: number, bought = 0) =>
  Math.round(CONTINUE.price[level <= 30 ? 0 : level <= 60 ? 1 : 2] * CONTINUE.mult[Math.min(bought, CONTINUE.mult.length - 1)]);
export const continueMoves = (level: number) => (level >= CONTINUE.lateFrom ? CONTINUE.movesLate : CONTINUE.moves);

/** Бустеры на экране уровня по порядку. */
export function boostersFor(level: number): BoosterKind[] {
  return level >= TURN_FROM ? ['tow', 'shed', 'turn'] : ['tow', 'shed'];
}

/** Купить один бустер за монеты; false — не хватает монет. */
export function buyBooster(d: SaveData, k: BoosterKind): boolean {
  if (d.coins < BOOSTER_PRICE[k]) return false;
  d.coins -= BOOSTER_PRICE[k];
  d.boosters[k]++;
  return true;
}

/** Купить один бустер за клевер; false — не хватает. */
export function buyBoosterGems(d: SaveData, k: BoosterKind): boolean {
  if (!spendGems(d, GEMS.booster[k], 'booster')) return false;
  d.boosters[k]++;
  return true;
}

/** Потратить бустер из запаса; false — запаса нет. */
export function useBooster(d: SaveData, k: BoosterKind): boolean {
  if (d.boosters[k] <= 0) return false;
  d.boosters[k]--;
  return true;
}

/** Заплатить за продолжение; false — не хватает монет. */
export function payContinue(d: SaveData, price: number): boolean {
  if (d.coins < price) return false;
  d.coins -= price;
  return true;
}
