// Генератор уровней «от решения» (перенос из прототипа: lvCfg, picCell, genLayout, genLevel). Этап 3 соберёт им
// готовые JSON для набора уровней и добавит `verify`; пока игра генерирует уровень при запуске (детерминированно по номеру).
//
// 1. Поле складывается узором (кольца, половины, четверти), чтобы снаружи было открыто 1–2 цвета; урожай каждого цвета —
//    ровно на целые прицепы.
// 2. Поле снимается с краёв, каждый снятый кусок — поезд с нужным числом прицепов: так получается порядок поездов.
// 3. Часть поездов переставляется раньше, чем нужны (их придётся держать под навесом).
// 4. Поезда ставятся на двор обратной вставкой: каждый следующий — на пути уже стоящих, свой путь — свободен.
// 5. Боты: «по плану» и «терпеливые» дают лучшее решение → ходы = лучшее + запас; случайный и жадный — сложность.

import { botGreedy, botPatient, botPlan, botRandom, rng, sim } from './bots';
import { DIRS, exposedCells, LevelGame, PUMPKIN, PUMPKIN_CROP, PUMPKIN_PARTS, TR, WEED, YC, yardPath, type Dir, type LevelData } from './level';

export type Pattern = 'sides' | 'rings1' | 'rings2' | 'halves' | 'quads' | 'diamond';
const PATTERNS: readonly Pattern[] = ['rings1', 'halves', 'quads', 'diamond', 'sides', 'rings2'];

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
  /** Наименьшая доля побед «умного» игрока (smartWin); 0 — не проверяется. */
  smart: number;
  /** Наибольшая доля его побед: на мастерских уровнях и вдумчивый игрок ошибается. */
  smax: number;
  /** Поездов не меньше. */
  minTrains: number;
  /** Запас ходов сверх лучшего решения (99 — без лимита). */
  slack: number;
  /** Ручная картинка поля (levels/pics/*.txt): номер цвета 0…k−1 или null — вместо узора и шума. */
  pic?: (number | null)[][];
  /** Культуры цветов картинки (номера в CROPS) — вместо случайных. */
  cols?: number[];
  /** Двор: ширина и наибольшее число рядов. */
  yc: number;
  maxRows: number;
  /** Механики этапов: сколько сорняков, накрытых поездов, тыкв, стогов, стрелок, комбайнов на уровне. */
  weeds: number;
  tarps: number;
  pumpkins: number;
  hay: number;
  turns: number;
  combines: number;
  /** Доля прицепов чужого цвета у разноцветных поездов (0 — нет). */
  multi: number;
  gate: boolean;
}

/** Номера уровней дня — DAY_BASE + день: у них свои, простые правила. Обычные уровни до этих номеров не доходят. */
export const DAY_BASE = 100_000;
/** Мастерские уровни (с 91-го): новых механик нет, старые — смесями. */
export const isMaster = (l: number) => l > 90 && l < DAY_BASE;
/** Долгая дорога (со 151-го): те же механики, мягче мастерских — передышки чаще, каждый десятый — картинка. Сложность дальше не растёт. */
export const isLong = (l: number) => l > 150 && l < DAY_BASE;
/** После 300-го сложность та же, а передышка — каждый четвёртый уровень (301, 305, …), а не каждый пятый. */
const isFar = (l: number) => l > 300 && l < DAY_BASE;
/** Поле-картинка: levels/pics/NNN.txt, помехи — только на дворе, чтобы рисунок был виден. */
export const isPicture = (l: number) => isLong(l) && l % 10 === 0;
/** Первый уровень с новой механикой — лёгкий: её только показывают. */
export const isIntro = (l: number) => l > 10 && l % 10 === 1 && !isMaster(l);

