// Пропуск «Ярмарка» (задание 6): сезон 28 дней, 30 ступеней, две дорожки наград — бесплатная и золотая (за клевер).
// Очки дают победы, задания дня и шесть заданий недели. Числа — PASS, сервер меняет их через REMOTE. Сезоны идут один
// за другим: первый — со дня, когда игрок дошёл до PASS.fromLevel, или с даты сервера (season_id, season_start).
// Время не идёт назад (pass.seen): перевод часов не продлит и не повторит сезон. Чистые функции — тест tests/pass.test.ts.

import { track } from '../analytics';
import { owned, upgradeLock, upgradePrice } from '../farm/farm';
import type { PassState, SaveData } from '../state/save';
import { boostersFor, type BoosterKind } from './boosters';
import { def, ITEM_TYPES, type ItemType, type Seed } from './buildings';
import { grant, rollChest, rollGoldChest, sumRewards, type Reward } from './chests';
import { daysBetween } from './daily';
import { spendGems } from './gems';
import { dayKey, seeded, type QuestEvent } from './quests';

const DAY = 86_400_000;

export const PASS = {
  enabled: true,
  /** Первый сезон и дата его начала (YYYY-MM-DD); пусто — свой день у каждого игрока. */
  id: 1,
  start: '',
  days: 28,
  tiers: 30,
  /** Очков на ступень. */
  perTier: 200,
  /** Золотая дорожка, клевер. */
  price: 300,
  /** Раньше игроку хватает нового и без «Ярмарки». */
  fromLevel: 5,
  /** Очки: задание дня, сундук за все три, победа на новом уровне и повтор. */
  quest: 30,
  chest: 50,
  win: 15,
  replay: 3,
  /** Напоминание за столько дней до конца. */
  remindDays: 3,
  /** Украшение дорожки уже есть — вместо него столько монет. */
  instead: 500,
};

// ── Награды ступеней ──────────────────────────────────────────────────────────────────────────────────────────

export type Lane = 'free' | 'paid';
export interface TierGift {
  coins?: number;
  gems?: number;
  harvest?: number;
  boosters?: BoosterKind[];
  item?: ItemType;
  chest?: 'chest' | 'gold';
}
const C = (coins: number): TierGift => ({ coins });
const G = (gems: number): TierGift => ({ gems });
const H = (harvest: number): TierGift => ({ harvest });
const B = (...boosters: BoosterKind[]): TierGift => ({ boosters });
const CHEST: TierGift = { chest: 'chest' };
const GOLD: TierGift = { chest: 'gold' };
const D = (item: ItemType): TierGift => ({ item });

/** Подарки по ступеням с 1-й. На 10, 20 и 30-й — главное: клевер и редкое украшение. */
export const LANES: Record<Lane, TierGift[]> = {
  free: [
    C(40), H(40), B('tow'), C(50), CHEST, H(50), C(60), H(60), C(70), G(10),
    H(60), C(75), B('tow'), C(80), CHEST, H(70), C(90), H(80), C(95), G(10),
    H(80), C(100), B('tow'), C(110), CHEST, H(90), C(120), B('shed'), C(130), G(10),
  ],
  paid: [
    G(25), C(120), B('tow', 'shed'), G(25), GOLD, H(100), G(25), C(150), GOLD, D('scarecrow_gold'),
    C(150), G(25), B('tow', 'shed'), G(25), GOLD, H(120), G(30), B('tow', 'shed'), GOLD, D('fair_arch'),
    C(200), G(30), B('tow', 'shed'), G(30), GOLD, H(160), G(35), C(250), GOLD, D('carousel'),
  ],
};

/** Что лежит на ступени для этого игрока: украшение, которое уже есть, заменяют монеты. */
export function giftOf(d: SaveData, lane: Lane, n: number): TierGift {
  const g = LANES[lane][n - 1];
  return g.item && owned(d, g.item) ? C(PASS.instead) : g;
}

function openGift(d: SaveData, g: TierGift, rand?: () => number): Reward {
  if (g.chest) return g.chest === 'gold' ? rollGoldChest(d, rand) : rollChest(d, rand);
  const can = boostersFor(d.level);
  return {
    coins: g.coins ?? 0,
    boosters: (g.boosters ?? []).map((b) => (can.includes(b) ? b : can[0])),
    ...(g.gems ? { gems: g.gems } : {}),
    ...(g.harvest ? { harvest: g.harvest } : {}),
    ...(g.item ? { item: g.item } : {}),
  };
}

// ── Сезон ─────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Season {
  id: number;
  /** Конец, мс. */
  end: number;
}

/** Время сезона: не раньше уже виденного. */
export const passNow = (d: SaveData, now: number) => Math.max(now, d.pass.seen);

export function seasonAt(d: SaveData, now: number): Season | null {
  const from = PASS.start || d.pass.start;
  if (!PASS.enabled || !from) return null;
  const days = daysBetween(from, dayKey(now));
  if (days < 0) return null;
  const k = Math.floor(days / PASS.days);
  const at = new Date(now);
  return { id: PASS.id + k, end: new Date(at.getFullYear(), at.getMonth(), at.getDate() - (days - k * PASS.days) + PASS.days).getTime() };
}

