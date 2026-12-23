// Рисунки предметов фермы (этап 5): у каждого типа каталога (src/data/buildings.ts) — картинка с листа или рисунок
// кодом. Рисунок кодом один раз превращается в текстуру `item:<тип>`, поэтому и на карте, и в магазине, и призраком
// при расстановке предмет — обычная картинка. Дорожки и заборы — текстуры по соседям (16 вариантов).
// Кодом остались награды «Рынка» — лист decor_event в docs/ART-TODO.md; появится файл — подхватится сам.

import Phaser from 'phaser';
import type { ItemType } from '../data/buildings';
import { def } from '../data/buildings';
import { artKey, hasArt, itemArtName, SITE_ART } from './art';
import { BED_LOOK, bedKey } from './bedArt';
import { drawAppleTree, drawBarn, drawFlowerbed, drawForestTree, drawHouse, drawSign } from './farmArt';
import { OUTLINE } from './icons';
import { drawFlower } from './kit';
import { C } from './theme';

/** Клетка карты — 44 pt узкого экрана (план, шаг 5.1). */
export const CELL = 132;

// ── Перо: рисование в долях стороны предмета, (0, 0) — середина нижнего края, вверх — минус ─────────────────────

class Pen {
  readonly lw: number;
  constructor(readonly g: Phaser.GameObjects.Graphics, readonly ox: number, readonly oy: number, readonly s: number, cells: number) {
    this.lw = cells > 1 ? 5 : 4;
  }
  X = (x: number) => this.ox + x * this.s;
  Y = (y: number) => this.oy + y * this.s;
  shadow(w = 0.9, h = 0.16, y = -0.05) {
    this.g.fillStyle(0x1d3a12, 0.22).fillEllipse(this.X(0), this.Y(y), w * this.s, h * this.s);
    return this;
  }
  /** Прямоугольник: x — середина, y — низ. */
  box(x: number, y: number, w: number, h: number, fill: number, r = 0.015) {
    const { g, s, lw } = this;
    const [l, t] = [this.X(x - w / 2), this.Y(y - h)];
    g.fillStyle(OUTLINE, 1).fillRoundedRect(l - lw / 2, t - lw / 2, w * s + lw, h * s + lw, r * s + lw / 2);
    g.fillStyle(fill, 1).fillRoundedRect(l + lw / 2, t + lw / 2, w * s - lw, h * s - lw, Math.max(1, r * s - lw / 2));
    return this;
  }
  /** Без контура — полосы, блики, проёмы. */
  flat(x: number, y: number, w: number, h: number, fill: number, a = 1) {
    this.g.fillStyle(fill, a).fillRect(this.X(x - w / 2), this.Y(y - h), w * this.s, h * this.s);
    return this;
  }
  poly(pts: [number, number][], fill: number) {
    const v = pts.map(([x, y]) => new Phaser.Math.Vector2(this.X(x), this.Y(y)));
    this.g.fillStyle(fill, 1).fillPoints(v, true);
    this.g.lineStyle(this.lw, OUTLINE, 1).strokePoints(v, true, true);
    return this;
  }
  oval(x: number, y: number, w: number, h: number, fill: number) {
    const { g, s, lw } = this;
    g.fillStyle(OUTLINE, 1).fillEllipse(this.X(x), this.Y(y), w * s + lw, h * s + lw);
    g.fillStyle(fill, 1).fillEllipse(this.X(x), this.Y(y), w * s - lw, h * s - lw);
    return this;
  }
  spot(x: number, y: number, w: number, h: number, fill: number, a = 1) {
    this.g.fillStyle(fill, a).fillEllipse(this.X(x), this.Y(y), w * this.s, h * this.s);
    return this;
  }
  line(x1: number, y1: number, x2: number, y2: number, color: number = OUTLINE, w = 1) {
    this.g.lineStyle(this.lw * w, color, 1).lineBetween(this.X(x1), this.Y(y1), this.X(x2), this.Y(y2));
    return this;
  }
  /** Палка с контуром. */
  rod(x1: number, y1: number, x2: number, y2: number, color: number, w = 0.05) {
    this.g.lineStyle(w * this.s + this.lw, OUTLINE, 1).lineBetween(this.X(x1), this.Y(y1), this.X(x2), this.Y(y2));
    this.g.lineStyle(w * this.s - this.lw * 0.6, color, 1).lineBetween(this.X(x1), this.Y(y1), this.X(x2), this.Y(y2));
    return this;
  }
  flower(x: number, y: number, r: number, color: number) {
    drawFlower(this.g, this.X(x), this.Y(y), r * this.s, color);
    return this;
  }
  /** Куст-облачко: тёмный низ, светлый верх. */
  bush(x: number, y: number, r: number, light = 0x62bf4a, dark = 0x3f9a3a) {
    this.oval(x, y, r * 2, r * 1.8, dark);
    return this.spot(x - r * 0.15, y - r * 0.2, r * 1.35, r * 1.1, light);
  }
  window(x: number, y: number, w = 0.12, h = 0.13) {
    this.box(x, y, w, h, 0xffd86a);
    this.flat(x - w * 0.18, y - h * 0.5, w * 0.24, h * 0.32, 0xfff3b0);
    return this.line(x, y - h * 0.12, x, y - h * 0.88, 0xfff1d6, 0.7).line(x - w * 0.38, y - h * 0.5, x + w * 0.38, y - h * 0.5, 0xfff1d6, 0.7);
  }
  door(x: number, y: number, w: number, h: number, fill: number) {
    this.box(x, y, w, h, fill, w * 0.35);
    this.flat(x, y, w - 0.02, h * 0.3, fill);
    this.spot(x + w * 0.27, y - h * 0.42, 0.02, 0.02, 0xffd86a);
    return this;
  }
}

interface House {
  wall: number;
  roof: number;
  dark: number;
  /** Высота стен, ширина. */
  h?: number;
  w?: number;
  /** Полосы на стенах. */
  trim?: number;
  chimney?: boolean;
}
/** Домик по параметрам: цоколь, стены, крыша-трапеция с черепицей. Дверь и вывеску дорисовывает предмет. */
function hut(p: Pen, o: House) {
  const h = o.h ?? 0.42;
  const w = o.w ?? 0.8;
  p.shadow(w + 0.14, 0.18);
  p.box(0, -0.06, w, h, o.wall);
  p.box(0, -0.05, w, 0.07, 0xc9bca6);
  if (o.trim !== undefined) for (const k of [-0.46, 0.46]) p.flat(k * w, -0.12, 0.035, h - 0.08, o.trim);
  const b = -0.06 - h + 0.05;
  if (o.chimney) p.box(w * 0.28, b - 0.24, 0.1, 0.2, 0xb9ad9c).box(w * 0.28, b - 0.42, 0.13, 0.045, 0x9a8e7d);
  p.poly([[-w / 2 - 0.07, b], [w / 2 + 0.07, b], [w / 2 - 0.1, b - 0.32], [-w / 2 + 0.1, b - 0.32]], o.roof);
  for (let i = 1; i < 4; i++) p.line(-w / 2 - 0.05 + i * 0.043, b - i * 0.08, w / 2 + 0.05 - i * 0.043, b - i * 0.08, o.dark, 0.8);
  p.flat(0, b - 0.28, w - 0.24, 0.022, 0xffffff, 0.35);
  return b;
}
/** Вывеска-круг со значком. */
const badge = (p: Pen, x: number, y: number, fill: number, r = 0.18) => p.oval(x, y, r, r, 0xfff1d6).spot(x, y, r * 0.72, r * 0.72, fill);
/** Полосатый навес от x1 до x2. */
function awning(p: Pen, x: number, y: number, w: number, h: number, a: number, b = 0xfff6e4, n = 8) {
  p.box(x, y, w, h, b);
  for (let i = 0; i < n; i += 2) p.flat(x - w / 2 + (w * (i + 0.5)) / n, y - 0.008, w / n, h - 0.016, a);
  for (let i = 0; i < n; i++) p.spot(x - w / 2 + (w * (i + 0.5)) / n, y, w / n, 0.05, i % 2 ? b : a);
}
const WOOD = 0xb9793f;
const IRON = 0x2f4a48;

