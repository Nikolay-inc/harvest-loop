// Что растёт на закрытом участке (задание 3, пункт 4): та же трава, на ней несколько отдельных деревьев, кусты, пни,
// камни и высокая трава с просветами. Расстановка — по номеру участка: каждый раз одинаковая, соседи не повторяются.
// Без Phaser — тест tests/farm.test.ts, рисунки — src/ui/wildArt.ts.

import { PLOT_COLS, PLOT_COUNT } from './map';

export const WILD = ['tree_oak', 'tree_pine', 'tree_birch', 'stump', 'grass_tall', 'log', 'mushrooms', 'rocks', 'bush'] as const;
export type Wild = (typeof WILD)[number];

export interface WildThing {
  kind: Wild;
  /** Низ предмета, клетки от угла участка. */
  x: number;
  y: number;
  /** Доля обычного размера. */
  k: number;
  flip: boolean;
}

const S: Record<string, Wild> = { o: 'tree_oak', p: 'tree_pine', b: 'tree_birch', s: 'stump', g: 'grass_tall', l: 'log', m: 'mushrooms', r: 'rocks', u: 'bush' };
/** Узоры: «что x y» через запятую. */
const LAYOUTS = [
  'o .8 1.3,p 2.3 1.15,b 1.6 2.75,s .55 2.4,u 2.5 2.4,g 1.6 1.6',
  'p .7 1.25,o 2.2 1.6,r 1.2 2.6,g .5 2.1,m 2.5 2.7,g 1.4 .7',
  'b .6 1.45,o 2.3 2.6,p 1.5 1.1,l .9 2.6,g 2.4 1.2',
  'p 1.5 1.2,b 2.45 1.9,o .7 2.55,u .5 1.1,s 1.7 2.7,p 2.6 2.95',
  'o 1 1.2,b 2.4 1.3,p 2.05 2.8,r .7 2.3,g 1.4 1.9,m 2.75 2.2',
  'o 2 1.3,b .7 2.1,l 2.1 2.5,g .7 .9,u 1.3 2.8,g 2.7 1.7',
  // Роща, ельник, березняк, каменистая поляна, грибная опушка, вырубка.
  'o .8 1.2,o 2.25 1.5,b .75 2.75,o 2.2 2.9,g 1.5 2.1',
  'p .6 1.15,p 1.55 1.7,p 2.4 1.2,p 2.1 2.8,m .6 2.6',
  'b .7 1.3,b 1.7 1.1,b 2.4 2,b 1.2 2.6,g 2.5 2.8,u .5 2.2',
  'r .8 1,r 2.3 2.4,g 1.5 1.7,b 2.4 1.2,p .6 2.6,m 1.5 2.8',
  'm .8 1.6,m 2.3 1.1,o 1.5 2.5,l .8 2.7,g 2.5 2.3,p .7 1',
  's .7 1.1,s 2.2 1.8,l 1.3 2.1,p .7 2.8,g 2.4 2.7,b 2.5 1.1',
].map((s) => s.split(',').map((o) => ((q) => ({ kind: S[q[0]], x: +q[1], y: +q[2] }))(o.split(' '))));

/**
 * Узор участка и отражён ли он. Выбор случайный, но всегда один и тот же; узоры соседей вокруг и двух участков слева
 * и сверху не повторяются — на большой карте глаз не находит рядов.
 */
const PICKS: { n: number; flip: boolean }[] = [];
for (let p = 0; p < PLOT_COUNT; p++) {
  const [x, y] = [p % PLOT_COLS, Math.floor(p / PLOT_COLS)];
  const near = [[-1, 0], [-2, 0], [-1, -1], [0, -1], [1, -1], [0, -2]].flatMap(([dx, dy]) => (x + dx >= 0 && x + dx < PLOT_COLS && y + dy >= 0 ? [PICKS[(y + dy) * PLOT_COLS + x + dx].n] : []));
  let seed = p * 48271 + 11;
  for (let k = 0; k < 3; k++) seed = (seed * 16807) % 2147483647;
  const free = LAYOUTS.flatMap((_, n) => (near.includes(n) ? [] : [n]));
  PICKS.push({ n: free[seed % free.length], flip: seed % 7 > 3 });
}
export const layoutOf = (p: number) => PICKS[p].n;

export function wildOf(p: number): WildThing[] {
  let seed = p * 7919 + 17;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const { n, flip } = PICKS[p];
  return LAYOUTS[n].map((o) => ({ kind: o.kind, x: (flip ? 3 - o.x : o.x) + (rand() - 0.5) * 0.24, y: Math.min(2.95, o.y + (rand() - 0.5) * 0.2), k: 0.9 + rand() * 0.2, flip: rand() < 0.5 }));
}
