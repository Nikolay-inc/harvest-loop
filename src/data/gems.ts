// Клевер — премиальная валюта (задание 6): ускоряет и украшает, но ничего не запирает — без него игра проходится целиком.
// Все числа здесь, сервер меняет их через REMOTE (src/analytics/remoteConfig.ts). Приход и расход — только через
// addGems и spendGems: там же уходит аналитика. Чистые функции над SaveData — тест tests/gems.test.ts.

import { track } from '../analytics';
import type { SaveData } from '../state/save';

/**
 * Как валюта выглядит и называется — единственное место; само слово — ключ i18n `gem_name`.
 */
export const GEM = { icon: 'gem', name: 'gem_name' } as const;

export const GEMS = {
  /** Ускорение: 1 штука за каждые начатые столько мс. */
  rushMs: 10 * 60_000,
  /** Первый час — поровну, дальше цена растёт медленнее срока: сутки — как малый набор клевера (60), двое — 98. */
  rushCurve: 0.72,
  /** Бустеры за клевер. */
  booster: { tow: 8, shed: 6, turn: 10 },
  /** Обычный сундук: вероятность и сколько. */
  chest: 0.03,
  chestN: [2, 5] as [number, number],
  /** Уровни фермера: каждый такой — столько. */
  farmerEvery: 5,
  farmer: 2,
  /** За ролик; сколько роликов в день — AD_RULES.places.gems. */
  ad: 1,
  /** Покупки. */
  packs: { starter: 150, gems_s: 60, gems_m: 200, gems_l: 500 },
};

export type GemSource = 'iap' | 'pass' | 'chest' | 'farmer' | 'ad' | 'lesson';
export type GemSink = 'pass' | 'rush' | 'booster' | 'deco';

export function addGems(d: SaveData, n: number, source: GemSource) {
  if (n <= 0) return;
  d.gems += n;
  track('gems_earn', { n, source });
}

/** Потратить; false — не хватает, ничего не списано. */
export function spendGems(d: SaveData, n: number, sink: GemSink): boolean {
  if (n <= 0 || d.gems < n) return false;
  d.gems -= n;
  track('gems_spend', { n, sink });
  return true;
}

/** Сколько стоит не ждать left мс. */
export function rushPrice(left: number): number {
  const n = left / GEMS.rushMs;
  return Math.max(1, Math.ceil(n <= RUSH_EVEN ? n : RUSH_EVEN * (n / RUSH_EVEN) ** GEMS.rushCurve));
}
/** Столько первых долей ускорения стоят поровну: час. */
const RUSH_EVEN = 6;
