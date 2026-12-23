// Награды (этап 6.1): сундук фермера за каждые 20 звёзд и за три задания дня, награды уровней фермера.
// Шансы и суммы — в CHEST (этап 11 подменит их из Remote Config). Чистые функции — тест tests/progress.test.ts.

import { FARMER_MAX, farmerLevel, totalStars } from '../farm/farm';
import type { SaveData } from '../state/save';
import { addGems, GEMS, type GemSource } from './gems';
import { boostersFor, type BoosterKind } from './boosters';
import { def, ITEM_TYPES, stageOf, type ItemType } from './buildings';
import { chestTractors, type TractorId } from './tractors';

export interface Reward {
  coins: number;
  boosters: BoosterKind[];
  item?: ItemType;
  tractor?: TractorId;
  /** Клевер и урожай — из сундуков, уровней фермера и пропуска. */
  gems?: number;
  harvest?: number;
  /** Остальные предметы и модели, если наград несколько разом (sumRewards). */
  items?: ItemType[];
  tractors?: TractorId[];
}

export const CHEST = {
  /** Звёзд на один сундук. */
  stars: 20,
  coins: [80, 160] as const,
  /** Прибавка монет с 31-го и с 61-го уровня. */
  coinsPerStage: 60,
  /** Второй бустер, редкий декор, модель трактора. */
  secondBooster: 0.4,
  decor: 0.2,
  tractor: 0.12,
};

/** Звёзды в счёт сундука: уровни и уровни дня. */
export const chestStars = (d: SaveData) => totalStars(d) + d.daily.stars;
/** Сколько звёздных сундуков ждут. */
export const chestsReady = (d: SaveData) => Math.max(0, Math.floor(chestStars(d) / CHEST.stars) - d.chests);

/** Содержимое сундука. rand — [0, 1). */
export function rollChest(d: SaveData, rand: () => number = Math.random): Reward {
  const kinds = boostersFor(d.level);
  const booster = () => kinds[Math.floor(rand() * kinds.length)];
  const r: Reward = {
    coins: Math.round((CHEST.coins[0] + rand() * (CHEST.coins[1] - CHEST.coins[0]) + CHEST.coinsPerStage * (stageOf(d.level) - 1)) / 5) * 5,
    boosters: [booster()],
  };
  if (rand() < CHEST.secondBooster) r.boosters.push(booster());
  // Декор — из того, что уже продаётся; чем дороже, тем ценнее подарок: из верхней половины цен.
  const deco = ITEM_TYPES.filter((t) => def(t).kind === 'deco' && !def(t).event && def(t).level <= d.level).sort((a, b) => def(b).price - def(a).price);
  if (rand() < CHEST.decor) r.item = deco[Math.floor((rand() * deco.length) / 2)];
  const models = chestTractors(d);
  if (models.length && rand() < CHEST.tractor) r.tractor = models[Math.floor(rand() * models.length)];
  if (rand() < GEMS.chest) r.gems = GEMS.chestN[0] + Math.floor(rand() * (GEMS.chestN[1] - GEMS.chestN[0] + 1));
  return r;
}

/** Украшение в золотом сундуке, если обычный бросок его не дал. */
const GOLD_DECOR = 0.5;

/** Золотой сундук «Ярмарки»: вдвое больше монет, три бустера, украшение и модель — чаще. */
export function rollGoldChest(d: SaveData, rand: () => number = Math.random): Reward {
  const r = rollChest(d, rand);
  const can = boostersFor(d.level);
  const deco = ITEM_TYPES.filter((t) => def(t).kind === 'deco' && !def(t).event && def(t).level <= d.level);
  const models = chestTractors(d);
  delete r.gems;
  r.coins *= 2;
  while (r.boosters.length < 3) r.boosters.push(can[r.boosters.length % can.length]);
  if (!r.item && deco.length && rand() < GOLD_DECOR) r.item = deco[Math.floor(rand() * deco.length)];
  if (!r.tractor && models.length && rand() < CHEST.tractor * 2) r.tractor = models[Math.floor(rand() * models.length)];
  return r;
}

