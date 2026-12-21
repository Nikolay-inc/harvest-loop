// Генератор уровней «от решения» (перенос из прототипа: lvCfg, picCell, genLayout, genLevel). Этап 3 соберёт им
// готовые JSON для 90 уровней и добавит `verify`; пока игра генерирует уровень при запуске (детерминированно по номеру).
//
// 1. Поле складывается узором (кольца, половины, четверти), чтобы снаружи было открыто 1–2 цвета.
// 2. Поле снимается с краёв, каждый снятый кусок — поезд с нужным числом прицепов: так получается порядок поездов.
// 3. Часть поездов переставляется раньше, чем нужны (их придётся держать под навесом).
// 4. Поезда ставятся на двор обратной вставкой: каждый следующий — на пути уже стоящих, свой путь — свободен.
// 5. Боты: «по плану» и «терпеливые» дают лучшее решение → ходы = лучшее + запас; случайный и жадный — сложность.

import { botGreedy, botPatient, botPlan, botRandom, rng, sim } from './bots';
import { DIRS, exposedCells, TR, YC, type Dir, type LevelData } from './level';

export type Pattern = 'sides' | 'rings1' | 'rings2' | 'halves' | 'quads';

export interface LevelCfg {
  N: number;
  /** Цветов. */
  k: number;
  minT: number;
  maxT: number;
  SL: number;
  RC: number;
  dens: number;
  perturb: number;
  jump: number;
  pat: Pattern;
  /** Целевые доли проигрышей случайного и жадного ботов и их пределы. */
  target: number;
  gt: number;
  gmax: number;
  rmax: number;
  /** Запас ходов сверх лучшего решения (99 — без лимита). */
  slack: number;
  /** Ручная картинка поля (levels/pics/*.txt): номер цвета 0…k−1 или null — вместо узора и шума. */
  pic?: (number | null)[][];
}

/** Передышка «пилы»: после 4 уровней нарастания — уровень полегче (7, 12, 17, 22, 27, …). */
export const isBreather = (l: number) => l > 2 && l % 5 === 2;
/** Каждый 10-й уровень — большое поле с увеличенной наградой. */
export const isBig = (l: number) => l % 10 === 0;

/**
 * Параметры уровня. Хутор (1–30) — по заданию 3.2 плана: поле 6×6–7×7 (7×7 — каждый 10-й и с 21-го, кроме передышек), 2–3 культуры,
 * поезда до 2 прицепов до 7-го уровня и до 3 дальше, уровни 1–2 без лимита ходов (навес 10, дорога 12), дальше навес
 * 8 → 7 → 6, дорога 10 → 9. Узоры по кругу: кольца, половины, четверти; передышка — широкие кольца. Цели ботов — по
 * плану, у передышки мягче. Дальше 30-го — пока числа прототипа (механики этапов — этап 4).
 */
export function lvCfg(l: number): LevelCfg {
  const tut = l <= 2;
  const easy = isBreather(l);
  const hutor = l <= 30;
  // Цели по плану: доля проигрышей случайного (target, не больше rmax) и жадного (gt…gmax) ботов.
  const target = tut ? 0 : l <= 4 ? 0.45 : l <= 7 ? 0.65 : 0.8;
  const gt = tut ? 0 : l <= 4 ? 0.15 : l <= 7 ? 0.3 : 0.5;
  return {
    N: hutor ? (isBig(l) || (l > 20 && !easy) ? 7 : 6) : 7,
    k: hutor ? (tut ? 2 : 3) : l <= 2 ? 2 : l <= 5 ? 3 : l <= 10 ? 4 : 5,
    maxT: tut ? 2 : hutor ? (l <= 7 ? 2 : 3) : 3,
    minT: l <= 9 ? 1 : 2,
    SL: tut ? 10 : l <= 4 ? 8 : l <= 5 ? 7 : 6,
    RC: tut ? 12 : l <= 4 ? 10 : 9,
    dens: tut ? 0.5 : l <= 5 ? 0.72 : 0.85,
    perturb: tut ? 0 : hutor && l <= 7 ? 0.4 : Math.min(0.6, 0.25 + l * 0.04),
    jump: tut ? 1 : Math.min(6, 2 + Math.floor(l / 2)),
    // Передышка — простой узор (кольца или половины) на поле 6×6: короче и понятнее, цели ботов те же.
    pat: tut ? 'sides' : easy ? (l % 2 ? 'rings1' : 'halves') : hutor ? (['rings1', 'halves', 'quads'] as const)[l % 3] : (['rings1', 'halves', 'rings2', 'rings1', 'halves', 'quads'] as const)[(l - 3) % 6],
    target,
    gt,
    gmax: tut ? 0 : l <= 4 ? 0.5 : l <= 7 ? 0.84 : 1,
    rmax: tut ? 0 : l <= 4 ? 0.84 : 1,
    slack: tut ? 99 : l <= 4 ? 5 : l <= 7 ? 3 : l <= 12 ? 2 : 1,
  };
}

const ri = (r: () => number, a: number, b: number) => a + Math.floor(r() * (b - a + 1));

