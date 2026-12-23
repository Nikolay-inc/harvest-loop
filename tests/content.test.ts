// Что открывается на ферме и когда: сырьё не позже постройки, работа выгодна, новинки идут до самого конца.
import { describe, expect, it } from 'vitest';
import { LEVEL_COUNT } from '../src/data/levels';
import { def, ITEM_TYPES, canUpgrade, SEEDS, type ItemType } from '../src/data/buildings';
import { GOODS, levelOf, PENS, PRICE, RECIPES } from '../src/data/goods';

describe('новинки фермы', () => {
  it('у каждого товара есть, откуда он берётся', () => {
    for (const g of GOODS) expect(levelOf(g), g).toBeGreaterThan(0);
  });

  it('постройку есть чем занять в день открытия: корм или хотя бы один рецепт', () => {
    for (const t of Object.keys(PENS) as ItemType[]) if (PENS[t]!.feed.length) expect(Math.min(...PENS[t]!.feed.map(levelOf)), t).toBeLessThanOrEqual(def(t).level);
    for (const t of new Set(Object.values(RECIPES).map((r) => r!.at as ItemType))) {
      const first = Math.min(...GOODS.filter((g) => RECIPES[g]?.at === t).map(levelOf));
      expect(first, t).toBeLessThanOrEqual(def(t).level);
    }
  });

  it('рецепт дороже своего сырья', () => {
    for (const g of GOODS) if (RECIPES[g]) expect(PRICE[g], g).toBeGreaterThan(RECIPES[g]!.need.reduce((s, [k, n]) => s + PRICE[k] * n, 0));
  });

  it('новая постройка или растение — не реже, чем раз в 12 уровней до самого конца', () => {
    const at = [...ITEM_TYPES.filter((t) => canUpgrade(t)).map((t) => def(t).level), ...Object.values(SEEDS).map((s) => s.level)].sort((a, b) => a - b);
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1], `после ${at[i - 1]}-го`).toBeLessThanOrEqual(12);
    expect(at[at.length - 1]).toBeGreaterThanOrEqual(LEVEL_COUNT - 12);
  });
});