/** Идёт ли сезон: кнопка, очки, украшения в магазине. */
export const passOn = (d: SaveData) => PASS.enabled && d.pass.season > 0;
/** Сколько до конца сезона, мс. */
export const passLeft = (d: SaveData, now: number) => Math.max(0, (seasonAt(d, passNow(d, now))?.end ?? 0) - passNow(d, now));

/** Понедельник недели: YYYY-MM-DD. */
export function weekKey(ms: number): string {
  const t = new Date(ms);
  return dayKey(new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((t.getDay() + 6) % 7), 12).getTime());
}
/** Когда сменятся задания недели, мс. */
export function weekEnd(ms: number): number {
  const t = new Date(ms);
  return new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((t.getDay() + 6) % 7) + 7).getTime();
}

/** Часы устройства убежали и вернулись: дальше двух сезонов «виденному» времени не верим. */
const broken = (p: PassState, now: number) => p.seen - now > 2 * PASS.days * DAY;

/** Пора ли звать syncPass: новый сезон или неделя, либо прошёл час. sure — время от сервера. */
export function passDue(d: SaveData, now: number, sure = false): boolean {
  const p = d.pass;
  if (!PASS.enabled || d.level < PASS.fromLevel) return false;
  if (now - p.seen > 3600_000 || broken(p, now) || (sure && p.seen - now > 60_000)) return true;
  const at = passNow(d, now);
  return (seasonAt(d, at)?.id ?? 0) !== p.season || (p.season > 0 && p.week !== weekKey(at));
}

/**
 * Привести пропуск ко времени: начать сезон, сменить задания недели. Сезон закончился — невзятое выдаётся сразу;
 * возвращает эту награду. crops — культуры ближайших уровней.
 */
export function syncPass(d: SaveData, now: number, opts: { sure?: boolean; crops?: readonly string[]; rand?: () => number } = {}): Reward | null {
  const p = d.pass;
  if (!PASS.enabled || d.level < PASS.fromLevel) return null;
  p.seen = opts.sure || broken(p, now) ? now : Math.max(p.seen, now);
  const today = dayKey(p.seen);
  if (!p.start || daysBetween(p.start, today) < 0) p.start = today;
  const season = seasonAt(d, p.seen);
  let left: Reward | null = null;
  if ((season?.id ?? 0) !== p.season) {
    const all = claimAll(d, opts.rand);
    left = all && claimedSum(all);
    Object.assign(p, { season: season?.id ?? 0, points: 0, premium: false, free: [], paid: [], week: '', tasks: [] });
  }
  if (season && p.week !== weekKey(p.seen)) rollWeek(d, weekKey(p.seen), opts.crops);
  return left;
}

// ── Очки ──────────────────────────────────────────────────────────────────────────────────────────────────────

export const tierOf = (d: SaveData) => Math.min(PASS.tiers, Math.floor(d.pass.points / PASS.perTier));

export function addPoints(d: SaveData, n: number) {
  if (!passOn(d) || n <= 0) return;
  const was = tierOf(d);
  d.pass.points = Math.min(PASS.tiers * PASS.perTier, d.pass.points + n);
  if (tierOf(d) > was) track('pass_tier', { season: d.pass.season, tier: tierOf(d) });
}

// ── Награды ───────────────────────────────────────────────────────────────────────────────────────────────────

export const canClaim = (d: SaveData, lane: Lane, n: number) => passOn(d) && n >= 1 && n <= tierOf(d) && (lane === 'free' || d.pass.premium) && !d.pass[lane].includes(n);

export function claimable(d: SaveData): [Lane, number][] {
  const out: [Lane, number][] = [];
  for (let n = 1; n <= tierOf(d); n++) for (const lane of ['free', 'paid'] as const) if (canClaim(d, lane, n)) out.push([lane, n]);
  return out;
}

export function claimTier(d: SaveData, lane: Lane, n: number, rand?: () => number): Reward | null {
  if (!canClaim(d, lane, n)) return null;
  const r = openGift(d, giftOf(d, lane, n), rand);
  d.pass[lane] = [...d.pass[lane], n].sort((a, b) => a - b);
  grant(d, r, 'pass');
  track('pass_claim', { season: d.pass.season, tier: n, lane });
  return r;
}

/** Забранное разом: сундуки по одному — каждый открывают отдельно, остальное — суммой. */
export interface ClaimedAll {
  chests: { kind: 'chest' | 'gold'; reward: Reward }[];
  rest: Reward | null;
}

