// Задания дня (этап 6.3): 3 из пула 21, обновление в полночь по местному времени. Награда за каждое — монеты, за
// третье ещё и бустер, за все три — сундук. Прогресс — `questEvent` внутри SaveService.update там, где что-то
// произошло (победа на уровне, сбор на ферме, покупка). Чистые функции — тест tests/progress.test.ts.

import { canUpgrade, SEEDS, type Seed } from './buildings';
import { grant, rollChest, type Reward } from './chests';
import { addPoints, PASS, passEvent } from './pass';
import { typeOf, upgradePrice } from '../farm/farm';
import type { SaveData } from '../state/save';

/** Что считает задание. */
export type QuestEvent = `crop_${Seed}` | 'harvest' | 'win' | 'perfect' | 'spare' | 'train' | 'booster' | 'tow' | 'shed' | 'upgrade' | 'farmcoins' | 'orders' | 'bed' | 'plant' | 'deco';

interface QuestDef {
  /** Событие, которое двигает задание. */
  on: QuestEvent;
  /** Сколько нужно на уровне игрока L. */
  goal: (L: number) => number;
  /** С какого уровня выпадает. */
  from?: number;
  /** Одинаковые группы не выпадают вместе. */
  group: string;
  /** Выполнимо ли сегодня. */
  can?: (d: SaveData) => boolean;
}

const crop = (c: Seed): QuestDef => ({ on: `crop_${c}`, goal: (L) => (L < 11 ? 24 : L < 31 ? 36 : 48), group: 'crop' });

export const QUESTS: Record<string, QuestDef> = {
  carrot: crop('carrot'),
  cabbage: crop('cabbage'),
  wheat: crop('wheat'),
  tomato: crop('tomato'),
  eggplant: crop('eggplant'),
  blueberry: crop('blueberry'),
  harvest: { on: 'harvest', goal: (L) => (L < 31 ? 100 : 180), group: 'harvest' },
  win: { on: 'win', goal: () => 3, group: 'harvest' },
  perfect: { on: 'perfect', goal: () => 1, from: 3, group: 'star' },
  perfect2: { on: 'perfect', goal: () => 2, from: 8, group: 'star' },
  spare: { on: 'spare', goal: () => 2, from: 3, group: 'star' },
  train: { on: 'train', goal: (L) => (L < 11 ? 15 : 30), group: 'train' },
  booster: { on: 'booster', goal: () => 1, from: 4, group: 'booster' },
  tow: { on: 'tow', goal: () => 1, from: 4, group: 'booster' },
  shed: { on: 'shed', goal: () => 1, from: 5, group: 'booster' },
  upgrade: { on: 'upgrade', goal: () => 1, from: 4, group: 'farm', can: (d) => d.buildings.some((b) => canUpgrade(typeOf(b)) && (upgradePrice(b) ?? Infinity) <= d.harvest + 150) },
  farmcoins: { on: 'farmcoins', goal: (L) => (L < 11 ? 40 : L < 31 ? 90 : 200), from: 2, group: 'coins', can: (d) => d.buildings.some((b) => b.type === 'coop') },
  orders: { on: 'orders', goal: () => 2, from: 7, group: 'coins' },
  bed: { on: 'bed', goal: () => 6, from: 2, group: 'bed' },
  plant: { on: 'plant', goal: () => 6, from: 2, group: 'bed' },
  deco: { on: 'deco', goal: () => 1, from: 2, group: 'farm', can: (d) => d.coins >= 30 },
};
export const QUEST_IDS = Object.keys(QUESTS);
export const QUESTS_PER_DAY = 3;

/** День по местному времени: YYYY-MM-DD. */
export function dayKey(ms: number): string {
  const t = new Date(ms);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

/** Случайность дня: одинаковый список, сколько раз ни открой. */
export function seeded(day: string) {
  let s = [...day].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261) >>> 0;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
    return ((s ^ (s >>> 13)) >>> 0) / 4294967296;
  };
}

/** Новый день — новые задания. crops — культуры ближайших уровней (других игрок сегодня не увидит). */
export function rollQuests(d: SaveData, now: number, crops: readonly string[] = Object.keys(SEEDS)): boolean {
  const day = dayKey(now);
  if (d.quests.day === day && d.quests.list.length) return false;
  const rand = seeded(day);
  const pool = QUEST_IDS.filter((id) => {
    const q = QUESTS[id];
    return d.level >= (q.from ?? 1) && (q.can?.(d) ?? true) && (q.group !== 'crop' || crops.includes(id));
  });
  const list: SaveData['quests']['list'] = [];
  const groups = new Set<string>();
  while (pool.length && list.length < QUESTS_PER_DAY) {
    const [id] = pool.splice(Math.floor(rand() * pool.length), 1);
    if (groups.has(QUESTS[id].group)) continue;
    groups.add(QUESTS[id].group);
    list.push({ id, goal: QUESTS[id].goal(d.level), progress: 0, claimed: false });
  }
  d.quests = { day, list, chestClaimed: false };
  return true;
}

/** Что-то произошло — подвинуть подходящие задания дня и недели. */
export function questEvent(d: SaveData, on: QuestEvent, n = 1) {
  if (n <= 0) return;
  for (const q of d.quests.list) if (QUESTS[q.id]?.on === on) q.progress = Math.min(q.goal, q.progress + n);
  passEvent(d, on, n);
}

export const questDone = (q: { progress: number; goal: number }) => q.progress >= q.goal;
/** Все три забраны, сундук ещё нет. */
export const questChestReady = (d: SaveData) => d.quests.list.length > 0 && !d.quests.chestClaimed && d.quests.list.every((q) => q.claimed);
/** Сколько наград ждёт — число на кнопке. */
export const questsReady = (d: SaveData) => d.quests.list.filter((q) => questDone(q) && !q.claimed).length + (questChestReady(d) ? 1 : 0);

/** Доля прежней награды: остальное отдаёт «Ярмарка». */
export const QUEST_SHARE = 0.7;
export function questReward(d: SaveData): Reward {
  return { coins: Math.round((25 + 5 * Math.min(15, Math.ceil(d.level / 5))) * QUEST_SHARE), boosters: [] };
}

export function claimQuest(d: SaveData, i: number): Reward | null {
  const q = d.quests.list[i];
  if (!q || q.claimed || !questDone(q)) return null;
  q.claimed = true;
  const r = questReward(d);
  grant(d, r);
  addPoints(d, PASS.quest);
  return r;
}

export function claimQuestChest(d: SaveData, rand?: () => number): Reward | null {
  if (!questChestReady(d)) return null;
  d.quests.chestClaimed = true;
  const r = rollChest(d, rand);
  grant(d, r);
  addPoints(d, PASS.chest);
  return r;
}
