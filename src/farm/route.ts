// Путь грузовика: только по главной дороге, мосту и дорожкам, связанным с ними, — никогда по траве. Поиск пути по
// клеткам и сама езда (разгон, торможение перед остановкой и поворотом). Без Phaser — тест tests/route.test.ts.

import type { SaveData } from '../state/save';
import { roadNet, sizeOf } from './farm';
import { BRIDGE_X, MAP_COLS, RIVER_Y, ROAD_Y } from './map';

export interface Cell {
  x: number;
  y: number;
}
export type Dir = 'right' | 'left' | 'down' | 'up';

/** За краем карты: отсюда грузовик выезжает и сюда уезжает. */
export const ROAD_ENDS = [-4, MAP_COLS + 3] as const;

const NEAR = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const id = (c: Cell) => `${c.x}:${c.y}`;

/** Можно ли ехать по клетке; paths — разрешены ли мост и дорожки (без спрайтов «вверх» и «вниз» — только дорога). */
export function driveable(d: SaveData, paths: boolean): (c: Cell) => boolean {
  const net = paths ? roadNet(d) : new Set<string>();
  return (c) => (c.y === ROAD_Y && c.x >= ROAD_ENDS[0] && c.x <= ROAD_ENDS[1]) || (paths && ((c.x === BRIDGE_X && c.y === RIVER_Y) || net.has(id(c))));
}

/** Кратчайший путь по клеткам; прямо — охотнее, чем с поворотом. null — не доехать. */
export function route(ok: (c: Cell) => boolean, from: Cell, to: Cell): Cell[] | null {
  if (!ok(from) || !ok(to)) return null;
  const prev = new Map<string, Cell | null>([[id(from), null]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i];
    if (c.x === to.x && c.y === to.y) {
      const path: Cell[] = [];
      for (let q: Cell | null = c; q; q = prev.get(id(q)) ?? null) path.unshift(q);
      return path;
    }
    const back = prev.get(id(c));
    const ahead = back ? [c.x - back.x, c.y - back.y] : null;
    // Соседа по ходу движения смотрим первым.
    const steps = [...NEAR].sort((a, b) => Number(!!ahead && b[0] === ahead[0] && b[1] === ahead[1]) - Number(!!ahead && a[0] === ahead[0] && a[1] === ahead[1]));
    for (const [dx, dy] of steps) {
      const n = { x: c.x + dx, y: c.y + dy };
      if (prev.has(id(n)) || !ok(n)) continue;
      prev.set(id(n), c);
      queue.push(n);
    }
  }
  return null;
}

/** Где встать у постройки: ближайшая по пути клетка дороги рядом с ней; подъезда нет — дорога напротив. */
export function stopAt(d: SaveData, b: { type: string; x: number; y: number }, from: Cell, paths: boolean): Cell[] {
  const ok = driveable(d, paths);
  const n = sizeOf(b);
  let best: Cell[] | null = null;
  for (let i = 0; i < n; i++)
    for (const c of [{ x: b.x + i, y: b.y + n }, { x: b.x + i, y: b.y - 1 }, { x: b.x - 1, y: b.y + i }, { x: b.x + n, y: b.y + i }]) {
      const path = route(ok, from, c);
      if (path && (!best || path.length < best.length)) best = path;
    }
  return best ?? route(ok, from, { x: Math.min(MAP_COLS - 1, Math.max(0, b.x)), y: ROAD_Y })!;
}

const dirOf = (a: Cell, b: Cell): Dir => (b.x > a.x ? 'right' : b.x < a.x ? 'left' : b.y > a.y ? 'down' : 'up');

/** Скорость и разгон — клетки за миллисекунду. */
export const RIDE = { cruise: 0.0026, turn: 0.0011, acc: 0.0000028, crawl: 0.0002 } as const;

/** Поездка по клеткам пути. fromRest — стартует с места, toRest — в конце останавливается. */
export class Ride {
  v: number;
  private s = 0;
  private legs: { a: Cell; b: Cell; dir: Dir; from: number; len: number }[] = [];

  constructor(path: readonly Cell[], fromRest: boolean, private toRest: boolean) {
    this.v = fromRest ? 0 : RIDE.cruise;
    for (let i = 1; i < path.length; i++) {
      const dir = dirOf(path[i - 1], path[i]);
      const last = this.legs[this.legs.length - 1];
      if (last?.dir === dir) (last.b = path[i]), last.len++;
      else this.legs.push({ a: path[i - 1], b: path[i], dir, from: (last?.from ?? 0) + (last?.len ?? 0), len: 1 });
    }
  }
  private get total() {
    const l = this.legs[this.legs.length - 1];
    return l ? l.from + l.len : 0;
  }
  get done() {
    return this.s >= this.total;
  }
  get dir(): Dir | null {
    return this.leg?.dir ?? null;
  }
  private get leg() {
    return this.legs.find((l) => this.s < l.from + l.len) ?? this.legs[this.legs.length - 1];
  }
  /** Точка в клетках (дробная). */
  get at(): Cell | null {
    const l = this.leg;
    if (!l) return null;
    const k = Math.min(1, (this.s - l.from) / l.len);
    return { x: l.a.x + (l.b.x - l.a.x) * k, y: l.a.y + (l.b.y - l.a.y) * k };
  }

  step(ms: number) {
    if (this.done) return;
    let max: number = RIDE.cruise;
    // Успеть притормозить к каждому повороту впереди и к остановке.
    this.legs.forEach((l, i) => {
      const end = l.from + l.len;
      if (end <= this.s) return;
      const node = i < this.legs.length - 1 ? RIDE.turn : this.toRest ? 0 : RIDE.cruise;
      max = Math.min(max, Math.sqrt(node ** 2 + 2 * RIDE.acc * (end - this.s)));
    });
    this.v = Math.max(RIDE.crawl, Math.min(max, this.v + RIDE.acc * ms));
    this.s = Math.min(this.total, this.s + this.v * ms);
    if (this.done && this.toRest) this.v = 0;
  }
}