/** Рисунки кодом. У дома, амбара, яблони, клумбы, куста, камня и таблички — функции этапа 1Б. */
const DRAW: Partial<Record<ItemType, (p: Pen) => void>> = {
  house: (p) => drawHouse(p.g, p.X(-0.5), p.Y(-1), p.s),
  barn: (p) => drawBarn(p.g, p.X(-0.5), p.Y(-1), p.s),
  tree: (p) => drawAppleTree(p.g, p.X(-0.5), p.Y(-1), p.s),
  flowers: (p) => drawFlowerbed(p.g, p.X(-0.5), p.Y(-1), p.s),
  bush: (p) => drawForestTree(p.g, p.X(0), p.Y(-0.06), p.s * 0.36, 0x6cbd4e, 0x408d38),
  rock: (p) => void p.shadow(0.6, 0.2).oval(0, -0.2, 0.56, 0.36, 0xa7a39b).spot(-0.06, -0.26, 0.26, 0.13, 0xd3cfc6),
  sign: (p) => drawSign(p.g, p.X(0), p.Y(-0.04), p.s * 0.8),

  coop: (p) => {
    hut(p, { wall: 0xc8423b, roof: 0x6b6f78, dark: 0x50545c, trim: 0xfff6e4, w: 0.7 });
    p.door(0, -0.1, 0.18, 0.24, 0x5a3416).window(0.24, -0.24).window(-0.24, -0.24);
    p.oval(-0.36, -0.08, 0.14, 0.12, 0xffffff).oval(-0.41, -0.15, 0.08, 0.08, 0xffffff).spot(-0.41, -0.2, 0.05, 0.03, 0xe8423f).spot(-0.46, -0.15, 0.03, 0.02, 0xff9a1f);
  },
  cottage: (p) => {
    hut(p, { wall: 0xfff6e4, roof: 0x4c8fd6, dark: 0x3a6fae, chimney: true, trim: 0xb9793f });
    p.door(0, -0.09, 0.17, 0.26, 0x3a7f56).window(-0.25, -0.2).window(0.25, -0.2);
    for (const [i, x] of [-0.4, -0.33, 0.33, 0.4].entries()) p.bush(x, -0.09, 0.06).flower(x, -0.13, 0.03, i % 2 ? 0xffffff : 0xff8fb1);
  },
  stall: (p) => {
    p.shadow(0.9, 0.18);
    for (const x of [-0.36, 0.36]) p.rod(x, -0.06, x, -0.58, WOOD, 0.04);
    p.box(0, -0.05, 0.8, 0.22, 0xc98a4a).flat(0, -0.21, 0.78, 0.03, 0xe5b070);
    for (const [i, k] of [0xff8a1f, 0x45b844, 0xe8423f, 0xf0bf25].entries()) for (const dx of [-0.045, 0.045]) p.oval(-0.27 + i * 0.18 + dx, -0.29, 0.075, 0.07, k);
    awning(p, 0, -0.52, 0.92, 0.18, 0xe8423f);
  },
  orders: (p) => {
    p.shadow(0.9, 0.16);
    for (const x of [-0.34, 0.34]) p.rod(x, -0.05, x, -0.8, WOOD, 0.07);
    p.box(0, -0.26, 0.86, 0.5, 0xc98a4a).poly([[-0.52, -0.76], [0.52, -0.76], [0.4, -0.94], [-0.4, -0.94]], 0x8f5a2e);
    for (const x of [-0.25, 0, 0.25]) p.box(x, -0.36, 0.18, 0.28, 0xfff6e4).line(x - 0.05, -0.52, x + 0.05, -0.52).line(x - 0.05, -0.45, x + 0.05, -0.45);
  },
  cowshed: (p) => {
    hut(p, { wall: 0xc98a4a, roof: 0x7fae4a, dark: 0x5c8433, trim: 0x8d5a32 });
    p.door(0, -0.08, 0.3, 0.3, 0x6d4526);
    p.box(0.33, -0.04, 0.2, 0.13, 0xf0c94a).oval(-0.31, -0.06, 0.2, 0.13, 0xfffaf0).spot(-0.34, -0.07, 0.07, 0.06, 0x3a3029).spot(-0.26, -0.05, 0.05, 0.04, 0x3a3029);
  },
  sheepfold: (p) => {
    hut(p, { wall: 0xe0bd86, roof: 0x9a7b4f, dark: 0x745a37, w: 0.66, h: 0.34 });
    p.door(0, -0.08, 0.24, 0.24, 0x6d4526);
    for (const x of [-0.42, -0.26, 0.26, 0.42]) p.rod(x, -0.02, x, -0.2, WOOD, 0.03);
    p.rod(-0.44, -0.14, -0.22, -0.14, WOOD, 0.025).rod(0.22, -0.14, 0.44, -0.14, WOOD, 0.025);
    p.oval(-0.33, -0.05, 0.18, 0.13, 0xfffaf0).oval(-0.42, -0.08, 0.07, 0.07, 0x3a3029);
  },
  pigsty: (p) => {
    hut(p, { wall: 0xf2dcc0, roof: 0xe58aa0, dark: 0xbf6479, w: 0.72, h: 0.36 });
    p.door(-0.08, -0.08, 0.22, 0.24, 0x8d5a32).spot(0.3, -0.03, 0.34, 0.09, 0x7a5638);
    p.oval(0.32, -0.08, 0.2, 0.14, 0xf5a6b8).oval(0.42, -0.09, 0.07, 0.07, 0xf08aa2);
  },
  weaving: (p) => {
    hut(p, { wall: 0xfff1dc, roof: 0x8a6fd0, dark: 0x6650a6, chimney: true, trim: 0xb79be8 });
    p.door(-0.2, -0.08, 0.18, 0.26, 0x7a4f9a).window(0.18, -0.19, 0.18, 0.14);
    p.oval(0.35, -0.05, 0.14, 0.14, 0xe8423f).oval(0.45, -0.04, 0.11, 0.11, 0x3b78e0).oval(0.4, -0.13, 0.11, 0.11, 0xf0bf25);
    badge(p, 0, -0.62, 0xe8534a, 0.16);
  },
  apiary: (p) => {
    p.shadow(0.96, 0.2);
    for (const [x, y, k] of [[-0.26, -0.3, 0xffd23f], [0.24, -0.34, 0x8fd0e8], [0, -0.05, 0xf5a623]] as const) {
      p.box(x, y, 0.3, 0.26, k).flat(x, y - 0.08, 0.27, 0.02, OUTLINE).flat(x, y - 0.03, 0.1, 0.025, OUTLINE);
      p.poly([[x - 0.2, y - 0.26], [x + 0.2, y - 0.26], [x + 0.12, y - 0.36], [x - 0.12, y - 0.36]], 0xb9793f);
    }
    for (const x of [-0.42, -0.3, 0.32, 0.43]) p.flower(x, -0.06, 0.04, x > 0 ? 0xffffff : 0xff8fb1);
  },
  mill: (p) => {
    p.shadow(0.7, 0.18).poly([[-0.26, -0.06], [0.26, -0.06], [0.18, -0.62], [-0.18, -0.62]], 0xe6d6b8);
    p.poly([[-0.22, -0.6], [0.22, -0.6], [0, -0.88]], 0xd9533f).door(0, -0.07, 0.16, 0.24, 0xb5622b).window(0, -0.4, 0.09, 0.1);
    for (const a of [0.4, 1.97, 3.54, 5.11]) {
      const [c, s] = [Math.cos(a), Math.sin(a)];
      p.poly([[c * 0.06, -0.66 + s * 0.06], [c * 0.42 - s * 0.03, -0.66 + s * 0.42 + c * 0.03], [c * 0.42 - s * 0.14, -0.66 + s * 0.42 + c * 0.14], [c * 0.12 - s * 0.12, -0.66 + s * 0.12 + c * 0.12]], 0xfff1d6);
    }
    p.oval(0, -0.66, 0.1, 0.1, WOOD);
  },
  garage: (p) => {
    hut(p, { wall: 0xe9dcc4, roof: 0x6d8fae, dark: 0x54718c, w: 0.86, h: 0.44 });
    p.box(-0.08, -0.06, 0.52, 0.34, 0x9fb3c4);
    for (let i = 0; i < 4; i++) p.flat(-0.08, -0.09 - i * 0.08, 0.48, 0.035, i % 2 ? 0xffffff : 0xff9a3f);
    p.window(0.3, -0.2, 0.12, 0.13);
    badge(p, 0, -0.6, 0xff8a1f, 0.2);
    p.oval(0.42, -0.07, 0.16, 0.16, 0x3b3f46).spot(0.42, -0.07, 0.07, 0.07, 0xffc928);
  },
  smithy: (p) => {
    hut(p, { wall: 0x9d968c, roof: 0x5b5f6b, dark: 0x444855, chimney: true });
    p.box(-0.14, -0.06, 0.3, 0.28, 0x3a2418, 0.1).spot(-0.14, -0.13, 0.22, 0.13, 0xff7a1f).spot(-0.14, -0.12, 0.12, 0.08, 0xffe07a);
    p.window(0.24, -0.2, 0.12, 0.13);
    p.box(0.32, -0.02, 0.09, 0.09, 0x8d5a32).poly([[0.2, -0.17], [0.46, -0.17], [0.4, -0.1], [0.25, -0.1]], 0x59606b);
    badge(p, 0, -0.6, 0x59606b, 0.2);
  },
  bakery: (p) => {
    hut(p, { wall: 0xffe9c6, roof: 0xf08a3c, dark: 0xc4651f, chimney: true });
    awning(p, 0.2, -0.3, 0.36, 0.09, 0xe8423f, 0xfff6e4, 6);
    p.box(0.2, -0.1, 0.3, 0.15, 0x8fd0e8).oval(0.12, -0.13, 0.09, 0.06, 0xd98a3a).oval(0.22, -0.13, 0.09, 0.06, 0xe5a14e).oval(0.3, -0.13, 0.07, 0.06, 0xd98a3a);
    p.door(-0.2, -0.09, 0.17, 0.26, 0x9a5a2a);
    p.oval(0, -0.6, 0.22, 0.18, 0xd98a3a).spot(-0.045, -0.6, 0.06, 0.07, 0xf08a3c).spot(0.045, -0.6, 0.06, 0.07, 0xf08a3c);
  },
  dairy: (p) => {
    p.box(0.36, -0.08, 0.2, 0.62, 0xdfe6ea, 0.03).poly([[0.25, -0.69], [0.47, -0.69], [0.36, -0.82]], 0x8fa3ad);
    for (let i = 1; i < 5; i++) p.line(0.27, -0.08 - i * 0.12, 0.45, -0.08 - i * 0.12, 0xb4c2c9, 0.7);
    hut(p, { wall: 0xf6fbf4, roof: 0x58b89a, dark: 0x3d9379, w: 0.72, h: 0.36, trim: 0x9fdcc4 });
    p.door(-0.05, -0.08, 0.2, 0.24, 0x3d9379).window(-0.26, -0.18, 0.1, 0.11).window(0.2, -0.18, 0.1, 0.11);
    badge(p, 0, -0.52, 0x8fd0e8, 0.15);
    for (const x of [-0.42, -0.34]) p.box(x, -0.03, 0.07, 0.12, 0xc9d3d9, 0.02).box(x, -0.14, 0.04, 0.03, 0xaab6bd);
  },
  market: (p) => {
    p.shadow(0.96, 0.18);
    for (const x of [-0.4, 0, 0.4]) p.rod(x, -0.08, x, -0.55, WOOD, 0.035);
    p.box(0, -0.06, 0.86, 0.17, 0xc98a4a).flat(0, -0.18, 0.84, 0.025, 0xe5b070);
    const c = [0xff8a1f, 0x45b844, 0xe8423f, 0x8a4fd0, 0xf0bf25];
    c.forEach((k, i) => {
      const x = -0.34 + i * 0.17;
      p.box(x, -0.21, 0.14, 0.06, 0x9a5a2a);
      for (const dx of [-0.04, 0, 0.04]) p.oval(x + dx, -0.28, 0.055, 0.055, k);
    });
    awning(p, -0.23, -0.5, 0.48, 0.16, 0xe8423f);
    awning(p, 0.23, -0.5, 0.48, 0.16, 0x3b78e0);
    p.rod(0, -0.66, 0, -0.82, WOOD, 0.025).poly([[0.01, -0.82], [0.2, -0.77], [0.01, -0.71]], 0xffc928);
  },
  workshop: (p) => {
    hut(p, { wall: 0xe5c79a, roof: 0x5a9f4a, dark: 0x3f7a35, trim: 0x8d5a32 });
    p.box(-0.12, -0.06, 0.36, 0.28, 0x8d5a32).flat(-0.12, -0.08, 0.02, 0.24, OUTLINE).window(0.25, -0.2);
    for (let i = 0; i < 8; i++) p.oval(Math.cos((i * Math.PI) / 4) * 0.11, -0.62 + Math.sin((i * Math.PI) / 4) * 0.11, 0.07, 0.07, 0xb7c0c8);
    p.oval(0, -0.62, 0.22, 0.22, 0xb7c0c8).oval(0, -0.62, 0.08, 0.08, 0x5a9f4a);
    p.rod(0.4, -0.04, 0.44, -0.34, 0x8d5a32, 0.025).box(0.44, -0.32, 0.13, 0.06, 0x7b848c);
  },
  cheese: (p) => {
    hut(p, { wall: 0xfff1cf, roof: 0xf2b632, dark: 0xc98d17, w: 0.86, h: 0.36, chimney: true, trim: 0xd99b55 });
    p.door(0, -0.08, 0.22, 0.25, 0xa8642c);
    for (const x of [-0.31, -0.2, 0.2, 0.31]) p.window(x, -0.18, 0.08, 0.11);
    p.oval(0, -0.56, 0.24, 0.24, 0xffd23f).spot(-0.05, -0.6, 0.05, 0.05, 0xd99a1a).spot(0.05, -0.55, 0.06, 0.06, 0xd99a1a).spot(-0.02, -0.51, 0.04, 0.04, 0xd99a1a);
    p.oval(0.4, -0.05, 0.16, 0.1, 0xffd23f).oval(0.38, -0.11, 0.13, 0.08, 0xffc21f);
  },
  townhall: (p) => {
    p.shadow(0.98, 0.18);
    p.box(0, -0.5, 0.22, 0.36, 0xf6ead0).poly([[-0.15, -0.85], [0.15, -0.85], [0, -1.04]], 0x3f7f9f).oval(0, -0.72, 0.15, 0.15, 0xffffff);
    p.line(0, -0.72, 0, -0.77, OUTLINE, 0.8).line(0, -0.72, 0.035, -0.7, OUTLINE, 0.8);
    p.rod(0, -1.02, 0, -1.18, 0x8d5a32, 0.015).poly([[0.005, -1.18], [0.13, -1.145], [0.005, -1.11]], 0xe8423f);
    p.box(0, -0.06, 0.88, 0.4, 0xf6ead0);
    p.poly([[-0.48, -0.45], [0.48, -0.45], [0.36, -0.56], [-0.36, -0.56]], 0x3f7f9f).poly([[-0.24, -0.45], [0.24, -0.45], [0, -0.62]], 0xfff6e4);
    p.door(0, -0.09, 0.15, 0.25, 0x8a3f2a);
    for (const x of [-0.2, -0.11, 0.11, 0.2]) p.box(x, -0.08, 0.045, 0.35, 0xffffff, 0.01);
    for (const x of [-0.34, 0.34]) p.window(x, -0.18, 0.1, 0.15);
    p.box(0, -0.02, 0.54, 0.05, 0xdcd3c0).box(0, -0.06, 0.48, 0.04, 0xece4d2);
  },

  birdbath: (p) => {
    p.shadow(0.6, 0.16).box(0, -0.04, 0.4, 0.08, 0xb9ad9c).box(0, -0.1, 0.14, 0.36, 0xdcd3c0).oval(0, -0.52, 0.78, 0.26, 0xdcd3c0).spot(0, -0.55, 0.6, 0.15, 0x6cc4f0).spot(-0.1, -0.57, 0.18, 0.04, 0xffffff);
    p.oval(0.22, -0.68, 0.2, 0.16, 0x4a9fe0).oval(0.3, -0.76, 0.13, 0.13, 0x4a9fe0).poly([[0.35, -0.78], [0.44, -0.75], [0.35, -0.72]], 0xf59a1f).spot(0.31, -0.77, 0.03, 0.03, OUTLINE);
  },
  flowerbike: (p) => {
    p.shadow(0.94, 0.14);
    for (const x of [-0.28, 0.28]) p.oval(x, -0.22, 0.38, 0.38, 0x4a4450).spot(x, -0.22, 0.26, 0.26, 0xe6f0d8).spot(x, -0.22, 0.06, 0.06, OUTLINE);
    p.rod(-0.28, -0.22, -0.08, -0.5, 0xe8534a, 0.04).rod(-0.08, -0.5, 0.2, -0.5, 0xe8534a, 0.04).rod(-0.28, -0.22, 0, -0.22, 0xe8534a, 0.04).rod(0, -0.22, 0.2, -0.5, 0xe8534a, 0.04).rod(0.28, -0.22, 0.18, -0.64, 0xe8534a, 0.04);
    p.box(-0.09, -0.52, 0.18, 0.06, 0x8d5a32).box(0.32, -0.46, 0.28, 0.18, 0xd9a35a);
    p.flower(0.23, -0.68, 0.08, 0xff7fae).flower(0.36, -0.74, 0.08, 0xffd23f).flower(0.44, -0.66, 0.07, 0xc9a8f5);
  },
  sundial: (p) => p.shadow(0.8, 0.18).box(0, -0.04, 0.6, 0.1, 0xb9ad9c).box(0, -0.13, 0.32, 0.26, 0xdcd3c0).oval(0, -0.46, 0.78, 0.36, 0xf3ead8).spot(0, -0.48, 0.6, 0.25, 0xe5d3a8).poly([[-0.05, -0.44], [0.2, -0.44], [-0.05, -0.76]], 0xffc928).spot(-0.26, -0.48, 0.05, 0.04, OUTLINE).spot(0.27, -0.5, 0.05, 0.04, OUTLINE).spot(0.05, -0.57, 0.05, 0.03, OUTLINE).spot(0.03, -0.38, 0.05, 0.03, OUTLINE),
  hammock: (p) => {
    p.shadow(1, 0.2).rod(-0.42, -0.04, -0.42, -0.72, WOOD, 0.07).rod(0.42, -0.04, 0.42, -0.72, WOOD, 0.07);
    p.poly([[-0.42, -0.62], [-0.22, -0.42], [0, -0.35], [0.22, -0.42], [0.42, -0.62], [0.26, -0.22], [0, -0.14], [-0.26, -0.22]], 0x4fc0a4);
    for (const x of [-0.17, 0, 0.17]) p.flat(x, -0.19, 0.055, 0.17, 0xfff3c4);
    p.oval(-0.24, -0.43, 0.2, 0.13, 0xff9cc2);
  },
  telescope: (p) => {
    p.shadow(0.7, 0.16).rod(0, -0.44, -0.26, -0.04, WOOD, 0.05).rod(0, -0.44, 0.26, -0.04, WOOD, 0.05).rod(0, -0.44, 0.02, -0.02, WOOD, 0.05);
    p.rod(-0.26, -0.38, 0.12, -0.62, 0x3b6aa8, 0.13).rod(0.12, -0.62, 0.32, -0.75, 0xffc928, 0.18).oval(0.35, -0.77, 0.12, 0.18, 0xbfe8f5).oval(-0.29, -0.36, 0.1, 0.1, 0xffc928).oval(0, -0.47, 0.12, 0.12, 0xffc928);
  },
  gramophone: (p) => {
    p.shadow(0.74, 0.16).box(0, -0.04, 0.6, 0.3, 0x9a5a30).flat(0, -0.12, 0.44, 0.12, 0xb9793f).oval(-0.04, -0.37, 0.5, 0.13, 0x3a3440).spot(-0.04, -0.375, 0.13, 0.04, 0xe8423f);
    p.rod(0.22, -0.36, 0.16, -0.54, 0xffc928, 0.045).poly([[0.1, -0.52], [0.21, -0.5], [0.42, -0.86], [-0.24, -0.9]], 0xffc928).oval(0.08, -0.87, 0.68, 0.2, 0xffd95a).spot(0.08, -0.87, 0.46, 0.11, 0xb5852a);
  },
  dovecote: (p) => {
    p.shadow(0.6, 0.16).rod(0, -0.04, 0, -0.42, WOOD, 0.09).box(0, -0.4, 0.56, 0.34, 0xffffff).poly([[-0.38, -0.72], [0.38, -0.72], [0, -1.02]], 0x3b8fd6);
    for (const x of [-0.15, 0.15]) p.oval(x, -0.58, 0.14, 0.17, 0x5a3a22);
    p.box(0, -0.4, 0.62, 0.05, 0xd9a35a).oval(0.29, -0.5, 0.18, 0.13, 0xf3f6fa).oval(0.36, -0.57, 0.11, 0.11, 0xf3f6fa).spot(0.37, -0.58, 0.025, 0.025, OUTLINE);
  },
  treehouse: (p) => {
    p.shadow(0.84, 0.2).box(0, -0.04, 0.2, 0.5, 0x9a6433).bush(-0.26, -0.66, 0.24).bush(0.28, -0.7, 0.22).bush(0, -0.88, 0.22);
    p.box(0, -0.46, 0.66, 0.06, 0xd9a35a).box(0, -0.52, 0.42, 0.26, 0xe5b070).poly([[-0.3, -0.76], [0.3, -0.76], [0, -0.98]], 0xe8534a).box(0, -0.53, 0.12, 0.17, 0x6d4526);
    p.rod(0.2, -0.03, 0.2, -0.46, WOOD, 0.03).rod(0.32, -0.03, 0.32, -0.46, WOOD, 0.03);
    for (const y of [-0.12, -0.23, -0.34]) p.rod(0.2, y, 0.32, y, 0xe5b070, 0.03);
  },
  goldhen: (p) => {
    p.shadow(0.74, 0.18).box(0, -0.04, 0.62, 0.14, 0xdcd3c0).box(0, -0.17, 0.5, 0.09, 0xf3ead8).poly([[-0.3, -0.42], [-0.46, -0.74], [-0.16, -0.6]], 0xe0a010);
    p.oval(0, -0.44, 0.58, 0.42, 0xffc928).oval(0.2, -0.68, 0.26, 0.26, 0xffd95a).spot(-0.06, -0.42, 0.28, 0.18, 0xe0a010).poly([[0.31, -0.71], [0.44, -0.66], [0.31, -0.62]], 0xf08a1a);
    p.oval(0.14, -0.83, 0.08, 0.1, 0xe8423f).oval(0.22, -0.85, 0.08, 0.1, 0xe8423f).spot(0.23, -0.7, 0.035, 0.04, OUTLINE).spot(-0.08, -0.55, 0.16, 0.05, 0xfff3b0);
  },
  orchard: (p) => {
    p.shadow(1, 0.34, -0.2);
    for (const [x, y, k] of [[-0.24, -0.36, 0.2], [0.24, -0.36, 0.2], [0, -0.14, 0.23]] as const) {
      p.rod(x, y, x, y - 0.16, WOOD, 0.05).bush(x, y - 0.3, k);
      for (const [a, b] of [[-0.09, -0.26], [0.08, -0.33], [0.02, -0.2]]) p.oval(x + a, y + b, 0.07, 0.07, 0xe0392e);
    }
    p.box(0.36, -0.03, 0.2, 0.12, 0xc98a4a);
    for (const x of [0.31, 0.37, 0.42]) p.oval(x, -0.16, 0.07, 0.07, 0xe0392e);
  },
  teahouse: (p) => {
    hut(p, { wall: 0xf3ead2, roof: 0x5a9f4a, dark: 0x3f7a34, w: 0.78, h: 0.38, trim: 0x8d5a32 });
    p.poly([[-0.56, -0.38], [-0.47, -0.43], [-0.36, -0.7]], 0x5a9f4a).poly([[0.56, -0.38], [0.47, -0.43], [0.36, -0.7]], 0x5a9f4a);
    p.door(0, -0.08, 0.2, 0.26, 0xb5452f).window(-0.25, -0.18, 0.14, 0.14).window(0.25, -0.18, 0.14, 0.14);
    p.box(0, -0.5, 0.22, 0.13, 0xffffff, 0.05).oval(0.14, -0.57, 0.08, 0.08, 0xffffff).spot(0, -0.62, 0.16, 0.03, 0x9fce4a);
  },
  alpacas: (p) => {
    hut(p, { wall: 0xf0d2a0, roof: 0xd98a3a, dark: 0xa8642a, w: 0.72, h: 0.36, trim: 0x8d5a32 });
    p.door(0, -0.08, 0.28, 0.26, 0x6d4526);
    for (const x of [-0.47, -0.31, 0.31, 0.47]) p.rod(x, -0.02, x, -0.22, WOOD, 0.03);
    p.rod(-0.49, -0.15, -0.29, -0.15, WOOD, 0.025).rod(0.29, -0.15, 0.49, -0.15, WOOD, 0.025);
    badge(p, 0, -0.55, 0xe2b184, 0.2);
  },
  candleshop: (p) => {
    hut(p, { wall: 0xf1e6fb, roof: 0x7a62c4, dark: 0x57449a, chimney: true, trim: 0xc9a8f5 });
    p.door(-0.2, -0.08, 0.17, 0.26, 0x6d4a9a).box(0.18, -0.12, 0.32, 0.2, 0xfff3c4);
    for (const [x, k] of [[0.09, 0xff9cc2], [0.18, 0xc9a8f5], [0.27, 0xffd23f]] as const) p.box(x, -0.13, 0.05, 0.1, k).oval(x, -0.26, 0.035, 0.05, 0xff9a2e);
    p.box(0, -0.48, 0.1, 0.16, 0xfff3dc, 0.02).oval(0, -0.69, 0.08, 0.12, 0xffc21f);
  },
  chocolatery: (p) => {
    hut(p, { wall: 0xf7dfc2, roof: 0x7c4322, dark: 0x5a2e15, w: 0.8, h: 0.4, chimney: true, trim: 0xb5723f });
    awning(p, 0.14, -0.32, 0.42, 0.09, 0xe0392e, 0xfff6e4, 6);
    p.box(0.14, -0.1, 0.36, 0.16, 0x9ad4f0).door(-0.24, -0.08, 0.16, 0.26, 0x7c4322);
    for (const x of [-0.07, 0.07]) for (const y of [-0.52, -0.62]) p.box(x, y, 0.13, 0.09, 0x9a5a30, 0.02);
  },
  museum: (p) => {
    p.shadow(1, 0.18).box(0, -0.04, 0.96, 0.08, 0xdcd3c0).box(0, -0.1, 0.84, 0.42, 0xf3ead8);
    for (const x of [-0.34, -0.17, 0.17, 0.34]) p.box(x, -0.12, 0.075, 0.38, 0xffffff);
    p.door(0, -0.12, 0.17, 0.28, 0x3b6aa8).box(0, -0.5, 0.94, 0.07, 0xdcd3c0).poly([[-0.5, -0.57], [0.5, -0.57], [0, -0.84]], 0xf3ead8).oval(0, -0.67, 0.13, 0.13, 0xffc928);
  },
  ostriches: (p) => {
    p.shadow(1, 0.34, -0.2).spot(0, -0.2, 0.96, 0.36, 0xe5c98a);
    for (const x of [-0.46, -0.28, 0.28, 0.46]) p.rod(x, -0.04, x, -0.26, WOOD, 0.035);
    p.rod(-0.48, -0.18, -0.26, -0.18, WOOD, 0.03).rod(0.26, -0.18, 0.48, -0.18, WOOD, 0.03);
    for (const x of [-0.24, 0.24]) p.rod(x, -0.24, x, -0.56, WOOD, 0.045);
    p.box(0, -0.24, 0.42, 0.24, 0x8d5a32).poly([[-0.42, -0.52], [0.42, -0.52], [0.26, -0.8], [-0.26, -0.8]], 0xe0b24a);
    for (let i = 0; i < 6; i++) p.line(-0.32 + i * 0.13, -0.53, -0.2 + i * 0.08, -0.79, 0xb5852a, 0.7);
    p.oval(-0.08, -0.26, 0.13, 0.16, 0xfff3dc).oval(0.06, -0.24, 0.13, 0.16, 0xfff3dc);
  },
  toyshop: (p) => {
    hut(p, { wall: 0xffe9a8, roof: 0x3b8fd6, dark: 0x2a6aa3, w: 0.8, h: 0.4, trim: 0xe8423f });
    p.door(-0.24, -0.08, 0.17, 0.26, 0xe8423f).box(0.14, -0.12, 0.38, 0.22, 0xbfe8f5);
    p.oval(0.06, -0.18, 0.1, 0.1, 0xc98a4a).oval(0.06, -0.26, 0.08, 0.08, 0xc98a4a).box(0.2, -0.13, 0.1, 0.09, 0x45b844).oval(0.26, -0.25, 0.08, 0.08, 0xff7fae);
    p.oval(0, -0.6, 0.22, 0.2, 0xc98a4a).oval(-0.09, -0.69, 0.08, 0.08, 0xc98a4a).oval(0.09, -0.69, 0.08, 0.08, 0xc98a4a).spot(-0.04, -0.61, 0.025, 0.03, OUTLINE).spot(0.04, -0.61, 0.025, 0.03, OUTLINE).spot(0, -0.57, 0.05, 0.03, 0x5a3416);
  },
  theatre: (p) => {
    p.shadow(1, 0.18).box(0, -0.05, 0.92, 0.5, 0xf6dcc0).box(0, -0.03, 0.98, 0.07, 0xdcd3c0);
    p.box(0, -0.08, 0.44, 0.38, 0x5a1f2a).poly([[-0.22, -0.46], [0, -0.46], [-0.17, -0.1], [-0.22, -0.1]], 0xd8433c).poly([[0.22, -0.46], [0, -0.46], [0.17, -0.1], [0.22, -0.1]], 0xd8433c);
    for (const x of [-0.36, 0.36]) p.box(x, -0.08, 0.08, 0.44, 0xffffff);
    p.oval(0, -0.6, 0.96, 0.22, 0xd8433c).box(0, -0.52, 0.98, 0.09, 0xffc928);
    p.oval(-0.08, -0.72, 0.17, 0.2, 0xfff6e4).oval(0.09, -0.7, 0.17, 0.2, 0xffd23f).spot(-0.12, -0.74, 0.03, 0.04, OUTLINE).spot(-0.05, -0.74, 0.03, 0.04, OUTLINE).spot(0.06, -0.72, 0.03, 0.04, OUTLINE).spot(0.13, -0.72, 0.03, 0.04, OUTLINE);
  },
  balloons: (p) => {
    p.shadow(0.96, 0.22, -0.08).box(0, -0.03, 0.92, 0.07, 0xd9a35a);
    for (const [x, y, k, c, d] of [[-0.26, -0.24, 0.36, 0x3b8fd6, 0xffffff], [0.2, -0.36, 0.5, 0xe8423f, 0xffc928]] as const) {
      p.line(x - k * 0.36, y - k * 0.5, x - k * 0.14, y + k * 0.12, OUTLINE, 0.6).line(x + k * 0.36, y - k * 0.5, x + k * 0.14, y + k * 0.12, OUTLINE, 0.6);
      p.box(x, y + k * 0.36, k * 0.34, k * 0.24, 0xb9793f).oval(x, y - k * 0.62, k * 0.96, k * 1.04, c).spot(x, y - k * 0.62, k * 0.36, k * 0.98, d).spot(x - k * 0.24, y - k * 0.84, k * 0.12, k * 0.2, 0xffffff, 0.5);
    }
  },
  snackbar: (p) => {
    p.shadow(0.96, 0.18);
    for (const x of [-0.4, 0.4]) p.rod(x, -0.06, x, -0.62, WOOD, 0.04);
    p.box(0, -0.05, 0.86, 0.26, 0xc98a4a).flat(0, -0.24, 0.84, 0.03, 0xe5b070);
    p.box(0.18, -0.3, 0.32, 0.28, 0xdff2f7, 0.03).box(0.18, -0.55, 0.36, 0.06, 0xe8423f);
    for (const [x, y] of [[0.08, -0.34], [0.18, -0.33], [0.28, -0.34], [0.13, -0.41], [0.23, -0.41]]) p.spot(x, y, 0.1, 0.08, 0xffe9a0);
    p.box(-0.2, -0.29, 0.2, 0.2, 0xf07f1a).spot(-0.2, -0.38, 0.11, 0.08, 0xffe08a);
    awning(p, 0, -0.62, 0.98, 0.18, 0xffc928);
  },
  duckpond: (p) => {
    p.shadow(1, 0.36, -0.22).oval(0, -0.24, 0.98, 0.46, 0xb7a98d).oval(0, -0.25, 0.86, 0.36, 0x4fb4e0).spot(-0.16, -0.31, 0.38, 0.08, 0x9adcf5);
    p.box(0.2, -0.34, 0.32, 0.22, 0xc98a4a).poly([[0, -0.54], [0.4, -0.54], [0.3, -0.72], [0.1, -0.72]], 0xd9533f).box(0.2, -0.34, 0.12, 0.14, 0x5a3416, 0.05);
    for (const x of [-0.4, -0.34, -0.28]) p.rod(x, -0.3, x - 0.01, -0.56 - (x + 0.4), 0x5a9f4a, 0.02).oval(x - 0.01, -0.58 - (x + 0.4), 0.045, 0.12, 0x8d5a32);
    p.oval(-0.12, -0.2, 0.2, 0.12, 0xffffff).oval(-0.03, -0.29, 0.1, 0.1, 0xffffff).spot(0.03, -0.285, 0.06, 0.03, 0xf59a1f).spot(-0.02, -0.3, 0.02, 0.02, 0x2a1a10);
  },
  oilmill: (p) => {
    hut(p, { wall: 0xd5cbbd, roof: 0xf08a3c, dark: 0xc4651f, w: 0.76, h: 0.38, trim: 0xb9ad9c });
    p.door(-0.16, -0.08, 0.18, 0.25, 0x8d5a32).box(0.18, -0.06, 0.26, 0.26, 0x9a5a2a).rod(0.18, -0.3, 0.18, -0.42, 0x8d5a32, 0.035).rod(0.08, -0.42, 0.28, -0.42, 0x8d5a32, 0.035);
    for (const x of [-0.42, -0.34]) p.box(x, -0.03, 0.065, 0.14, 0xffc21f, 0.03).box(x, -0.17, 0.03, 0.04, WOOD);
    badge(p, 0, -0.55, 0xffc21f, 0.18).spot(0, -0.55, 0.06, 0.06, 0x7a4b2a);
  },
  goatshed: (p) => {
    hut(p, { wall: 0xe5c79a, roof: 0x3fa7a0, dark: 0x2b7e78, w: 0.7, h: 0.36, trim: 0x8d5a32 });
    p.door(0, -0.08, 0.26, 0.25, 0x6d4526);
    for (const x of [-0.46, -0.3, 0.3, 0.46]) p.rod(x, -0.02, x, -0.22, WOOD, 0.03);
    p.rod(-0.48, -0.15, -0.28, -0.15, WOOD, 0.025).rod(0.28, -0.15, 0.48, -0.15, WOOD, 0.025);
    p.oval(0, -0.55, 0.17, 0.15, 0xf3dfbc).line(-0.06, -0.62, -0.1, -0.7, 0xc9b390, 1.5).line(0.06, -0.62, 0.1, -0.7, 0xc9b390, 1.5).spot(-0.035, -0.56, 0.02, 0.025, 0x2a1a10).spot(0.035, -0.56, 0.02, 0.025, 0x2a1a10);
  },
  jamhouse: (p) => {
    hut(p, { wall: 0xffe3dc, roof: 0xe0455a, dark: 0xb02f45, chimney: true, trim: 0xf5a6b0 });
    p.door(-0.2, -0.08, 0.17, 0.26, 0x9a5a2a).window(0.18, -0.2, 0.2, 0.14);
    for (const [x, k] of [[0.3, 0xe0343a], [0.4, 0x8a4fd0]] as const) p.box(x, -0.03, 0.085, 0.1, k, 0.02).box(x, -0.13, 0.095, 0.03, 0xfff3dc);
    p.oval(0, -0.58, 0.2, 0.2, 0xf0443e).poly([[-0.08, -0.67], [0.08, -0.67], [0, -0.6]], 0x4caf3c);
  },
  rabbitry: (p) => {
    p.shadow(0.96, 0.18);
    for (const x of [-0.38, 0.38]) p.rod(x, -0.04, x, -0.2, WOOD, 0.05);
    p.box(0, -0.16, 0.88, 0.36, 0xd99b55).box(-0.24, -0.2, 0.32, 0.26, 0x6d4526).box(0.2, -0.2, 0.36, 0.26, 0xfff1d6);
    for (let i = 0; i < 4; i++) p.line(0.06 + i * 0.09, -0.21, 0.06 + i * 0.09, -0.45, 0xb9ad9c, 0.6);
    p.oval(-0.24, -0.27, 0.16, 0.14, 0xd9b48a).oval(-0.28, -0.39, 0.045, 0.13, 0xd9b48a).oval(-0.2, -0.39, 0.045, 0.13, 0xd9b48a).spot(-0.27, -0.28, 0.02, 0.025, 0x2a1a10).spot(-0.21, -0.28, 0.02, 0.025, 0x2a1a10);
    p.poly([[-0.52, -0.5], [0.52, -0.5], [0.4, -0.72], [-0.4, -0.72]], 0x7fae4a).line(-0.46, -0.61, 0.46, -0.61, 0x5c8433, 0.8);
  },
  juicebar: (p) => {
    p.shadow(0.96, 0.18);
    for (const x of [-0.38, 0.38]) p.rod(x, -0.06, x, -0.62, WOOD, 0.04);
    p.box(0, -0.05, 0.84, 0.28, 0xffb04a).flat(0, -0.26, 0.82, 0.03, 0xffd08a);
    for (const [x, k] of [[-0.26, 0xff8a1f], [-0.06, 0x8a4fd0], [0.14, 0xe8423f]] as const) p.box(x, -0.32, 0.12, 0.19, 0xdff2f7, 0.02).flat(x, -0.33, 0.09, 0.12, k).rod(x + 0.02, -0.46, x + 0.06, -0.58, 0xfff6e4, 0.012);
    p.oval(0.3, -0.38, 0.13, 0.12, 0xff8a1f);
    awning(p, 0, -0.62, 0.96, 0.18, 0x45b844);
  },
  icecream: (p) => {
    hut(p, { wall: 0xfff1f5, roof: 0x7fd0e8, dark: 0x57aac4, w: 0.76, h: 0.36, trim: 0xffb8d2 });
    awning(p, 0.12, -0.3, 0.44, 0.09, 0xff9cc2, 0xffffff, 6);
    p.box(0.12, -0.1, 0.38, 0.14, 0x8fd0e8).door(-0.24, -0.08, 0.15, 0.24, 0xff7fae);
    p.poly([[-0.09, -0.62], [0.09, -0.62], [0, -0.42]], 0xe5a14e).oval(-0.05, -0.67, 0.15, 0.14, 0xff9cc2).oval(0.05, -0.67, 0.15, 0.14, 0xfff6e4).oval(0, -0.76, 0.14, 0.13, 0xffb8d2);
  },
  fishpond: (p) => {
    p.shadow(1, 0.4, -0.24).oval(0, -0.27, 0.98, 0.52, 0x9d968c).oval(0, -0.28, 0.86, 0.42, 0x3f94d0).spot(-0.14, -0.36, 0.4, 0.08, 0x8fd0f0);
    p.box(0.16, -0.12, 0.28, 0.28, 0xc98a4a);
    for (let i = 1; i < 4; i++) p.line(0.03, -0.12 - i * 0.07, 0.29, -0.12 - i * 0.07, 0x8d5a32, 0.7);
    for (const [x, y, k] of [[-0.24, -0.22, 0xf59a1f], [-0.08, -0.38, 0xe8534a]] as const) p.poly([[x + 0.06, y], [x + 0.14, y - 0.05], [x + 0.14, y + 0.05]], k).oval(x, y, 0.16, 0.09, k).spot(x - 0.05, y - 0.01, 0.02, 0.02, 0x2a1a10);
    p.rod(0.26, -0.4, 0.44, -0.86, WOOD, 0.025).line(0.44, -0.86, 0.36, -0.42, 0xffffff, 0.5).oval(0.36, -0.42, 0.05, 0.05, 0xe8423f);
  },
  tailor: (p) => {
    hut(p, { wall: 0xf6e4f5, roof: 0x9a5fc4, dark: 0x74429a, chimney: true, trim: 0xc99be0 });
    p.door(-0.22, -0.08, 0.17, 0.26, 0x7a4f9a).box(0.16, -0.12, 0.34, 0.2, 0x8fd0e8).box(0.08, -0.13, 0.12, 0.08, 0x9ad4f0, 0.03).box(0.23, -0.13, 0.12, 0.08, 0xff9cc2, 0.03);
    p.box(0, -0.52, 0.24, 0.05, 0x3a3f4a).box(0.07, -0.56, 0.06, 0.14, 0x3a3f4a).box(-0.02, -0.65, 0.22, 0.06, 0x3a3f4a).oval(0.12, -0.62, 0.07, 0.07, 0xffc928);
  },
  restaurant: (p) => {
    hut(p, { wall: 0xffedd2, roof: 0xa8322f, dark: 0x7c2220, w: 0.88, h: 0.38, chimney: true, trim: 0xc98a4a });
    p.door(0, -0.08, 0.18, 0.26, 0x7a3f22).window(-0.25, -0.2, 0.14, 0.14).window(0.25, -0.2, 0.14, 0.14);
    awning(p, 0, -0.36, 0.34, 0.08, 0xe8423f, 0xfff6e4, 6);
    p.oval(0, -0.6, 0.24, 0.22, 0xffd23f).spot(-0.05, -0.63, 0.05, 0.045, 0xe0392e).spot(0.05, -0.62, 0.05, 0.045, 0xe0392e).spot(0, -0.55, 0.05, 0.045, 0xe0392e);
    p.rod(-0.36, -0.02, -0.36, -0.1, WOOD, 0.02).oval(-0.36, -0.12, 0.2, 0.07, 0xffffff).spot(-0.36, -0.13, 0.07, 0.03, 0xe8423f);
  },
  school: (p) => {
    p.shadow(0.98, 0.18).box(0, -0.48, 0.24, 0.3, 0xd9623f).poly([[-0.17, -0.77], [0.17, -0.77], [0, -0.96]], 0x3f6fa8).oval(0, -0.64, 0.12, 0.14, 0xffc928);
    p.box(0, -0.06, 0.88, 0.38, 0xd9623f).flat(0, -0.38, 0.84, 0.03, 0xfff1d6).poly([[-0.5, -0.43], [0.5, -0.43], [0.38, -0.56], [-0.38, -0.56]], 0x3f6fa8);
    p.door(0, -0.08, 0.17, 0.25, 0x3a7f56);
    for (const x of [-0.34, -0.2, 0.2, 0.34]) p.window(x, -0.17, 0.1, 0.14);
    p.box(0, -0.02, 0.36, 0.05, 0xdcd3c0);
  },
  florist: (p) => {
    p.shadow(0.96, 0.18).box(0, -0.06, 0.8, 0.36, 0xeaf7ea).poly([[-0.46, -0.41], [0.46, -0.41], [0.24, -0.72], [-0.24, -0.72]], 0xbfe8ee);
    for (const [a, b] of [[-0.23, -0.12], [0, 0], [0.23, 0.12]]) p.line(a, -0.42, b, -0.71, 0xffffff, 1.2);
    p.line(-0.35, -0.56, 0.35, -0.56, 0xffffff, 1.2).door(0, -0.08, 0.17, 0.26, 0x45a05a).window(-0.26, -0.18, 0.15, 0.15).window(0.26, -0.18, 0.15, 0.15);
    for (const [x, k] of [[-0.4, 0xff7fae], [-0.27, 0xb08cf0], [0.27, 0xffc928], [0.4, 0xff7fae]] as const) p.box(x, -0.02, 0.1, 0.09, 0xb9ad9c).bush(x, -0.15, 0.05).flower(x - 0.02, -0.17, 0.035, k).flower(x + 0.03, -0.14, 0.03, k);
  },
  observatory: (p) => {
    p.shadow(0.8, 0.18).box(0, -0.06, 0.6, 0.42, 0xf0e4cc).box(0, -0.45, 0.68, 0.07, 0xd5c4a2);
    p.oval(0, -0.52, 0.6, 0.6, 0x4a68b8).box(0, -0.44, 0.7, 0.08, 0xd5c4a2).spot(-0.12, -0.68, 0.14, 0.08, 0x8fa8e8);
    p.poly([[0.02, -0.62], [0.12, -0.56], [0.36, -0.86], [0.24, -0.94]], 0xffc928).poly([[0.23, -0.95], [0.38, -0.86], [0.42, -0.92], [0.27, -1.01]], 0x7a4b2a);
    p.door(0, -0.08, 0.16, 0.25, 0x5a3f8a).window(-0.2, -0.2, 0.1, 0.12).window(0.2, -0.2, 0.1, 0.12);
  },
  ferris: (p) => {
    p.shadow(0.9, 0.16).rod(-0.24, -0.05, 0, -0.55, 0xe8e0d0, 0.035).rod(0.24, -0.05, 0, -0.55, 0xe8e0d0, 0.035);
    const at = (i: number, r: number): [number, number] => [Math.cos((i * Math.PI) / 4) * r, -0.55 + Math.sin((i * Math.PI) / 4) * r];
    for (let i = 0; i < 8; i++) p.rod(0, -0.55, ...at(i, 0.38), 0xffc928, 0.012).rod(...at(i, 0.38), ...at(i + 1, 0.38), 0xe8534a, 0.02);
    const c = [0xff8a1f, 0x45b844, 0xe8423f, 0x8a4fd0, 0xf0bf25, 0x3b78e0, 0xff7fae, 0x3fa7a0];
    c.forEach((k, i) => {
      const [x, y] = at(i, 0.38);
      p.box(x, y + 0.1, 0.12, 0.08, k, 0.025).flat(x, y + 0.035, 0.09, 0.02, 0xffffff, 0.5);
    });
    p.oval(0, -0.55, 0.13, 0.13, 0xffc928).box(0, -0.02, 0.6, 0.06, 0xc98a4a).box(0.36, -0.02, 0.16, 0.2, 0xe8423f).box(0.36, -0.13, 0.1, 0.07, 0xffe0a0);
  },

  lamp: (p) => void p.shadow(0.4, 0.14).spot(0, -0.86, 0.6, 0.6, 0xfff0a0, 0.3).rod(0, -0.06, 0, -0.78, WOOD, 0.08).box(0, -0.74, 0.24, 0.26, 0xffd86a, 0.04).flat(-0.04, -0.8, 0.06, 0.14, 0xfff6c8).poly([[-0.17, -0.99], [0.17, -0.99], [0, -1.14]], 0x7a4b2a),
  scarecrow: (p) => {
    p.shadow(0.5, 0.14).rod(0, -0.05, 0, -0.6, WOOD, 0.06).rod(-0.38, -0.58, 0.38, -0.58, WOOD, 0.05);
    p.poly([[-0.34, -0.68], [0.34, -0.68], [0.32, -0.5], [0.17, -0.52], [0.19, -0.26], [-0.19, -0.26], [-0.17, -0.52], [-0.32, -0.5]], 0x3f78d0);
    p.box(0.05, -0.34, 0.11, 0.1, 0xe8423f).oval(0, -0.8, 0.28, 0.26, 0xf3d9a0).spot(-0.05, -0.82, 0.03, 0.04, 0x2a1a10).spot(0.05, -0.82, 0.03, 0.04, 0x2a1a10).line(-0.05, -0.74, 0.05, -0.74, 0x8a3f2a, 0.8);
    p.oval(0, -0.91, 0.46, 0.1, 0xf2c45a).poly([[-0.13, -0.92], [0.13, -0.92], [0.05, -1.1], [-0.07, -1.08]], 0xf2c45a).flat(0, -0.92, 0.24, 0.035, 0xe8423f);
  },
  hay: (p) => {
    p.shadow(0.95, 0.22);
    for (const [x, y] of [[-0.2, -0.24], [0.22, -0.2]]) p.oval(x, y, 0.46, 0.42, 0xf0c24a).spot(x, y, 0.3, 0.27, 0xd9a62f).spot(x, y, 0.22, 0.19, 0xf0c24a).spot(x, y, 0.1, 0.09, 0xd9a62f);
  },
  bench: (p) => {
    p.shadow(0.9, 0.18);
    for (const x of [-0.3, 0.3]) p.box(x, -0.06, 0.07, 0.26, 0x8d5a32);
    p.box(0, -0.42, 0.84, 0.09, WOOD).box(0, -0.54, 0.84, 0.09, 0xcf8c4c).box(0, -0.26, 0.9, 0.1, 0xd99b55);
  },
  mailbox: (p) => void p.shadow(0.4, 0.14).rod(0, -0.05, 0, -0.5, WOOD, 0.08).box(0, -0.48, 0.46, 0.3, 0xe8423f, 0.12).flat(0, -0.5, 0.4, 0.05, 0xb8322f).box(-0.08, -0.6, 0.16, 0.07, 0xfff6e4).rod(0.26, -0.6, 0.26, -0.9, 0xffc928, 0.03).box(0.32, -0.82, 0.13, 0.09, 0xffc928),
  woodpile: (p) => {
    p.shadow(0.95, 0.2);
    for (const [n, y] of [[4, -0.17], [3, -0.35], [2, -0.53]]) for (let i = 0; i < n; i++) p.oval((i - (n - 1) / 2) * 0.22, y, 0.22, 0.21, 0xe5b878).spot((i - (n - 1) / 2) * 0.22, y, 0.1, 0.09, 0xc98a4a);
  },
  well: (p) => {
    p.shadow(0.9, 0.22).rod(-0.27, -0.3, -0.27, -0.78, WOOD, 0.06).rod(0.27, -0.3, 0.27, -0.78, WOOD, 0.06).rod(-0.24, -0.62, 0.24, -0.62, 0x8d5a32, 0.04);
    p.line(0, -0.6, 0, -0.46, 0xe8d4a8).box(0, -0.36, 0.15, 0.13, 0x9a5a2a).box(0, -0.08, 0.72, 0.3, 0xb9ad9c, 0.08).oval(0, -0.37, 0.72, 0.17, 0xd5cbbd).spot(0, -0.37, 0.54, 0.1, 0x3b78a8);
    for (const [x, y] of [[-0.22, -0.14], [0.02, -0.19], [0.24, -0.13]]) p.box(x, y, 0.17, 0.09, 0xcfc4b4, 0.03);
    p.poly([[-0.44, -0.74], [0.44, -0.74], [0.24, -1.02], [-0.24, -1.02]], 0xd9533f).line(-0.36, -0.84, 0.36, -0.84, 0xa8372a);
  },
  beehive: (p) => {
    p.shadow(0.6, 0.18);
    [[0.6, -0.16], [0.62, -0.32], [0.52, -0.47], [0.34, -0.6]].forEach(([w, y], i) => p.oval(0, y, w, 0.22, i % 2 ? 0xffc21f : 0xf0ae1a));
    p.spot(0, -0.2, 0.15, 0.14, 0x4a2e1b);
    for (const [x, y] of [[-0.36, -0.62], [0.36, -0.5]]) p.spot(x, y - 0.06, 0.1, 0.07, 0xffffff, 0.9).oval(x, y, 0.13, 0.09, 0xffd23f).flat(x, y + 0.035, 0.025, 0.07, OUTLINE);
  },
  cart: (p) => {
    p.shadow(0.95, 0.2).rod(0.34, -0.26, 0.5, -0.12, WOOD, 0.04);
    [0xff8fb1, 0xffffff, 0xffd23f, 0xc79bff, 0xff5d7a].forEach((c, i) => p.bush(-0.28 + i * 0.13, -0.5 - (i % 2) * 0.05, 0.1).flower(-0.28 + i * 0.13, -0.56 - (i % 2) * 0.05, 0.075, c));
    p.poly([[-0.42, -0.5], [0.38, -0.5], [0.32, -0.22], [-0.36, -0.22]], WOOD).line(-0.39, -0.36, 0.35, -0.36, 0x8d5a32);
    for (const x of [-0.2, 0.18]) p.oval(x, -0.17, 0.27, 0.27, 0x8d5a32).spot(x, -0.17, 0.15, 0.15, 0xd99b55).spot(x, -0.17, 0.06, 0.06, OUTLINE);
  },
  swing: (p) => {
    p.shadow(0.9, 0.18).rod(-0.42, -0.05, -0.3, -0.95, WOOD, 0.06).rod(0.42, -0.05, 0.3, -0.95, WOOD, 0.06).rod(-0.38, -0.95, 0.38, -0.95, 0xcf8c4c, 0.07);
    p.line(-0.16, -0.92, -0.16, -0.32, 0xf0dcae, 1.2).line(0.16, -0.92, 0.16, -0.32, 0xf0dcae, 1.2).box(0, -0.26, 0.42, 0.08, 0xe8423f);
  },
  pond: (p) => {
    p.spot(0, -0.42, 0.98, 0.7, 0x4a7a2a, 0.35).oval(0, -0.44, 0.9, 0.62, 0xb9ad9c).oval(0, -0.44, 0.76, 0.5, 0x4fb4e0).spot(-0.08, -0.52, 0.42, 0.18, 0x9adcf5);
    for (let i = 0; i < 14; i++) p.oval(Math.cos((i / 14) * 6.283) * 0.43, -0.44 + Math.sin((i / 14) * 6.283) * 0.29, 0.13, 0.1, i % 2 ? 0xd5cbbd : 0xb9ad9c);
    p.spot(0.2, -0.32, 0.15, 0.08, 0x45a844).flower(0.2, -0.34, 0.04, 0xffb3cf).spot(-0.22, -0.34, 0.13, 0.07, 0x45a844);
    p.oval(0.04, -0.47, 0.17, 0.1, 0xffffff).oval(0.1, -0.56, 0.09, 0.09, 0xffffff).spot(0.155, -0.555, 0.05, 0.025, 0xff9a1f).spot(0.11, -0.575, 0.014, 0.014, 0x2a1a10);
  },
  fountain: (p) => fountain(p, 0xcfc4b4, 2),

  pots: (p) => {
    p.shadow(0.85, 0.2);
    for (const [x, y, w, c] of [[-0.25, -0.08, 0.26, 0xff5d7a], [0.24, -0.08, 0.28, 0xffd23f], [0, -0.02, 0.3, 0xc79bff]]) {
      p.bush(x, y - w * 1.15, w * 0.55).flower(x - 0.05, y - w * 1.3, 0.08, c).flower(x + 0.07, y - w * 1.1, 0.07, 0xffffff);
      p.poly([[x - w / 2, y - w * 0.8], [x + w / 2, y - w * 0.8], [x + w * 0.35, y], [x - w * 0.35, y]], 0xd9743f);
    }
  },
  birch: (p) => {
    p.shadow(0.7, 0.2).rod(0, -0.06, 0, -0.8, 0xffffff, 0.12);
    for (const [y, d] of [[-0.18, 1], [-0.32, -1], [-0.46, 1]]) p.line(d * 0.05, y, d * -0.01, y, 0x3b3f46);
    for (const [x, y, r] of [[-0.22, -0.8, 0.24], [0.22, -0.82, 0.24], [0, -1.05, 0.28], [0, -0.78, 0.22]]) p.bush(x, y, r, 0xc3e56a, 0x8fbf3e);
  },
  pumpkins: (p) => {
    p.shadow(0.95, 0.24);
    for (const [x, y, w] of [[-0.24, -0.24, 0.42], [0.25, -0.22, 0.4], [0, -0.42, 0.42]]) p.box(x, y - w * 0.36, 0.05, 0.1, 0x5a9f4a).oval(x, y, w, w * 0.8, 0xff8a1f).spot(x, y, w * 0.4, w * 0.7, 0xffa64a).spot(x - w * 0.15, y - w * 0.18, w * 0.16, w * 0.1, 0xffd9a8);
  },
  picnic: (p) => {
    p.poly([[-0.46, -0.34], [0.1, -0.56], [0.46, -0.26], [-0.12, -0.04]], 0xe8423f);
    for (let i = 1; i < 4; i++) p.line(-0.46 + i * 0.14, -0.34 - i * 0.055, -0.12 + i * 0.145, -0.04 - i * 0.055, 0xffffff, 1.4).line(-0.46 + i * 0.085, -0.34 + i * 0.075, 0.1 + i * 0.09, -0.56 + i * 0.075, 0xffffff, 1.4);
    p.box(0.02, -0.26, 0.32, 0.2, 0xc98a4a, 0.04).line(-0.12, -0.36, 0.16, -0.36, 0x8d5a32).oval(-0.2, -0.26, 0.12, 0.12, 0xe8423f);
  },
  birdhouse: (p) => void p.shadow(0.4, 0.14).rod(0, -0.05, 0, -0.62, WOOD, 0.06).box(0, -0.6, 0.38, 0.32, 0x58b8c4).spot(0, -0.74, 0.13, 0.13, 0x4a2e1b).poly([[-0.29, -0.9], [0.29, -0.9], [0, -1.14]], 0xe8623f).oval(0.27, -0.68, 0.15, 0.12, 0x4c8fd6).spot(0.35, -0.69, 0.05, 0.03, 0xffb02e),
  vane: (p) => void p.shadow(0.4, 0.14).rod(0, -0.05, 0, -1.0, WOOD, 0.05).rod(-0.32, -0.92, 0.3, -0.92, 0x8fa3ad, 0.03).poly([[0.26, -1.02], [0.44, -0.92], [0.26, -0.82]], 0xe8423f).poly([[-0.42, -1.02], [-0.26, -0.96], [-0.26, -0.88], [-0.42, -0.82]], 0xe8423f).oval(0, -1.12, 0.22, 0.16, 0xffc928).poly([[0.06, -1.16], [0.16, -1.2], [0.12, -1.09]], 0xe8423f),
  cafe: (p) => {
    p.shadow(0.95, 0.2);
    for (const x of [-0.34, 0.34]) p.rod(x, -0.06, x, -0.26, 0x7a4b2a, 0.035).oval(x, -0.28, 0.26, 0.13, 0xd99b55).box(x * 1.32, -0.3, 0.06, 0.3, 0xcf8c4c);
    p.rod(0, -0.06, 0, -0.4, 0x7a4b2a, 0.05).oval(0, -0.44, 0.5, 0.22, 0xffffff).spot(0, -0.46, 0.38, 0.14, 0xffd9e2).box(-0.07, -0.44, 0.09, 0.09, 0x8fd0e8).flower(0.09, -0.52, 0.06, 0xff5d7a);
  },
  rooster: (p) => {
    p.shadow(0.6, 0.18).box(0, -0.05, 0.5, 0.22, 0xb9ad9c, 0.03).rod(0, -0.26, 0, -0.42, 0xffb02e, 0.05);
    p.poly([[-0.16, -0.6], [-0.42, -0.9], [-0.44, -0.62], [-0.3, -0.46]], 0x3f8f5a).oval(-0.02, -0.56, 0.4, 0.34, 0xd9743f).oval(0.15, -0.78, 0.2, 0.26, 0xf0a04a).poly([[0.24, -0.8], [0.37, -0.76], [0.24, -0.72]], 0xffc928);
    for (const x of [0.08, 0.15, 0.22]) p.oval(x, -0.93, 0.09, 0.11, 0xe8423f);
    p.spot(0.18, -0.81, 0.03, 0.04, 0x2a1a10);
  },
  lanterns: (p) => {
    p.shadow(0.95, 0.14).rod(-0.42, -0.05, -0.42, -0.95, WOOD, 0.05).rod(0.42, -0.05, 0.42, -0.95, WOOD, 0.05);
    p.line(-0.42, -0.92, -0.2, -0.78).line(-0.2, -0.78, 0.2, -0.78).line(0.2, -0.78, 0.42, -0.92);
    [0xe8423f, 0xffc928, 0x45b844, 0x4c8fd6].forEach((c, i) => p.oval(-0.27 + i * 0.18, -0.68 + (i === 0 || i === 3 ? -0.05 : 0), 0.15, 0.18, c).spot(-0.29 + i * 0.18, -0.72, 0.05, 0.07, 0xffffff, 0.6));
  },
  arch: (p) => garland(p, 0xffffff, 0xff8fb1),
  gazebo: (p) => {
    p.shadow(0.95, 0.22).oval(0, -0.16, 0.84, 0.26, 0xe8e0d2);
    for (const x of [-0.34, -0.12, 0.12, 0.34]) p.rod(x, -0.12, x, -0.56, 0xffffff, 0.035);
    p.box(0, -0.14, 0.72, 0.09, 0xffffff).flat(0, -0.12, 0.2, 0.13, 0xe8e0d2).poly([[-0.46, -0.54], [0.46, -0.54], [0.2, -0.82], [-0.2, -0.82]], 0x58b89a).poly([[-0.14, -0.8], [0.14, -0.8], [0, -0.96]], 0x58b89a).line(-0.37, -0.63, 0.37, -0.63, 0x3d9379).oval(0, -0.98, 0.07, 0.07, 0xffc928);
  },
  stage: (p) => {
    p.shadow(0.98, 0.2).box(0, -0.2, 0.8, 0.5, 0x9a4a5a).poly([[-0.44, -0.72], [-0.2, -0.72], [-0.36, -0.22], [-0.44, -0.22]], 0xe8423f).poly([[0.44, -0.72], [0.2, -0.72], [0.36, -0.22], [0.44, -0.22]], 0xe8423f);
    p.box(0, -0.06, 0.94, 0.17, 0xc98a4a).flat(0, -0.17, 0.9, 0.03, 0xe5b070).rod(0, -0.2, 0, -0.42, 0x59606b, 0.015).oval(0, -0.45, 0.06, 0.08, 0x3b3f46);
    for (let i = 0; i < 7; i++) p.poly([[-0.42 + i * 0.12, -0.74], [-0.3 + i * 0.12, -0.74], [-0.36 + i * 0.12, -0.63]], [0xffc928, 0x45b844, 0x4c8fd6][i % 3]);
  },

  planter: (p) => {
    p.shadow(0.85, 0.2);
    for (let i = 0; i < 5; i++) p.bush(-0.26 + i * 0.13, -0.46 - (i % 2) * 0.1, 0.13).flower(-0.26 + i * 0.13, -0.53 - (i % 2) * 0.1, 0.09, [0xff5d7a, 0xffffff, 0xffd23f, 0xc79bff, 0xff8fb1][i]);
    p.poly([[-0.4, -0.38], [0.4, -0.38], [0.3, -0.06], [-0.3, -0.06]], 0xd5cbbd).box(0, -0.34, 0.86, 0.09, 0xe8e0d2);
  },
  topiary: (p) => void p.shadow(0.55, 0.18).box(0, -0.05, 0.36, 0.2, 0xd9743f, 0.02).rod(0, -0.24, 0, -0.9, WOOD, 0.05).bush(0, -0.48, 0.25, 0x57b04a, 0x2f8038).bush(0, -0.9, 0.18, 0x57b04a, 0x2f8038),
  citybench: (p) => {
    p.shadow(0.9, 0.18);
    for (const x of [-0.36, 0.36]) p.rod(x, -0.06, x, -0.56, IRON, 0.05).rod(x, -0.36, x * 0.82, -0.36, IRON, 0.04);
    p.box(0, -0.42, 0.72, 0.07, 0xb5622b).box(0, -0.52, 0.72, 0.07, 0xcf7a3a).box(0, -0.24, 0.8, 0.09, 0xcf7a3a);
  },
  citylamp: (p) => {
    p.shadow(0.4, 0.14).spot(0, -0.98, 0.8, 0.5, 0xfff0a0, 0.28).box(0, -0.05, 0.2, 0.1, IRON).rod(0, -0.1, 0, -0.96, IRON, 0.05).rod(-0.24, -0.82, 0.24, -0.82, IRON, 0.035);
    for (const [x, y] of [[-0.24, -0.92], [0.24, -0.92], [0, -1.08]]) p.oval(x, y, 0.19, 0.19, 0xfff0a0).spot(x - 0.03, y - 0.03, 0.06, 0.06, 0xffffff);
  },
  parasol: (p) => {
    p.shadow(0.95, 0.2).rod(0, -0.06, 0, -0.9, 0xe8e0d2, 0.03).oval(0, -0.34, 0.46, 0.18, 0xffffff);
    for (const x of [-0.36, 0.36]) p.box(x, -0.05, 0.16, 0.18, 0xcf7a3a);
    p.poly([[-0.48, -0.68], [0.48, -0.68], [0.26, -0.92], [0, -1.02], [-0.26, -0.92]], 0xffc928).poly([[-0.17, -0.68], [0.17, -0.68], [0, -1.02]], 0xfff6e4);
  },
  column: (p) => void p.shadow(0.55, 0.18).box(0, -0.05, 0.5, 0.1, IRON).box(0, -0.14, 0.42, 0.62, 0xf3e6c8).box(-0.08, -0.36, 0.17, 0.24, 0xe8423f).box(0.1, -0.24, 0.15, 0.22, 0x4c8fd6).box(0.09, -0.5, 0.17, 0.17, 0xffc928).box(0, -0.75, 0.52, 0.08, IRON).oval(0, -0.86, 0.42, 0.24, 0x3f8f5a).oval(0, -1.0, 0.08, 0.1, 0xffc928),
  rosearch: (p) => garland(p, 0xf6f6f2, 0xe8283f),
  bust: (p) => {
    p.shadow(0.55, 0.18).box(0, -0.05, 0.48, 0.12, 0xb9b3a8).box(0, -0.16, 0.36, 0.34, 0xd5cfc4).box(0, -0.49, 0.44, 0.07, 0xb9b3a8);
    p.poly([[-0.2, -0.56], [0.2, -0.56], [0.13, -0.74], [-0.13, -0.74]], 0xc9c3b8).oval(0, -0.83, 0.22, 0.26, 0xdcd6cb).oval(0, -0.93, 0.4, 0.09, 0xc9c3b8).box(0, -0.94, 0.2, 0.1, 0xc9c3b8, 0.04).flat(0, -0.28, 0.2, 0.06, 0xffc928);
  },
  clock: (p) => void p.shadow(0.45, 0.14).box(0, -0.05, 0.26, 0.13, IRON).rod(0, -0.16, 0, -0.76, IRON, 0.07).oval(0, -0.92, 0.42, 0.42, IRON).oval(0, -0.92, 0.32, 0.32, 0xfffaf0).line(0, -0.92, 0, -1.03).line(0, -0.92, 0.08, -0.88).oval(0, -1.17, 0.08, 0.08, 0xffc928),
  kiosk: (p) => {
    p.shadow(0.8, 0.2).box(0, -0.06, 0.66, 0.6, 0xfff1f4).box(0, -0.3, 0.5, 0.24, 0x8fd0e8).box(0, -0.26, 0.6, 0.06, 0xffffff);
    awning(p, 0, -0.6, 0.82, 0.16, 0xff8fb1, 0xffffff, 8);
    p.poly([[-0.09, -0.84], [0.09, -0.84], [0, -0.7]], 0xe5a14e).oval(0, -0.92, 0.22, 0.2, 0xffb3cf).spot(0, -1.02, 0.06, 0.06, 0xe8283f).flat(0, -0.1, 0.5, 0.09, 0xffc3d5);
  },
  balloon: (p) => {
    p.shadow(0.5, 0.14).line(-0.2, -0.72, -0.11, -0.3).line(0.2, -0.72, 0.11, -0.3).box(0, -0.1, 0.27, 0.2, WOOD, 0.03).flat(0, -0.2, 0.24, 0.03, 0x8d5a32);
    p.oval(0, -0.94, 0.72, 0.76, 0xe8423f).spot(0, -0.94, 0.42, 0.72, 0xffd23f).spot(0, -0.94, 0.17, 0.72, 0xe8423f).spot(-0.2, -1.1, 0.1, 0.16, 0xffffff, 0.5);
  },
  bigfountain: (p) => fountain(p, 0xf0ebe2, 3),
  // Декор сезона «Ярмарки».
  scarecrow_gold: (p) => {
    p.shadow(0.5, 0.14).rod(0, -0.05, 0, -0.6, WOOD, 0.06).rod(-0.38, -0.58, 0.38, -0.58, WOOD, 0.05);
    p.poly([[-0.34, -0.68], [0.34, -0.68], [0.32, -0.5], [0.17, -0.52], [0.19, -0.26], [-0.19, -0.26], [-0.17, -0.52], [-0.32, -0.5]], 0xf2b632);
    p.oval(0, -0.8, 0.28, 0.26, 0xf3d9a0).spot(-0.05, -0.82, 0.03, 0.04, 0x2a1a10).spot(0.05, -0.82, 0.03, 0.04, 0x2a1a10).line(-0.05, -0.74, 0.05, -0.74, 0x8a3f2a, 0.8);
    p.oval(0, -0.91, 0.46, 0.1, 0xffd23f).poly([[-0.13, -0.92], [0.13, -0.92], [0.05, -1.1], [-0.07, -1.08]], 0xffd23f).flat(0, -0.92, 0.24, 0.035, 0xe8423f).oval(-0.3, -0.5, 0.12, 0.12, 0x3b78e0);
  },
  fair_arch: (p) => {
    p.shadow(0.95, 0.14).rod(-0.38, -0.05, -0.38, -0.7, 0xb9824c, 0.12).rod(0.38, -0.05, 0.38, -0.7, 0xb9824c, 0.12).rod(-0.38, -0.7, -0.18, -0.92, 0xb9824c, 0.1).rod(0.38, -0.7, 0.18, -0.92, 0xb9824c, 0.1).rod(-0.18, -0.92, 0.18, -0.92, 0xb9824c, 0.1);
    for (const [x, y] of [[-0.36, -0.74], [-0.16, -0.94], [0.16, -0.94], [0.36, -0.74]]) p.oval(x, y, 0.17, 0.17, 0xffc928).spot(x, y, 0.07, 0.07, 0x6b3f22);
  },
  carousel: (p) => {
    p.shadow(0.95, 0.2).box(0, -0.06, 0.8, 0.12, 0xf0cf98).box(0, -0.18, 0.18, 0.42, 0xffe795);
    for (const x of [-0.28, 0.28]) p.rod(x, -0.18, x, -0.6, 0xf2b632, 0.03).oval(x, -0.34, 0.2, 0.12, 0xfff8ec);
    p.poly([[-0.48, -0.58], [0.48, -0.58], [0, -0.98]], 0xe8423f).poly([[-0.16, -0.58], [0.16, -0.58], [0, -0.98]], 0xfff8ec).oval(0, -1, 0.07, 0.07, 0xffc928);
  },
  // Прилавок с подарками из большого предложения.
  giftstall: (p) => {
    p.shadow(0.95, 0.2).box(0, -0.06, 0.84, 0.26, 0xb9824c).box(-0.24, -0.32, 0.2, 0.18, 0xe8423f).box(0.2, -0.32, 0.22, 0.2, 0x45b844).box(0, -0.32, 0.16, 0.14, 0xffc928);
    for (const x of [-0.38, 0.38]) p.rod(x, -0.06, x, -0.72, WOOD, 0.05);
    awning(p, 0, -0.72, 0.94, 0.2, 0xe8423f, 0xfff8ec, 7);
  },
  // Награды «Рынка».
  fairtent: (p) => {
    p.shadow(0.95, 0.2).poly([[-0.4, -0.08], [0.4, -0.08], [0.34, -0.55], [-0.34, -0.55]], 0xfff8ec).poly([[-0.24, -0.08], [-0.12, -0.08], [-0.1, -0.55], [-0.2, -0.55]], 0x3b78e0).poly([[0.12, -0.08], [0.24, -0.08], [0.2, -0.55], [0.1, -0.55]], 0x3b78e0);
    p.poly([[-0.09, -0.08], [0.09, -0.08], [0, -0.42]], 0x5a3a20).poly([[-0.48, -0.5], [0.48, -0.5], [0, -0.98]], 0x3b78e0).poly([[-0.17, -0.5], [0.17, -0.5], [0, -0.98]], 0xfff8ec);
    p.rod(0, -0.94, 0, -1.12, WOOD, 0.025).poly([[0.01, -1.12], [0.2, -1.07], [0.01, -1.01]], 0xffc928);
  },
  garland: (p) => {
    p.shadow(0.95, 0.14).rod(-0.42, -0.05, -0.42, -0.98, WOOD, 0.05).rod(0.42, -0.05, 0.42, -0.98, WOOD, 0.05);
    p.line(-0.42, -0.94, 0, -0.76).line(0, -0.76, 0.42, -0.94);
    [0xe8423f, 0xffc928, 0x45b844, 0x3b78e0, 0x8a4fd0, 0xff8a1f].forEach((c, i) => {
      const x = -0.35 + i * 0.14;
      const y = -0.94 + (1 - Math.abs(x) / 0.42) * 0.18;
      p.poly([[x - 0.06, y], [x + 0.06, y], [x, y + 0.17]], c);
    });
    p.box(0, -0.06, 0.5, 0.2, 0xc98a4a).flat(0, -0.16, 0.48, 0.03, 0xe5b070);
    for (const [x, c] of [[-0.15, 0xe8423f], [0, 0xffa64a], [0.15, 0x7ac943]] as const) p.oval(x, -0.31, 0.13, 0.12, c);
  },
  giantpumpkin: (p) => {
    p.shadow(0.98, 0.24).box(0, -0.05, 0.9, 0.1, 0xc98a4a).box(0, -0.78, 0.09, 0.16, 0x5a9f4a);
    p.oval(-0.24, -0.43, 0.42, 0.62, 0xf57d14).oval(0.24, -0.43, 0.42, 0.62, 0xf57d14).oval(0, -0.44, 0.46, 0.68, 0xff9a2e).spot(-0.09, -0.6, 0.09, 0.17, 0xffd9a8);
    p.oval(0.34, -0.14, 0.24, 0.24, 0xffd23f).spot(0.34, -0.14, 0.13, 0.13, 0xfff0a0);
  },
};

