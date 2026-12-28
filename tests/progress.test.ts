// Прокачка (этап 6): звёздные сундуки, уровень фермера, коллекция тракторов, задания дня.

import { describe, expect, it } from 'vitest';
import { def } from '../src/data/buildings';
import { CHEST, chestsReady, claimFarmer, openStarChest, rollChest } from '../src/data/chests';
import { claimQuest, claimQuestChest, dayKey, QUEST_IDS, questEvent, QUESTS, questsReady, rollQuests } from '../src/data/quests';
import { buyTractor, claimStarTractors, COLLECTION, pickTractor, wayOf } from '../src/data/tractors';
import { xpFor } from '../src/farm/farm';
import { emptySave, type SaveData } from '../src/state/save';
import { levelReward } from '../src/data/rewards';

const withStars = (n: number, over: Partial<SaveData> = {}): SaveData => ({ ...emptySave(), stars: Object.fromEntries(Array.from({ length: Math.ceil(n / 3) }, (_, i) => [i + 1, Math.min(3, n - i * 3) as 1 | 2 | 3])), ...over });

describe('сундук фермера', () => {
  it('по одному за каждые 20 звёзд', () => {
    const d = withStars(47);
    expect(chestsReady(d)).toBe(2);
    expect(openStarChest(d)).toBeTruthy();
    expect(openStarChest(d)).toBeTruthy();
    expect(openStarChest(d)).toBeNull();
    expect(d.chests).toBe(2);
    expect(d.coins).toBeGreaterThanOrEqual(100 + 2 * CHEST.coins[0]);
  });
  it('в сундуке монеты и бустер всегда, декор — редко и на склад, «Разворот» — не раньше 71-го', () => {
    const d = withStars(20);
    expect(rollChest(d, () => 0.99)).toMatchObject({ boosters: ['shed'] });
    const lucky = openStarChest(d, () => 0)!;
    expect(lucky.item && def(lucky.item).level).toBeLessThanOrEqual(d.level);
    expect(d.inventory).toEqual([{ type: lucky.item, lv: 1 }]);
    expect(d.tractorsOwned).toContain(lucky.tractor);
    for (let i = 0; i < 200; i++) expect(rollChest(d).boosters).not.toContain('turn');
  });
});

describe('уровень фермера', () => {
  it('награды за все новые уровни — один раз', () => {
    const d = emptySave();
    expect(claimFarmer(d)).toBeNull();
    d.farmerXp = xpFor(4);
    const r = claimFarmer(d)!;
    expect(r.level).toBe(4);
    expect(r.reward).toEqual({ coins: 25 + 30 + 35, boosters: ['tow'] });
    expect(claimFarmer(d)).toBeNull();
  });
});

describe('коллекция тракторов', () => {
  it('12 моделей коллекции: за звёзды, монеты и из сундуков', () => {
    expect(COLLECTION).toHaveLength(12);
    expect(new Set(COLLECTION.map((id) => wayOf(id).by))).toEqual(new Set(['start', 'stars', 'coins', 'chest']));
  });
  it('звёзды выдают сами, за монеты — покупка, выбрать можно только свою', () => {
    const d = withStars(48);
    expect(claimStarTractors(d)).toEqual(['retro', 'crawler']);
    expect(claimStarTractors(d)).toEqual([]);
    expect(buyTractor(d, 'mini')).toBe(false);
    d.coins = 700;
    expect(buyTractor(d, 'mini')).toBe(true);
    expect(d).toMatchObject({ coins: 100, tractorSkin: 'mini' });
    expect(pickTractor(d, 'gold')).toBe(false);
    expect(pickTractor(d, 'retro')).toBe(true);
  });
});

describe('задания дня', () => {
  const noon = new Date(2026, 11, 22, 12).getTime();
  it('в пуле 21, в день — 3 из разных групп, до полуночи не меняются', () => {
    expect(QUEST_IDS).toHaveLength(21);
    for (let i = 0; i < 60; i++) {
      const d = { ...emptySave(), level: 1 + i };
      expect(rollQuests(d, noon + i * 86400_000, ['carrot', 'cabbage'])).toBe(true);
      expect(d.quests.list).toHaveLength(3);
      expect(new Set(d.quests.list.map((q) => QUESTS[q.id].group)).size).toBe(3);
      expect(d.quests.list.some((q) => ['wheat', 'tomato', 'eggplant', 'blueberry'].includes(q.id))).toBe(false);
    }
    const d = emptySave();
    rollQuests(d, noon);
    expect(rollQuests(d, noon + 11 * 3600_000)).toBe(false);
    expect(rollQuests(d, noon + 13 * 3600_000)).toBe(true);
    expect(dayKey(noon)).toBe('2026-12-22');
  });
  it('прогресс, награды, сундук за все три', () => {
    const d = emptySave();
    d.quests = { day: dayKey(noon), list: ['win', 'carrot', 'bed'].map((id) => ({ id, goal: 2, progress: 0, claimed: false })), chestClaimed: false };
    expect(claimQuest(d, 0)).toBeNull();
    questEvent(d, 'win');
    questEvent(d, 'win', 5);
    questEvent(d, 'crop_carrot', 2);
    expect(d.quests.list[0].progress).toBe(2);
    expect(questsReady(d)).toBe(2);
    expect(claimQuest(d, 0)!.coins).toBeGreaterThan(0);
    expect(claimQuest(d, 0)).toBeNull();
    claimQuest(d, 1);
    questEvent(d, 'bed', 2);
    // За отдельные задания — только монеты: бустер лежит в сундуке за все три.
    expect(claimQuest(d, 2)!.boosters).toHaveLength(0);
    expect(questsReady(d)).toBe(1);
    expect(claimQuestChest(d)!.boosters.length).toBeGreaterThan(0);
    expect(claimQuestChest(d)).toBeNull();
    expect(questsReady(d)).toBe(0);
  });
});

it('урожая за грядку: до 10-го уровня — как было, после урока меньше, на плотных уровнях снова больше', () => {
  expect([1, 5, 10, 12, 30, 60, 105, 200, 1000].map((l) => levelReward(l, 100, 0, 1, false).harvest)).toEqual([230, 230, 230, 160, 170, 230, 180, 220, 230]);
  expect(levelReward(11, 100, 0, 1, false).harvest).toBe(195);
});

it('награда уровня: повтор даёт пятую часть', () => {
  expect(levelReward(10, 49, 2, 1.1, false)).toEqual({ harvest: 124, xp: 54, coins: 70, bonus: 10 });
  expect(levelReward(10, 49, 2, 1.1, true)).toEqual({ harvest: 25, xp: 11, coins: 14, bonus: 2 });
});
