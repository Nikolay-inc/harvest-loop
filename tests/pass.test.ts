import { afterEach, describe, expect, it } from 'vitest';
import { def } from '../src/data/buildings';
import { addPoints, buyPremium, canClaim, claimable, claimAll, claimedSum, claimTier, giftOf, LANES, PASS, passDue, passEvent, passLeft, passOn, seasonDeco, syncPass, tierOf, WEEKLY, weekKey } from '../src/data/pass';
import { claimQuest, claimQuestChest, dayKey, questEvent } from '../src/data/quests';
import { farmCalls } from '../src/farm/alerts';
import { owned } from '../src/farm/farm';
import { mergeSaves, toCloudPayload } from '../src/state/merge';
import { emptySave, migrate, type SaveData } from '../src/state/save';

const DAY = 86_400_000;
/** Среда. */
const NOW = new Date(2026, 11, 23, 12).getTime();
const at = (days: number) => new Date(2026, 11, 23 + days, 12).getTime();
const saved = { ...PASS };
afterEach(() => void Object.assign(PASS, saved));

const on = (over: Partial<SaveData> = {}) => {
  const d = Object.assign(emptySave(new Date(NOW)), { level: 20 }, over);
  syncPass(d, NOW);
  return d;
};
const reach = (d: SaveData, tier: number) => addPoints(d, tier * PASS.perTier - d.pass.points);

describe('сезон', () => {
  it('начинается в день, когда игрок дорос, и длится 28 дней', () => {
    const d = emptySave();
    d.level = PASS.fromLevel - 1;
    expect(passDue(d, NOW)).toBe(false);
    syncPass(d, NOW);
    expect(passOn(d)).toBe(false);
    d.level++;
    expect(passDue(d, NOW)).toBe(true);
    syncPass(d, NOW);
    expect(d.pass).toMatchObject({ season: 1, start: '2026-12-23', week: '2026-12-21' });
    expect(passDue(d, NOW)).toBe(false);
    expect(passLeft(d, NOW)).toBe(27.5 * DAY);
  });
  it('дата и номер с сервера: до начала ярмарки нет, дальше сезоны подряд', () => {
    Object.assign(PASS, { start: '2027-01-04', id: 3 });
    const d = on();
    expect(passOn(d)).toBe(false);
    syncPass(d, new Date(2027, 0, 4, 1).getTime());
    expect(d.pass.season).toBe(3);
    syncPass(d, new Date(2027, 1, 1, 1).getTime());
    expect(d.pass.season).toBe(4);
  });
  it('сезон кончился: невзятое выдаётся само, купленная дорожка — тоже, счёт с нуля', () => {
    const d = on({ gems: 300 });
    reach(d, 10);
    buyPremium(d);
    claimTier(d, 'free', 1);
    const coins = d.coins;
    const left = syncPass(d, at(28), { rand: () => 0.99 })!;
    expect(left.coins).toBeGreaterThan(0);
    expect(d.coins).toBe(coins + left.coins);
    expect(owned(d, 'scarecrow_gold')).toBe(1);
    expect(d.pass).toMatchObject({ season: 2, points: 0, premium: false, free: [], paid: [] });
    expect(syncPass(d, at(28))).toBeNull();
  });
  it('без золотой дорожки её подарки не выдаются', () => {
    const d = on();
    reach(d, 10);
    syncPass(d, at(28), { rand: () => 0.99 });
    expect(owned(d, 'scarecrow_gold')).toBe(0);
  });
  it('часы назад сезон не вернут, вперёд — перематывают один раз; серверу верим', () => {
    const d = on();
    syncPass(d, at(28));
    expect(d.pass.season).toBe(2);
    syncPass(d, NOW);
    expect(d.pass.season).toBe(2);
    expect(passDue(d, NOW)).toBe(false);
    expect(passDue(d, NOW, true)).toBe(true);
    syncPass(d, NOW, { sure: true });
    expect(d.pass.season).toBe(1);
  });
  it('выключенная ярмарка: ни кнопки, ни очков', () => {
    PASS.enabled = false;
    const d = on();
    expect(passOn(d)).toBe(false);
    addPoints(d, 500);
    expect(d.pass.points).toBe(0);
  });
});

