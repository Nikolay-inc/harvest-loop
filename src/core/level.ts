// Логика уровня (этап 2.1) — чистый TypeScript без Phaser: её используют сцена, генератор, боты и тесты.
// Перенесена из прототипа docs/prototype/index.html (функция Level) с теми же числами, чтобы баланс и боты совпали.
//
// Геометрия «прототипа» в его единицах (px холста 420×790): поле FW = 216 на N клеток, дорога-кольцо — квадрат вокруг
// поля с отступом RM = 22, поезда едут по кольцу со скоростью SPD, звенья (трактор и прицепы) — через SEG. Двор —
// клетки LS. Сцена переводит эти единицы в свои координаты (levelTrack.ts), правила от экрана не зависят.
//
// Правила:
// - поле N×N, в клетке номер цвета 0…k−1 (цвет → культура: cols) или пусто;
// - поезд = трактор + 1–4 прицепа по 3 места, занимает 1 + прицепы клеток двора в ряд за головой;
// - выезд только прямо по стрелке и только если все клетки впереди до края двора пусты; каждый выезд — ход;
// - выехавший поезд уходит со двора, встаёт в очередь на дорогу и въезжает, когда хвост предыдущего прошёл начало;
// - дорога начинается в левом нижнем углу и идёт по часовой: левая сторона вверх, верх вправо, правая вниз, низ
//   влево; у середины каждого ряда/столбца поезд смотрит на первую непустую грядку со своей стороны и, если она его
//   цвета, забирает её в первый незаполненный прицеп;
// - поезд уезжает (leave), когда прицепы полны или его цвета на поле не осталось; поезда этого цвета под навесом
//   тоже уезжают;
// - после полного круга недогруженный поезд встаёт под навес (park); навес вмещает SL клеток длины, дорога — RC;
//   не помещается под навес — пауза «навес» (продолжение бустером/за монеты или проигрыш);
// - ходы кончились, дорога пуста, грядки остались — пауза «ходы».

export const DIRS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;
/** Направление: 0 — вверх, 1 — вправо, 2 — вниз, 3 — влево. */
export type Dir = 0 | 1 | 2 | 3;

/** Мест в прицепе. */
export const TR = 3;
/** Ширина двора по умолчанию (клеток). */
export const YC = 6;

/** Единицы прототипа. */
export const GEO = { FW: 216, RM: 22, SEG: 21, SPD: 150, LS: 44, LEAVE_SPD: 600, TOW_TIME: 0.55 } as const;

export interface TrainSpec {
  id: number;
  /** Цвет (номер в cols). */
  c: number;
  /** Мест всего = прицепы × 3. */
  cap: number;
  /** Длина в клетках = 1 + прицепы. */
  len: number;
  /** Голова на дворе. */
  x: number;
  y: number;
  d: Dir;
}

/** Уровень как данные (JSON генератора). */
export interface LevelData {
  L: number;
  N: number;
  /** Цвет → культура (номер в CROPS: морковь, капуста, пшеница, помидоры, баклажаны, черника). */
  cols: number[];
  /** Поле [y][x]: номер цвета или null. */
  g: (number | null)[][];
  /** Рядов двора. */
  rows: number;
  /** Ширина двора (клеток), по умолчанию 6. */
  yc?: number;
  /** Навес и дорога — в клетках длины поездов. */
  SL: number;
  RC: number;
  /** Лимит ходов (Infinity — без лимита: обучающие уровни). */
  moves: number;
  /** Лучшее решение ботов (для звёзд). */
  best?: number;
  trains: TrainSpec[];
  /** Порядок, в котором поезда нужны (решение генератора). */
  E: number[];
}

export interface Train extends TrainSpec {
  /** Свободных мест. */
  a: number;
  /** Позиция головы на кольце (с начала дороги). */
  s: number;
  /** Следующая полоса сбора. */
  ln: number;
  dead?: boolean;
}

export interface Leaving {
  t: Train;
  /** Голова в координатах двора (единицы прототипа), движется по d. */
  hx: number;
  hy: number;
  d: Dir;
  dist: number;
  need: number;
  /** Вытащен буксиром (летит над двором). */
  fly: boolean;
  tt: number;
  gone?: boolean;
}

export type LevelEvent =
  | { type: 'launch'; train: Train; from: 'yard' | 'shed'; tow?: boolean }
  | { type: 'enter'; train: Train }
  | { type: 'collect'; train: Train; x: number; y: number; color: number; slot: number }
  | { type: 'leave'; train: Train }
  | { type: 'park'; train: Train }
  | { type: 'shedLeave'; train: Train }
  | { type: 'pause'; why: 'shed' | 'moves' }
  | { type: 'win'; total: number };

