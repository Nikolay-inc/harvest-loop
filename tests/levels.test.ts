import { describe, expect, it } from 'vitest';
import { lvCfg, TARGET_EXCEPTIONS } from '../src/core/gen';
import { sim, botPlan, botPatient } from '../src/core/bots';
import { fromJson, LEVELS, levelData, toJson } from '../src/data/levels';

// Быстрая проверка набора Хутора (полная — npm run verify с прогонами ботов).
describe('уровни Хутора в JSON', () => {
  const nums = Object.keys(LEVELS).map(Number).sort((a, b) => a - b);

  it('есть все 30 уровней подряд', () => {
    expect(nums.slice(0, 30)).toEqual(Array.from({ length: 30 }, (_, i) => i + 1));
  });

  it('числа плана: поле, культуры, прицепы, навес, дорога, лимит ходов', () => {
    for (const L of nums.filter((n) => n <= 30)) {
      const lv = LEVELS[L];
      expect(lv.N, `L${L}`).toBeGreaterThanOrEqual(6);
      expect(lv.N, `L${L}`).toBeLessThanOrEqual(7);
      const crops = new Set(lv.g.flat().filter((c) => c !== null));
      expect(crops.size, `L${L}`).toBeGreaterThanOrEqual(2);
      expect(crops.size, `L${L}`).toBeLessThanOrEqual(3);
      expect(Math.max(...lv.trains.map((t) => t.len - 1)), `L${L}`).toBeLessThanOrEqual(L <= 7 ? 2 : 3);
      expect(lv.SL, `L${L}`).toBe(lvCfg(L).SL);
      expect(lv.RC, `L${L}`).toBe(lvCfg(L).RC);
      if (L <= 2) expect(lv.moves, `L${L}`).toBeNull();
      else expect(lv.moves, `L${L}`).toBeGreaterThanOrEqual(lv.best!);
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
