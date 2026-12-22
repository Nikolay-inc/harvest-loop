// Бустеры уровня и продолжение после проигрыша (этап 2.3): цены и правила — чистые функции над сохранением, без
// Phaser (тест tests/boosters.test.ts). Сцена уровня проверяет, что бустер применим, и только потом списывает.
//
// - «Буксир» (tow) — любой поезд со двора вытаскивается краном поверх остальных (это выезд: тратит ход);
// - «Навес +2» (shed) — навес длиннее на 2 клетки до конца уровня, раз за уровень;
// - «Разворот» (turn) — поезд на дворе поворачивается на 90° по часовой, если хватает места; открыт с 71-го уровня.
// Запаса нет — бустер покупается за монеты. Проигрыш: «+5 ходов» или «Расширить навес» за 60 монет или ролик.

import type { SaveData } from '../state/save';

export type BoosterKind = 'tow' | 'shed' | 'turn';

export const BOOSTER_PRICE: Record<BoosterKind, number> = { tow: 60, shed: 50, turn: 70 };

/** Значок бустера (имена — ICONS в src/ui/art.ts). */
export const BOOSTER_ICON = { tow: 'tow', shed: 'shed_plus', turn: 'turn' } as const satisfies Record<BoosterKind, string>;

/** С какого уровня виден «Разворот» (механика поворотов — уровни 71–80). */
export const TURN_FROM = 71;

/** Цена продолжения после проигрыша (монеты) и сколько ходов оно даёт. */
export const CONTINUE = { price: 60 };
export const CONTINUE_MOVES = 5;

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

/** Потратить бустер из запаса; false — запаса нет. */
export function useBooster(d: SaveData, k: BoosterKind): boolean {
  if (d.boosters[k] <= 0) return false;
  d.boosters[k]--;
  return true;
}

/** Заплатить за продолжение; false — не хватает монет. */
export function payContinue(d: SaveData): boolean {
  if (d.coins < CONTINUE.price) return false;
  d.coins -= CONTINUE.price;
  return true;
}
