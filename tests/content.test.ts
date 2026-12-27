// Что открывается на ферме и когда: сырьё не позже постройки, работа выгодна, новинки идут до самого конца.
import { describe, expect, it } from 'vitest';
import { def, ITEM_TYPES, canUpgrade, SEEDS, type ItemType, type Seed, extraLevels } from '../src/data/buildings';
import { LEVEL_COUNT } from '../src/data/levels';
import { GOODS, levelOf, PENS, PRICE, RECIPES, type Good } from '../src/data/goods';
import { CROPS } from '../src/ui/art';

describe('новинки фермы', () => {
  it('у каждого товара есть, откуда он берётся', () => {
    for (const g of GOODS) expect(levelOf(g), g).toBeGreaterThan(0);
  });

  it('каждая культура для чего-то нужна: корм или рецепт', () => {
    const used = new Set([...Object.values(PENS).flatMap((p) => [...p!.feed]), ...Object.values(RECIPES).flatMap((r) => r!.need.map(([g]) => g))]);
    expect(Object.keys(SEEDS).filter((s) => !used.has(s as Good))).toEqual([]);
  });

  it('без корма — только сад', () => {
    expect((Object.keys(PENS) as ItemType[]).filter((t) => !PENS[t]!.feed.length)).toEqual(['orchard']);
  });

  it('новые культуры — в конце списка: первые шесть читают уровни', () => {
    expect(Object.keys(SEEDS).slice(0, 6)).toEqual([...CROPS]);
    expect(Object.keys(SEEDS).slice(-2)).toEqual(['grass', 'oats']);
    expect([SEEDS.grass.level, SEEDS.oats.level]).toEqual([5, 16]);
  });

  it('постройку есть чем занять в день открытия: корм или хотя бы один рецепт', () => {
    for (const t of Object.keys(PENS) as ItemType[]) if (PENS[t]!.feed.length) expect(Math.min(...PENS[t]!.feed.map(levelOf)), t).toBeLessThanOrEqual(def(t).level);
    for (const t of new Set(Object.values(RECIPES).map((r) => r!.at as ItemType))) {
      const first = Math.min(...GOODS.filter((g) => RECIPES[g]?.at === t).map(levelOf));
      expect(first, t).toBeLessThanOrEqual(def(t).level);
    }
  });

  it('культуры растут от 10 минут до 6 часов, чем позже открылась — тем дольше (корма — быстрее)', () => {
    const feeds = new Set(Object.values(PENS).flatMap((p) => [...p!.feed]));
    const list = (Object.keys(SEEDS) as Seed[]).sort((a, b) => SEEDS[a].level - SEEDS[b].level);
    const times = list.map((s) => SEEDS[s].time);
    expect([Math.min(...times), Math.max(...times)]).toEqual([600, 6 * 3600]);
    // Допуск: не короче половины самой долгой из открытых раньше.
    list.forEach((s, i) => feeds.has(s) || expect(SEEDS[s].time * 2, s).toBeGreaterThanOrEqual(Math.max(0, ...times.slice(0, i))));
  });

  it('опыт и цена культуры — по часам роста: долгая выгоднее за посадку, быстрая — за час', () => {
    for (const s of Object.keys(SEEDS) as Seed[]) {
      const h = SEEDS[s].time / 3600;
      expect(Math.abs(PRICE[s] - Math.max(PRICE.wheat, 2.3 + 4.2 * h)), s).toBeLessThanOrEqual(0.55);
      expect(Math.abs(SEEDS[s].xp - Math.max(SEEDS.wheat.xp, 0.8 + 1.5 * h)), s).toBeLessThanOrEqual(0.55);
    }
  });

  it('рецепт дороже своего сырья', () => {
    for (const g of GOODS) if (RECIPES[g]) expect(PRICE[g], g).toBeGreaterThan(RECIPES[g]!.need.reduce((s, [k, n]) => s + PRICE[k] * n, 0));
  });

  it('новая постройка или растение — не реже, чем раз в 12 уровней до 300-го (дальше новое — земля)', () => {
    const at = [...ITEM_TYPES.filter((t) => canUpgrade(t)).map((t) => def(t).level), ...Object.values(SEEDS).map((s) => s.level)].sort((a, b) => a - b);
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1], `после ${at[i - 1]}-го`).toBeLessThanOrEqual(12);
    expect(at[at.length - 1]).toBeGreaterThanOrEqual(300 - 12);
    // Дальше — ещё по одной такой же постройке, тоже без пауз и почти до 1000-го.
    const more = ITEM_TYPES.flatMap(extraLevels).sort((a, b) => a - b);
    for (const [i, l] of more.entries()) expect(l - (more[i - 1] ?? 300), `${l}-й`).toBeLessThanOrEqual(12);
    expect(new Set(more).size).toBe(more.length);
    expect(more[more.length - 1]).toBeGreaterThanOrEqual(LEVEL_COUNT - 12);
    expect(more[more.length - 1]).toBeLessThanOrEqual(LEVEL_COUNT);
  });
});
