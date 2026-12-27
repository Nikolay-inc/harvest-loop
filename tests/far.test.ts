import { describe, expect, it, vi } from 'vitest';
import { boostersFor, continueMoves, continuePrice } from '../src/data/boosters';
import { chestsReady, claimFarmer, openStarChest, type Reward } from '../src/data/chests';
import { claimLogin, dailyOpen, winDaily } from '../src/data/daily';
import { cropsNear, isHard, LEVEL_COUNT, levelData, loadAllLevels } from '../src/data/levels';
import { addPoints, claimAll, claimable, claimedSum, PASS, passEvent, syncPass, tierOf } from '../src/data/pass';
import { claimQuest, claimQuestChest, dayKey, QUESTS_PER_DAY, questEvent, rollQuests } from '../src/data/quests';
import { levelReward } from '../src/data/rewards';
import { claimStarTractors } from '../src/data/tractors';
import { farmerLevel } from '../src/farm/farm';
import { ordersDue, orderSlots, syncOrders } from '../src/farm/orders';
import { startPlots } from '../src/farm/map';
import { mergeSaves } from '../src/state/merge';
import { emptySave, migrate, type SaveData } from '../src/state/save';

// Читает все пачки уровней.
vi.setConfig({ testTimeout: 60_000 });

const PER_DAY = 5;
const DAY = 86_400_000;

/** Награда не пустая: есть хоть что-то, и все числа — числа. */
const full = (r: Reward | null, what: string) => {
  expect(r, what).not.toBeNull();
  const n = r!.coins + (r!.harvest ?? 0) + (r!.gems ?? 0);
  expect(Number.isFinite(n), what).toBe(true);
  expect(n + r!.boosters.length + (r!.item ? 1 : 0) + (r!.tractor ? 1 : 0), what).toBeGreaterThan(0);
  expect(r!.boosters.every((b) => ['tow', 'shed', 'turn'].includes(b)), what).toBe(true);
};

/** Пройти уровни 300–1000 по 5 в день и забирать всё, что дают. */
function road(from: number, to: number) {
  let seed = 7;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const d: SaveData = { ...emptySave(), level: from, plots: startPlots(), farmerXp: 60_000 };
  d.farmerSeen = farmerLevel(d.farmerXp);
  for (let L = 1; L < from; L++) d.stars[L] = 3;
  d.chests = Math.floor(((from - 1) * 3) / 20);
  let now = new Date(2027, 0, 4, 12).getTime();
  const got = { chests: 0, farmer: 0, seasons: 0, questChests: 0, logins: 0, daily: 0, tiers: [] as number[], weeks: 0, at: [] as number[] };
  while (d.level <= to) {
    const day = dayKey(now);
    const [season, week, tier] = [d.pass.season, d.pass.week, d.pass.season ? tierOf(d) : 0];
    const left = syncPass(d, now, { crops: cropsNear(d.level), rand });
    if (left) full(left, `остаток сезона, ${d.level}`);
    if (d.pass.season !== season) got.seasons++, season && got.tiers.push(tier);
    if (d.pass.week !== week) got.weeks++, expect(d.pass.tasks, `неделя, ${d.level}`).toHaveLength(6);
    expect(d.pass.tasks.every((q) => q.goal > 0)).toBe(true);
    expect(rollQuests(d, now, cropsNear(d.level))).toBe(true);
    expect(d.quests.list, `задания дня, ${d.level}`).toHaveLength(QUESTS_PER_DAY);
    const login = claimLogin(d, day, rand);
    full(login!.reward, `вход, ${day}`);
    got.logins++;
    expect(dailyOpen(d, day) && winDaily(d, day)).toBe(true);
    got.daily++;
    for (let k = 0; k < PER_DAY && d.level <= to; k++) {
      const L = d.level;
      const lv = levelData(L);
      const r = levelReward(L, lv.g.flat().filter((c) => c !== null).length, 1, 1.2, false);
      expect(r.harvest, `L${L}`).toBeGreaterThan(20);
      expect(r.coins, `L${L}`).toBeGreaterThan(20 + 4 * L);
      expect(continuePrice(L)).toBe(continuePrice(100));
      expect(continueMoves(L)).toBe(continueMoves(100));
      expect(boostersFor(L)).toHaveLength(3);
      d.coins += r.coins;
      d.harvest += r.harvest;
      d.farmerXp += r.xp;
      d.stars[L] = isHard(L) ? 2 : 3;
      d.level++;
      questEvent(d, 'win');
      questEvent(d, 'harvest', r.harvest);
      if (d.stars[L] === 3) questEvent(d, 'perfect');
      addPoints(d, PASS.win);
    }
    while (chestsReady(d)) full(openStarChest(d, rand), `сундук за звёзды, ${d.level}`), got.chests++, got.at.push(d.level);
    const up = claimFarmer(d);
    if (up) full(up.reward, `фермер ${up.level}`), got.farmer++;
    claimStarTractors(d);
    // Задания фермы закрываем событиями.
    for (const q of d.quests.list) q.progress = q.goal;
    d.quests.list.forEach((_, i) => full(claimQuest(d, i), `задание, ${d.level}`));
    full(claimQuestChest(d, rand), `сундук дня, ${d.level}`);
    got.questChests++;
    passEvent(d, 'orders', 5);
    if (claimable(d).length) full(claimedSum(claimAll(d, rand)!), `ступень, ${d.level}`);
    syncOrders(d, now, rand);
    expect(d.orders.list.slice(0, orderSlots(d)).every((o) => o.want.length > 0 && o.coins > 0), `заказы, ${d.level}`).toBe(true);
    expect(ordersDue(d, now)).toBe(false);
    now += DAY;
  }
  return { d, got };
}

describe('после 300-го уровня ничего не кончается', () => {
  it('награды, сундуки, «Ярмарка», задания и заказы — на каждом шагу до 1000-го', async () => {
    await loadAllLevels();
    const { d, got } = road(300, LEVEL_COUNT);
    expect(d.level).toBe(LEVEL_COUNT + 1);
    // Сундук за каждые 20 звёзд, без пауз: 5 уровней в день — это 13–16 звёзд.
    expect(got.chests).toBeGreaterThan(95);
    for (let i = 1; i < got.at.length; i++) expect(got.at[i] - got.at[i - 1], `после ${got.at[i - 1]}-го`).toBeLessThanOrEqual(10);
    expect(got.farmer).toBeGreaterThan(5);
    expect(got.seasons).toBeGreaterThanOrEqual(5);
    // Каждый сезон начинается с нуля и проходится, а не обрывается.
    expect(got.tiers.every((n) => n > 5 && n <= PASS.tiers), got.tiers.join(' ')).toBe(true);
    expect(got.weeks).toBeGreaterThanOrEqual(20);
    expect(got.logins).toBe(got.daily);
  });

  it('сохранение с 1000 пройденных уровней читается и сливается без потерь', () => {
    const d: SaveData = { ...emptySave(), level: 1001 };
    for (let L = 1; L <= 1000; L++) d.stars[L] = 3;
    const back = migrate(JSON.parse(JSON.stringify(d)))!;
    expect([back.level, Object.keys(back.stars).length]).toEqual([1001, 1000]);
    const both = mergeSaves({ ...back, updatedAt: '2027-01-01T00:00:00.000Z' }, { ...emptySave(), level: 640, stars: { 700: 1, 5: 2 }, updatedAt: '2027-01-02T00:00:00.000Z' });
    expect([both.level, Object.values(both.stars).reduce<number>((s, n) => s + n, 0)]).toEqual([1001, 3000]);
  });
});