export type Status = 'play' | 'pause' | 'win';

interface Lane {
  s: number;
  /** Сторона: 0 — левая, 1 — верх, 2 — правая, 3 — низ. */
  k: 0 | 1 | 2 | 3;
  i: number;
}

const copyData = (d: LevelData): LevelData => ({ ...d, g: d.g.map((r) => r.slice()), trains: d.trains.map((t) => ({ ...t })) });

/** Клетки, открытые с края поля (первые непустые с каждой стороны каждого ряда и столбца). */
export function exposedCells(g: readonly (number | null)[][], N: number): [number, number][] {
  const out: [number, number][] = [];
  const seen = new Set<number>();
  const add = (x: number, y: number) => {
    const k = y * N + x;
    if (!seen.has(k)) {
      seen.add(k);
      out.push([x, y]);
    }
  };
  for (let i = 0; i < N; i++) {
    for (let x = 0; x < N; x++) if (g[i][x] !== null) { add(x, i); break; }
    for (let x = N - 1; x >= 0; x--) if (g[i][x] !== null) { add(x, i); break; }
    for (let y = 0; y < N; y++) if (g[y][i] !== null) { add(i, y); break; }
    for (let y = N - 1; y >= 0; y--) if (g[y][i] !== null) { add(i, y); break; }
  }
  return out;
}

/** Геометрия кольца в единицах прототипа: периметр, полосы сбора. */
export function ringGeometry(N: number) {
  const { FW, RM } = GEO;
  const CSZ = FW / N;
  const RW = FW + 2 * RM;
  const RH = RW;
  const P = 2 * (RW + RH);
  const lanes: Lane[] = [];
  for (let i = N - 1; i >= 0; i--) lanes.push({ s: RH - (RM + (i + 0.5) * CSZ), k: 0, i });
  for (let i = 0; i < N; i++) lanes.push({ s: RH + (RM + (i + 0.5) * CSZ), k: 1, i });
  for (let i = 0; i < N; i++) lanes.push({ s: RH + RW + (RM + (i + 0.5) * CSZ), k: 2, i });
  for (let i = N - 1; i >= 0; i--) lanes.push({ s: 2 * RH + RW + (RW - (RM + (i + 0.5) * CSZ)), k: 3, i });
  return { CSZ, RW, RH, P, lanes };
}

export class LevelGame {
  readonly data: LevelData;
  readonly N: number;
  readonly yc: number;
  readonly rows: number;
  readonly g: (number | null)[][];
  /** Двор: клетка → поезд. */
  readonly occ: (Train | null)[][];
  readonly yard = new Map<number, Train>();
  ring: Train[] = [];
  entering: Train[] = [];
  leaving: Leaving[] = [];
  shed: Train[] = [];
  status: Status = 'play';
  why: 'shed' | 'moves' | null = null;
  used = 0;
  MV: number;
  SL: number;
  readonly RC: number;
  readonly total: number;
  left: number;
  /** Сколько грядок каждого цвета осталось. */
  readonly cl: Record<number, number> = {};
  launched = 0;
  shedBoosted = false;
  private pending: Train | null = null;
  private readonly geo: ReturnType<typeof ringGeometry>;
  private listeners: ((e: LevelEvent) => void)[] = [];

  constructor(data: LevelData) {
    this.data = copyData(data);
    this.N = data.N;
    this.yc = data.yc ?? YC;
    this.rows = data.rows;
    this.g = this.data.g;
    this.MV = data.moves;
    this.SL = data.SL;
    this.RC = data.RC;
    this.geo = ringGeometry(this.N);
    this.occ = Array.from({ length: this.rows }, () => Array<Train | null>(this.yc).fill(null));
    for (const spec of this.data.trains) {
      const t: Train = { ...spec, a: spec.cap, s: 0, ln: 0 };
      this.yard.set(t.id, t);
      this.cells(t).forEach(([x, y]) => (this.occ[y][x] = t));
    }
    let left = 0;
    for (const row of this.g) for (const c of row) if (c !== null) {
      left++;
      this.cl[c] = (this.cl[c] ?? 0) + 1;
    }
    this.left = left;
    this.total = left;
  }

  on(fn: (e: LevelEvent) => void): () => void {
    this.listeners.push(fn);
    return () => (this.listeners = this.listeners.filter((f) => f !== fn));
  }

  private emit(e: LevelEvent) {
    for (const f of this.listeners) f(e);
  }

  get P() {
    return this.geo.P;
  }

