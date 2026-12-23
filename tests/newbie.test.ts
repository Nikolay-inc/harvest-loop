// Первый вход (задание 12): маршрут новичка, отметки старым игрокам.
import { describe, expect, it } from 'vitest';
import { afterWin, introDone, knownFlags, moneyTime, moveDone, NEWS, startsOnLevel } from '../src/farm/newbie';
import { emptySave, migrate, SAVE_VERSION } from '../src/state/save';

const at = (level: number, ...flags: string[]) => ({ level, flags: Object.fromEntries(flags.map((f) => [f, true as const])) });

describe('первый вход', () => {
  it('чистая установка открывается уровнем, а не фермой', () => {
    expect(startsOnLevel(emptySave())).toBe(true);
    expect(startsOnLevel(at(2))).toBe(true);
    // Второй уровень пройден, игру закрыли на окне победы — дальше ферма.
    expect(startsOnLevel(at(3))).toBe(false);
    expect(startsOnLevel(at(1, 'tut_farm_intro'))).toBe(false);
  });

  it('с первого уровня — на второй, со второго — на ферму, потом — как хочет игрок', () => {
    expect([1, 2, 3].map((n) => afterWin(at(n), n))).toEqual(['next', 'farm', 'both']);
    expect(afterWin(at(9, 'tut_farm_intro'), 1)).toBe('both');
  });

  it('покупки — только после обоих уроков и с 5-го уровня', () => {
    expect(moneyTime(at(5, 'tut_farm_intro', 'tut_move'))).toBe(true);
    expect(moneyTime(at(4, 'tut_farm_intro', 'tut_move'))).toBe(false);
    expect(moneyTime(at(9, 'tut_farm_intro'))).toBe(false);
  });
});

describe('кто играл раньше', () => {
  it('ферму знает — заново не учим и новинки не прячем', () => {
    const d = migrate({ ...emptySave(), version: 14, level: 59, flags: { tut_shop: true } });
    expect(d.version).toBe(SAVE_VERSION);
    expect(introDone(d) && moveDone(d)).toBe(true);
    for (const k of NEWS) expect(d.flags[`met_${k}`]).toBe(true);
  });

  it('прошёл только магазин — покажем перестановку', () => {
    expect(knownFlags(4, { tut_shop: true })).toEqual({ tut_farm_intro: true });
  });

  it('остановился до фермы — урок впереди', () => {
    expect(knownFlags(2, { tut_l1: true })).toEqual({});
  });
});