type Mix = Pick<LevelCfg, 'weeds' | 'tarps' | 'pumpkins' | 'hay' | 'turns' | 'combines' | 'multi' | 'gate'>;
/** Смеси мастерских уровней по последней цифре номера; каждые 20 уровней сорняков, стогов и брезента — на один больше. */
const MIXES: Partial<Mix>[] = [
  { gate: true, pumpkins: 2, hay: 4 },
  { combines: 3, weeds: 5 },
  { turns: 3, hay: 4 },
  { gate: true, multi: 0.4 },
  { pumpkins: 3, tarps: 3 },
  { combines: 2, gate: true, weeds: 3 },
  { hay: 7, multi: 0.5 },
  { turns: 3, pumpkins: 2, weeds: 3 },
  { gate: true, tarps: 3, hay: 4 },
  { combines: 3, turns: 3, multi: 0.3 },
];
/** Смеси картинок — всё, что не трогает поле. */
const YARD_MIXES: Partial<Mix>[] = [{ gate: true, tarps: 3 }, { turns: 3, combines: 2 }, { gate: true, combines: 2 }, { turns: 2, tarps: 3 }];

/**
 * Механики по номеру уровня (план, «Структура уровней»): каждые 10 уровней новая, её становится больше к концу
 * десятка; со второй половины десятка подмешивается прошлая; 81–90 — комбайн и смесь.
 */
export function mechanics(l: number): Pick<LevelCfg, 'weeds' | 'tarps' | 'pumpkins' | 'hay' | 'turns' | 'combines' | 'multi' | 'gate'> {
  const m = { weeds: 0, tarps: 0, pumpkins: 0, hay: 0, turns: 0, combines: 0, multi: 0, gate: false };
  if (l <= 10) return m;
  if (isMaster(l)) {
    if (isPicture(l)) return { ...m, ...YARD_MIXES[(l / 10) % YARD_MIXES.length] };
    // Со 151-го смесь сдвигается каждый десяток, а помех то больше, то меньше: соседние десятки не повторяются.
    const tens = Math.floor((l - 151) / 10);
    const mix = MIXES[isLong(l) ? (l + 3 * tens) % 10 : l % 10];
    const more = isLong(l) ? tens % 4 : Math.min(3, Math.floor((l - 91) / 20));
    for (const k of ['weeds', 'hay', 'tarps'] as const) if (mix[k]) m[k] = more;
    return { ...m, ...mix, weeds: m.weeds + (mix.weeds ?? 0), hay: m.hay + (mix.hay ?? 0), tarps: m.tarps + (mix.tarps ?? 0) };
  }
  const decade = Math.floor((l - 1) / 10);
  const p = (l - 1) % 10; // 0…9 — место в десятке
  const late = p >= 5;
  if (decade === 1) m.weeds = 2 + Math.floor(p / 2);
  if (decade === 2) Object.assign(m, { tarps: 2 + Math.floor(p / 3), weeds: late ? 2 : 0 });
  if (decade === 3) Object.assign(m, { pumpkins: p < 3 ? 1 : p < 7 ? 2 : 3, tarps: late ? 2 : 0 });
  if (decade === 4) Object.assign(m, { multi: p < 3 ? 0.35 : 0.6, pumpkins: late ? 1 : 0 });
  if (decade === 5) Object.assign(m, { gate: true, multi: late ? 0.3 : 0, weeds: p % 3 === 2 ? 3 : 0 });
  if (decade === 6) Object.assign(m, { hay: 4 + p, weeds: late ? 2 : 0 });
  if (decade === 7) Object.assign(m, { turns: 2 + Math.floor(p / 3), hay: late ? 4 : 0, tarps: p % 3 === 2 ? 3 : 0 });
  if (decade === 8) {
    Object.assign(m, { combines: 2 + Math.floor(p / 4) });
    if (p > 0) Object.assign(m, [{ weeds: 4 }, { hay: 6 }, { turns: 3 }, { gate: true }, { pumpkins: 2 }][p % 5]);
    if (late) Object.assign(m, [{ tarps: 3 }, { multi: 0.4 }, { weeds: 3 }][p % 3]);
  }
  return m;
}

/** Передышка «пилы»: после 4 уровней нарастания — уровень полегче (7, 12, 17, 22, 27, …), у мастерских — раз в десять, после 300-го — каждый четвёртый. */
export const isBreather = (l: number) => (isFar(l) ? l % 4 === 1 : l > 2 && l % (isMaster(l) && !isLong(l) ? 10 : 5) === 2);
/** Каждый 10-й уровень — большое поле с увеличенной наградой. */
export const isBig = (l: number) => l % 10 === 0;

