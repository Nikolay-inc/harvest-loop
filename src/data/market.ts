// Событие «Рынок» (этап 10.3): 3 дня раз в 2 недели, 15 этапов мини-игры (правила — src/core/market.ts, готовые этапы —
// levels/market/stages.json, `npm run gen-market`). Открыто, если на ферме стоит «Рынок». Чистые функции — тест tests/market.test.ts.

import sets from '../../levels/market/stages.json';
import { STAGES, type MarketData } from '../core/market';
import { isSite } from '../farm/build';
import { typeOf } from '../farm/farm';
import type { SaveData } from '../state/save';
import type { ItemType } from './buildings';
import { grant, type Reward } from './chests';
import { daysBetween } from './daily';
import { dayKey } from './quests';
import type { TractorId } from './tractors';

/** Расписание (этап 11 подменит из Remote Config): первая пятница, шаг и длина в днях. */
export const MARKET = { enabled: true, anchor: '2026-01-02', every: 14, days: 3 };
/** Помощь: столько собранных грядок фермы — один лишний док; больше не копится. */
export const BEDS_PER_HELP = 6;
export const HELP_MAX = 5;

export interface MarketEventInfo {
  id: number;
  active: boolean;
  /** Конец идущего (или ближайшего) события, мс. */
  end: number;
}
export function marketEvent(now: number): MarketEventInfo {
  const days = daysBetween(MARKET.anchor, dayKey(now));
  const id = Math.floor(days / MARKET.every);
  const into = days - id * MARKET.every;
  const t = new Date(now);
  return { id, active: MARKET.enabled && days >= 0 && into < MARKET.days, end: new Date(t.getFullYear(), t.getMonth(), t.getDate() - into + MARKET.days).getTime() };
}
export const hasMarket = (d: SaveData) => d.buildings.some((b) => typeOf(b) === 'market' && !isSite(b));
export const marketOpen = (d: SaveData, now: number) => hasMarket(d) && marketEvent(now).active;

/** Началось новое событие — этапы с начала. */
export function enterMarket(d: SaveData, now: number) {
  const { id } = marketEvent(now);
  if (d.market.event === id) return;
  d.market = { event: id, stage: 0, beds: 0, help: Math.max(1, d.market.help) };
}

export const stageData = (event: number, n: number): MarketData => (sets as MarketData[][])[event % sets.length][n - 1];

export const EVENT_DECO: readonly ItemType[] = ['fairtent', 'garland', 'giantpumpkin'];
export const EVENT_TRACTOR: TractorId = 'fair';

/** Награда этапа n: монеты; 5-й — украшение события, 10-й — бустеры, 15-й — модель трактора. Уже есть — монетами. */
export function stageReward(d: SaveData, event: number, n: number): Reward {
  const r: Reward = { coins: 20 + 6 * n, boosters: [] };
  if (n === 5) {
    const item = EVENT_DECO[event % EVENT_DECO.length];
    if (d.buildings.some((b) => b.type === item) || d.inventory.some((b) => b.type === item)) r.coins += 150;
    else r.item = item;
  }
  if (n === 10) r.boosters.push('tow', 'shed');
  if (n === STAGES) {
    if (d.tractorsOwned.includes(EVENT_TRACTOR)) r.coins += 300;
    else r.tractor = EVENT_TRACTOR;
  }
  return r;
}

/** Этап пройден — награда и следующий; null — этот этап уже засчитан. */
export function winStage(d: SaveData, n: number): Reward | null {
  if (n !== d.market.stage + 1 || n > STAGES) return null;
  const r = stageReward(d, d.market.event, n);
  d.market.stage = n;
  grant(d, r);
  return r;
}

/** Собрана грядка фермы: во время события копится помощь. true — прибавился док. */
export function marketBed(d: SaveData, now: number): boolean {
  if (!marketOpen(d, now)) return false;
  enterMarket(d, now);
  if (d.market.help >= HELP_MAX) return false;
  if (++d.market.beds < BEDS_PER_HELP) return false;
  d.market.beds = 0;
  d.market.help++;
  return true;
}
