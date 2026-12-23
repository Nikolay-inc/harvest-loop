// Что открывается на ферме и когда: сырьё не позже постройки, работа выгодна, новинки идут до самого конца.
import { describe, expect, it } from 'vitest';
import { def, ITEM_TYPES, canUpgrade, SEEDS, type ItemType, type Seed } from '../src/data/buildings';
import { GOODS, isCrop, PENS, PRICE, RECIPES, type Good } from '../src/data/goods';

/** С какого уровня товар можно получить: грядка, загон или рецепт (вместе со всем сырьём). */
function from(g: Good): number {
  if (isCrop(g)) return SEEDS[g as Seed].level;
  const pen = (Object.keys(PENS) as ItemType[]).find((t) => PENS[t]!.out === g);
  if (pen) return Math.max(def(pen).level, ...(PENS[pen]!.feed.length ? [Math.min(...PENS[pen]!.feed.map(from))] : []));
  const r = RECIPES[g]!;
  return Math.max(def(r.at as ItemType).level, ...r.need.map(([k]) => from(k)));
}

describe('новинки фермы', () => {
  it('у каждого товара есть, откуда он берётся', () => {
    for (const g of GOODS) expect(from(g), g).toBeGreaterThan(0);
  });

  it('постройку есть чем занять в день открытия: корм или хотя бы один рецепт', () => {
    for (const t of Object.keys(PENS) as ItemType[]) if (PENS[t]!.feed.length) expect(Math.min(...PENS[t]!.feed.map(from)), t).toBeLessThanOrEqual(def(t).level);
    for (const t of new Set(Object.values(RECIPES).map((r) => r!.at as ItemType))) {
      const first = Math.min(...GOODS.filter((g) => RECIPES[g]?.at === t).map(from));
      expect(first, t).toBeLessThanOrEqual(def(t).level);
    }
  });

  it('рецепт дороже своего сырья', () => {
    for (const g of GOODS) if (RECIPES[g]) expect(PRICE[g], g).toBeGreaterThan(RECIPES[g]!.need.reduce((s, [k, n]) => s + PRICE[k] * n, 0));
  });

  it('новая постройка или растение — не реже, чем раз в 12 уровней до 136-го', () => {
    const at = [...ITEM_TYPES.filter((t) => canUpgrade(t)).map((t) => def(t).level), ...Object.values(SEEDS).map((s) => s.level)].sort((a, b) => a - b);
    for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1], `после ${at[i - 1]}-го`).toBeLessThanOrEqual(12);
    expect(at[at.length - 1]).toBeGreaterThanOrEqual(136);
  });
});