/** Фонтан: чаши одна над другой, вода и брызги. */
function fountain(p: Pen, stone: number, tiers: number) {
  p.shadow(0.98, 0.3, -0.18).oval(0, -0.26, 0.92, 0.44, stone).oval(0, -0.3, 0.8, 0.34, 0x4fb4e0).spot(0, -0.32, 0.5, 0.14, 0x9adcf5);
  for (let i = 0; i < tiers - 1; i++) {
    const [w, y] = [0.48 - i * 0.18, -0.52 - i * 0.2];
    p.box(0, y + 0.18, 0.1, 0.2, stone).oval(0, y, w, w * 0.34, stone).spot(0, y - 0.01, w * 0.78, w * 0.2, 0x7fd0f0);
    for (const k of [-0.42, -0.2, 0.2, 0.42]) p.line(k * w, y + 0.02, k * w * 1.15, y + 0.17, 0xbfeaff, 1.2);
  }
  const top = -0.52 - (tiers - 2) * 0.2;
  for (const [x, y] of [[0, -0.2], [-0.07, -0.13], [0.07, -0.13]]) p.spot(x, top + y, 0.06, 0.12, 0xdff5ff);
}
/** Арка в цветах. */
function garland(p: Pen, frame: number, flower: number) {
  p.shadow(0.95, 0.16);
  const pts = Array.from({ length: 13 }, (_, i) => {
    const a = Math.PI * (i / 12);
    return [-Math.cos(a) * 0.38, -0.6 - Math.sin(a) * 0.42] as [number, number];
  });
  p.rod(-0.38, -0.05, -0.38, -0.62, frame, 0.07).rod(0.38, -0.05, 0.38, -0.62, frame, 0.07);
  for (let i = 1; i < pts.length; i++) p.rod(...pts[i - 1], ...pts[i], frame, 0.06);
  const all: [number, number][] = [[-0.38, -0.2], [-0.4, -0.42], ...pts, [0.4, -0.42], [0.38, -0.2]];
  all.forEach(([x, y], i) => i % 2 === 0 && p.bush(x, y, 0.09));
  all.forEach(([x, y], i) => p.flower(x + (i % 2 ? 0.02 : -0.02), y, 0.075, i % 3 === 2 ? 0xffffff : flower));
}