/**
 * Шансы золотого сундука, доли от 0 до 1. Он открывается за клевер, а клевер продаётся: App Store и Google Play требуют
 * показать шансы до покупки. Монеты и три бустера — всегда.
 */
export function goldOdds(d: SaveData): { decor: number; tractor: number } {
  return {
    decor: CHEST.decor + (1 - CHEST.decor) * GOLD_DECOR,
    tractor: chestTractors(d).length ? CHEST.tractor + (1 - CHEST.tractor) * CHEST.tractor * 2 : 0,
  };
}

/** Все предметы и модели награды. */
export const itemsOf = (r: Reward): ItemType[] => [...(r.item ? [r.item] : []), ...(r.items ?? [])];
export const tractorsOf = (r: Reward): TractorId[] => [...(r.tractor ? [r.tractor] : []), ...(r.tractors ?? [])];

/** Несколько наград одной: для окна «Забрать всё». Каждая уже выдана. */
export function sumRewards(list: readonly Reward[]): Reward {
  const items = list.flatMap(itemsOf);
  const tractors = list.flatMap(tractorsOf);
  const sum = (k: 'coins' | 'gems' | 'harvest') => list.reduce((s, r) => s + (r[k] ?? 0), 0);
  return {
    coins: sum('coins'),
    boosters: list.flatMap((r) => r.boosters),
    ...(sum('gems') ? { gems: sum('gems') } : {}),
    ...(sum('harvest') ? { harvest: sum('harvest') } : {}),
    ...(items.length ? { item: items[0] } : {}),
    ...(items.length > 1 ? { items: items.slice(1) } : {}),
    ...(tractors.length ? { tractor: tractors[0] } : {}),
    ...(tractors.length > 1 ? { tractors: tractors.slice(1) } : {}),
  };
}

/** Выдать награду; предмет — на склад. */
export function grant(d: SaveData, r: Reward, source: GemSource = 'chest') {
  d.coins += r.coins;
  d.harvest += r.harvest ?? 0;
  addGems(d, r.gems ?? 0, source);
  for (const b of r.boosters) d.boosters[b]++;
  if (r.item) {
    d.inventory.push({ type: r.item, lv: 1 });
    d.flags.stock_new = true; // точка на «Складе», см. farm/alerts.ts
  }
  if (r.tractor && !d.tractorsOwned.includes(r.tractor)) d.tractorsOwned.push(r.tractor);
}

/** Открыть звёздный сундук; null — ещё не накопилось. */
export function openStarChest(d: SaveData, rand?: () => number): Reward | null {
  if (!chestsReady(d)) return null;
  const r = rollChest(d, rand);
  d.chests++;
  grant(d, r);
  return r;
}

// ── Уровень фермера ───────────────────────────────────────────────────────────────────────────────────────────

/** Награда за уровень фермера n (со 2-го): монеты, каждый третий — бустер, каждый пятый (с 30-го — двадцать пятый) — клевер. */
export function farmerReward(n: number): Reward {
  return { coins: 15 + 5 * n, boosters: n % 3 === 0 ? [n % 6 === 0 ? 'shed' : 'tow'] : [], ...(n % (GEMS.farmerEvery * (n > 30 ? 5 : 1)) === 0 && GEMS.farmer ? { gems: GEMS.farmer } : {}) };
}

/** Выдать награды за все новые уровни фермера разом; null — новых нет. */
export function claimFarmer(d: SaveData): { level: number; reward: Reward } | null {
  const level = Math.min(FARMER_MAX, farmerLevel(d.farmerXp));
  if (level <= d.farmerSeen) return null;
  const from = d.farmerSeen + 1;
  const sum = sumRewards(Array.from({ length: level - d.farmerSeen }, (_, i) => farmerReward(from + i)));
  d.farmerSeen = level;
  grant(d, sum, 'farmer');
  return { level, reward: sum };
}
