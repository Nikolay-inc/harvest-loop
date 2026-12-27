// Стройка по времени (src/farm/build.ts): новая постройка и улучшение занимают время, ускорение — роликом и клевером.

import { describe, expect, it } from 'vitest';
import { BUILD, def, ITEM_TYPES, canUpgrade, maxLevel, SHOP_BUILD } from '../src/data/buildings';
import { rushPrice } from '../src/data/gems';
import { planNotes } from '../src/data/daily';
import { buildDone, buildLeft, buildsDue, buildTime, extraTime, finishBuilds, hurryBuild, isSite, rushBuild } from '../src/farm/build';
import { canFeed, craft, feed, known } from '../src/farm/chain';
import { buy, clockBroken, cozy, findSpot, healClock, ready, store, upgrade, upgradePrice } from '../src/farm/farm';
import { emptySave, normalize, type SaveData } from '../src/state/save';

const MIN = 60_000;
const farm = (over: Partial<SaveData> = {}): SaveData => ({ ...emptySave(), plots: Array(36).fill(true), level: 90, harvest: 99_999, coins: 99_999, gems: 500, barn: { wheat: 20 }, flags: { first_coop: true }, ...over });
const put = (d: SaveData, t: Parameters<typeof buy>[1], now = 1000) => {
  const at = findSpot(d, t, 9, 9)!;
  return buy(d, t, at.x, at.y, now)!;
};