// ── Картинка типа ──────────────────────────────────────────────────────────────────────────────────────────────

/** Ширина картинки в долях стороны предмета и точка опоры снизу. */
const FIT: Partial<Record<ItemType, [number, number]>> = { tree: [1.1, 0.95], flowers: [1, 0.9], bush: [0.95, 0.92], rock: [0.7, 0.85], sign: [0.55, 0.95], coop: [1.05, 0.9], mill: [0.98, 0.93], orders: [1.2, 0.95], stall: [1.05, 0.93],
  // Узкий высокий декор: по ширине клетки он стал бы выше дома.
  lamp: [0.62, 0.95], clock: [0.64, 0.95], vane: [0.6, 0.95], bust: [0.68, 0.95], column: [0.8, 0.95], citylamp: [0.88, 0.96], birdhouse: [0.8, 0.95], mailbox: [0.78, 0.95],
  birdbath: [0.78, 0.95], telescope: [0.86, 0.95], dovecote: [0.72, 0.95], goldhen: [0.8, 0.95], lanterns: [0.9, 0.95], rooster: [0.78, 0.95], topiary: [0.85, 0.95], scarecrow: [0.95, 0.96], birch: [1.05, 0.95], scarecrow_gold: [1, 0.96], fair_arch: [1.08, 0.94], carousel: [0.9, 0.94], giftstall: [0.98, 0.93], balloon: [1, 0.96],
  ...Object.fromEntries((['cottage', 'garage', 'smithy', 'bakery', 'dairy', 'market', 'workshop', 'cheese', 'townhall', 'cowshed', 'sheepfold', 'pigsty', 'weaving', 'apiary',
    'snackbar', 'duckpond', 'oilmill', 'goatshed', 'jamhouse', 'rabbitry', 'juicebar', 'icecream', 'fishpond', 'tailor', 'restaurant', 'school', 'florist', 'observatory', 'ferris',
    'orchard', 'teahouse', 'alpacas', 'candleshop', 'chocolatery', 'museum', 'ostriches', 'toyshop', 'theatre', 'balloons'] as const).map((t) => [t, [1.16, 0.93]])),
  // Главные постройки чуть крупнее соседей, хотя клеток столько же.
  ...Object.fromEntries((['market', 'townhall', 'restaurant', 'school', 'ferris', 'museum', 'theatre', 'balloons'] as const).map((t) => [t, [1.24, 0.93]])) };