function shuffle<T>(a: T[], r: () => number): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Цвет клетки по узору поля. */
export function picCell(p: Pattern, x: number, y: number, N: number, k: number, sq: number[][]): number {
  const d = Math.min(x, y, N - 1 - x, N - 1 - y);
  const c = (N - 1) / 2;
  if (p === 'rings1') return sq[0][d];
  if (p === 'rings2') return sq[0][Math.floor(d / 2)];
  if (p === 'halves') return (y < N / 2 ? sq[0] : sq[1])[d];
  if (p === 'quads') return ((x < N / 2) === (y < N / 2) ? sq[0] : sq[1])[Math.floor(d / 2)];
  if (p === 'sides') {
    const s = [y, N - 1 - x, N - 1 - y, x].indexOf(d);
    return (d + s) % k;
  }
  return Math.floor((Math.abs(x - c) + Math.abs(y - c)) / 1.5) % k;
}

interface Need {
  id: number;
  c: number;
  tr: number;
  x?: number;
  y?: number;
  d?: Dir;
  path?: [number, number][];
}

/** Одна попытка: поле, поезда и двор. null — не уложилось. */
export function genLayout(L: number, seed: number, cfg: Partial<LevelCfg> = {}): LevelData | null {
  const C = { ...lvCfg(L), ...cfg };
  const N = C.N;
  const r = rng(seed);
  const cols = shuffle([0, 1, 2, 3, 4, 5], r).slice(0, C.k);
  const mk = () => {
    const q: number[] = [];
    for (let i = 0; i < N; i++) {
      let c: number;
      do c = ri(r, 0, C.k - 1);
      while (q.length && c === q[q.length - 1]);
      q.push(c);
    }
    return q;
  };
  const sq = [mk(), mk()];
  const g: (number | null)[][] = [];
  for (let y = 0; y < N; y++) {
    g.push([]);
    for (let x = 0; x < N; x++) g[y].push(C.pic ? (C.pic[y]?.[x] ?? null) : picCell(C.pat, x, y, N, C.k, sq));
  }
  if (L > 2 && !C.pic) {
    for (let i = 0; i < Math.floor(N / 3); i++) {
      const x = ri(r, 0, N - 2);
      const y = ri(r, 0, N - 1);
      [g[y][x], g[y][x + 1]] = [g[y][x + 1], g[y][x]];
    }
  }
  const gg = g.map((row) => row.slice());
  const need: Need[] = [];
  let left = g.flat().filter((c) => c !== null).length;
  while (left > 0) {
    const ex = exposedCells(gg, N);
    const cnt: Record<number, number> = {};
    for (const [x, y] of ex) cnt[gg[y][x]!] = (cnt[gg[y][x]!] ?? 0) + 1;
    const cs = Object.keys(cnt).map(Number);
    cs.sort((a, b) => cnt[b] - cnt[a] || r() - 0.5);
    const c = r() < 0.75 ? cs[0] : cs[ri(r, 0, cs.length - 1)];
    const t = ri(r, C.minT, C.maxT) * TR;
    let got = 0;
    while (got < t) {
      const e = exposedCells(gg, N).filter(([x, y]) => gg[y][x] === c);
      if (!e.length) break;
      for (const [x, y] of e) {
        if (got >= t) break;
        gg[y][x] = null;
        got++;
        left--;
      }
    }
    need.push({ id: 0, c, tr: Math.max(1, Math.ceil(got / TR)) });
  }
  const totalLen = need.reduce((s, v) => s + v.tr + 1, 0);
  const rows = Math.min(6, Math.max(3, Math.ceil(totalLen / (YC * C.dens))));
  if (totalLen > rows * YC - 2) return null;
  need.forEach((v, i) => (v.id = i + 1));
  const E = need.slice();
  for (let i = 1; i < E.length; i++) {
    if (r() < C.perturb) {
      const j = Math.max(0, i - ri(r, 1, C.jump));
      const [v] = E.splice(i, 1);
      E.splice(j, 0, v);
    }
  }
  const occ = Array.from({ length: rows }, () => Array<number>(YC).fill(0));
  const placed: Need[] = [];
  const inB = (x: number, y: number) => x >= 0 && x < YC && y >= 0 && y < rows;
  const ahead = (x: number, y: number, d: Dir) => {
    const o: [number, number][] = [];
    let i = x + DIRS[d][0];
    let j = y + DIRS[d][1];
    while (inB(i, j)) {
      o.push([i, j]);
      i += DIRS[d][0];
      j += DIRS[d][1];
    }
    return o;
  };
  for (let k = E.length - 1; k >= 0; k--) {
    const v = E[k];
    const len = v.tr + 1;
    const cand: { x: number; y: number; d: Dir; body: [number, number][]; sc: number }[] = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < YC; x++) {
        for (let d = 0 as Dir; d < 4; d = (d + 1) as Dir) {
          const body: [number, number][] = [];
          let ok = true;
          for (let j = 0; j < len; j++) {
            const bx = x - DIRS[d][0] * j;
            const by = y - DIRS[d][1] * j;
            if (!inB(bx, by) || occ[by][bx]) {
              ok = false;
              break;
            }
            body.push([bx, by]);
          }
          if (!ok || ahead(x, y, d).some(([i, j]) => occ[j][i])) continue;
          let sc = 0;
          for (const u of placed) if (u.path!.some(([i, j]) => body.some(([bx, by]) => bx === i && by === j))) sc++;
          cand.push({ x, y, d, body, sc: sc + r() * 0.9 });
        }
      }
    }
    if (!cand.length) return null;
    cand.sort((a, b) => b.sc - a.sc);
    const p = L > 2 && r() < 0.8 ? cand[0] : cand[ri(r, 0, cand.length - 1)];
    for (const [bx, by] of p.body) occ[by][bx] = v.id;
    Object.assign(v, { x: p.x, y: p.y, d: p.d, path: ahead(p.x, p.y, p.d) });
    placed.push(v);
  }
  return {
    L,
    N,
    cols,
    g,
    rows,
    yc: YC,
    SL: C.SL,
    RC: C.RC,
    moves: Infinity,
    trains: E.map((v) => ({ id: v.id, c: v.c, cap: v.tr * TR, len: v.tr + 1, x: v.x!, y: v.y!, d: v.d! })),
    E: E.map((v) => v.id),
  };
}

