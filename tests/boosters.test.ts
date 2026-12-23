// Бустеры и продолжение (этап 2.3): покупка, расход, цены, «Разворот» с 71-го уровня.

import { describe, expect, it } from 'vitest';
import { BOOSTER_PRICE, boostersFor, buyBooster, continueMoves, continuePrice, payContinue, TURN_FROM, useBooster } from '../src/data/boosters';
import { normalize } from '../src/state/save';

const fresh = (coins: number) => {
  const d = normalize({});
  d.coins = coins;
  return d;
};

describe('бустеры', () => {
  it('цены по плану: 60 / 50 / 70', () => {
    expect(BOOSTER_PRICE).toEqual({ tow: 60, shed: 50, turn: 70 });
  });

  it('продолжение: 60 / 90 / 120 по этапам, второе вдвое, третье и дальше — вчетверо дороже', () => {
    expect([1, 30, 31, 60, 61, 90, 200].map((L) => continuePrice(L))).toEqual([60, 60, 90, 90, 120, 120, 120]);
    expect([0, 1, 2, 3].map((n) => continuePrice(45, n))).toEqual([90, 180, 360, 360]);
  });

  it('продолжение даёт 5 ходов до 12-го уровня и 3 дальше', () => {
    expect([3, 12, 13, 90].map(continueMoves)).toEqual([5, 5, 3, 3]);
  });

  it('покупка списывает монеты и кладёт бустер в запас; денег мало — ничего не меняется', () => {
    const d = fresh(100);
    expect(buyBooster(d, 'tow')).toBe(true);
    expect(d.coins).toBe(40);
    expect(d.boosters.tow).toBe(1);
    expect(buyBooster(d, 'shed')).toBe(false);
    expect(d.coins).toBe(40);
    expect(d.boosters.shed).toBe(0);
  });

  it('расход — только из запаса', () => {
    const d = fresh(0);
    expect(useBooster(d, 'tow')).toBe(false);
    d.boosters.tow = 2;
    expect(useBooster(d, 'tow')).toBe(true);
    expect(d.boosters.tow).toBe(1);
  });

  it('«Разворот» скрыт до 71-го уровня', () => {
    expect(boostersFor(TURN_FROM - 1)).toEqual(['tow', 'shed']);
    expect(boostersFor(TURN_FROM)).toEqual(['tow', 'shed', 'turn']);
  });

  it('продолжение за монеты', () => {
    const d = fresh(59);
    expect(payContinue(d, 60)).toBe(false);
    d.coins = 75;
    expect(payContinue(d, 60)).toBe(true);
    expect(d.coins).toBe(15);
  });
});
