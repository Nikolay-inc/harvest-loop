import { describe, expect, it } from 'vitest';
import { recentEvents } from '../src/analytics';
import { buyBoosterGems } from '../src/data/boosters';
import { currency } from '../src/data/buildings';
import { TRACTOR_IDS } from '../src/data/tractors';
import { farmerReward, goldOdds, grant, rollChest, rollGoldChest } from '../src/data/chests';
import { addGems, GEMS, rushPrice, spendGems } from '../src/data/gems';
import { syncPass } from '../src/data/pass';
import { buy, findSpot, rush, waitLeft, whyNot } from '../src/farm/farm';
import { applyPurchase } from '../src/monetization/rules';
import { mergeSaves, toCloudPayload } from '../src/state/merge';
import { emptySave, migrate } from '../src/state/save';

const NOW = new Date(2026, 11, 23, 12).getTime();
const MIN = 60_000;
/** Случайность, которая выдаёт числа по кругу. */
const seq = (...list: number[]) => ((i) => () => list[i++ % list.length])(0);

describe('клевер', () => {
  it('приход и расход пишут аналитику; в минус не уйти', () => {
    const d = emptySave();
    addGems(d, 5, 'chest');
    expect(spendGems(d, 6, 'rush')).toBe(false);
    expect(d.gems).toBe(5);
    expect(spendGems(d, 5, 'booster')).toBe(true);
    expect(d.gems).toBe(0);
    expect(recentEvents().slice(-2).map((e) => e.name)).toEqual(['gems_earn', 'gems_spend']);
  });
  it('ускорение: первый час — 1 за каждые начатые 10 минут, дальше дешевле: сутки — малый набор, двое — до 110', () => {
    expect([1, 10 * MIN, 10 * MIN + 1, 55 * MIN].map(rushPrice)).toEqual([1, 1, 2, 6]);
    expect([1, 6, 12, 24, 36, 48].map((h) => rushPrice(h * 60 * MIN))).toEqual([6, 22, 36, 60, 80, 98]);
    expect(rushPrice(24 * 60 * MIN)).toBe(GEMS.packs.gems_s);
    for (let m = 1; m < 48 * 60; m += 7) expect(rushPrice((m + 7) * MIN), `${m} мин`).toBeGreaterThanOrEqual(rushPrice(m * MIN));
    const d = emptySave();
    d.buildings.push({ id: 'c', type: 'coop', x: 6, y: 6, lv: 1, t0: 0, jobs: [{ g: 'egg', n: 3, end: NOW + 25 * MIN }] });
    d.gems = 2;
    expect(rush(d, 'c', NOW)).toBe(0);
    expect(waitLeft(d.buildings.at(-1)!, NOW)).toBe(25 * MIN);
    d.gems = 5;
    expect(rush(d, 'c', NOW)).toBe(3);
    expect([d.gems, waitLeft(d.buildings.at(-1)!, NOW)]).toEqual([2, 0]);
    expect(rush(d, 'c', NOW), 'готово — платить не за что').toBe(0);
  });
  it('бустеры: 8, 6 и 10', () => {
    const d = emptySave();
    d.gems = 24;
    const was = { ...d.boosters };
    for (const k of ['tow', 'shed', 'turn'] as const) expect(buyBoosterGems(d, k)).toBe(true);
    expect(d.gems).toBe(0);
    expect(d.boosters).toEqual({ tow: was.tow + 1, shed: was.shed + 1, turn: was.turn + 1 });
    expect(buyBoosterGems(d, 'shed')).toBe(false);
  });
  it('сундук: изредка 2–5 штук, золотой — без клевера, но богаче', () => {
    const d = emptySave();
    d.level = 30;
    let hits = 0;
    let seed = 1;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 4000; i++) {
      const r = rollChest(d, rand);
      if (!r.gems) continue;
      hits++;
      expect(r.gems).toBeGreaterThanOrEqual(2);
      expect(r.gems).toBeLessThanOrEqual(5);
    }
    expect(hits / 4000).toBeGreaterThan(0.02);
    expect(hits / 4000).toBeLessThan(0.04);
    const gold = rollGoldChest(d, seq(0.01, 0.4, 0.7));
    expect(gold.gems).toBeUndefined();
    expect(gold.boosters.length).toBeGreaterThanOrEqual(3);
  });
  it('показанные шансы золотого сундука — настоящие', () => {
    const d = emptySave();
    d.level = 40;
    let seed = 5;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const list = Array.from({ length: 8000 }, () => rollGoldChest(d, rand));
    const odds = goldOdds(d);
    expect(list.every((r) => r.coins > 0 && r.boosters.length === 3)).toBe(true);
    expect(list.filter((r) => r.item).length / 8000).toBeCloseTo(odds.decor, 1);
    expect(Math.abs(list.filter((r) => r.tractor).length / 8000 - odds.tractor)).toBeLessThan(0.02);
    d.tractorsOwned = [...TRACTOR_IDS];
    expect(goldOdds(d).tractor).toBe(0);
  });
  it('фермер: каждый пятый уровень', () => {
    expect([4, 5, 6, 10].map((n) => farmerReward(n).gems ?? 0)).toEqual([0, GEMS.farmer, 0, GEMS.farmer]);
    const d = emptySave();
    grant(d, farmerReward(5), 'farmer');
    expect(d.gems).toBe(GEMS.farmer);
  });
  it('украшение сезона — за клевер, только пока идёт ярмарка и одно', () => {
    const d = emptySave();
    Object.assign(d, { level: 30, gems: 500 });
    expect(currency('fair_arch')).toBe('gems');
    syncPass(d, NOW);
    expect(whyNot(d, 'fair_arch')).toBeFalsy();
    const at = findSpot(d, 'fair_arch', 9, 9)!;
    expect(buy(d, 'fair_arch', at.x, at.y, NOW)).toBeTruthy();
    expect(d.gems).toBe(340);
    expect(whyNot(d, 'fair_arch')).toBeTruthy();
  });
});

describe('клевер в сохранении', () => {
  it('у старых сохранений — ноль', () => {
    const old = JSON.parse(JSON.stringify(emptySave())) as Record<string, unknown>;
    delete old.gems;
    delete old.pass;
    expect(migrate({ ...old, version: 9 }).gems).toBe(0);
  });
  it('купленное на другом устройстве не теряется и не удваивается', () => {
    const a = emptySave(new Date(NOW));
    applyPurchase(a, 'gems_m', 'tx1');
    const b = { ...emptySave(new Date(NOW + 1000)), gems: 7 };
    const m = mergeSaves(a, toCloudPayload(b));
    expect(m.gems).toBe(207);
    expect(mergeSaves(m, toCloudPayload(m)).gems).toBe(207);
    expect(mergeSaves(a, toCloudPayload(m)).gems).toBe(207);
  });
});