describe('ступени', () => {
  it('30 ступеней в каждой дорожке; на 10, 20 и 30-й — клевер и украшения сезона', () => {
    expect([LANES.free.length, LANES.paid.length]).toEqual([PASS.tiers, PASS.tiers]);
    expect([10, 20, 30].map((n) => LANES.free[n - 1].gems)).toEqual([10, 10, 10]);
    expect([10, 20, 30].map((n) => LANES.paid[n - 1].item)).toEqual(['scarecrow_gold', 'fair_arch', 'carousel']);
  });
  it('клевера за сезон: бесплатно не больше 40, на золотой — около 250, меньше цены дорожки', () => {
    const sum = (lane: 'free' | 'paid') => LANES[lane].reduce((s, g) => s + (g.gems ?? 0), 0);
    expect(sum('free')).toBeLessThanOrEqual(40);
    expect(sum('paid')).toBe(250);
    expect(sum('free') + sum('paid')).toBeLessThan(PASS.price);
  });
  it('взять можно пройденное и один раз; золотая — после покупки, сразу всё', () => {
    const d = on({ gems: 299 });
    reach(d, 3);
    expect(tierOf(d)).toBe(3);
    expect(farmCalls(d)).toBe(true);
    expect([canClaim(d, 'free', 3), canClaim(d, 'free', 4), canClaim(d, 'paid', 1)]).toEqual([true, false, false]);
    expect(claimTier(d, 'free', 1)).toMatchObject({ coins: LANES.free[0].coins });
    expect(claimTier(d, 'free', 1)).toBeNull();
    expect(buyPremium(d)).toBe(false);
    d.gems = 310;
    expect(buyPremium(d)).toBe(true);
    expect(d.gems).toBe(10);
    expect(buyPremium(d)).toBe(false);
    expect(claimable(d)).toHaveLength(5);
    expect(claimAll(d)).not.toBeNull();
    expect(d.gems).toBe(35);
    expect(claimable(d)).toHaveLength(0);
  });
  it('«Забрать всё»: сундуки отдельно, остальное суммой, в сохранении — ровно то же, что по одному', () => {
    const seq = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const make = () => {
      const d = on({ gems: 300, level: 60 });
      reach(d, 10);
      buyPremium(d);
      return d;
    };
    // Ступени 1–10 обеих дорожек: обычный сундук, два золотых, пугало, монеты, урожай, клевер, бустеры.
    const seed = Array.from({ length: 500 }, (_, i) => i + 1).find((s) => {
      const c = claimAll(make(), seq(s))!.chests;
      return c.some((q) => q.kind === 'gold' && q.reward.tractor) && c.filter((q) => q.reward.item).length > 1;
    })!;
    const [all, one] = [make(), make()];
    const start = structuredClone(all);
    const got = claimAll(all, seq(seed))!;
    expect(got.chests.map((c) => c.kind).sort()).toEqual(['chest', 'gold', 'gold']);
    expect(got.rest).toMatchObject({ item: 'scarecrow_gold' });
    expect(got.rest!.gems).toBeGreaterThan(0);
    expect(got.rest!.boosters.length).toBeGreaterThan(0);
    const rand = seq(seed);
    for (const [lane, n] of claimable(one)) claimTier(one, lane, n, rand);
    expect(all).toEqual(one);
    // Показанное равно полученному.
    const sum = claimedSum(got);
    expect(all.coins - start.coins).toBe(sum.coins);
    expect(all.gems - start.gems).toBe(sum.gems);
    expect(all.harvest - start.harvest).toBe(sum.harvest);
    expect(all.inventory.slice(start.inventory.length).map((q) => q.type).sort()).toEqual([sum.item, ...(sum.items ?? [])].sort());
    expect(all.tractorsOwned.filter((t) => !start.tractorsOwned.includes(t)).sort()).toEqual([sum.tractor, ...(sum.tractors ?? [])].filter(Boolean).sort());
    for (const k of ['tow', 'shed', 'turn'] as const) expect(all.boosters[k] - start.boosters[k]).toBe(sum.boosters.filter((b) => b === k).length);
  });
  it('украшение, которое уже есть, заменяют монеты, и в магазине его больше нет', () => {
    const d = on({ gems: 300 });
    expect(seasonDeco(d)).toHaveLength(3);
    d.inventory.push({ type: 'scarecrow_gold', lv: 1 });
    expect(giftOf(d, 'paid', 10)).toEqual({ coins: PASS.instead });
    expect(seasonDeco(d)).not.toContain('scarecrow_gold');
    for (const t of seasonDeco(d)) expect(def(t).gems! >= 120 && def(t).gems! <= 200).toBe(true);
  });
  it('очки не уходят за последнюю ступень', () => {
    const d = on();
    addPoints(d, 1e6);
    expect(d.pass.points).toBe(PASS.tiers * PASS.perTier);
  });
});

