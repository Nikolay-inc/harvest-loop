// Коллекция тракторов (этап 6.2): 12 моделей и особые. Модель меняет форму (колёса, крышу, нос) поезда на уровне, цвет кузова
// остаётся цветом культуры — на правила уровней не влияет. Рисунок — src/ui/tractorSkins.ts, имя — `tractor_<id>`.

import { totalStars } from '../farm/farm';
import type { SaveData } from '../state/save';

export type TractorWay = { by: 'start' } | { by: 'stars'; n: number } | { by: 'coins'; n: number } | { by: 'chest' } | { by: 'shop' } | { by: 'event' };

export const TRACTORS = {
  classic: { by: 'start' },
  retro: { by: 'stars', n: 15 },
  mini: { by: 'coins', n: 600 },
  crawler: { by: 'stars', n: 45 },
  racer: { by: 'coins', n: 1500 },
  electro: { by: 'stars', n: 90 },
  bee: { by: 'chest' },
  steam: { by: 'stars', n: 140 },
  flower: { by: 'chest' },
  loader: { by: 'coins', n: 3000 },
  monster: { by: 'stars', n: 200 },
  gold: { by: 'stars', n: 255 },
  // Особые: стартовый набор (этап 9.3).
  red: { by: 'shop' },
  // 15 этапов события «Рынок» (этап 10.3).
  fair: { by: 'event' },
} as const satisfies Record<string, TractorWay>;

export type TractorId = keyof typeof TRACTORS;
export const TRACTOR_IDS = Object.keys(TRACTORS) as TractorId[];
/** Обычная коллекция — 12 моделей; остальные особые (стартовый набор, события). */
export const COLLECTION = TRACTOR_IDS.slice(0, 12);
export const isTractor = (s: string): s is TractorId => Object.prototype.hasOwnProperty.call(TRACTORS, s);
export const wayOf = (id: TractorId): TractorWay => TRACTORS[id];

/** Модели из сундуков, которых ещё нет. */
export const chestTractors = (d: SaveData) => TRACTOR_IDS.filter((id) => wayOf(id).by === 'chest' && !d.tractorsOwned.includes(id));

/** Выдать модели за накопленные звёзды; возвращает новые. */
export function claimStarTractors(d: SaveData): TractorId[] {
  const stars = totalStars(d);
  const got = TRACTOR_IDS.filter((id) => {
    const w = wayOf(id);
    return w.by === 'stars' && stars >= w.n && !d.tractorsOwned.includes(id);
  });
  d.tractorsOwned.push(...got);
  return got;
}

export function buyTractor(d: SaveData, id: TractorId): boolean {
  const w = wayOf(id);
  if (w.by !== 'coins' || d.tractorsOwned.includes(id) || d.coins < w.n) return false;
  d.coins -= w.n;
  d.tractorsOwned.push(id);
  d.tractorSkin = id;
  return true;
}

export function pickTractor(d: SaveData, id: TractorId): boolean {
  if (!d.tractorsOwned.includes(id)) return false;
  d.tractorSkin = id;
  return true;
}