  /** Клетки поезда на дворе: голова, затем назад против направления. */
  cells(t: TrainSpec): [number, number][] {
    const out: [number, number][] = [];
    for (let j = 0; j < t.len; j++) out.push([t.x - DIRS[t.d][0] * j, t.y - DIRS[t.d][1] * j]);
    return out;
  }

  inYard(x: number, y: number) {
    return x >= 0 && x < this.yc && y >= 0 && y < this.rows;
  }

  /** Путь прямо по стрелке до края двора свободен. */
  pathFree(t: TrainSpec): boolean {
    let i = t.x + DIRS[t.d][0];
    let j = t.y + DIRS[t.d][1];
    while (this.inYard(i, j)) {
      if (this.occ[j][i]) return false;
      i += DIRS[t.d][0];
      j += DIRS[t.d][1];
    }
    return true;
  }

  movesLeft() {
    return this.MV - this.used;
  }

  /** Сколько клеток длины занято на дороге (на кольце, в очереди и выезжающими). */
  roadLen() {
    return this.ring.reduce((s, t) => s + t.len, 0) + this.entering.reduce((s, t) => s + t.len, 0) + this.leaving.reduce((s, l) => s + l.t.len, 0);
  }

  room(t: TrainSpec) {
    return this.roadLen() + t.len <= this.RC;
  }

  shedUsed() {
    return this.shed.reduce((s, t) => s + t.len, 0);
  }

  shedRoomLeft() {
    return this.SL - this.shedUsed();
  }

  idle() {
    return !this.ring.length && !this.entering.length && !this.leaving.length;
  }

  headOf(id: number) {
    return this.yard.get(id);
  }

  freeList(): Train[] {
    return [...this.yard.values()].filter((t) => this.pathFree(t));
  }

  /** Сколько открытых с краёв грядок каждого цвета. */
  exCount(): Record<number, number> {
    const o: Record<number, number> = {};
    for (const [x, y] of exposedCells(this.g, this.N)) {
      const c = this.g[y][x]!;
      o[c] = (o[c] ?? 0) + 1;
    }
    return o;
  }

  /** Поезд со двора (tow — буксиром, поверх остальных). Ход тратится. */
  launchTrain(t: Train, tow = false): boolean {
    if (this.status !== 'play' || !this.yard.has(t.id) || !this.room(t) || this.used >= this.MV || (!tow && !this.pathFree(t))) return false;
    this.used++;
    this.yard.delete(t.id);
    this.cells(t).forEach(([x, y]) => (this.occ[y][x] = null));
    this.launched++;
    const { LS } = GEO;
    const steps = t.d === 0 ? t.y + 1 : t.d === 2 ? this.rows - t.y : t.d === 1 ? this.yc - t.x : t.x + 1;
    this.leaving.push({ t, hx: (t.x + 0.5) * LS, hy: (t.y + 0.5) * LS, d: t.d, dist: 0, need: (steps + t.len - 1) * LS + 8, fly: tow, tt: 0 });
    this.emit({ type: 'launch', train: t, from: 'yard', tow });
    return true;
  }

  /** Поезд из-под навеса снова на дорогу. Ход тратится. */
  launchShed(i: number): boolean {
    const t = this.shed[i];
    if (this.status !== 'play' || !t || !this.room(t) || this.used >= this.MV) return false;
    this.used++;
    this.shed.splice(i, 1);
    this.entering.push(t);
    this.emit({ type: 'launch', train: t, from: 'shed' });
    return true;
  }

  /** Первая непустая грядка с этой стороны полосы. */
  private target(l: Lane): [number, number] | null {
    const { g, N } = this;
    const i = l.i;
    if (l.k === 0) {
      for (let x = 0; x < N; x++) if (g[i][x] !== null) return [x, i];
    } else if (l.k === 1) {
      for (let y = 0; y < N; y++) if (g[y][i] !== null) return [i, y];
    } else if (l.k === 2) {
      for (let x = N - 1; x >= 0; x--) if (g[i][x] !== null) return [x, i];
    } else {
      for (let y = N - 1; y >= 0; y--) if (g[y][i] !== null) return [i, y];
    }
    return null;
  }

