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
// - ходы кончились, дорога пуста, грядки остались — пауза «ходы»; поездов не осталось совсем, а грядки есть — «stuck».
//
// Механики этапов (этап 4), в данных уровня — необязательные поля:
// - сорняк (WEED на поле): первый проезжающий поезд любой культуры выдёргивает его и выбрасывает — места в прицепе он
//   не занимает, но в этой полосе на этом круге поезд больше ничего не берёт; для победы сорняки не нужны;
// - брезент (TrainSpec.tarp): правил не меняет, экран прячет поезд, пока его путь не свободен (revealed);
// - тыква (PUMPKIN на поле, 2×2 в big): PUMPKIN_PARTS долек; оранжевый поезд (цвет моркови) увозит столько, сколько
//   у него свободных мест, остаток ждёт следующего;
// - разноцветные прицепы (TrainSpec.cs): каждый прицеп собирает свой цвет;
// - шлагбаум (gate): его клетки двора закрыты, пока не выехал поезд с ключом;
// - стог (hay): первый проезжающий поезд снимает стог, грядка под ним — уже для следующей полосы;
// - повороты (turns): поезд, въехав на клетку со стрелкой, едет дальше туда, куда она показывает; состав — за ним;
// - комбайн (TrainSpec.comb): собирает все грядки своего цвета в ряду, а не одну крайнюю.
//
// Тупика «поезда кончились» не бывает, если мест каждого цвета не меньше урожая этого цвета (capacity): поезд уезжает,
// только когда он полон или его цвета больше нет. Генератор делает их равными, проверяет npm run verify.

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
/** Особые значения клетки поля (обычные — номер цвета 0…k−1). */
export const WEED = -1;
export const PUMPKIN = -2;
/** Долек в тыкве: столько мест в прицепах она занимает. */
export const PUMPKIN_PARTS = 3;
/** Культура, поездом которой возят тыкву (морковь — тоже оранжевая). */
export const PUMPKIN_CROP = 0;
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
  /** Цвета прицепов от трактора к хвосту; нет — все цвета c. */
  cs?: number[];
  /** Накрыт брезентом. */
  tarp?: boolean;
  /** Комбайн. */
  comb?: boolean;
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
  /** Тыквы: левый верхний угол квадрата 2×2 (в g все четыре клетки — PUMPKIN). */
  big?: [number, number][];
  /** Клетки под стогами (в g — цвет грядки под стогом). */
  hay?: [number, number][];
  /** Шлагбаум: закрытые клетки двора и номер поезда с ключом. */
  gate?: { cells: [number, number][]; key: number };
  /** Стрелки-повороты двора: клетка и направление. */
  turns?: [number, number, Dir][];
}

export type Mechanic = 'weed' | 'tarp' | 'pumpkin' | 'multi' | 'gate' | 'hay' | 'turns' | 'combine';

/** Какие механики есть на уровне (по порядку появления в игре). */
export function mechanicsOf(d: LevelData): Mechanic[] {
  const out: Mechanic[] = [];
  if (d.g.some((r) => r.includes(WEED))) out.push('weed');
  if (d.trains.some((t) => t.tarp)) out.push('tarp');
  if (d.big?.length) out.push('pumpkin');
  if (d.trains.some((t) => t.cs?.some((c) => c !== t.c))) out.push('multi');
  if (d.gate) out.push('gate');
  if (d.hay?.length) out.push('hay');
  if (d.turns?.length) out.push('turns');
  if (d.trains.some((t) => t.comb)) out.push('combine');
  return out;
}

/** По каждому цвету: сколько мест в прицепах и сколько урожая на поле (тыква — PUMPKIN_PARTS мест оранжевого). */
export function capacity(d: LevelData): { color: number; seats: number; crop: number }[] {
  const pc = d.cols.indexOf(PUMPKIN_CROP);
  return d.cols.map((_, color) => ({
    color,
    seats: TR * d.trains.reduce((s, t) => s + Array.from({ length: t.len - 1 }, (_, i) => t.cs?.[i] ?? t.c).filter((c) => c === color).length, 0),
    crop: d.g.flat().filter((c) => c === color).length + (color === pc ? PUMPKIN_PARTS * (d.big?.length ?? 0) : 0),
  }));
}