/**
 * Параметры уровня. Хутор (1–30) — по заданию 3.2 плана: поле 6×6–7×7 (7×7 — каждый 10-й и с 21-го, кроме передышек), 2–3 культуры,
 * поезда до 2 прицепов до 7-го уровня и до 3 дальше, уровни 1–2 без лимита ходов (навес 10, дорога 12), дальше навес
 * 6, дорога 10 → 9. Деревня (31–60): поле 8×8, двор 6–7 × 6, 4–5 культур. Городок (61–90): поле 8×8, каждый
 * 10-й — 9×9, двор 7×7, поезда до 4 прицепов. Узоры по кругу: кольца, половины, четверти. Цели ботов — по плану,
 * у первого уровня с новой механикой мягче (isIntro) и запас +3. Запас ходов: +5 / +3 / +2 на 3–4 / 5–7 / 8–30, дальше +1,
 * а сразу после вводного (22, 32, …) — +2: новое ещё не привычно.
 * Долгая дорога (151+): узоры — все шесть по кругу, цели мягче мастерских, передышка каждые пять уровней, после 300-го — каждые четыре.
 * Мастерские (91+): 5 культур, большое поле 9×9 со 121-го — каждый пятый уровень, цели ботов жёстче, запас +1 (передышка — +2).
 */