  update(dt: number) {
    if (this.status !== 'play') return;
    const { SEG, SPD, LEAVE_SPD, TOW_TIME } = GEO;
    for (const l of this.leaving) {
      if (l.fly) {
        l.tt += dt;
        if (l.tt >= TOW_TIME) {
          this.entering.push(l.t);
          l.gone = true;
        }
        continue;
      }
      const v = LEAVE_SPD * dt;
      l.dist += v;
      l.hx += DIRS[l.d][0] * v;
      l.hy += DIRS[l.d][1] * v;
      if (l.dist >= l.need) {
        this.entering.push(l.t);
        l.gone = true;
      }
    }
    this.leaving = this.leaving.filter((l) => !l.gone);
    if (this.entering.length && this.ring.every((v) => v.s - (v.len - 1) * SEG > SEG + 6)) {
      const t = this.entering.shift()!;
      t.s = 0;
      t.ln = 0;
      // Поезд из-под навеса был помечен «ушёл с кольца»: снимаем метку, иначе он молча исчезнет с дороги
      // (ошибка прототипа — повторный выезд тратил ход впустую).
      t.dead = false;
      this.ring.push(t);
      this.emit({ type: 'enter', train: t });
    }
    const { lanes, P } = this.geo;
    for (const v of this.ring) {
      if (v.dead) continue;
      v.s += SPD * dt;
      while (v.ln < lanes.length && v.s >= lanes[v.ln].s && v.a > 0) {
        const t = this.target(lanes[v.ln]);
        if (t && this.g[t[1]][t[0]] === v.c) {
          this.g[t[1]][t[0]] = null;
          this.left--;
          this.cl[v.c]--;
          v.a--;
          this.emit({ type: 'collect', train: v, x: t[0], y: t[1], color: v.c, slot: v.cap - v.a - 1 });
        }
        v.ln++;
      }
      if (v.a <= 0 || !this.cl[v.c]) {
        v.dead = true;
        this.emit({ type: 'leave', train: v });
      } else if (v.s >= P) {
        if (this.shedUsed() + v.len <= this.SL) {
          v.dead = true;
          this.shed.push(v);
          this.emit({ type: 'park', train: v });
        } else {
          this.pending = v;
          this.pause('shed');
          break;
        }
      }
    }
    this.ring = this.ring.filter((v) => !v.dead);
    if (this.shed.some((t) => !this.cl[t.c])) {
      for (const t of this.shed) if (!this.cl[t.c]) this.emit({ type: 'shedLeave', train: t });
      this.shed = this.shed.filter((t) => this.cl[t.c]);
    }
    if (this.left === 0 && this.status === 'play') {
      this.status = 'win';
      this.emit({ type: 'win', total: this.total });
    } else if (this.status === 'play' && this.used >= this.MV && this.idle()) this.pause('moves');
  }

  private pause(why: 'shed' | 'moves') {
    this.status = 'pause';
    this.why = why;
    this.emit({ type: 'pause', why });
  }

  /** Продолжить после паузы: «ходы» — +5 ходов; «навес» — навес на длину застрявшего поезда, он встаёт под навес. */
  cont() {
    if (this.status !== 'pause') return;
    if (this.why === 'moves') this.used -= 5;
    else if (this.pending) {
      this.SL += this.pending.len;
      this.pending.dead = true;
      this.ring = this.ring.filter((v) => !v.dead);
      this.shed.push(this.pending);
      this.emit({ type: 'park', train: this.pending });
      this.pending = null;
    }
    this.why = null;
    this.status = 'play';
  }

  /** Бустер «Навес +2» — один раз за уровень. */
  boostShed(): boolean {
    if (this.shedBoosted) return false;
    this.shedBoosted = true;
    this.SL += 2;
    return true;
  }

  /**
   * Бустер «Разворот»: повернуть поезд на дворе на 90° по часовой вокруг головы, если новые клетки свободны.
   */
  canTurn(t: Train): TrainSpec | null {
    if (!this.yard.has(t.id)) return null;
    const d = ((t.d + 1) % 4) as Dir;
    const turned = { ...t, d };
    for (const [x, y] of this.cells(turned)) {
      if (!this.inYard(x, y)) return null;
      const o = this.occ[y][x];
      if (o && o !== t) return null;
    }
    return turned;
  }

  turn(t: Train): boolean {
    const turned = this.canTurn(t);
    if (!turned) return false;
    this.cells(t).forEach(([x, y]) => (this.occ[y][x] = null));
    t.d = turned.d;
    this.cells(t).forEach(([x, y]) => (this.occ[y][x] = t));
    return true;
  }

  /** Звёзды за пройденный уровень (план 2.3). */
  stars(): 1 | 2 | 3 {
    return starsFor(this.used, this.data.best, this.data.moves);
  }
}

/** 3★ — ходов не больше лучшего решения; 2★ — не больше лучшего + половина запаса; иначе 1★. Без лимита — 3★. */
export function starsFor(used: number, best: number | undefined, moves: number): 1 | 2 | 3 {
  if (!Number.isFinite(moves) || best === undefined) return 3;
  if (used <= best) return 3;
  if (used <= best + (moves - best) / 2) return 2;
  return 1;
}
