// Ежедневные поводы (этап 10): награда за вход на 7 дней, уровень дня и напоминания. День — местный (`dayKey`).
// Чистые функции над SaveData — тест tests/daily.test.ts.

import { buildLeft } from '../farm/build';
import { jobsOf } from '../farm/chain';
import { def, ITEM_TYPES } from './buildings';
import type { SaveData } from '../state/save';
import { grant, type Reward } from './chests';
import { dayKey } from './quests';
import { chestTractors } from './tractors';

const DAY = 86_400_000;
/** Дней между двумя днями-ключами. */
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

// ── Награда за вход ───────────────────────────────────────────────────────────────────────────────────────────

/** Награды шести дней; седьмой — подарок: декор или модель трактора и монеты (`gift`). */
export const LOGIN: readonly Reward[] = [
  { coins: 30, boosters: [] },
  { coins: 0, boosters: ['tow'] },
  { coins: 50, boosters: [] },
  { coins: 0, boosters: ['shed'] },
  { coins: 80, boosters: [] },
  { coins: 40, boosters: ['tow', 'shed'] },
  { coins: 100, boosters: [] },
];
/** На 7-й день — модель вместо декора с такой вероятностью (если есть невыданная). */
export const LOGIN_TRACTOR = 0.25;

/** Какой сегодня день серии (1–7): пропуск одного дня серию не сбрасывает, двух — начинает заново. */
export function loginDay(d: SaveData, day: string): number {
  if (!d.daily.day) return 1;
  return daysBetween(d.daily.day, day) <= 2 ? (d.daily.streak % 7) + 1 : 1;
}
export const loginReady = (d: SaveData, day: string) => d.daily.day < day;

/** Забрать награду дня; null — уже забрана (или часы перевели назад). */
export function claimLogin(d: SaveData, day: string, rand: () => number = Math.random): { n: number; reward: Reward } | null {
  if (!loginReady(d, day)) return null;
  const n = loginDay(d, day);
  const reward: Reward = { ...LOGIN[n - 1], boosters: [...LOGIN[n - 1].boosters] };
  if (n === 7) {
    const models = chestTractors(d);
    if (models.length && rand() < LOGIN_TRACTOR) reward.tractor = models[Math.floor(rand() * models.length)];
    else {
      const deco = ITEM_TYPES.filter((t) => def(t).kind === 'deco' && !def(t).event && def(t).level <= Math.max(20, d.level) && def(t).price >= 60);
      reward.item = deco[Math.floor(rand() * deco.length)];
    }
  }
  d.daily.day = day;
  d.daily.streak = n;
  grant(d, reward);
  return { n, reward };
}

// ── Уровень дня ───────────────────────────────────────────────────────────────────────────────────────────────

export const DAILY_LEVELS = 30;
/** С какого уровня игрока открыт: бустеры, навес и ходы уже знакомы. */
export const DAILY_FROM = 6;
export const DAILY_HARVEST = 2;

/** Картинка дня: 1…30 по кругу. */
export const dailyIndex = (day: string) => ((daysBetween('2026-01-01', day) % DAILY_LEVELS) + DAILY_LEVELS) % DAILY_LEVELS + 1;
export const dailyOpen = (d: SaveData, day: string) => d.level >= DAILY_FROM && d.daily.level < day;

/** Уровень дня пройден: звезда в счёт сундука, второй раз сегодня — ничего. */
export function winDaily(d: SaveData, day: string): boolean {
  if (d.daily.level >= day) return false;
  d.daily.level = day;
  d.daily.stars++;
  return true;
}

// ── Напоминания ───────────────────────────────────────────────────────────────────────────────────────────────

export type NoteKind = 'coop' | 'build' | 'quests';
export interface Note {
  at: number;
  kind: NoteKind;
}
/** Часы, в которые можно беспокоить. */
const FROM = 10;
const TO = 21;
const at = (ms: number, h: number) => {
  const t = new Date(ms);
  return new Date(t.getFullYear(), t.getMonth(), t.getDate(), h).getTime();
};

/** Когда будет готово всё, что делается сейчас; null — ничего не делается. */
export function fullAt(d: SaveData, now: number): number | null {
  const ends = d.buildings.flatMap((b) => jobsOf(b).map((j) => j.end));
  return ends.length ? Math.max(now, ...ends) : null;
}

/**
 * Что напомнить, если игрок сейчас уйдёт: не чаще одного в день, только днём, не больше трёх дней подряд.
 * Сегодня — «всё готово, пора собирать» (не раньше чем через 2 часа), дальше — «новые задания» в 10 утра.
 */
export function planNotes(d: SaveData, now: number): Note[] {
  const out: Note[] = [];
  const today = dayKey(now);
  const full = fullAt(d, now);
  // Долгая стройка закончится сегодня — о ней, иначе о готовых товарах.
  const built = Math.min(...d.buildings.map((b) => (buildLeft(b, now) >= 30 * 60_000 ? b.build!.end : Infinity)));
  if (d.daily.note < today && Math.max(built, at(now, FROM)) <= at(now, TO)) out.push({ at: Math.max(built, at(now, FROM)), kind: 'build' });
  else if (full !== null && d.daily.note < today) {
    const when = Math.max(full, now + 2 * 3_600_000, at(now, FROM));
    if (when <= at(now, TO)) out.push({ at: when, kind: 'coop' });
  }
  for (let i = 1; i <= 2; i++) {
    const t = new Date(now);
    out.push({ at: new Date(t.getFullYear(), t.getMonth(), t.getDate() + i, FROM).getTime(), kind: 'quests' });
  }
  return out;
}