/** Всё, что ждёт; null — нечего. */
export function claimAll(d: SaveData, rand?: () => number): ClaimedAll | null {
  const chests: ClaimedAll['chests'] = [];
  const rest: Reward[] = [];
  for (const [lane, n] of claimable(d)) {
    const kind = giftOf(d, lane, n).chest;
    const reward = claimTier(d, lane, n, rand)!;
    if (kind) chests.push({ kind, reward });
    else rest.push(reward);
  }
  return chests.length || rest.length ? { chests, rest: rest.length ? sumRewards(rest) : null } : null;
}

/** Всё забранное одной наградой. */
export const claimedSum = (all: ClaimedAll): Reward => sumRewards([...all.chests.map((c) => c.reward), ...(all.rest ? [all.rest] : [])]);

/** Открыть золотую дорожку: всё пройденное сразу доступно. */
export function buyPremium(d: SaveData): boolean {
  if (!passOn(d) || d.pass.premium || !spendGems(d, PASS.price, 'pass')) return false;
  d.pass.premium = true;
  track('pass_premium_buy', { season: d.pass.season, tier: tierOf(d) });
  return true;
}

/** Украшения сезона, которых ещё нет: продаются за клевер, пока сезон идёт. */
export const SEASON_DECO: readonly ItemType[] = ITEM_TYPES.filter((t) => def(t).gems);
export const seasonDeco = (d: SaveData): ItemType[] => (passOn(d) ? SEASON_DECO.filter((t) => !owned(d, t)) : []);

// ── Задания недели ────────────────────────────────────────────────────────────────────────────────────────────

interface WeekTask {
  on: QuestEvent;
  side: 'level' | 'farm';
  /** Цель на уровне игрока L. */
  goal: (L: number) => number;
  points: number;
  from?: number;
  can?: (d: SaveData) => boolean;
}
/** Хутор, Деревня, Городок. */
const by = (a: number, b: number, c: number) => (L: number) => (L < 31 ? a : L < 61 ? b : c);
const crop = (c: Seed): WeekTask => ({ on: `crop_${c}`, side: 'level', goal: by(320, 400, 440), points: 200 });

/** Названия — те же, что у заданий дня (quest_*), кроме цели. */
export const WEEKLY: Record<string, WeekTask> = {
  win: { on: 'win', side: 'level', goal: by(34, 35, 36), points: 250 },
  perfect: { on: 'perfect', side: 'level', goal: by(24, 25, 26), points: 250 },
  spare: { on: 'spare', side: 'level', goal: by(34, 36, 38), points: 250 },
  booster: { on: 'booster', side: 'level', goal: by(10, 14, 14), points: 200 },
  harvest: { on: 'harvest', side: 'level', goal: by(2500, 4200, 4400), points: 250 },
  carrot: crop('carrot'),
  cabbage: crop('cabbage'),
  wheat: crop('wheat'),
  tomato: crop('tomato'),
  eggplant: crop('eggplant'),
  blueberry: crop('blueberry'),
  orders: { on: 'orders', side: 'farm', goal: by(15, 25, 30), points: 150, from: 7 },
  farmcoins: { on: 'farmcoins', side: 'farm', goal: by(1200, 5000, 9000), points: 150 },
  upgrade: { on: 'upgrade', side: 'farm', goal: by(2, 3, 3), points: 150, can: (d) => d.buildings.filter((b) => upgradePrice(b) !== null && !upgradeLock(d, b)).length >= 3 },
  plant: { on: 'plant', side: 'farm', goal: by(70, 180, 260), points: 150 },
  deco: { on: 'deco', side: 'farm', goal: by(3, 4, 5), points: 150 },
};
const isCrop = (id: string) => WEEKLY[id].on.startsWith('crop_');

/** Шесть заданий: три на уровнях (культура — не больше одной), три на ферме. */
function rollWeek(d: SaveData, week: string, crops?: readonly string[]) {
  const rand = seeded(`${week}#${d.pass.season}`);
  const list: PassState['tasks'] = [];
  for (const side of ['level', 'farm'] as const) {
    const pool = Object.keys(WEEKLY).filter((id) => {
      const w = WEEKLY[id];
      return w.side === side && d.level >= (w.from ?? 1) && (w.can?.(d) ?? true) && (!isCrop(id) || !crops || crops.includes(id));
    });
    for (let n = 0; n < 3 && pool.length; ) {
      const [id] = pool.splice(Math.floor(rand() * pool.length), 1);
      if (isCrop(id) && list.some((q) => isCrop(q.id))) continue;
      list.push({ id, goal: WEEKLY[id].goal(d.level), progress: 0, claimed: false });
      n++;
    }
  }
  Object.assign(d.pass, { week, tasks: list });
}

/** То же событие, что двигает задания дня (questEvent); выполнено — очки сразу. */
export function passEvent(d: SaveData, on: QuestEvent, n: number) {
  if (!passOn(d)) return;
  for (const q of d.pass.tasks) {
    if (q.claimed || WEEKLY[q.id]?.on !== on) continue;
    q.progress = Math.min(q.goal, q.progress + n);
    if (q.progress < q.goal) continue;
    q.claimed = true;
    addPoints(d, WEEKLY[q.id].points);
  }
}
