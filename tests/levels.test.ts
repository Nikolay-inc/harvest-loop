import { describe, expect, it, vi } from 'vitest';
import { bestMoves, DAY_BASE, isBreather, isPicture, lvCfg, mechanics, meetsTarget, parkRate, SHED_LESSON, SHED_LESSON_MIN } from '../src/core/gen';
import { LevelGame, mechanicsOf, WEED, PUMPKIN } from '../src/core/level';
import { existsSync, readdirSync } from 'node:fs';
import { fromJson, LEVEL_COUNT, LEVELS, levelData, levelReady, loadAllLevels, loadLevels, PACK, toJson } from '../src/data/levels';
import { levelFiles, packDir } from '../scripts/levelsIO';

// Пачка — сотня файлов: на занятой машине они читаются не за секунду.
vi.setConfig({ testTimeout: 60_000 });
/** Что было загружено сразу, до первой просьбы. */
const atStart = Object.keys(LEVELS).length;

// Быстрая проверка набора Хутора (полная — npm run verify с прогонами ботов).
describe('уровни в JSON', () => {
  const nums = Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1);

  it('сразу загружена только первая сотня, остальные — пачками, следующая — за 10 уровней до конца', async () => {
    expect(atStart).toBe(PACK);
    await loadLevels(90);
    expect([levelReady(100), levelReady(101)]).toEqual([true, false]);
    await loadLevels(91);
    await vi.waitFor(() => expect(levelReady(101)).toBe(true), 30_000);
    expect(levelReady(201)).toBe(false);
    await loadLevels(777);
    expect([levelReady(701), levelReady(800), levelReady(801)]).toEqual([true, true, false]);
    // Дальше набора ждать нечего: там генератор.
    expect(levelReady(LEVEL_COUNT + 1)).toBe(true);
    await loadLevels(LEVEL_COUNT + 1);
  });

  it('пачка не пришла — уровень всё равно открывается, его собирает генератор', () => {
    expect(levelReady(950)).toBe(false);
    const lv = levelData(950);
    expect(lv.trains.length).toBeGreaterThanOrEqual(6);
    expect(bestMoves(lv)).toBeLessThanOrEqual(lv.moves);
  });

  it('есть все 1000 уровней подряд, каждый — в папке своей пачки', async () => {
    await loadAllLevels();
    expect(LEVEL_COUNT).toBe(1000);
    expect(Object.keys(LEVELS).map(Number)).toEqual(nums);
    expect(nums.every((L) => LEVELS[L].L === L)).toBe(true);
    expect(levelFiles()).toEqual(nums.map((L) => `${packDir(L)}/${String(L).padStart(3, '0')}.json`));
    for (const d of readdirSync('levels').filter((d) => /^\d+-/.test(d))) expect(existsSync(`levels/${d}/pack.ts`), d).toBe(true);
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
      expect(lv.N, `L${L}`).toBe((L > 60 && L % 10 === 0) || (L > 120 && L % 5 === 0 && !isBreather(L)) ? 9 : 8);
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
      expect(bestMoves(lv), `L${L}`).toBeLessThanOrEqual(lv.best!);
    }
  });

  it('JSON без Infinity и обратно', () => {
    const lv = levelData(1);
    expect(lv.moves).toBe(Infinity);
    expect(toJson(lv).moves).toBeNull();
    expect(JSON.parse(JSON.stringify(toJson(lv))).moves).toBeNull();
  });

  it('запас ходов: +5 на 3–4, +3 на 5–7 и вводных, +2 до 30-го, сразу после вводного и на передышках, дальше +1', () => {
    for (const L of nums.filter((n) => n > 2)) {
      const intro = L > 10 && L <= 90 && L % 10 === 1;
      const want = L <= 4 ? 5 : L <= 7 || intro ? 3 : L <= 30 || (L <= 150 && L % 10 === 2) || (L > 150 && isBreather(L)) ? 2 : 1;
      expect(LEVELS[L].moves! - LEVELS[L].best!, `L${L}`).toBe(want);
    }
  });

  it('записанные доли ботов попадают в цели', () => {
    for (const L of nums) {
      const { rf = 0, gf = 0, sm = 0 } = LEVELS[L];
      expect(meetsTarget(L, { rf, gf, sm }), `L${L}: ${rf} ${gf} ${sm}`).toBe(true);
    }
  });

  it('мастерские уровни (91–150): не меньше шести поездов, смеси механик, вдумчивый игрок выигрывает не всегда', () => {
    for (const L of nums.filter((n) => n > 90 && n <= 150)) {
      const lv = fromJson(LEVELS[L]);
      expect(lv.trains.length, `L${L}`).toBeGreaterThanOrEqual(6);
      expect(mechanicsOf(lv).length, `L${L}`).toBeGreaterThanOrEqual(2);
      if (L % 10 !== 2) expect(LEVELS[L].sm!, `L${L}`).toBeLessThanOrEqual(0.85);
    }
    // Номера уровней дня — по правилам первых уровней.
    expect(mechanics(DAY_BASE + 5)).toEqual(mechanics(5));
  });

  it('долгая дорога (151+): каждый десятый — картинка с чистым полем, соседние десятки не повторяются', () => {
    for (const L of nums.filter((n) => n > 150)) {
      const lv = fromJson(LEVELS[L]);
      const has = mechanicsOf(lv);
      expect(lv.trains.length, `L${L}`).toBeGreaterThanOrEqual(6);
      expect(has.length, `L${L}`).toBeGreaterThanOrEqual(2);
      if (L % 10 === 0) for (const m of ['weed', 'pumpkin', 'hay']) expect(has, `L${L}`).not.toContain(m);
      else if (L > 160) expect(mechanics(L), `L${L}`).not.toEqual(mechanics(L - 10));
    }
    const fields = nums.map((L) => JSON.stringify([LEVELS[L].g, LEVELS[L].trains]));
    expect(new Set(fields).size).toBe(nums.length);
  });

  it('после 300-го сложность не растёт: те же цели, поля и число помех, что на 151–300, передышка — каждый четвёртый', () => {
    const kind = (L: number) => (isPicture(L) ? 'pic' : isBreather(L) ? 'easy' : 'std');
    /** Всё, кроме узора и набора помех: они чередуются. */
    const rules = (L: number) => {
      const { pat, weeds, tarps, pumpkins, hay, turns, combines, multi, gate, ...c } = lvCfg(L);
      return JSON.stringify([kind(L), c]);
    };
    const load = (L: number) => JSON.stringify(mechanics(L));
    const old = Array.from({ length: 150 }, (_, i) => 151 + i);
    const [known, mixes] = [new Set(old.map(rules)), new Set(old.map(load))];
    const far = [...Array.from({ length: 700 }, (_, i) => 301 + i), 1001, 1002, 1010, 1500, 5000];
    for (const L of far) {
      expect(known.has(rules(L)), `L${L}`).toBe(true);
      if (kind(L) !== 'easy') expect(mixes.has(load(L)), `L${L} ${load(L)}`).toBe(true);
    }
    expect(far.filter((L) => L <= 1000 && isBreather(L))).toEqual(Array.from({ length: 175 }, (_, i) => 301 + i * 4));
    // И на деле: поездов и ходов в среднем столько же.
    const mean = (from: number, to: number, f: (L: number) => number) => nums.filter((L) => L >= from && L <= to).reduce((s, L) => s + f(L), 0) / (to - from + 1);
    for (const f of [(L: number) => LEVELS[L].trains.length, (L: number) => LEVELS[L].best!, (L: number) => LEVELS[L].sm!]) {
      for (let a = 301; a < 1000; a += 100) expect(mean(a, a + 99, f) / mean(151, 300, f), `${a}`).toBeGreaterThan(0.85), expect(mean(a, a + 99, f) / mean(151, 300, f), `${a}`).toBeLessThan(1.15);
    }
  });

  it('цели замечают скучный, непроходимый и нечестный уровень', () => {
    expect(meetsTarget(3, { rf: 0.5, gf: 0, sm: 1 })).toBe(false); // жадный не проигрывает никогда
    expect(meetsTarget(45, { rf: 0.95, gf: 0.8, sm: 0.3 })).toBe(false); // думающий игрок проигрывает
    expect(meetsTarget(31, { rf: 0.6, gf: 0.5, sm: 0.7 })).toBe(false); // на вводном «умному» нужно 80 %
    expect(meetsTarget(45, { rf: 0.95, gf: 0.8, sm: 0.7 })).toBe(true);
    expect(meetsTarget(105, { rf: 0.95, gf: 0.8, sm: 1 })).toBe(false); // мастерский уровень не должен проходиться всегда
    expect(meetsTarget(105, { rf: 0.95, gf: 0.8, sm: 0.6 })).toBe(true);
  });
});

describe('урок навеса на 2-м уровне', () => {
  it('под навес кто-то встаёт почти в любой игре', () => {
    expect(parkRate(levelData(SHED_LESSON))).toBeGreaterThanOrEqual(SHED_LESSON_MIN);
  }, 20_000);
});