export interface ItemLook {
  key: string;
  /** Масштаб и опора картинки на карте (клетка — CELL). */
  scale: number;
  originY: number;
}

/** Поля текстуры рисунка кодом вокруг квадрата клеток: по бокам и сверху. */
const PAD = 0.12;
const TOP = 0.35;

/** Текстура предмета. Дорожки и заборы — отдельно (`tileKey`), здесь — их одиночный вид. */
export function itemLook(scene: Phaser.Scene, t: ItemType): ItemLook {
  const kind = def(t).kind;
  if (kind === 'path' || kind === 'fence') return { key: tileKey(scene, t, kind === 'path' ? 15 : 10), scale: 1, originY: kind === 'path' ? 1 : TILE_BASE };
  if (kind === 'bed') return { key: bedKey(scene, CELL), ...BED_LOOK };
  const side = def(t).size * CELL;
  const name = itemArtName(t);
  if (hasArt(scene, name)) {
    const [w, base] = FIT[t] ?? [1.02, 0.95];
    const src = scene.textures.get(artKey(name)).getSourceImage();
    return { key: artKey(name), scale: (side * w) / src.width, originY: base };
  }
  const key = `item:${t}`;
  const [w, h] = [side * (1 + PAD * 2), side * (1 + TOP) + 8];
  if (!scene.textures.exists(key)) {
    const g = scene.make.graphics({}, false);
    DRAW[t]?.(new Pen(g, w / 2, side * (1 + TOP), side, def(t).size));
    g.generateTexture(key, Math.ceil(w), Math.ceil(h));
    g.destroy();
  }
  return { key, scale: 1, originY: (side * (1 + TOP)) / h };
}

