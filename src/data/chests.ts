// Награды (этап 6.1): сундук фермера за каждые 20 звёзд и за три задания дня, награды уровней фермера.
// Шансы и суммы — в CHEST (этап 11 подменит их из Remote Config). Чистые функции — тест tests/progress.test.ts.

import { FARMER_MAX, farmerLevel, totalStars } from '../farm/farm';
import { districtOpen, type District } from '../farm/map';
import type { SaveData } from '../state/save';
import { boostersFor, type BoosterKind } from './boosters';
import { def, ITEM_TYPES, type ItemType } from './buildings';
import { chestTractors, type TractorId } from './tractors';

export interface Reward {
  coins: number;
  boosters: BoosterKind[];
  item?: ItemType;
  tractor?: TractorId;
}

export const CHEST = {
  /** Звёзд на один сундук. */
  stars: 20,
  coins: [80, 160] as const,
  /** Прибавка монет за каждый открытый район. */
  coinsPerDistrict: 60,
  /** Второй бустер, редкий декор, модель трактора. */
  secondBooster: 0.4,
  decor: 0.2,
  tractor: 0.12,
};

export const EMPTY_REWARD = (): Reward => ({ coins: 0, boosters: [] });

/** Звёзды в счёт сундука: уровни и уровни дня. */
export const chestStars = (d: SaveData) => totalStars(d) + d.daily.stars;
/** Сколько звёздных сундуков ждут. */
export const chestsReady = (d: SaveData) => Math.max(0, Math.floor(chestStars(d) / CHEST.stars) - d.chests);

/** Содержимое сундука. rand — [0, 1). */
export function rollChest(d: SaveData, rand: () => number = Math.random): Reward {
  const open = ([0, 1, 2] as District[]).filter((k) => districtOpen(d.plots, k)).length;
  const kinds = boostersFor(d.level);
  const booster = () => kinds[Math.floor(rand() * kinds.length)];
  const r: Reward = {
    coins: Math.round((CHEST.coins[0] + rand() * (CHEST.coins[1] - CHEST.coins[0]) + CHEST.coinsPerDistrict * (open - 1)) / 5) * 5,
    boosters: [booster()],
  };
  if (rand() < CHEST.secondBooster) r.boosters.push(booster());
  // Декор — из открытых районов, чем дороже, тем ценнее подарок: из верхней половины цен.
  const deco = ITEM_TYPES.filter((t) => def(t).kind === 'deco' && !def(t).event && def(t).era <= open).sort((a, b) => def(b).price - def(a).price);
  if (rand() < CHEST.decor) r.item = deco[Math.floor((rand() * deco.length) / 2)];
  const models = chestTractors(d);
  if (models.length && rand() < CHEST.tractor) r.tractor = models[Math.floor(rand() * models.length)];
  return r;
}

/** Выдать награду; предмет — на склад. */
export function grant(d: SaveData, r: Reward) {
  d.coins += r.coins;
  for (const b of r.boosters) d.boosters[b]++;
  if (r.item) d.inventory.push({ type: r.item, lv: 1 });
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

/** Награда за уровень фермера n (со 2-го): монеты, каждый третий — бустер. */
export function farmerReward(n: number): Reward {
  return { coins: 15 + 5 * n, boosters: n % 3 === 0 ? [n % 6 === 0 ? 'shed' : 'tow'] : [] };
}

/** Выдать награды за все новые уровни фермера разом; null — новых нет. */
export function claimFarmer(d: SaveData): { level: number; reward: Reward } | null {
  const level = Math.min(FARMER_MAX, farmerLevel(d.farmerXp));
  if (level <= d.farmerSeen) return null;
  const sum = EMPTY_REWARD();
  for (let n = d.farmerSeen + 1; n <= level; n++) {
    const r = farmerReward(n);
    sum.coins += r.coins;
    sum.boosters.push(...r.boosters);
  }
  d.farmerSeen = level;
  grant(d, sum);
  return { level, reward: sum };
}

/** Что откроется в магазине на уровнях фермера (from; to]. */
export const farmerUnlocks = (from: number, to: number) => ITEM_TYPES.filter((t) => (def(t).farmer ?? 0) > from && (def(t).farmer ?? 0) <= to);