export function lvCfg(l: number): LevelCfg {
  const tut = l <= 2;
  const easy = isBreather(l);
  const hutor = l <= 30;
  const town = l > 60;
  const intro = isIntro(l);
  const master = isMaster(l);
  const long = isLong(l);
  const pic = isPicture(l);
  // Цели по плану: доля проигрышей случайного (target, не больше rmax) и жадного (gt…gmax) ботов.
  const target = tut ? 0 : l <= 4 ? 0.45 : l <= 7 ? 0.65 : intro ? 0.5 : pic ? 0.5 : master && !easy ? (long ? 0.85 : 0.9) : 0.8;
  const gt = tut ? 0 : l <= 4 ? 0.15 : l <= 7 ? 0.3 : intro ? 0.25 : pic ? 0.3 : master && !easy ? (long ? 0.55 : 0.65) : 0.5;
  return {
    N: hutor ? (isBig(l) || (l > 20 && !easy) ? 7 : 6) : town && (isBig(l) || (master && l > 120 && l % 5 === 0 && !easy)) ? 9 : 8,
    k: hutor ? (tut ? 2 : 3) : easy || intro ? 4 : master || l % 10 >= 6 || isBig(l) ? 5 : 4,
    maxT: tut ? 2 : hutor ? (l <= 7 ? 2 : 3) : town ? 4 : 3,
    minT: l <= 9 ? 1 : 2,
    SL: tut ? 10 : hutor ? 6 : town ? 8 : 7,
    RC: tut ? 12 : l <= 4 ? 10 : hutor ? 9 : town ? 12 : 10,
    dens: tut ? 0.5 : l <= 5 ? 0.72 : 0.85,
    perturb: tut ? 0 : hutor && l <= 7 ? 0.4 : Math.min(0.6, 0.25 + l * 0.04),
    jump: tut ? 1 : Math.min(6, 2 + Math.floor(l / 2)),
    // Передышка — простой узор (кольца или половины) на поле 6×6: короче и понятнее, цели ботов те же.
    pat: l === SHED_LESSON ? 'rings1' : tut ? 'sides' : easy ? ((isFar(l) ? l >> 2 : l) % 2 ? 'rings1' : 'halves') : long ? PATTERNS[(l + Math.floor(l / 10)) % PATTERNS.length] : (['rings1', 'halves', 'quads'] as const)[l % 3],
    target,
    gt,
    gmax: tut ? 0 : l <= 4 ? 0.5 : l <= 7 ? 0.84 : intro ? 0.75 : 1,
    rmax: tut ? 0 : l <= 4 ? 0.84 : intro ? 0.88 : 1,
    smart: tut ? 0 : l <= 10 || intro ? 0.8 : master && !easy && !long ? 0.45 : 0.6,
    smax: master && !easy && !pic ? (long ? 0.95 : 0.85) : 1,
    minTrains: long ? 6 : master ? 8 : 0,
    slack: tut ? 99 : l <= 4 ? 5 : l <= 7 || intro ? 3 : hutor || (long ? easy : l % 10 === 2) ? 2 : 1,
    yc: hutor ? YC : town ? 7 : l % 2 ? 7 : YC,
    maxRows: town ? 7 : 6,
    ...mechanics(l),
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
  cs?: number[];
  comb?: boolean;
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
  const any = shuffle([0, 1, 2, 3, 4, 5], r).slice(0, C.k);
  const cols = C.cols ?? any;
  // Тыкву возят оранжевые поезда — морковь на таком уровне есть всегда.
  if (C.pumpkins && !cols.includes(PUMPKIN_CROP)) cols[0] = PUMPKIN_CROP;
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
  const big = addPumpkins(g, C.pumpkins, r);
  addWeeds(g, C.weeds, r);
  if (!C.pic) fitToTrailers(g, C.k, r);
  // Картинку не перекрашиваем: на обычном уровне берём только расстановку сорняков, после которой урожай кратен прицепу.
  else if (L < DAY_BASE && cols.some((_, c) => g.flat().filter((q) => q === c).length % TR)) return null;
  const hay = pickHay(g, C.hay, r);
  const need = peel(g, big, hay, cols.indexOf(PUMPKIN_CROP), C, r);
  if (!need || need.length < C.minTrains) return null;
  const totalLen = need.reduce((s, v) => s + v.tr + 1, 0);
  const free = C.turns + (C.gate ? 3 : 0);
  const rows = Math.min(C.maxRows, Math.max(3, Math.ceil((totalLen + free) / (C.yc * C.dens))));
  if (totalLen + free > rows * C.yc - 2) return null;
  need.forEach((v, i) => (v.id = i + 1));
  const E = need.slice();
  for (let i = 1; i < E.length; i++) {
    if (r() < C.perturb) {
      const j = Math.max(0, i - ri(r, 1, C.jump));
      const [v] = E.splice(i, 1);
      E.splice(j, 0, v);
    }
  }
  const occ = Array.from({ length: rows }, () => Array<number>(C.yc).fill(0));
  const placed: Need[] = [];
  const inB = (x: number, y: number) => x >= 0 && x < C.yc && y >= 0 && y < rows;
  const key = (x: number, y: number) => y * C.yc + x;
  // Шлагбаум и стрелки занимают свои клетки до расстановки: поезда на них не ставятся, но ездят через них.
  const gateCells = C.gate ? pickGate(C.yc, rows, r) : [];
  const gateSet = new Set(gateCells.map(([x, y]) => key(x, y)));
  const turnAt = new Map<number, Dir>();
  for (let i = 0; i < 60 && turnAt.size < C.turns; i++) {
    const [x, y] = [ri(r, 0, C.yc - 1), ri(r, 0, rows - 1)];
    if (!gateSet.has(key(x, y))) turnAt.set(key(x, y), ri(r, 0, 3) as Dir);
  }
  // Поезд с ключом — в середине плана: раньше него путь через шлагбаум закрыт, после — открыт.
  const keyAt = C.gate ? Math.floor(E.length * (0.3 + r() * 0.25)) : -1;
  let throughGate = 0;
  let throughTurn = 0;
  for (let k = E.length - 1; k >= 0; k--) {
    const v = E[k];
    const len = v.tr + 1;
    const map = { yc: C.yc, rows, blocked: (x: number, y: number) => !!occ[y][x] || (k <= keyAt && gateSet.has(key(x, y))), turn: (x: number, y: number) => turnAt.get(key(x, y)) };
    const cand: { x: number; y: number; d: Dir; body: [number, number][]; path: [number, number][]; sc: number }[] = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < C.yc; x++) {
        for (let d = 0 as Dir; d < 4; d = (d + 1) as Dir) {
          const body: [number, number][] = [];
          let ok = true;
          for (let j = 0; j < len; j++) {
            const bx = x - DIRS[d][0] * j;
            const by = y - DIRS[d][1] * j;
            if (!inB(bx, by) || occ[by][bx] || gateSet.has(key(bx, by)) || turnAt.has(key(bx, by))) {
              ok = false;
              break;
            }
            body.push([bx, by]);
          }
          if (!ok) continue;
          const path = yardPath(map, x, y, d);
          // Свой же состав на пути (стрелки завернули назад) — тоже занято.
          if (!path.free || path.cells.some(([i, j]) => body.some(([bx, by]) => bx === i && by === j))) continue;
          let sc = 0;
          for (const u of placed) if (u.path!.some(([i, j]) => body.some(([bx, by]) => bx === i && by === j))) sc++;
          if (path.cells.some(([i, j]) => gateSet.has(key(i, j)))) sc += 1.5;
          if (path.cells.some(([i, j]) => turnAt.has(key(i, j)))) sc += 1.2;
          cand.push({ x, y, d, body, path: path.cells, sc: sc + r() * 0.9 });
        }
      }
    }
    if (!cand.length) return null;
    cand.sort((a, b) => b.sc - a.sc);
    const p = L > 2 && r() < 0.8 ? cand[0] : cand[ri(r, 0, cand.length - 1)];
    for (const [bx, by] of p.body) occ[by][bx] = v.id;
    if (p.path.some(([i, j]) => gateSet.has(key(i, j)))) throughGate++;
    if (p.path.some(([i, j]) => turnAt.has(key(i, j)))) throughTurn++;
    Object.assign(v, { x: p.x, y: p.y, d: p.d, path: p.path });
    placed.push(v);
  }
  // Механика должна работать: через шлагбаум и стрелки едут хотя бы два поезда.
  if ((C.gate && throughGate < 2) || (C.turns && throughTurn < 2)) return null;
  // Брезент — на поездах, чей путь на старте занят (свободные всё равно видны).
  const stuck = E.filter((v) => v.path!.some(([i, j]) => occ[j][i]));
  const tarps = new Set(shuffle(stuck, r).slice(0, C.tarps).map((v) => v.id));
  if (tarps.size < C.tarps) return null;
  return {
    L,
    N,
    cols,
    g,
    rows,
    yc: C.yc,
    SL: C.SL,
    RC: C.RC,
    moves: Infinity,
    trains: E.map((v) => ({
      id: v.id, c: v.c, cap: v.tr * TR, len: v.tr + 1, x: v.x!, y: v.y!, d: v.d!,
      ...(v.cs?.some((c) => c !== v.c) ? { cs: v.cs } : {}),
      ...(tarps.has(v.id) ? { tarp: true } : {}),
      ...(v.comb ? { comb: true } : {}),
    })),
    E: E.map((v) => v.id),
    ...(big.length ? { big } : {}),
    ...(hay.length ? { hay } : {}),
    ...(C.gate ? { gate: { cells: gateCells, key: E[keyAt].id } } : {}),
    ...(turnAt.size ? { turns: [...turnAt].map(([k, d]): [number, number, Dir] => [k % C.yc, Math.floor(k / C.yc), d]) } : {}),
  };
}

