import { describe, expect, it } from 'vitest';
import { isBig, lvCfg, mechanics, parkRate, SHED_LESSON, SHED_LESSON_MIN, TARGET_EXCEPTIONS } from '../src/core/gen';
import { LevelGame, mechanicsOf, WEED, PUMPKIN } from '../src/core/level';
import { sim, botPlan, botPatient } from '../src/core/bots';
import { fromJson, LEVELS, levelData, toJson } from '../src/data/levels';

// Быстрая проверка набора Хутора (полная — npm run verify с прогонами ботов).
describe('уровни в JSON', () => {
  const nums = Object.keys(LEVELS).map(Number).sort((a, b) => a - b);

  it('есть все 90 уровней подряд', () => {
    expect(nums).toEqual(Array.from({ length: 90 }, (_, i) => i + 1));
  });

  it('числа плана: поле, культуры, прицепы, навес, дорога, лимит ходов', () => {
    for (const L of nums.filter((n) => n <= 30)) {
      const lv = LEVELS[L];
      expect(lv.N, `L${L}`).toBeGreaterThanOrEqual(6);
      expect(lv.N, `L${L}`).toBeLessThanOrEqual(7);
      const crops = new Set(lv.g.flat().filter((c) => c !== null && c !== WEED && c !== PUMPKIN));
      expect(crops.size, `L${L}`).toBeGreaterThanOrEqual(2);
      expect(crops.size, `L${L}`).toBeLessThanOrEqual(3);
      expect(Math.max(...lv.trains.map((t) => t.len - 1)), `L${L}`).toBeLessThanOrEqual(L <= 7 ? 2 : 3);
      expect(lv.SL, `L${L}`).toBe(lvCfg(L).SL);
      expect(lv.RC, `L${L}`).toBe(lvCfg(L).RC);
      if (L <= 2) expect(lv.moves, `L${L}`).toBeNull();
      else expect(lv.moves, `L${L}`).toBeGreaterThanOrEqual(lv.best!);
    }
  });

  it('Деревня и Городок: поле, двор, прицепы и своя механика', () => {
    for (const L of nums.filter((n) => n > 10)) {
      const lv = fromJson(LEVELS[L]);
      const m = mechanics(L);
      const has = mechanicsOf(lv);
      const want = [m.weeds && 'weed', m.tarps && 'tarp', m.pumpkins && 'pumpkin', m.multi && 'multi', m.gate && 'gate', m.hay && 'hay', m.turns && 'turns', m.combines && 'combine'].filter(Boolean);
      // Разноцветные прицепы — случайные: на уровне-смеси их может не выпасть.
      expect(has, `L${L}`).toEqual(expect.arrayContaining(want.filter((x) => x !== 'multi' || (L > 40 && L <= 50))));
      if (L <= 30) continue;
      expect(lv.N, `L${L}`).toBe(L > 60 && isBig(L) ? 9 : 8);
      expect(lv.yc, `L${L}`).toBe(L > 60 ? 7 : L % 2 ? 7 : 6);
      expect(lv.rows, `L${L}`).toBeLessThanOrEqual(L > 60 ? 7 : 6);
      expect(Math.max(...lv.trains.map((t) => t.len - 1)), `L${L}`).toBeLessThanOrEqual(L > 60 ? 4 : 3);
      // Поезда стоят внутри двора и не друг на друге.
      const G = new LevelGame(lv);
      const taken = G.occ.flat().filter(Boolean).length;
      expect(taken, `L${L}`).toBe(lv.trains.reduce((s, t) => s + t.len, 0));
    }
  });

  it('каждый 10-й — большое поле 7×7', () => {
    for (const L of [10, 20, 30]) expect(LEVELS[L].N).toBe(7);
  });

  it('уровень решается ботом в свой лимит ходов', () => {
    for (const L of [1, 3, 10, 20, 30]) {
      const lv = fromJson(LEVELS[L]);
      const r = [sim(lv, botPlan), sim(lv, botPatient, 17, 0.8)].filter((x) => x.win);
      expect(r.length, `L${L}`).toBeGreaterThan(0);
      expect(Math.min(...r.map((x) => x.used)), `L${L}`).toBeLessThanOrEqual(lv.moves);
    }
  });

  it('JSON без Infinity и обратно', () => {
    const lv = levelData(1);
    expect(lv.moves).toBe(Infinity);
    expect(toJson(lv).moves).toBeNull();
    expect(JSON.parse(JSON.stringify(toJson(lv))).moves).toBeNull();
  });

  it('исключения из целей ботов — с причиной', () => {
    for (const [L, why] of Object.entries(TARGET_EXCEPTIONS)) {
      expect(Number(L)).toBeLessThanOrEqual(30);
      expect(why.length).toBeGreaterThan(10);
    }
  });
});

describe('урок навеса на 2-м уровне', () => {
  it('под навес кто-то встаёт почти в любой игре', () => {
    expect(parkRate(levelData(SHED_LESSON))).toBeGreaterThanOrEqual(SHED_LESSON_MIN);
  }, 20_000);
});