/** Прицеп: цвет и сколько мест занято. */
export interface Car {
  c: number;
  n: number;
}

export interface Train extends TrainSpec {
  /** Свободных мест во всех прицепах. */
  a: number;
  cars: Car[];
  /** Брезент снят: путь хоть раз был свободен (или брезента нет). */
  open: boolean;
  /** Позиция головы на кольце (с начала дороги). */
  s: number;
  /** Следующая полоса сбора. */
  ln: number;
  dead?: boolean;
}

export interface Leaving {
  t: Train;
  /** Клетки, по которым едет состав: от хвоста к голове и дальше до выезда (последние — уже за краем двора). */
  trail: [number, number][];
  /** Сколько проехала голова (единицы прототипа). */
  dist: number;
  need: number;
  /** Вытащен буксиром (летит над двором). */
  fly: boolean;
  tt: number;
  gone?: boolean;
}

/** Почему уровень встал: навес полон, ходы кончились, поездов больше нет. */
export type Why = 'shed' | 'moves' | 'stuck';

export type LevelEvent =
  | { type: 'launch'; train: Train; from: 'yard' | 'shed'; tow?: boolean }
  | { type: 'enter'; train: Train }
  /** n — сколько мест занято; у тыквы rest — сколько долек осталось на поле. */
  | { type: 'collect'; train: Train; x: number; y: number; color: number; car: number; what: 'crop' | 'pumpkin'; n: number; rest: number }
  | { type: 'weed'; train: Train; x: number; y: number }
  | { type: 'hay'; train: Train; x: number; y: number }
  | { type: 'gate' }
  | { type: 'reveal'; train: Train }
  | { type: 'leave'; train: Train }
  | { type: 'park'; train: Train }
  | { type: 'shedLeave'; train: Train }
  | { type: 'pause'; why: Why }
  | { type: 'win'; total: number };

export type Status = 'play' | 'pause' | 'win';

interface Lane {
  s: number;
  /** Сторона: 0 — левая, 1 — верх, 2 — правая, 3 — низ. */
  k: 0 | 1 | 2 | 3;
  i: number;
}

const copyData = (d: LevelData): LevelData => ({ ...d, g: d.g.map((r) => r.slice()), trains: d.trains.map((t) => ({ ...t })) });

/** Что стоит на дворе для поиска пути: занята ли клетка и стрелка на ней. */
export interface YardMap {
  yc: number;
  rows: number;
  blocked(x: number, y: number): boolean;
  turn(x: number, y: number): Dir | undefined;
}

/**
 * Путь поезда от клетки перед головой до края двора с учётом стрелок. cells — клетки пути, out — направление выезда,
 * free — свободен ли он; стрелка навстречу или круг — путь закрыт.
 */
export function yardPath(m: YardMap, x: number, y: number, d: Dir): { cells: [number, number][]; out: Dir; free: boolean } {
  const cells: [number, number][] = [];
  let free = true;
  for (let guard = m.yc * m.rows; ; guard--) {
    x += DIRS[d][0];
    y += DIRS[d][1];
    if (x < 0 || y < 0 || x >= m.yc || y >= m.rows) return { cells, out: d, free };
    if (guard <= 0) return { cells, out: d, free: false };
    cells.push([x, y]);
    if (m.blocked(x, y)) free = false;
    const t = m.turn(x, y);
    if (t !== undefined && t !== d) {
      if ((t + 2) % 4 === d) return { cells, out: d, free: false };
      d = t;
    }
  }
}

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