type Grid = (number | null)[][];

/** Тыквы 2×2 в случайных местах поля (не касаясь друг друга). */
function addPumpkins(g: Grid, n: number, r: () => number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < 80 && out.length < n; i++) {
    const [x, y] = [ri(r, 0, g.length - 2), ri(r, 0, g.length - 2)];
    if (out.some(([a, b]) => Math.abs(a - x) < 3 && Math.abs(b - y) < 3)) continue;
    for (const [i2, j2] of [[0, 0], [1, 0], [0, 1], [1, 1]]) g[y + j2][x + i2] = PUMPKIN;
    out.push([x, y]);
  }
  return out;
}

function addWeeds(g: Grid, n: number, r: () => number) {
  for (let i = 0; i < 80 && n > 0; i++) {
    const [x, y] = [ri(r, 0, g.length - 1), ri(r, 0, g.length - 1)];
    if (g[y][x] === null || g[y][x]! < 0) continue;
    g[y][x] = WEED;
    n--;
  }
}

function pickHay(g: Grid, n: number, r: () => number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < 120 && out.length < n; i++) {
    const [x, y] = [ri(r, 0, g.length - 1), ri(r, 0, g.length - 1)];
    if (g[y][x] === null || g[y][x]! < 0 || out.some(([a, b]) => a === x && b === y)) continue;
    out.push([x, y]);
  }
  return out;
}