/** Стройка кодом: в начале — фундамент, доски и ограждение; дальше — каркас с лесами. */
const SITE: Record<1 | 2, (p: Pen) => void> = {
  1: (p) => {
    p.spot(0, -0.24, 0.98, 0.46, 0xb98a52).spot(0, -0.26, 0.86, 0.37, 0xd2a469);
    p.poly([[-0.3, -0.16], [0.3, -0.16], [0.24, -0.4], [-0.24, -0.4]], 0xb9ad9c).poly([[-0.22, -0.2], [0.22, -0.2], [0.17, -0.36], [-0.17, -0.36]], 0x8d6b45);
    for (const x of [-0.27, 0.27]) p.rod(x, -0.17, x, -0.5, WOOD, 0.045);
    for (let i = 0; i < 3; i++) p.box(-0.3, -0.03 - i * 0.05, 0.3, 0.05, i % 2 ? 0xe5b070 : 0xc98a4a);
    for (const [x, y] of [[0.24, -0.03], [0.35, -0.03], [0.295, -0.09]]) p.box(x, y, 0.1, 0.06, 0xd0603a);
    p.box(0.04, -0.02, 0.24, 0.06, 0xfff1d6).flat(-0.03, -0.028, 0.05, 0.045, 0xe8423f).flat(0.09, -0.028, 0.05, 0.045, 0xe8423f);
  },
  2: (p) => {
    p.spot(0, -0.2, 1, 0.4, 0xb98a52).spot(0, -0.22, 0.88, 0.32, 0xd2a469);
    p.box(0, -0.1, 0.66, 0.36, 0xe5b070).flat(0, -0.13, 0.58, 0.27, 0x8d5a32);
    for (const x of [-0.31, -0.1, 0.1, 0.31]) p.rod(x, -0.1, x, -0.48, 0xe5b070, 0.04);
    p.rod(-0.31, -0.3, 0.31, -0.3, 0xe5b070, 0.035);
    for (const x of [-0.24, 0, 0.24]) p.rod(x - 0.14, -0.48, x, -0.78, WOOD, 0.035).rod(x + 0.14, -0.48, x, -0.78, WOOD, 0.035);
    p.rod(-0.4, -0.47, 0.4, -0.47, WOOD, 0.05).rod(-0.27, -0.78, 0.27, -0.78, WOOD, 0.045);
    p.rod(0.43, -0.03, 0.43, -0.6, 0xc98a4a, 0.035).rod(0.33, -0.22, 0.52, -0.22, 0xe5b070, 0.04).rod(0.33, -0.42, 0.52, -0.42, 0xe5b070, 0.04);
    p.rod(-0.48, -0.02, -0.36, -0.5, 0xc98a4a, 0.025).rod(-0.38, -0.02, -0.26, -0.5, 0xc98a4a, 0.025);
    for (let i = 1; i < 5; i++) p.line(-0.475 + i * 0.024, -0.02 - i * 0.096, -0.375 + i * 0.024, -0.02 - i * 0.096, 0xe5b070, 1.4);
  },
};
/** Картинка стройки под предмет стороной size клеток: buildings/site_1 — начало, site_2 — почти готово. */
export function siteLook(scene: Phaser.Scene, size: number, half: 1 | 2): ItemLook {
  const side = size * CELL;
  const name = SITE_ART[half - 1];
  if (hasArt(scene, name)) return { key: artKey(name), scale: (side * 1.04) / scene.textures.get(artKey(name)).getSourceImage().width, originY: 0.95 };
  const key = `item:site_${half}`;
  const base = 2 * CELL;
  const [w, h] = [base * (1 + PAD * 2), base * (1 + TOP) + 8];
  if (!scene.textures.exists(key)) {
    const g = scene.make.graphics({}, false);
    SITE[half](new Pen(g, w / 2, base * (1 + TOP), base, 2));
    g.generateTexture(key, Math.ceil(w), Math.ceil(h));
    g.destroy();
  }
  return { key, scale: side / base, originY: (base * (1 + TOP)) / h };
}

