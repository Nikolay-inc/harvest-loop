// Товары фермы картинкой: культуры — crops/<имя>, продукты — goods/<имя> (лист goods.png); нет картинки — рисунок кодом.
// Здесь же строка «вход → выход» для магазина и панелей. Данные — src/data/goods.ts.

import Phaser from 'phaser';
import { isCrop, type Good } from '../data/goods';
import { tk } from '../i18n';
import { ART, artKey, hasArt } from './art';
import { OUTLINE } from './icons';
import { labelStyle } from './kit';
import { drawCrop } from './levelArt';
import { TYPE } from './typo';

/** Кроме товаров на листе — ящик, полный амбар и листок заказа. */
export type GoodPic = Good | 'crate' | 'barn_full';
type Pic = Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;

export const goodName = (g: Good) => tk(isCrop(g) ? `crop_${g}` : `good_${g}`);

export function addGood(scene: Phaser.Scene, x: number, y: number, g: GoodPic, size: number): Pic {
  const extra = g === 'crate' || g === 'barn_full';
  const name = !extra && isCrop(g) ? ART.crop(g) : ART.good(g);
  if (hasArt(scene, name)) {
    const img = scene.add.image(x, y, artKey(name));
    return img.setScale(size / Math.max(img.width, img.height));
  }
  const o = scene.add.graphics({ x, y });
  if (!extra && isCrop(g)) drawCrop(o, g, 0, 0, size);
  else DRAW[g as keyof typeof DRAW](new Brush(o, size));
  return o;
}

/** Рисунок в долях стороны, середина — (0, 0). */
class Brush {
  constructor(private g: Phaser.GameObjects.Graphics, private s: number) {}
  private get lw() {
    return this.s * 0.055;
  }
  oval(x: number, y: number, w: number, h: number, fill: number) {
    const { g, s, lw } = this;
    g.fillStyle(OUTLINE, 1).fillEllipse(x * s, y * s, w * s + lw, h * s + lw).fillStyle(fill, 1).fillEllipse(x * s, y * s, w * s - lw, h * s - lw);
    return this;
  }
  spot(x: number, y: number, w: number, h: number, fill: number) {
    this.g.fillStyle(fill, 1).fillEllipse(x * this.s, y * this.s, w * this.s, h * this.s);
    return this;
  }
  box(x: number, y: number, w: number, h: number, fill: number, r = 0.06) {
    const { g, s, lw } = this;
    const at = (k: number, c: number, q: number) => g.fillStyle(c, 1).fillRoundedRect((x - w / 2) * s - k, (y - h / 2) * s - k, w * s + 2 * k, h * s + 2 * k, Math.max(1, q * s));
    at(lw / 2, OUTLINE, r + 0.02);
    at(-lw / 2, fill, r);
    return this;
  }
  flat(x: number, y: number, w: number, h: number, fill: number) {
    this.g.fillStyle(fill, 1).fillRect((x - w / 2) * this.s, (y - h / 2) * this.s, w * this.s, h * this.s);
    return this;
  }
  tri(p: [number, number, number, number, number, number], fill: number) {
    const v = [0, 2, 4].map((i) => new Phaser.Math.Vector2(p[i] * this.s, p[i + 1] * this.s));
    this.g.fillStyle(fill, 1).fillPoints(v, true).lineStyle(this.lw, OUTLINE, 1).strokePoints(v, true, true);
    return this;
  }
}