/** Шлагбаум — 2–3 клетки подряд, не в самом углу двора. */
function pickGate(yc: number, rows: number, r: () => number): [number, number][] {
  const len = 3;
  const across = r() < 0.5;
  const x = ri(r, across ? 0 : 1, across ? yc - len : yc - 2);
  const y = ri(r, across ? 1 : 0, across ? rows - 2 : Math.max(0, rows - len));
  return Array.from({ length: len }, (_, i) => (across ? [x + i, y] : [x, Math.min(rows - 1, y + i)]));
}

/**
 * Урожай каждого цвета — ровно на целые прицепы (кратно TR): тогда мест в поездах столько же, сколько грядок, и тупика
 * «поезда кончились» не бывает. Лишние клетки поля становятся пустыми (сначала углы — поле выходит скруглённым),
 * остаток выравнивается перекраской клеток, по возможности рядом с тем же цветом.
 */
function fitToTrailers(g: Grid, k: number, r: () => number) {
  const N = g.length;
  const cells = () => g.flatMap((row, y) => row.flatMap((c, x) => (c !== null && c >= 0 ? [{ x, y, c }] : [])));
  const corners = ([[0, 0], [N - 1, N - 1], [N - 1, 0], [0, N - 1]] as const).filter(([x, y]) => g[y][x] !== null && g[y][x]! >= 0);
  const extra = cells().length % TR;
  const cut = extra === 1 && corners.length === 4 ? 4 : extra;
  for (let i = 0; i < cut; i++) {
    const free = cells();
    const [x, y] = corners[i] ?? [free[0].x, free[0].y];
    g[y][x] = null;
  }
  for (let guard = 0; guard < 2 * k; guard++) {
    const rest = Array.from({ length: k }, (_, c) => cells().filter((q) => q.c === c).length % TR);
    const from = rest.indexOf(1) >= 0 ? rest.indexOf(1) : rest.indexOf(2);
    if (from < 0) return;
    const to = rest.findIndex((n, c) => c !== from && n === 2) >= 0 ? rest.findIndex((n, c) => c !== from && n === 2) : rest.findIndex((n, c) => c !== from && n > 0);
    const near = (x: number, y: number) => DIRS.filter(([dx, dy]) => g[y + dy]?.[x + dx] === to).length;
    const pick = shuffle(cells().filter((q) => q.c === from), r).sort((p, q) => near(q.x, q.y) - near(p.x, p.y))[0];
    g[pick.y][pick.x] = to;
  }
}

interface PeelCar {
  c: number;
  n: number;
}

/**
 * Снять поле с краёв: каждый снятый кусок — поезд. По пути поезд выбрасывает открытые сорняки и снимает открытые стога
 * (что под ними — уже следующему). Недогруженный поезд ждёт под навесом: пока у его цвета есть места, новый поезд
 * этого цвета не заводится — поэтому мест выходит ровно столько, сколько урожая. null — не разобралось.
 */
