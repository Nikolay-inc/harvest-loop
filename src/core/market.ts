// Мини-игра события «Рынок» (этап 10.3): ящики едут по ленте-кольцу мимо четырёх доков, грузовики в доках забирают
// свой цвет. Игрок выбирает, какой из передних грузовиков очереди поставить в свободный док. Полный грузовик уезжает.
// Доки заняты, а на полной ленте нет ни одного нужного ящика — затор. Чистый TypeScript без Phaser, детерминированно.
//
// Из двух грузовиков одного цвета грузится тот, что встал раньше. Поэтому итог не зависит от того, где сейчас лента,
// и решатель (`solve`) может считать ленту просто набором ящиков.

import { rng } from './bots';

export const DOCKS = 4;

export interface MarketTruck {
  /** Культура (номер в CROPS). */
  c: number;
  /** Сколько ящиков вмещает. */
  cap: number;
}
export interface MarketData {
  stage: number;
  /** Мест на ленте. */
  belt: number;
  /** Очереди грузовиков: первый в каждой доступен. */
  lanes: MarketTruck[][];
  /** Ящики в порядке подачи. */
  supply: number[];
}
export interface Docked extends MarketTruck {
  id: number;
  n: number;
  /** Порядок постановки: раньше встал — раньше грузится. */
  at: number;
}

export type MarketEvent = { type: 'supply'; slot: number; c: number } | { type: 'load'; slot: number; dock: number; truck: Docked } | { type: 'leave'; dock: number; truck: Docked } | { type: 'win' } | { type: 'jam' };

export class MarketGame {
  readonly slots: (number | null)[];
  readonly docks: (Docked | null)[];
  readonly lanes: MarketTruck[][];
  next = 0;
  state: 'play' | 'win' | 'jam' = 'play';
  /** Насколько лента провернулась (в местах): место i стоит в точке (i + turn) % belt. */
  turn = 0;
  private ids = 0;

  constructor(readonly data: MarketData, docks = DOCKS) {
    this.slots = Array<number | null>(data.belt).fill(null);
    this.docks = Array<Docked | null>(docks).fill(null);
    this.lanes = data.lanes.map((l) => l.slice());
  }

  /** Точка ленты, у которой стоит док k. */
  dockPoint(k: number): number {
    return Math.floor(((k + 0.5) * this.data.belt) / this.docks.length);
  }
  get left(): number {
    return this.data.supply.length - this.next + this.slots.filter((s) => s !== null).length;
  }
  freeDock(): number {
    return this.docks.indexOf(null);
  }

  /** Поставить передний грузовик очереди в свободный док; номер дока или −1. */
  send(lane: number): number {
    const k = this.freeDock();
    const t = this.lanes[lane]?.[0];
    if (this.state !== 'play' || k < 0 || !t) return -1;
    this.lanes[lane].shift();
    this.docks[k] = { ...t, id: ++this.ids, n: 0, at: this.ids };
    return k;
  }

  /** Ещё один док (помощь фермы): снимает и затор. */
  addDock() {
    this.docks.push(null);
    if (this.state === 'jam') this.state = 'play';
  }

  /** Кто грузит ящик цвета c: самый ранний грузовик этого цвета. */
  private taker(c: number): number {
    let best = -1;
    this.docks.forEach((t, k) => {
      if (t && t.c === c && t.n < t.cap && (best < 0 || t.at < this.docks[best]!.at)) best = k;
    });
    return best;
  }

  /** Лента сдвигается на одно место. */
  tick(): MarketEvent[] {
    if (this.state !== 'play') return [];
    const B = this.data.belt;
    const ev: MarketEvent[] = [];
    this.turn = (this.turn + 1) % B;
    const at = (p: number) => (((p - this.turn) % B) + B) % B;
    for (let k = 0; k < this.docks.length; k++) {
      const i = at(this.dockPoint(k));
      const c = this.slots[i];
      const t = this.docks[k];
      if (c === null || !t || this.taker(c) !== k) continue;
      this.slots[i] = null;
      t.n++;
      ev.push({ type: 'load', slot: i, dock: k, truck: t });
      if (t.n === t.cap) {
        this.docks[k] = null;
        ev.push({ type: 'leave', dock: k, truck: t });
      }
    }
    const i0 = at(0);
    if (this.slots[i0] === null && this.next < this.data.supply.length) {
      const c = this.data.supply[this.next++];
      this.slots[i0] = c;
      ev.push({ type: 'supply', slot: i0, c });
    }
    if (!this.left) {
      this.state = 'win';
      ev.push({ type: 'win' });
    } else if (this.stuck()) {
      this.state = 'jam';
      ev.push({ type: 'jam' });
    }
    return ev;
  }

  /** Затор: все доки заняты, новых ящиков не появится, а те, что на ленте, никому не нужны. */
  private stuck(): boolean {
    if (this.docks.includes(null)) return false;
    if (this.next < this.data.supply.length && this.slots.includes(null)) return false;
    return !this.slots.some((c) => c !== null && this.taker(c) >= 0);
  }
}

// ── Решатель ──────────────────────────────────────────────────────────────────────────────────────────────────

interface Flat {
  lanes: number[];
  docks: { c: number; left: number }[];
  belt: number[];
  next: number;
}