/** Предмет картинкой с наибольшей стороной size (магазин, окна). x, y — центр. */
export function addItemImage(scene: Phaser.Scene, x: number, y: number, t: ItemType, size: number): Phaser.GameObjects.Image {
  const img = scene.add.image(x, y, itemLook(scene, t).key);
  // У рисунка кодом сверху и по бокам поля — без них он выглядел бы мельче соседей.
  const pad = img.texture.key.startsWith('item:') ? 1.22 : 1;
  return img.setScale((size * pad) / Math.max(img.width, img.height));
}

// ── Дорожки и заборы: соединяются с соседями ───────────────────────────────────────────────────────────────────

/** Опора текстуры забора (над клеткой — запас на столбы). */
const TILE_BASE = 1;

const PATHS: Partial<Record<ItemType, [number, number, number]>> = { path: [0xc39457, 0xe2bd82, 0xcfa468], stonepath: [0x9a8e7d, 0xd5cbbd, 0xb9ad9c] };

/** Въезд с дорожки на главную дорогу: сколько точек над границей клеток и под ней. */
export const MOUTH = { top: 40, deep: 62 } as const;

/**
 * Въезд: раструб закрывает траву на обочине, дорожка расходится и растворяется в полотне дороги — стыка нет.
 * mask — соседи дорожки: с той стороны, где дорожка продолжается, пучка травы на углу нет.
 */