const DRAW: Record<Exclude<GoodPic, 'carrot' | 'cabbage' | 'wheat' | 'tomato' | 'eggplant' | 'blueberry'>, (b: Brush) => void> = {
  egg: (b) => b.oval(0, 0.02, 0.62, 0.78, 0xfff3dc).spot(-0.1, -0.14, 0.16, 0.22, 0xffffff),
  milk: (b) => b.box(0, 0.1, 0.56, 0.62, 0xc9d3d9, 0.12).box(0, -0.3, 0.34, 0.16, 0xdfe6ea).box(0, -0.4, 0.46, 0.09, 0xaab6bd).flat(-0.14, 0.1, 0.07, 0.4, 0xf0f5f7),
  wool: (b) => b.oval(-0.18, 0.08, 0.5, 0.46, 0xfffaf0).oval(0.18, 0.08, 0.5, 0.46, 0xfffaf0).oval(0, -0.12, 0.54, 0.48, 0xfffaf0).spot(0, 0.08, 0.6, 0.3, 0xfffaf0).spot(-0.08, -0.16, 0.2, 0.12, 0xffffff),
  bread: (b) => b.oval(0, 0.05, 0.86, 0.52, 0xe0a04a).spot(-0.22, -0.02, 0.09, 0.26, 0xf8dca0).spot(0, -0.04, 0.09, 0.28, 0xf8dca0).spot(0.22, -0.02, 0.09, 0.26, 0xf8dca0),
  honey: (b) => b.box(0, 0.08, 0.62, 0.6, 0xf5a623, 0.16).box(0, -0.29, 0.52, 0.15, 0xb9793f).box(0, 0.1, 0.4, 0.24, 0xfff3dc),
  truffle: (b) => b.oval(-0.06, 0.04, 0.68, 0.6, 0x5d4334).oval(0.22, 0.16, 0.36, 0.32, 0x5d4334).spot(-0.16, -0.08, 0.16, 0.1, 0x85644f).spot(0.04, 0.12, 0.1, 0.07, 0x85644f),
  flour: (b) => b.box(0, 0.08, 0.6, 0.68, 0xf4e6c8, 0.14).box(0, -0.29, 0.44, 0.12, 0xe3cfa4).spot(0, 0.12, 0.12, 0.3, 0xf0bf25).spot(-0.09, 0.08, 0.1, 0.16, 0xf0bf25).spot(0.09, 0.08, 0.1, 0.16, 0xf0bf25),
  pie: (b) => b.oval(0, 0.12, 0.88, 0.5, 0xc98a4a).oval(0, 0.02, 0.8, 0.44, 0xf0bd6a).spot(-0.16, 0, 0.16, 0.12, 0x5a5fc0).spot(0.14, 0.04, 0.16, 0.12, 0x5a5fc0).spot(0, -0.1, 0.14, 0.09, 0x5a5fc0),
  cake: (b) => b.box(0, 0.14, 0.76, 0.44, 0xe79a4e).flat(0, 0.14, 0.66, 0.07, 0xfff3dc).box(0, -0.12, 0.76, 0.18, 0xfff8ea).tri([-0.08, -0.4, 0.08, -0.4, 0, -0.16], 0xff8a1f),
  milk_bottle: (b) => b.box(0, 0.12, 0.44, 0.62, 0xfdfeff, 0.14).box(0, -0.26, 0.24, 0.22, 0xfdfeff).box(0, -0.38, 0.3, 0.1, 0x3b78e0).box(0, 0.14, 0.42, 0.2, 0x8fd0e8, 0.02),
  butter: (b) => b.oval(0, 0.24, 0.92, 0.26, 0xdfe6ea).box(0, 0.05, 0.64, 0.34, 0xffd94a).flat(0, -0.05, 0.54, 0.08, 0xffee9a),
  sweater: (b) => b.box(-0.32, 0.04, 0.2, 0.5, 0xd8433c).box(0.32, 0.04, 0.2, 0.5, 0xd8433c).box(0, 0.05, 0.54, 0.68, 0xe8534a).flat(0, 0.02, 0.46, 0.1, 0xfff3dc).box(0, -0.3, 0.26, 0.11, 0xfff3dc),
  cheese: (b) => b.tri([-0.42, 0.02, 0.42, 0.02, 0.2, -0.32], 0xffe27a).box(0, 0.18, 0.84, 0.34, 0xffcf3a, 0.03).spot(-0.2, 0.16, 0.14, 0.12, 0xdc9a1e).spot(0.12, 0.22, 0.17, 0.13, 0xdc9a1e),
  crate: (b) => b.box(0, 0.06, 0.82, 0.62, 0xd99b55, 0.04).flat(0, 0.06, 0.72, 0.045, OUTLINE).flat(-0.3, 0.06, 0.07, 0.52, 0xb9793f).flat(0.3, 0.06, 0.07, 0.52, 0xb9793f),
  barn_full: (b) => b.box(0, 0.16, 0.7, 0.5, 0xd9483b).tri([-0.46, -0.06, 0.46, -0.06, 0, -0.42], 0x8f3a2e).box(0, 0.22, 0.34, 0.36, 0xffe0a0).spot(-0.06, 0.26, 0.14, 0.14, 0xff8a1f).spot(0.07, 0.28, 0.14, 0.14, 0x45b844),
};

/** Стрелка «превращается в». */
export function addArrow(scene: Phaser.Scene, x: number, y: number, s: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.fillStyle(OUTLINE, 1).fillRect(-s * 0.5, -s * 0.14, s * 0.55, s * 0.28).fillTriangle(0, -s * 0.42, 0, s * 0.42, s * 0.5, 0);
  g.fillStyle(0xf59a1f, 1).fillRect(-s * 0.42, -s * 0.06, s * 0.5, s * 0.12).fillTriangle(s * 0.08, -s * 0.24, s * 0.08, s * 0.24, s * 0.37, 0);
  return g;
}

/** Строка «вход → выход»: значки с числами; не шире max. Без входа (пасека) — просто выход. */
export function addFlow(scene: Phaser.Scene, x: number, y: number, ins: readonly (readonly [Good, number])[], out: readonly [Good, number], size: number, max: number): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  let w = 0;
  const item = ([g, n]: readonly [Good, number], first: boolean) => {
    if (!first) w += size * 0.12;
    c.add(addGood(scene, w + size / 2, 0, g, size));
    w += size;
    if (n > 1) {
      const o = scene.add.text(w - size * 0.16, size * 0.3, `×${n}`, labelStyle(Math.max(TYPE.caption, size * 0.4))).setOrigin(0.3, 0.5);
      c.add(o);
      w = Math.max(w, o.x + o.width * 0.7);
    }
  };
  ins.forEach((q, i) => item(q, !i));
  if (ins.length) {
    const s = size * 0.5;
    c.add(addArrow(scene, w + size * 0.12 + s / 2, 0, s));
    w += s + size * 0.24;
  }
  item(out, true);
  for (const o of c.list) (o as Phaser.GameObjects.Image).x -= w / 2;
  if (w > max) c.setScale(max / w);
  return c;
}