export interface GenReport extends LevelData {
  /** Доли проигрышей случайного и жадного ботов при лимите ходов. */
  rf: number;
  gf: number;
  /** Оценка кандидата (больше — ближе к целям). */
  sc: number;
}

/** Прогонов случайного и жадного ботов на уровень (план: 6–8). */
export const BOT_RUNS = 8;

/**
 * Уровни, где цели ботов не достигаются при числах плана (проверено перебором узоров, шума и размера поля): на 3–4-м
 * навес 8 и запас +5 ходов — боты проигрывают реже целей. Числа плана важнее — это обучение; вопрос в
 * docs/STATUS.md. verify такие уровни не валит, в отчёте — «exception» с причиной (по-английски: это не текст игрока).
 */
export const TARGET_EXCEPTIONS: Record<number, string> = {
  3: 'shed 8 and +5 moves: random and greedy bots lose less often than the target',
  4: 'shed 8 and +5 moves: the greedy bot never loses (target 15%)',
  6: 'random bot loses 5 of 8 (62.5%), one run short of 65% with any pattern or field size',
};

/** Лучшее решение ботов «по плану» и «терпеливого» (несколько порогов). Infinity — не решили. */
export function bestMoves(lay: LevelData): number {
  let bm = Infinity;
  const plan = sim(lay, botPlan);
  if (plan.win) bm = plan.used;
  for (const th of [0.95, 0.8, 0.6, 0.4]) {
    for (let q = 1; q <= 2; q++) {
      const p = sim(lay, botPatient, q * 17, th);
      if (p.win) bm = Math.min(bm, p.used);
    }
  }
  return bm;
}

/** Доли проигрышей случайного и жадного ботов (по BOT_RUNS прогонов с разными зернами). */
export function botFails(data: LevelData, runs = BOT_RUNS): { rf: number; gf: number } {
  let rf = 0;
  let gf = 0;
  for (let i = 0; i < runs; i++) {
    if (!sim(data, botRandom, i + 1).win) rf++;
    if (!sim(data, botGreedy, i + 7).win) gf++;
  }
  return { rf: rf / runs, gf: gf / runs };
}

/** Выполнены ли цели плана по ботам (обучение — без целей). */
export function meetsTarget(L: number, rep: { rf: number; gf: number }, C: LevelCfg = lvCfg(L)): boolean {
  if (!C.target) return true;
  return rep.rf >= C.target && rep.rf <= Math.max(C.rmax, C.target) && rep.gf >= C.gt && rep.gf <= C.gmax;
}

/** Лучший уровень из кандидатов: решаемый, ходов = лучшее решение + запас, ближе всего к целям ботов. */
export function genLevel(L: number, opts: { tries?: number; cfg?: Partial<LevelCfg> } = {}): GenReport | null {
  const C = { ...lvCfg(L), ...opts.cfg };
  // Попыток: по умолчанию как в прототипе (70, без решаемого — до 140); заранее (этап 3) можно больше.
  const tries = opts.tries ?? 70;
  let best: GenReport | null = null;
  for (let a = 0; a < tries * 2; a++) {
    if (best && a >= tries) break;
    const lay = genLayout(L, L * 7919 + a * 131, opts.cfg);
    if (!lay) continue;
    const bm = bestMoves(lay);
    if (bm === Infinity) continue;
    const moves = C.slack > 50 ? Infinity : bm + C.slack;
    const withMoves: LevelData = { ...lay, best: bm, moves };
    const f = C.target ? botFails(withMoves) : { rf: 0, gf: 0 };
    const rep: GenReport = { ...withMoves, ...f, sc: 0 };
    const over = rep.gf > C.gmax || rep.rf > C.rmax;
    rep.sc = Math.min(rep.rf, C.target) + 2 * Math.min(rep.gf, C.gt) - (over ? 2 : 0);
    if (!best || rep.sc > best.sc) best = rep;
    if (meetsTarget(L, rep, C)) break;
  }
  return best;
}