/** Всё, что меняет выезд и дорога после него; поезда остаются теми же объектами, запоминаются их поля. */
interface Snapshot {
  trains: { t: Train; a: number; n: number[]; open: boolean; s: number; ln: number; dead?: boolean }[];
  g: (number | null)[][];
  occ: (Train | null)[][];
  yard: [number, Train][];
  ring: Train[];
  entering: Train[];
  leaving: Leaving[];
  shed: Train[];
  used: number;
  left: number;
  launched: number;
  cl: Record<number, number>;
  parts: number[];
  hay: number[];
  gateOpen: boolean;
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
  why: Why | null = null;
  /** Потрачено ходов за попытку — только растёт. */
  used = 0;
  /** Лимит ходов; продолжение его увеличивает. */
  MV: number;
  /** Сколько раз за попытку продолжали после проигрыша. */
  continues = 0;
  SL: number;
  readonly RC: number;
  readonly total: number;
  left: number;
  /** Сколько грядок каждого цвета осталось. */
  readonly cl: Record<number, number> = {};
  /** Сколько долек осталось у каждой тыквы (порядок — как в big) и каким цветом их возят (−1 — такого цвета на уровне нет). */
  readonly parts: number[];
  readonly pumpkinColor: number;
  readonly hay = new Set<number>();
  gateOpen = true;
  private readonly gateCells = new Set<number>();
  private readonly turnAt = new Map<number, Dir>();
  private readonly map: YardMap;
  launched = 0;
  shedBoosted = false;
  private pending: Train | null = null;
  /** Запоминать положение перед выездом для «Отменить ход» (нужно только экрану, не ботам). */
  undoable = false;
  private before: Snapshot | null = null;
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
      const cars = Array.from({ length: spec.len - 1 }, (_, i): Car => ({ c: spec.cs?.[i] ?? spec.c, n: 0 }));
      const t: Train = { ...spec, a: spec.cap, s: 0, ln: 0, cars, open: !spec.tarp };
      this.yard.set(t.id, t);
      this.cells(t).forEach(([x, y]) => (this.occ[y][x] = t));
    }
    let left = 0;
    for (const row of this.g) for (const c of row) if (c !== null && c !== WEED) {
      left++;
      if (c !== PUMPKIN) this.cl[c] = (this.cl[c] ?? 0) + 1;
    }
    this.left = left;
    this.total = left;
    this.parts = (data.big ?? []).map(() => PUMPKIN_PARTS);
    this.pumpkinColor = data.cols.indexOf(PUMPKIN_CROP);
    for (const [x, y] of data.hay ?? []) this.hay.add(y * this.N + x);
    for (const [x, y] of data.gate?.cells ?? []) this.gateCells.add(y * this.yc + x);
    this.gateOpen = !data.gate;
    for (const [x, y, d] of data.turns ?? []) this.turnAt.set(y * this.yc + x, d);
    this.map = { yc: this.yc, rows: this.rows, blocked: (x, y) => this.closed(x, y), turn: (x, y) => this.turnAt.get(y * this.yc + x) };
    for (const t of this.yard.values()) if (!t.open && this.pathFree(t)) t.open = true;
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

  /** Клетка занята поездом или закрытым шлагбаумом. */
  private closed(x: number, y: number) {
    return !!this.occ[y][x] || (!this.gateOpen && this.gateCells.has(y * this.yc + x));
  }

  /** Путь по стрелке (с поворотами двора) до края двора. */
  path(t: TrainSpec) {
    return yardPath(this.map, t.x, t.y, t.d);
  }

  pathFree(t: TrainSpec): boolean {
    return this.path(t).free;
  }

  movesLeft() {
    return this.MV - this.used;
  }

  /** Сбережённые ходы — за них бонус и задание дня. Без лимита и после продолжения — ноль: купленные ходы не заслуга. */
  spareMoves() {
    return Number.isFinite(this.MV) && !this.continues ? Math.max(0, this.movesLeft()) : 0;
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

  /** Сколько долек тыкв осталось на поле. */
  get pumpkins() {
    return this.parts.reduce((s, n) => s + n, 0);
  }

  /** Сколько открытых с краёв грядок каждого цвета (тыква — дольками, под ключом PUMPKIN; стога — нет). */
  exCount(): Record<number, number> {
    const o: Record<number, number> = {};
    const seen = new Set<number>();
    for (const [x, y] of exposedCells(this.g, this.N)) {
      const c = this.g[y][x]!;
      if (this.hay.has(y * this.N + x)) continue;
      if (c === PUMPKIN) {
        const i = this.bigAt(x, y);
        if (seen.has(i)) continue;
        seen.add(i);
        o[c] = (o[c] ?? 0) + this.parts[i];
        continue;
      }
      o[c] = (o[c] ?? 0) + 1;
    }
    return o;
  }

  private bigAt(x: number, y: number) {
    return (this.data.big ?? []).findIndex(([bx, by]) => x >= bx && x < bx + 2 && y >= by && y < by + 2);
  }

  /** Сколько открытых грядок подходит поезду (ex — из exCount). */
  seen(t: Train, ex: Record<number, number>): number {
    let n = 0;
    const done = new Set<number>();
    for (const car of t.cars) {
      if (car.n >= TR || done.has(car.c)) continue;
      done.add(car.c);
      n += ex[car.c] ?? 0;
    }
    if (done.has(this.pumpkinColor)) n += ex[PUMPKIN] ?? 0;
    return n;
  }

  /** Есть ли на поле ещё что-то, что поезд может забрать. */
  canTake(t: Train): boolean {
    return t.cars.some((car) => car.n < TR && (this.cl[car.c] > 0 || (car.c === this.pumpkinColor && this.pumpkins > 0)));
  }

  /** Поезд со двора (tow — буксиром, поверх остальных). Ход тратится. */
  launchTrain(t: Train, tow = false): boolean {
    if (this.status !== 'play' || !this.yard.has(t.id) || !this.room(t) || this.used >= this.MV || (!tow && !this.pathFree(t))) return false;
    this.remember(!tow);
    this.used++;
    const { cells, out } = this.path(t);
    const trail = [...this.cells(t).reverse(), ...cells];
    this.yard.delete(t.id);
    this.cells(t).forEach(([x, y]) => (this.occ[y][x] = null));
    this.launched++;
    // За краем двора — ещё столько клеток по прямой, чтобы выехал весь состав.
    for (let i = 0; i <= t.len; i++) {
      const [x, y] = trail[trail.length - 1];
      trail.push([x + DIRS[out][0], y + DIRS[out][1]]);
    }
    this.leaving.push({ t, trail, dist: 0, need: (cells.length + t.len) * GEO.LS + 8, fly: tow, tt: 0 });
    this.emit({ type: 'launch', train: t, from: 'yard', tow });
    if (!this.gateOpen && this.data.gate!.key === t.id) {
      this.gateOpen = true;
      this.emit({ type: 'gate' });
    }
    this.reveal();
    return true;
  }

  /** Перед выездом. Буксиром (ok = false) отменить нельзя: бустер уже потрачен. */
  private remember(ok = true) {
    this.before = null;
    if (!this.undoable || !ok) return;
    const all = [...this.yard.values(), ...this.ring, ...this.entering, ...this.leaving.map((l) => l.t), ...this.shed];
    this.before = {
      trains: all.map((t) => ({ t, a: t.a, n: t.cars.map((c) => c.n), open: t.open, s: t.s, ln: t.ln, dead: t.dead })),
      g: this.g.map((r) => r.slice()),
      occ: this.occ.map((r) => r.slice()),
      yard: [...this.yard],
      ring: this.ring.slice(),
      entering: this.entering.slice(),
      leaving: this.leaving.map((l) => ({ ...l })),
      shed: this.shed.slice(),
      used: this.used,
      left: this.left,
      launched: this.launched,
      cl: { ...this.cl },
      parts: this.parts.slice(),
      hay: [...this.hay],
      gateOpen: this.gateOpen,
    };
  }

  /** Можно ли вернуть последний выезд: один шаг назад, пока уровень идёт и после выезда не тратили бустер. */
  canUndo() {
    return this.status === 'play' && !!this.before;
  }

  /** Вернуть всё, как было перед последним выездом, вместе с ходом. */
  undo(): boolean {
    const b = this.before;
    if (!b || !this.canUndo()) return false;
    this.before = null;
    for (const { t, a, n, open, s, ln, dead } of b.trains) {
      Object.assign(t, { a, open, s, ln, dead });
      t.cars.forEach((c, i) => (c.n = n[i]));
    }
    b.g.forEach((r, y) => r.forEach((c, x) => (this.g[y][x] = c)));
    b.occ.forEach((r, y) => r.forEach((t, x) => (this.occ[y][x] = t)));
    this.yard.clear();
    for (const [id, t] of b.yard) this.yard.set(id, t);
    this.ring = b.ring;
    this.entering = b.entering;
    this.leaving = b.leaving;
    this.shed = b.shed;
    this.used = b.used;
    this.left = b.left;
    this.launched = b.launched;
    Object.assign(this.cl, b.cl);
    b.parts.forEach((n, i) => (this.parts[i] = n));
    this.hay.clear();
    for (const k of b.hay) this.hay.add(k);
    this.gateOpen = b.gateOpen;
    return true;
  }

  /** Снять брезент с поездов, чей путь освободился. */
  private reveal() {
    for (const t of this.yard.values()) {
      if (t.open || !this.pathFree(t)) continue;
      t.open = true;
      this.emit({ type: 'reveal', train: t });
    }
  }

  /** Где звено j (0 — трактор) выезжающего поезда: центр в единицах прототипа и направление движения. */
  leavingAt(l: Leaving, j: number, ahead = 0): { x: number; y: number; d: Dir } {
    // ahead — сдвиг вперёд или назад в клетках (экран сглаживает по нему повороты).
    const pos = Math.max(0, Math.min(l.t.len - 1 - j + ahead + (l.fly ? 0 : l.dist / GEO.LS), l.trail.length - 1.001));
    const i = Math.floor(pos);
    const f = pos - i;
    const [ax, ay] = l.trail[i];
    const [bx, by] = l.trail[i + 1];
    const d = DIRS.findIndex(([dx, dy]) => dx === bx - ax && dy === by - ay) as Dir;
    return { x: (ax + (bx - ax) * f + 0.5) * GEO.LS, y: (ay + (by - ay) * f + 0.5) * GEO.LS, d: l.fly ? l.t.d : d };
  }

  /** Поезд из-под навеса снова на дорогу. Ход тратится. */
  launchShed(i: number): boolean {
    const t = this.shed[i];
    if (this.status !== 'play' || !t || !this.room(t) || this.used >= this.MV) return false;
    this.remember();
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

  /** Поезд проезжает полосу: стог — снять, сорняк — выбросить, тыкву или грядку — забрать, если есть место. */
  private work(v: Train, l: Lane) {
    const at = this.target(l);
    if (!at) return;
    const [x, y] = at;
    const c = this.g[y][x]!;
    if (this.hay.delete(y * this.N + x)) return this.emit({ type: 'hay', train: v, x, y });
    if (c === WEED) {
      this.g[y][x] = null;
      return this.emit({ type: 'weed', train: v, x, y });
    }
    if (c === PUMPKIN) {
      const at = this.bigAt(x, y);
      const [bx, by] = this.data.big![at];
      v.cars.forEach((q, car) => {
        const n = q.c === this.pumpkinColor ? Math.min(TR - q.n, this.parts[at]) : 0;
        if (!n) return;
        q.n += n;
        v.a -= n;
        this.parts[at] -= n;
        if (!this.parts[at]) {
          for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) this.g[by + j][bx + i] = null;
          this.left -= 4;
        }
        this.emit({ type: 'collect', train: v, x: bx, y: by, color: PUMPKIN, car, what: 'pumpkin', n, rest: this.parts[at] });
      });
      return;
    }
    this.take(v, x, y, c);
    if (!v.comb) return;
    // Комбайн: остальные грядки своего цвета в этом ряду (или столбце), от края вглубь.
    for (let i = 1; i < this.N; i++) {
      const [i2, j2] = l.k === 0 ? [x + i, y] : l.k === 1 ? [x, y + i] : l.k === 2 ? [x - i, y] : [x, y - i];
      if (this.g[j2]?.[i2] === c && !this.hay.has(j2 * this.N + i2)) this.take(v, i2, j2, c);
    }
  }

  private take(v: Train, x: number, y: number, c: number) {
    const car = v.cars.findIndex((q) => q.c === c && q.n < TR);
    if (car < 0) return;
    this.g[y][x] = null;
    this.left--;
    this.cl[c]--;
    v.cars[car].n++;
    v.a--;
    this.emit({ type: 'collect', train: v, x, y, color: c, car, what: 'crop', n: 1, rest: 0 });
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
      l.dist += LEAVE_SPD * dt;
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
        this.work(v, lanes[v.ln]);
        v.ln++;
      }
      if (v.a <= 0 || !this.canTake(v)) {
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
    if (this.shed.some((t) => !this.canTake(t))) {
      for (const t of this.shed) if (!this.canTake(t)) this.emit({ type: 'shedLeave', train: t });
      this.shed = this.shed.filter((t) => this.canTake(t));
    }
    if (this.left === 0 && this.status === 'play') {
      this.status = 'win';
      this.emit({ type: 'win', total: this.total });
    } else if (this.status === 'play' && this.idle()) {
      if (!this.yard.size && !this.shed.length) this.pause('stuck');
      else if (this.used >= this.MV) this.pause('moves');
    }
  }

  private pause(why: Why) {
    this.status = 'pause';
    this.why = why;
    this.emit({ type: 'pause', why });
  }

  /**
   * Продолжить после паузы: «ходы» — лимит больше на moves; «навес» — навес на длину застрявшего поезда, он встаёт под
   * навес. booster — навес переполнился, и потрачен «Навес +2»: не меньше двух клеток, но чтобы поезд точно встал.
   */
  cont(moves: number, booster = false) {
    if (this.status !== 'pause' || this.why === 'stuck') return;
    this.continues++;
    this.before = null;
    if (this.why === 'moves') this.MV += moves;
    else if (this.pending) {
      this.SL += booster ? Math.max(2, this.pending.len - this.shedRoomLeft()) : this.pending.len;
      if (booster) this.shedBoosted = true;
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
    this.before = null;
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
      if ((o && o !== t) || (!o && this.closed(x, y))) return null;
    }
    return turned;
  }

  turn(t: Train): boolean {
    const turned = this.canTurn(t);
    if (!turned) return false;
    this.before = null;
    this.cells(t).forEach(([x, y]) => (this.occ[y][x] = null));
    t.d = turned.d;
    this.cells(t).forEach(([x, y]) => (this.occ[y][x] = t));
    this.reveal();
    return true;
  }

  /** Звёзды за пройденный уровень (план 2.3); с продолжением — одна. */
  stars(): 1 | 2 | 3 {
    if (this.continues) return 1;
    return starsFor(this.used, this.data.best, this.data.moves);
  }
}

/** 3★ — ходов не больше лучшего решения; 2★ — ещё половина запаса (вверх, хотя бы один ход); иначе 1★. Без лимита — 3★. */
export function starsFor(used: number, best: number | undefined, moves: number): 1 | 2 | 3 {
  const to = starSteps(best, moves);
  if (!to || used <= to[0]) return 3;
  return used <= to[1] ? 2 : 1;
}
/** До скольких ходов дают 3★ и 2★; null — ходы не ограничены, всегда 3★. */
export function starSteps(best: number | undefined, moves: number): [three: number, two: number] | null {
  if (!Number.isFinite(moves) || best === undefined) return null;
  return [best, best + Math.max(1, Math.ceil((moves - best) / 2))];
}
