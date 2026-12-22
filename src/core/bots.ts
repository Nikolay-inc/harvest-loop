// Боты (этап 2–3): играют уровень через LevelGame так же, как в прототипе (botPlan, botPatient, botGreedy,
// botRandom). Ими генератор проверяет, что уровень решается, и подбирает сложность: «по плану» и «терпеливые» должны
// выигрывать, случайный и жадный — чаще проигрывать.

import { LevelGame, type LevelData, type Train, type Why } from './level';

export interface BotState {
  /** Номер следующего поезда в плане (для botPlan). */
  i: number;
  r: () => number;
  thr?: number;
}

export type Bot = (G: LevelGame, E: readonly number[], s: BotState) => void;

interface Opt {
  k: 'l' | 's';
  i?: number;
  t: Train;
}

function opts(G: LevelGame): Opt[] {
  const o: Opt[] = [];
  for (const t of G.freeList()) o.push({ k: 'l', t });
  G.shed.forEach((t, i) => o.push({ k: 's', i, t }));
  return o.filter((q) => G.room(q.t));
}

const act = (G: LevelGame, q: Opt) => (q.k === 'l' ? G.launchTrain(q.t) : G.launchShed(q.i!));

/** По плану генератора: сначала поезд из-под навеса, которому есть что собрать, затем следующий по плану. */
export const botPlan: Bot = (G, E, s) => {
  if (G.movesLeft() <= 0) return;
  const ex = G.exCount();
  const sh = G.shed
    .map((t, i) => ({ k: 's' as const, i, t, e: G.seen(t, ex) }))
    .filter((q) => q.e > 0 && G.room(q.t))
    .sort((a, b) => b.e - a.e);
  if (sh.length) return void act(G, sh[0]);
  while (s.i < E.length && !G.headOf(E[s.i])) s.i++;
  if (s.i < E.length) {
    const t = G.headOf(E[s.i])!;
    if (G.room(t) && G.pathFree(t)) act(G, { k: 'l', t });
    return;
  }
  if (G.idle() && G.shed.length && G.room(G.shed[0])) G.launchShed(0);
};

/** Жадный: выпускает то, что открыто и чего больше видно на краях поля. */
export const botGreedy: Bot = (G, _E, s) => {
  if (G.movesLeft() <= 0) return;
  const ex = G.exCount();
  const R = s.r;
  const o = opts(G).map((q) => ({ ...q, e: G.seen(q.t, ex) + (q.k === 's' ? 0.5 : 0) + R() * 2.5 }));
  if (!o.length) return;
  o.sort((a, b) => b.e - a.e);
  const q = o[0];
  if (G.seen(q.t, ex) > 0 || G.shedRoomLeft() >= q.t.len + 2 || G.idle()) act(G, q);
};

/** Терпеливый: ждёт, пока для поезда откроется достаточно грядок (доля thr от свободных мест). */
export const botPatient: Bot = (G, _E, s) => {
  if (G.movesLeft() <= 0) return;
  const ex = G.exCount();
  const thr = s.thr ?? 0.7;
  let best: (Opt & { sc: number }) | null = null;
  for (const q of opts(G)) {
    const e = G.seen(q.t, ex);
    const sc = Math.min(e, q.t.a) / q.t.a + s.r() * 0.05;
    if (!best || sc > best.sc) best = { ...q, sc };
  }
  if (!best) return;
  if (best.sc < thr && !G.idle()) return;
  act(G, best);
};

/** Случайный: тапает что попало из доступного. */
export const botRandom: Bot = (G, _E, s) => {
  if (G.movesLeft() <= 0) return;
  const o = opts(G);
  if (!o.length) return;
  act(G, o[Math.floor(s.r() * o.length)]);
};

/** Детерминированный генератор случайных чисел (как в прототипе). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Сыграть уровень ботом: решение раз в 1/15 с, логика — шагами 1/30, как в сцене (иначе итог на экране другой).
 * До 9000 решений. Возвращает победу, потраченные ходы и причину проигрыша (time — бот так и не доиграл).
 */
export function sim(data: LevelData, bot: Bot, seed = 1, thr?: number): { win: boolean; used: number; why: Why | 'time' | null } {
  const G = new LevelGame(data);
  const s: BotState = { i: 0, r: rng(seed), thr };
  for (let k = 0; k < 9000 && G.status === 'play'; k++) {
    bot(G, data.E, s);
    G.update(1 / 30);
    G.update(1 / 30);
  }
  return { win: G.status === 'win', used: G.used, why: G.status === 'win' ? null : (G.why ?? 'time') };
}