/** Довести до покоя: ящики подаются, пока есть место, грузовики в порядке постановки забирают своё. */
function settle(d: MarketData, s: Flat) {
  for (let moved = true; moved; ) {
    moved = false;
    let size = s.belt.reduce((a, b) => a + b, 0);
    while (size < d.belt && s.next < d.supply.length) {
      s.belt[d.supply[s.next++]]++;
      size++;
      moved = true;
    }
    for (const t of s.docks) {
      const n = Math.min(t.left, s.belt[t.c]);
      if (!n) continue;
      t.left -= n;
      s.belt[t.c] -= n;
      moved = true;
    }
    s.docks = s.docks.filter((t) => t.left);
  }
}
const start = (d: MarketData): Flat => {
  const s: Flat = { lanes: d.lanes.map(() => 0), docks: [], belt: Array<number>(6).fill(0), next: 0 };
  settle(d, s);
  return s;
};
const done = (d: MarketData, s: Flat) => s.next === d.supply.length && s.belt.every((n) => !n);
function move(d: MarketData, s: Flat, lane: number): Flat {
  const t = d.lanes[lane][s.lanes[lane]];
  const q: Flat = { lanes: s.lanes.slice(), docks: [...s.docks.map((x) => ({ ...x })), { c: t.c, left: t.cap }], belt: s.belt.slice(), next: s.next };
  q.lanes[lane]++;
  settle(d, q);
  return q;
}
const options = (d: MarketData, s: Flat, docks: number) => (s.docks.length >= docks ? [] : d.lanes.map((_, i) => i).filter((i) => s.lanes[i] < d.lanes[i].length));

/** Порядок очередей, который развозит всё; null — решения нет (или не нашлось за limit состояний). */
export function solve(d: MarketData, docks = DOCKS, limit = 40_000): number[] | null {
  const seen = new Set<string>();
  const path: number[] = [];
  const go = (s: Flat): boolean => {
    if (done(d, s)) return true;
    const key = `${s.lanes}|${s.docks.map((t) => `${t.c}${t.left}`).join()}|${s.next}`;
    if (seen.has(key) || seen.size > limit) return false;
    seen.add(key);
    // Сначала — цвета, которых на ленте больше.
    const next = options(d, s, docks).sort((a, b) => s.belt[d.lanes[b][s.lanes[b]].c] - s.belt[d.lanes[a][s.lanes[a]].c]);
    for (const i of next) {
      path.push(i);
      if (go(move(d, s, i))) return true;
      path.pop();
    }
    return false;
  };
  return go(start(d)) ? path : null;
}

/** Доля заторов у случайного игрока. */
export function randomJams(d: MarketData, runs = 40, seed = 1): number {
  const r = rng(seed);
  let bad = 0;
  for (let k = 0; k < runs; k++) {
    let s = start(d);
    while (!done(d, s)) {
      const o = options(d, s, DOCKS);
      if (!o.length) {
        bad++;
        break;
      }
      s = move(d, s, o[Math.floor(r() * o.length)]);
    }
  }
  return bad / runs;
}

// ── Этапы ─────────────────────────────────────────────────────────────────────────────────────────────────────

export const STAGES = 15;

/** Параметры этапа 1…15: цвета, грузовики, очереди, лента и желаемая доля заторов случайного игрока. */
export function stageCfg(n: number) {
  return {
    colors: n <= 2 ? 3 : n <= 5 ? 4 : n <= 10 ? 5 : 6,
    trucks: 6 + Math.round(n * 1.3),
    lanes: n <= 2 ? 3 : n <= 8 ? 4 : 5,
    belt: n <= 2 ? 12 : n <= 5 ? 10 : n <= 9 ? 9 : 10,
    jams: n === 1 ? 0 : Math.min(0.95, 0.15 + n * 0.055),
  };
}

/** Собрать этап n набора set: решаемый, самый близкий к желаемой сложности. Долго — зовёт `npm run gen-market`. */
export function genStage(set: number, n: number): MarketData | null {
  const C = stageCfg(n);
  let best: MarketData | null = null;
  let score = Infinity;
  for (let a = 0; a < 400 && (score > 0.08 || a < 12); a++) {
    const d = draft(set * 1009 + n * 97 + a * 7919, n, C);
    const off = Math.abs(randomJams(d) - C.jams);
    if (off >= score || !solve(d)) continue;
    [best, score] = [d, off];
  }
  return best;
}

function draft(seed: number, stage: number, C: ReturnType<typeof stageCfg>): MarketData {
  const r = rng(seed);
  const pick = (n: number) => Math.floor(r() * n);
  const colors = [0, 1, 2, 3, 4, 5].sort(() => r() - 0.5).slice(0, C.colors);
  const trucks: MarketTruck[] = Array.from({ length: C.trucks }, (_, i) => ({ c: i < C.colors ? colors[i] : colors[pick(C.colors)], cap: 3 + pick(4) }));
  for (let i = trucks.length - 1; i > 0; i--) {
    const j = pick(i + 1);
    [trucks[i], trucks[j]] = [trucks[j], trucks[i]];
  }
  const lanes: MarketTruck[][] = Array.from({ length: C.lanes }, () => []);
  trucks.forEach((t, i) => lanes[i % C.lanes].push(t));
  // Ящики — почти в порядке грузовиков: перемешаны в окне, которое растёт с этапом.
  const span = 6 + stage * 1.6;
  const supply = trucks
    .flatMap((t) => Array<number>(t.cap).fill(t.c))
    .map((c, i) => ({ c, k: i + r() * span }))
    .sort((a, b) => a.k - b.k)
    .map((x) => x.c);
  return { stage, belt: C.belt, lanes, supply };
}