describe('очки и задания недели', () => {
  it('шесть заданий: три на уровнях, три на ферме, по 150–250 очков; культура — не больше одной', () => {
    for (let k = 0; k < 40; k++) {
      const d = emptySave();
      d.level = 5 + 2 * k;
      syncPass(d, NOW + k * 7 * DAY, { crops: ['carrot', 'cabbage'] });
      const ids = d.pass.tasks.map((q) => q.id);
      expect(new Set(ids).size).toBe(6);
      expect(ids.filter((id) => WEEKLY[id].side === 'level')).toHaveLength(3);
      expect(ids.filter((id) => WEEKLY[id].on.startsWith('crop_')).length).toBeLessThanOrEqual(1);
      expect(ids.some((id) => ['wheat', 'tomato', 'eggplant', 'blueberry'].includes(id))).toBe(false);
      for (const id of ids) expect(WEEKLY[id].points >= 150 && WEEKLY[id].points <= 250).toBe(true);
    }
  });
  it('цели растут с уровнем', () => {
    for (const w of Object.values(WEEKLY)) expect(w.goal(5) <= w.goal(45) && w.goal(45) <= w.goal(80)).toBe(true);
  });
  it('меняются по понедельникам', () => {
    expect(weekKey(new Date(2026, 11, 27, 23, 59).getTime())).toBe('2026-12-21');
    expect(weekKey(new Date(2026, 11, 28, 0, 1).getTime())).toBe('2026-12-28');
    const d = on();
    d.pass.tasks[0].progress = 3;
    expect(passDue(d, at(5))).toBe(true);
    syncPass(d, at(5));
    expect(d.pass.week).toBe('2026-12-28');
    expect(d.pass.tasks.every((q) => !q.progress)).toBe(true);
  });
  it('те же события, что у заданий дня; выполнено — очки один раз', () => {
    const d = on();
    d.pass.tasks = [{ id: 'win', goal: 2, progress: 0, claimed: false }];
    questEvent(d, 'win');
    expect(d.pass.points).toBe(0);
    questEvent(d, 'win');
    passEvent(d, 'win', 5);
    expect(d.pass.points).toBe(WEEKLY.win.points);
  });
  it('задание дня — 30, сундук за все три — 50', () => {
    const d = on();
    d.quests = { day: dayKey(NOW), list: [0, 1, 2].map(() => ({ id: 'win', goal: 1, progress: 1, claimed: false })), chestClaimed: false };
    for (let i = 0; i < 3; i++) claimQuest(d, i);
    claimQuestChest(d, () => 0.5);
    expect(d.pass.points).toBe(140);
  });
});

describe('пропуск в сохранении', () => {
  it('переживает запись и миграцию', () => {
    const d = on({ gems: 300 });
    reach(d, 4);
    buyPremium(d);
    claimTier(d, 'paid', 2);
    expect(migrate(JSON.parse(JSON.stringify(d))).pass).toEqual(d.pass);
  });
  it('слияние: очки и забранное — с обоих устройств', () => {
    const [a, b] = [on(), on()];
    reach(a, 5);
    claimTier(a, 'free', 1);
    reach(b, 3);
    claimTier(b, 'free', 2);
    b.updatedAt = new Date(NOW + 1000).toISOString();
    const m = mergeSaves(a, toCloudPayload(b));
    expect(tierOf(m)).toBe(5);
    expect(m.pass.free).toEqual([1, 2]);
  });
});