export function mouthKey(scene: Phaser.Scene, t: ItemType, mask: number): string {
  const key = `mouth:${t}:${mask & 10}`;
  if (scene.textures.exists(key)) return key;
  const css = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
  const [edge, face, dot] = PATHS[t]!.map(css);
  const { top, deep } = MOUTH;
  const tex = scene.textures.createCanvas(key, CELL, top + deep)!;
  const g = tex.getContext();
  const half = CELL * 0.27;
  const wide = CELL / 2 - 4;
  // Верх полотна дороги.
  const lip = 14;
  g.translate(CELL / 2, top);
  const flare = (grow: number, low: boolean) => {
    g.beginPath();
    g.moveTo(-half - grow, -top);
    g.bezierCurveTo(-half - grow, -8, -half - grow - 6, lip - 4, -wide - grow, lip);
    if (low) g.bezierCurveTo(-wide * 0.8, deep * 1.05, wide * 0.8, deep * 1.05, wide + grow, lip);
    else g.lineTo(wide + grow, lip);
    g.bezierCurveTo(half + grow + 6, lip - 4, half + grow, -8, half + grow, -top);
    g.closePath();
    g.fill();
  };
  g.fillStyle = face;
  flare(0, true);
  g.fillStyle = dot;
  for (const [x, y, w] of [[-14, -6, 9], [18, 10, 11], [-30, 20, 8], [4, 30, 9], [36, 24, 6]]) {
    g.beginPath();
    g.ellipse(x, y, w, w * 0.6, 0, 0, Math.PI * 2);
    g.fill();
  }
  // В полотно дороги дорожка уходит постепенно.
  const fade = g.createLinearGradient(0, lip - 6, 0, deep - 6);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(0.4, 'rgba(0,0,0,0.62)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = fade;
  g.fillRect(-CELL / 2, -top, CELL, top + deep);
  // Тёмный край — только до дороги, под дорожкой.
  g.globalCompositeOperation = 'destination-over';
  g.fillStyle = edge;
  g.save();
  g.beginPath();
  g.rect(-CELL / 2, -top, CELL, top + lip - 5);
  g.clip();
  flare(6, false);
  g.restore();
  g.globalCompositeOperation = 'source-over';
  for (const [side, bit] of [[-1, 8], [1, 2]]) {
    if (mask & bit) continue;
    for (const [x, y, w, h, c] of [[52, 12, 13, 7, C.grassDark], [57, 6, 9, 7, C.grass]]) {
      g.fillStyle = css(c);
      g.beginPath();
      g.ellipse(side * x, y, w, h, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  tex.refresh();
  return key;
}

/** Текстура клетки дорожки или забора по маске соседей. */
export function tileKey(scene: Phaser.Scene, t: ItemType, mask: number): string {
  const key = `tile:${t}:${mask}`;
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({}, false);
  const c = CELL / 2;
  if (def(t).kind === 'path') {
    const [edge, face, dot] = PATHS[t]!;
    const half = CELL * 0.27;
    // Сначала тёмный край, потом светлая дорожка: рукава доходят до края клетки, стыка не видно.
    for (const [color, r] of [[edge, half + 6], [face, half]] as const) {
      g.fillStyle(color, 1).fillCircle(c, c, r);
      if (mask & 1) g.fillRect(c - r, 0, r * 2, c);
      if (mask & 2) g.fillRect(c, c - r, c, r * 2);
      if (mask & 4) g.fillRect(c - r, c, r * 2, c);
      if (mask & 8) g.fillRect(0, c - r, c, r * 2);
    }
    if (t === 'stonepath') {
      // Плиты: светлые камни с тёмными швами.
      for (const [x, y, w, h] of [[-0.12, -0.12, 0.22, 0.2], [0.12, -0.1, 0.2, 0.22], [-0.11, 0.12, 0.2, 0.22], [0.12, 0.13, 0.22, 0.2]]) g.fillStyle(dot, 1).fillRoundedRect(c + (x - w / 2) * CELL - 2, c + (y - h / 2) * CELL - 2, w * CELL + 4, h * CELL + 4, 12).fillStyle(0xe8e0d2, 1).fillRoundedRect(c + (x - w / 2) * CELL + 2, c + (y - h / 2) * CELL + 2, w * CELL - 4, h * CELL - 4, 10);
    } else for (const [x, y, w] of [[-0.12, -0.08, 16], [0.1, 0.05, 20], [-0.04, 0.16, 13]]) g.fillStyle(dot, 1).fillEllipse(c + x * CELL, c + y * CELL, w, w * 0.65);
    g.generateTexture(key, CELL, CELL);
  } else {
    // Забор: столб посередине, перекладины к соседям; вертикальные видны сверху — уже и темнее.
    const H = CELL;
    const base = H * 0.72;
    const rail = (x: number, y: number, w: number, h: number, fill: number) => {
      g.fillStyle(OUTLINE, 1).fillRect(x, y - 3, w, h + 6);
      g.fillStyle(fill, 1).fillRect(x, y + 1, w, h - 2);
    };
    const upright = (y: number, h: number) => {
      g.fillStyle(OUTLINE, 1).fillRect(c - 12, y, 24, h);
      g.fillStyle(0xc98a4a, 1).fillRect(c - 8, y, 16, h);
      g.fillStyle(0xe5b070, 1).fillRect(c - 8, y, 6, h);
    };
    if (mask & 1) upright(0, base - 44);
    for (const [bit, x] of [[8, 0], [2, c]] as const) if (mask & bit) for (const y of [base - 48, base - 24]) rail(x, y, c, 13, 0xd99b55);
    g.fillStyle(0x1d3a12, 0.2).fillEllipse(c, base + 2, 44, 14);
    g.fillStyle(OUTLINE, 1).fillRoundedRect(c - 17, base - 70, 34, 72, 8);
    g.fillStyle(0xcf8c4c, 1).fillRoundedRect(c - 13, base - 66, 26, 64, 6);
    g.fillStyle(0xf0c080, 1).fillEllipse(c, base - 60, 22, 11);
    if (mask & 4) upright(base - 40, H - base + 40);
    g.generateTexture(key, CELL, H);
  }
  g.destroy();
  return key;
}