describe('стройка', () => {
  it('сроки растут с уровнем открытия и держатся своих границ', () => {
    const list = SHOP_BUILD.filter(canUpgrade).sort((a, b) => def(a).level - def(b).level);
    const range: [number, number, number][] = [[10, 5, 60], [40, 120, 480], [100, 480, 1440], [200, 1440, 2160], [999, 2160, 2880]];
    for (const [i, t] of list.entries()) {
      const [, from, to] = range.find(([l]) => def(t).level <= l)!;
      expect(buildTime(t) / MIN, t).toBeGreaterThanOrEqual(from);
      expect(buildTime(t) / MIN, t).toBeLessThanOrEqual(to);
      if (i) expect(buildTime(t), t).toBeGreaterThanOrEqual(buildTime(list[i - 1]));
    }
  });
  it('цена ×2,5, а улучшения в монетах и опыт — от прежней', () => {
    for (const t of SHOP_BUILD.filter(canUpgrade)) expect(def(t).price, t).toBe(Math.round((def(t).coinBase! * 2.5) / 10) * 10);
    // Как было до задачи 23: 120, 160 и 1600 × 4, 10, 18, 30.
    const cost = (type: string) => [1, 2, 3, 4].map((lv) => upgradePrice({ type, lv }));
    expect(cost('coop')).toEqual([480, 1200, 2160, 3600]);
    expect(cost('mill')).toEqual([640, 1600, 2880, 4800]);
    expect(cost('balloons')).toEqual([6400, 16_000, 28_800, 48_000]);
    expect(cost('house')).toEqual([600, 1500, 2700, 4500]);
  });
  it('постройка сверх обычного числа строится двое суток', () => {
    const d = farm({ level: 320 });
    for (let i = 0; i < 2; i++) expect(buildLeft(put(d, 'coop', 0), 0)).toBe(buildTime('coop'));
    expect(buildLeft(put(d, 'coop', 0), 0)).toBe(extraTime());
    expect(extraTime()).toBe(48 * 60 * MIN);
  });
  it('у каждой постройки есть срок, все не дольше двух суток; декор и грядки — сразу', () => {
    for (const t of ITEM_TYPES) {
      if (canUpgrade(t)) expect(buildTime(t), t).toBeGreaterThan(0);
      else expect(buildTime(t), t).toBe(0);
      for (let lv = 1; lv <= maxLevel(t); lv++) expect(buildTime(t, lv), t).toBeLessThanOrEqual(48 * 60 * MIN);
    }
    expect(buildTime('mill', 2)).toBe(buildTime('mill') / 2);
    expect(buildTime('mill', 3)).toBe(buildTime('mill'));
    expect(put(farm(), 'bed').build).toBeUndefined();
  });

  it('пока строится — не работает и не даёт уюта; построили — работает', () => {
    const d = farm();
    const was = cozy(d);
    const b = put(d, 'cottage');
    expect(isSite(b)).toBe(true);
    expect(cozy(d)).toBe(was);
    const end = 1000 + buildTime('cottage');
    expect(buildDone(b, 1000 + buildTime('cottage') / 2)).toBeCloseTo(0.5);
    expect([buildsDue(d, end - 1), buildsDue(d, end)]).toEqual([false, true]);
    expect(finishBuilds(d, end).map((q) => [q.b.id, q.up])).toEqual([[b.id, false]]);
    expect(b.build).toBeUndefined();
    expect(cozy(d)).toBe(was + def('cottage').cozy!);
  });

  it('загон, рецепты, мастерская и склад ждут конца стройки', () => {
    const d = farm({ barn: { grass: 9, wheat: 9 } });
    const pen = put(d, 'cowshed', 0);
    const mill = put(d, 'mill', 0);
    const work = put(d, 'garage', 0);
    expect([canFeed(d, pen), feed(d, pen.id, 1), craft(d, mill.id, 'flour', 1), store(d, pen.id, 1)]).toEqual([0, 0, false, false]);
    expect(ready(work, 99 * 24 * 60 * MIN)).toBe(false);
    expect(known(d, () => true)).not.toContain('flour');
    finishBuilds(d, 24 * 60 * MIN);
    expect([feed(d, pen.id, 1) > 0, craft(d, mill.id, 'flour', 1)]).toEqual([true, true]);
    // Мастерская считает срок с конца стройки, а не с возвращения игрока.
    expect(work.t0).toBe(buildTime('garage'));
  });

  it('сад, достроенный без игрока, уже собирает яблоки; пасека ждёт цветов', () => {
    const d = farm({ level: 300 });
    const b = put(d, 'orchard', 0);
    const bees = put(d, 'apiary', 0);
    expect(b.jobs).toBeUndefined();
    finishBuilds(d, 40 * 60 * MIN);
    expect(b.jobs![0].end).toBeGreaterThan(buildTime('orchard'));
    expect(bees.jobs).toBeUndefined();
    expect(ready(b, 40 * 60 * MIN)).toBe(true);
  });

  it('улучшение: уровень растёт в конце, до того постройка работает, второй раз не начать', () => {
    const d = farm({ barn: { grass: 9 } });
    const b = put(d, 'cowshed', 0);
    finishBuilds(d, buildTime('cowshed'));
    const now = buildTime('cowshed');
    const had = d.coins;
    expect(upgrade(d, b.id, now)).toBe(true);
    expect([b.lv, isSite(b), d.coins]).toEqual([1, false, had - upgradePrice(b)!]);
    expect(upgrade(d, b.id, now)).toBe(false);
    expect(feed(d, b.id, now)).toBe(2);
    finishBuilds(d, now + buildTime('cowshed', 2));
    expect(b.lv).toBe(2);
  });

  it('первый курятник строится секунды', () => {
    const d = farm({ flags: {} });
    expect(buildLeft(put(d, 'coop'), 1000)).toBe(BUILD.first * 1000);
  });

  it('ролик сокращает на час, клевер достраивает', () => {
    const d = farm();
    const b = put(d, 'pigsty', 0);
    expect(hurryBuild(d, b.id, 0)).toBe(true);
    expect(buildLeft(b, 0)).toBe(buildTime('pigsty') - BUILD.adMs);
    const price = rushPrice(buildLeft(b, 0));
    expect(rushBuild(d, b.id, 0)).toBe(price);
    expect(d.gems).toBe(500 - price);
    expect(finishBuilds(d, 0)).toHaveLength(1);
    expect([hurryBuild(d, b.id, 0), rushBuild(d, b.id, 0)]).toEqual([false, 0]);
  });

  it('двое суток стройки — не поломка часов', () => {
    const d = farm({ level: 300 });
    const b = put(d, 'balloons', 0);
    expect([clockBroken(d, 0), healClock(d, 0), buildLeft(b, 0)]).toEqual([false, false, 48 * 60 * MIN]);
  });

  it('часы перевели назад — стройка не зависает; сохранение переживает стройку', () => {
    const d = farm();
    const b = put(d, 'mill', 100 * 24 * 60 * MIN);
    expect(healClock(d, 0)).toBe(true);
    expect(buildLeft(b, 0)).toBe(buildTime('mill'));
    expect(normalize(JSON.parse(JSON.stringify(d))).buildings.at(-1)!.build).toEqual(b.build);
  });

  it('напоминание: стройка закончится днём — о ней', () => {
    const noon = new Date(2026, 5, 1, 12).getTime();
    const d = farm();
    put(d, 'mill', noon);
    expect(planNotes(d, noon)[0]).toEqual({ at: noon + buildTime('mill'), kind: 'build' });
  });
});