function peel(g: Grid, big: [number, number][], hayList: [number, number][], pc: number, C: LevelCfg, r: () => number): Need[] | null {
  const N = g.length;
  const gg = g.map((row) => row.slice());
  const hay = new Set(hayList.map(([x, y]) => y * N + x));
  const parts = big.map(() => PUMPKIN_PARTS);
  const trains: PeelCar[][] = [];
  let left = gg.flat().filter((c) => c !== null && c !== WEED).length;
  /** Открытый урожай: под стогом и за сорняком — ещё нет. */
  const visible = () => exposedCells(gg, N).filter(([x, y]) => !hay.has(y * N + x) && gg[y][x] !== WEED);
  const colorAt = (x: number, y: number) => (gg[y][x] === PUMPKIN ? pc : gg[y][x]!);
  /** Круг поезда: собрать всё открытое, что влезает; true — хоть что-то взял. */
  const load = (cars: PeelCar[]) => {
    let any = false;
    for (let moved = true; moved; ) {
      moved = false;
      for (const [x, y] of visible()) {
        if (gg[y][x] === null) continue;
        const c = colorAt(x, y);
        for (let car = cars.find((q) => q.c === c && q.n < TR); car; car = undefined) {
          moved = any = true;
          if (gg[y][x] !== PUMPKIN) {
            car.n++;
            gg[y][x] = null;
            left--;
            continue;
          }
          const at = big.findIndex(([a, b]) => x >= a && x < a + 2 && y >= b && y < b + 2);
          const n = Math.min(TR - car.n, parts[at]);
          car.n += n;
          parts[at] -= n;
          if (parts[at]) continue;
          for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) gg[big[at][1] + j][big[at][0] + i] = null;
          left -= 4;
        }
      }
    }
    return any;
  };
  const clear = (under: [number, number][]) => {
    for (const [x, y] of under) if (!hay.delete(y * N + x) && gg[y][x] === WEED) gg[y][x] = null;
  };
  const under = () => exposedCells(gg, N).filter(([x, y]) => hay.has(y * N + x) || gg[y][x] === WEED);
  for (let guard = 0; left > 0; guard++) {
    if (guard > 120) return null;
    const now = under();
    // Сначала — недогруженные из-под навеса.
    let back = false;
    for (const cars of trains) if (cars.some((q) => q.n < TR) && load(cars)) back = true;
    if (back) {
      clear(now);
      continue;
    }
    const cnt: Record<number, number> = {};
    for (const [x, y] of visible()) cnt[colorAt(x, y)] = (cnt[colorAt(x, y)] ?? 0) + (gg[y][x] === PUMPKIN ? 0.75 : 1);
    const cs = Object.keys(cnt).map(Number);
    if (!cs.length) {
      // Снаружи только стога и сорняки: их снимет предыдущий поезд на том же круге.
      if (!now.length) return null;
      clear(now);
      continue;
    }
    cs.sort((a, b) => cnt[b] - cnt[a] || r() - 0.5);
    const c = r() < 0.75 ? cs[0] : cs[ri(r, 0, cs.length - 1)];
    const t = ri(r, C.minT, C.maxT);
    const cars: PeelCar[] = Array.from({ length: t }, (_, i) => ({ c: i && C.multi && cs.length > 1 && r() < C.multi ? cs[ri(r, 0, cs.length - 1)] : c, n: 0 }));
    load(cars);
    clear(now);
    const used = cars.filter((q) => q.n > 0);
    if (used.length) trains.push(used);
  }
  const need: Need[] = trains.map((cars) => ({ id: 0, c: cars[0].c, tr: cars.length, cs: cars.map((q) => q.c) }));
  // Комбайны — вместо обычных тракторов у самых длинных поездов.
  shuffle(need.slice(), r)
    .sort((a, b) => b.tr - a.tr)
    .slice(0, C.combines)
    .forEach((v) => (v.comb = true));
  return need;
}

export interface GenReport extends LevelData {
  /** Доли проигрышей случайного и жадного ботов при лимите ходов, доля побед «умного». */
  rf: number;
  gf: number;
  sm: number;
  /** Оценка кандидата: 0 — все цели, меньше — дальше от них. */
  sc: number;
}

/** Прогонов случайного и жадного ботов: черновой отбор кандидата и окончательная проверка (она же в verify). */
export const BOT_RUNS = 64;
export const CHECK_RUNS = 200;
/** «Умный» игрок: терпеливый бот, у которого лучший из порогов выбран под уровень; партий на порог. */
export const SMART_THR = [0.4, 0.6, 0.8, 0.95, 1] as const;
export const SMART_RUNS = 40;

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

/** Партии случайного и жадного ботов: доли проигрышей и чем кончились (зёрна те же, сколько партий ни играй). */
export function botFails(data: LevelData, runs = BOT_RUNS) {
  const out = { win: 0, shed: 0, moves: 0, stuck: 0, time: 0 };
  const lost = [botRandom, botGreedy].map((bot) => {
    let n = 0;
    for (let i = 1; i <= runs; i++) {
      const why = sim(data, bot, i * 13).why;
      out[why ?? 'win']++;
      if (why) n++;
    }
    return n / runs;
  });
  return { rf: lost[0], gf: lost[1], out };
}

/** Доля побед «умного» игрока — на лучшем для уровня пороге терпения. */
export function smartWin(data: LevelData): number {
  let best = 0;
  for (const th of SMART_THR) {
    let n = 0;
    for (let i = 1; i <= SMART_RUNS; i++) if (sim(data, botPatient, i * 17, th).win) n++;
    best = Math.max(best, n / SMART_RUNS);
  }
  return best;
}

/** Урок навеса — на 2-м уровне: доля случайных игр (выезд раз в 2 с), где под навес кто-то встал. */
export const SHED_LESSON = 2;
export const SHED_LESSON_MIN = 0.95;
export function parkRate(data: LevelData, runs = 200): number {
  let parked = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const r = rng(seed);
    const G = new LevelGame(data);
    for (let k = 0; k < 9000 && G.status === 'play' && !G.shed.length; k++) {
      if (k % 60 === 0) {
        const free = G.freeList().filter((t) => G.room(t));
        if (free.length) G.launchTrain(free[Math.floor(r() * free.length)]);
      }
      G.update(1 / 30);
    }
    if (G.shed.length) parked++;
  }
  return parked / runs;
}

/** Насколько уровень мимо целей плана (0 — попал): боты проигрывают мало или слишком часто, «умный» выигрывает редко. */
export function offTarget(rep: { rf: number; gf: number; sm: number }, C: LevelCfg): number {
  if (!C.target) return 0;
  const over = (x: number) => Math.max(0, x);
  const rmax = Math.max(C.rmax, C.target);
  return over(C.target - rep.rf) + over(rep.rf - rmax) + 2 * (over(C.gt - rep.gf) + over(rep.gf - C.gmax) + over(C.smart - rep.sm) + over(rep.sm - C.smax));
}

/** Выполнены ли цели плана по ботам (обучение — без целей). */
export const meetsTarget = (L: number, rep: { rf: number; gf: number; sm: number }, C: LevelCfg = lvCfg(L)) => offTarget(rep, C) < 1e-9;

/**
 * Оценить раскладку. strict — как в verify (CHECK_RUNS партий); иначе runs партий и без «умного», если уже мимо.
 * Явно негодные отсеиваются по первым 8 партиям.
 */
export function judge(lay: LevelData, C: LevelCfg, runs = BOT_RUNS, strict = false): GenReport | null {
  const best = bestMoves(lay);
  if (best === Infinity) return null;
  const data: LevelData = { ...lay, best, moves: C.slack > 50 ? Infinity : best + C.slack };
  const rep = (f: { rf: number; gf: number }, sm: number): GenReport => ({ ...data, rf: f.rf, gf: f.gf, sm, sc: -offTarget({ rf: f.rf, gf: f.gf, sm }, C) });
  if (!C.target) return rep({ rf: 0, gf: 0 }, 1);
  const quick = botFails(data, 8);
  if (runs <= 8) return rep(quick, 1);
  if (quick.rf < C.target - 0.4 || quick.gf < C.gt - 0.4 || quick.gf > C.gmax + 0.4) return rep(quick, 0);
  const f = botFails(data, runs);
  if (f.rf < C.target - 0.05 || f.gf < C.gt - 0.05 || f.gf > C.gmax + 0.05) return rep(f, 0);
  const sm = smartWin(data);
  if (!strict || sm < C.smart || sm > C.smax) return rep(f, sm);
  return rep(botFails(data, CHECK_RUNS), sm);
}

/**
 * Лучший уровень из кандидатов: решаемый, ходов = лучшее решение + запас, ближе всего к целям ботов.
 * runs — партий на отбор; 8 — быстрый запасной путь игры (уровня нет в наборе), без «умного» игрока.
 */
export function genLevel(L: number, opts: { tries?: number; cfg?: Partial<LevelCfg>; from?: number; runs?: number; until?: number } = {}): GenReport | null {
  const C = { ...lvCfg(L), ...opts.cfg };
  // Попыток: по умолчанию как в прототипе (70, без решаемого — до 140); заранее (этап 3) можно больше.
  const tries = opts.tries ?? 70;
  let best: GenReport | null = null;
  // from — с какого кандидата начинать (следующая волна поиска не повторяет прошлую).
  const from = opts.from ?? 0;
  for (let a = 0; a < tries * 2; a++) {
    if (best && (a >= tries || Date.now() > (opts.until ?? Infinity))) break;
    const lay = genLayout(L, L * 7919 + (from + a) * 131, opts.cfg);
    const rep = lay && judge(lay, C, opts.runs, true);
    if (!rep) continue;
    if (!best || rep.sc > best.sc) best = rep;
    if (meetsTarget(L, rep, C)) break;
  }
  return best;
}
