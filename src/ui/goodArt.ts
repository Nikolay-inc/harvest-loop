// Товары фермы картинкой: культуры — crops/<имя>, продукты — goods/<имя> (лист goods.png); нет картинки — рисунок кодом.
// Строка «вход → выход» — rewardRow.ts. Данные — src/data/goods.ts.

import Phaser from 'phaser';
import type { Seed } from '../data/buildings';
import { isCrop, type Good } from '../data/goods';
import { tk } from '../i18n';
import { ART, artKey, hasArt, isTrainCrop, type Crop } from './art';
import { OUTLINE } from './icons';
import { drawCrop } from './levelArt';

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
  if (isTrainCrop(g)) drawCrop(o, g, 0, 0, size);
  else DRAW[g](new Brush(o, size));
  return o;
}

/** Растение грядки кодом: y — середина рисунка, s — его сторона. */
export function drawPlant(g: Phaser.GameObjects.Graphics, crop: Seed, y: number, s: number) {
  if (isTrainCrop(crop)) drawCrop(g, crop, 0, y, s);
  else DRAW[crop](new Brush(g, s, y / s));
}

/** Рисунок в долях стороны, середина — (0, 0). */
class Brush {
  constructor(private g: Phaser.GameObjects.Graphics, private s: number, private dy = 0) {}
  private get lw() {
    return this.s * 0.055;
  }
  oval(x: number, y: number, w: number, h: number, fill: number) {
    const { g, s, lw } = this;
    y += this.dy;
    g.fillStyle(OUTLINE, 1).fillEllipse(x * s, y * s, w * s + lw, h * s + lw).fillStyle(fill, 1).fillEllipse(x * s, y * s, w * s - lw, h * s - lw);
    return this;
  }
  spot(x: number, y: number, w: number, h: number, fill: number) {
    this.g.fillStyle(fill, 1).fillEllipse(x * this.s, (y + this.dy) * this.s, w * this.s, h * this.s);
    return this;
  }
  box(x: number, y: number, w: number, h: number, fill: number, r = 0.06) {
    const { g, s, lw } = this;
    const at = (k: number, c: number, q: number) => g.fillStyle(c, 1).fillRoundedRect((x - w / 2) * s - k, (y + this.dy - h / 2) * s - k, w * s + 2 * k, h * s + 2 * k, Math.max(1, q * s));
    at(lw / 2, OUTLINE, r + 0.02);
    at(-lw / 2, fill, r);
    return this;
  }
  flat(x: number, y: number, w: number, h: number, fill: number) {
    this.g.fillStyle(fill, 1).fillRect((x - w / 2) * this.s, (y + this.dy - h / 2) * this.s, w * this.s, h * this.s);
    return this;
  }
  tri(p: [number, number, number, number, number, number], fill: number) {
    const v = [0, 2, 4].map((i) => new Phaser.Math.Vector2(p[i] * this.s, (p[i + 1] + this.dy) * this.s));
    this.g.fillStyle(fill, 1).fillPoints(v, true).lineStyle(this.lw, OUTLINE, 1).strokePoints(v, true, true);
    return this;
  }
}

const DRAW: Record<Exclude<GoodPic, Crop>, (b: Brush) => void> = {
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
  // Растения, которые растут только на ферме.
  corn: (b) => b.tri([-0.4, -0.02, -0.06, 0.44, 0.04, 0.1], 0x4caf3c).tri([0.4, -0.02, 0.06, 0.44, -0.04, 0.1], 0x6fcf4a).oval(0, -0.06, 0.34, 0.78, 0xffcf3a).spot(-0.08, -0.26, 0.07, 0.07, 0xffec9a).spot(0.07, -0.26, 0.07, 0.07, 0xdf9f1e).spot(-0.08, -0.12, 0.07, 0.07, 0xdf9f1e).spot(0.07, -0.12, 0.07, 0.07, 0xffec9a).spot(-0.08, 0.02, 0.07, 0.07, 0xffec9a).spot(0.07, 0.02, 0.07, 0.07, 0xdf9f1e).tri([-0.3, 0.12, 0, 0.46, 0.3, 0.12], 0x4caf3c),
  sunflower: (b) => {
    b.box(0, 0.3, 0.05, 0.3, 0x4caf3c).oval(-0.17, 0.3, 0.26, 0.13, 0x6fcf4a).oval(0.17, 0.3, 0.26, 0.13, 0x6fcf4a);
    for (let i = 0; i < 12; i++) b.oval(Math.cos((i * Math.PI) / 6) * 0.27, -0.12 + Math.sin((i * Math.PI) / 6) * 0.27, 0.16, 0.16, i % 2 ? 0xffc928 : 0xffb01e);
    return b.oval(0, -0.12, 0.36, 0.36, 0x7a4b2a).spot(-0.05, -0.17, 0.12, 0.09, 0xa8703f);
  },
  potato: (b) => b.oval(0.14, -0.1, 0.52, 0.46, 0xc98f52).oval(-0.12, 0.14, 0.62, 0.48, 0xdca565).spot(-0.24, 0.04, 0.16, 0.08, 0xf0c890).spot(-0.02, 0.18, 0.05, 0.04, 0x9a6433).spot(-0.22, 0.24, 0.05, 0.04, 0x9a6433).spot(0.24, -0.14, 0.05, 0.04, 0x8d5a2c),
  strawberry: (b) => b.oval(0, -0.04, 0.66, 0.56, 0xf0443e).tri([-0.3, 0.06, 0.3, 0.06, 0, 0.44], 0xf0443e).spot(0, 0.02, 0.52, 0.34, 0xf0443e).spot(-0.14, -0.06, 0.05, 0.07, 0xffe08a).spot(0.12, -0.04, 0.05, 0.07, 0xffe08a).spot(0, 0.1, 0.05, 0.07, 0xffe08a).spot(-0.1, 0.2, 0.05, 0.07, 0xffe08a).spot(0.11, 0.2, 0.05, 0.07, 0xffe08a).tri([-0.28, -0.3, 0.28, -0.3, 0, -0.1], 0x4caf3c).box(0, -0.36, 0.06, 0.14, 0x4caf3c),
  pumpkin: (b) => b.oval(-0.2, 0.06, 0.42, 0.6, 0xf07f1a).oval(0.2, 0.06, 0.42, 0.6, 0xf07f1a).oval(0, 0.06, 0.42, 0.66, 0xff9a2e).spot(-0.06, -0.08, 0.1, 0.2, 0xffc07a).box(0.02, -0.34, 0.1, 0.2, 0x5f8f35),
  grape: (b) => {
    for (const [n, y] of [[4, -0.12], [3, 0.06], [2, 0.23], [1, 0.38]]) for (let i = 0; i < n; i++) b.oval((i - (n - 1) / 2) * 0.2, y, 0.21, 0.21, 0x8a4fd0).spot((i - (n - 1) / 2) * 0.2 - 0.04, y - 0.04, 0.06, 0.05, 0xc9a2f5);
    return b.oval(0.1, -0.32, 0.36, 0.2, 0x5cc24a).box(-0.04, -0.34, 0.05, 0.16, 0x8d5a32);
  },
  pepper: (b) => b.oval(-0.14, 0.06, 0.42, 0.66, 0xe0392e).oval(0.14, 0.06, 0.42, 0.66, 0xe0392e).spot(0, 0.04, 0.4, 0.5, 0xe0392e).spot(-0.18, -0.06, 0.1, 0.24, 0xff8a7a).oval(0, -0.24, 0.3, 0.12, 0x4caf3c).box(0.02, -0.36, 0.08, 0.18, 0x4caf3c),
  rose: (b) => b.box(0, 0.28, 0.05, 0.34, 0x4caf3c).oval(-0.17, 0.28, 0.26, 0.13, 0x6fcf4a).oval(0.17, 0.22, 0.26, 0.13, 0x6fcf4a).oval(0, -0.14, 0.58, 0.54, 0xff7fae).oval(0, -0.18, 0.4, 0.36, 0xff9cc2).oval(0.02, -0.2, 0.2, 0.18, 0xf0558f),
  lavender: (b) => {
    for (const x of [-0.24, 0, 0.24]) {
      b.box(x * 0.6, 0.26, 0.035, 0.4, 0x5a9f4a);
      for (let i = 0; i < 4; i++) b.oval(x * (0.7 + i * 0.12), 0.06 - i * 0.13, 0.17 - i * 0.02, 0.14, i % 2 ? 0xb08cf0 : 0x9468dc);
    }
    return b.box(0, 0.3, 0.34, 0.08, 0xff9cc2);
  },
  // Товары новых построек.
  feather: (b) => b.oval(0.04, -0.08, 0.34, 0.72, 0xffffff).spot(0.06, -0.28, 0.2, 0.26, 0xbfe4f7).box(-0.02, 0.26, 0.04, 0.38, 0xd9c39a).spot(-0.04, 0.06, 0.08, 0.3, 0xe8eef2),
  goat_milk: (b) => b.oval(0, 0.12, 0.66, 0.6, 0xc9784a).box(0, -0.22, 0.34, 0.2, 0xd98a58).oval(0, -0.32, 0.42, 0.14, 0xfffdf6).box(0, -0.13, 0.4, 0.08, 0x45b844).spot(-0.15, 0.06, 0.12, 0.2, 0xe8a87c),
  fluff: (b) => b.oval(-0.16, 0.1, 0.46, 0.42, 0xf0dcc0).oval(0.17, 0.08, 0.46, 0.42, 0xf0dcc0).oval(0, -0.12, 0.5, 0.46, 0xf6e8d2).spot(0, 0.06, 0.56, 0.26, 0xf6e8d2).spot(-0.1, -0.18, 0.18, 0.1, 0xffffff),
  fish: (b) => b.tri([0.16, 0, 0.46, -0.24, 0.46, 0.24], 0xf59a1f).oval(-0.08, 0, 0.72, 0.44, 0x4a9fe0).spot(-0.08, 0.09, 0.5, 0.16, 0xffc07a).tri([-0.1, -0.2, 0.14, -0.2, 0.1, -0.38], 0xf59a1f).spot(-0.28, -0.05, 0.12, 0.12, 0xffffff).spot(-0.3, -0.05, 0.06, 0.06, 0x2a1a10),
  popcorn: (b) => {
    for (const [x, y] of [[-0.24, -0.16], [0.24, -0.16], [0, -0.2], [-0.13, -0.32], [0.13, -0.32]]) b.oval(x, y, 0.27, 0.24, 0xfff3c4);
    return b.box(0, 0.16, 0.62, 0.56, 0xfff6e4).flat(-0.2, 0.16, 0.1, 0.5, 0xe8423f).flat(0, 0.16, 0.1, 0.5, 0xe8423f).flat(0.2, 0.16, 0.1, 0.5, 0xe8423f);
  },
  oil: (b) => b.box(0, 0.12, 0.46, 0.62, 0xffc21f, 0.14).box(0, -0.26, 0.18, 0.24, 0xffd95a).box(0, -0.4, 0.2, 0.1, 0xb9793f).oval(0, 0.14, 0.26, 0.26, 0xfff3dc).spot(0, 0.14, 0.13, 0.13, 0x7a4b2a).spot(-0.15, 0, 0.06, 0.24, 0xffeaa0),
  chips: (b) => b.oval(-0.16, -0.26, 0.3, 0.24, 0xffd76a).oval(0.16, -0.28, 0.3, 0.24, 0xf5c04a).oval(0, -0.34, 0.28, 0.22, 0xffe08a).box(0, 0.12, 0.62, 0.62, 0xf07f1a).flat(0, 0.34, 0.54, 0.07, 0xffc07a).oval(0, 0.08, 0.32, 0.26, 0xffe9b0),
  jam: (b) => b.box(0, 0.12, 0.6, 0.56, 0xe0343a, 0.14).box(0, -0.26, 0.66, 0.18, 0xfff3dc).flat(-0.2, -0.26, 0.09, 0.13, 0xe8534a).flat(0, -0.26, 0.09, 0.13, 0xe8534a).flat(0.2, -0.26, 0.09, 0.13, 0xe8534a).box(0, 0.14, 0.38, 0.24, 0xfff3dc).spot(0, 0.14, 0.14, 0.16, 0xe0343a),
  carrot_juice: (b) => b.box(0.14, -0.3, 0.05, 0.36, 0xe8423f).box(0, 0.1, 0.5, 0.64, 0xdff2f7, 0.08).box(0, 0.16, 0.44, 0.48, 0xff9a2e, 0.06).spot(-0.13, 0.12, 0.07, 0.3, 0xffc98a).oval(-0.2, -0.24, 0.24, 0.24, 0xff8a1f).spot(-0.2, -0.24, 0.1, 0.1, 0xffc07a),
  grape_juice: (b) => b.box(0, 0.12, 0.46, 0.62, 0x8a4fd0, 0.14).box(0, -0.26, 0.18, 0.24, 0xa06fe0).box(0, -0.4, 0.22, 0.1, 0xf0bf25).box(0, 0.14, 0.4, 0.26, 0xfff3dc).spot(-0.06, 0.12, 0.12, 0.12, 0x8a4fd0).spot(0.06, 0.12, 0.12, 0.12, 0x8a4fd0).spot(0, 0.2, 0.12, 0.12, 0x8a4fd0),
  icecream: (b) => b.tri([-0.24, 0.02, 0.24, 0.02, 0, 0.46], 0xe5a14e).oval(-0.12, -0.08, 0.38, 0.34, 0xff9cc2).oval(0.13, -0.08, 0.38, 0.34, 0xfff6e4).oval(0, -0.24, 0.36, 0.32, 0xffb8d2).oval(0.04, -0.4, 0.14, 0.14, 0xe8423f),
  pillow: (b) => b.box(0, 0.02, 0.76, 0.56, 0x9ad4f0, 0.18).spot(-0.14, -0.08, 0.28, 0.14, 0xd2effb).spot(-0.4, -0.27, 0.13, 0.13, 0xf0bf25).spot(0.4, -0.27, 0.13, 0.13, 0xf0bf25).spot(-0.4, 0.31, 0.13, 0.13, 0xf0bf25).spot(0.4, 0.31, 0.13, 0.13, 0xf0bf25),
  hat: (b) => b.oval(0, -0.02, 0.72, 0.66, 0xe8cfa6).flat(-0.12, -0.04, 0.05, 0.4, 0xd0b283).flat(0.12, -0.04, 0.05, 0.4, 0xd0b283).box(0, 0.24, 0.82, 0.24, 0xf6e8d2, 0.1).oval(0, -0.36, 0.28, 0.26, 0xfffaf0),
  pumpkin_soup: (b) => b.oval(-0.2, 0.14, 0.42, 0.5, 0xf07f1a).oval(0.2, 0.14, 0.42, 0.5, 0xf07f1a).oval(0, 0.16, 0.42, 0.54, 0xff9a2e).oval(0, -0.08, 0.72, 0.26, 0xffc45a).spot(0, -0.08, 0.3, 0.07, 0xfff3dc).spot(-0.12, -0.34, 0.07, 0.18, 0xffffff).spot(0.12, -0.36, 0.07, 0.2, 0xffffff),
  fish_dish: (b) => b.oval(0, 0.1, 0.94, 0.56, 0xfdfeff).spot(0, 0.1, 0.74, 0.4, 0xe3ebef).tri([0.12, 0.06, 0.34, -0.08, 0.34, 0.2], 0xc97a3a).oval(-0.06, 0.06, 0.5, 0.26, 0xe39a52).spot(-0.1, 0.02, 0.22, 0.05, 0xf7c78c).oval(-0.24, 0.24, 0.15, 0.12, 0xffd95a).oval(0.14, 0.27, 0.14, 0.1, 0xe0392e),
  pizza: (b) => b.oval(0, 0.02, 0.88, 0.8, 0xd98f45).oval(0, 0.02, 0.7, 0.62, 0xffd23f).spot(-0.16, -0.1, 0.17, 0.15, 0xe0392e).spot(0.15, -0.12, 0.17, 0.15, 0xe0392e).spot(0.02, 0.14, 0.17, 0.15, 0xe0392e).spot(-0.2, 0.16, 0.08, 0.05, 0x4caf3c).spot(0.21, 0.1, 0.08, 0.05, 0x4caf3c),
  bouquet: (b) => b.tri([-0.3, 0, 0.3, 0, 0, 0.46], 0xfff3dc).oval(-0.2, -0.1, 0.32, 0.3, 0xff7fae).oval(0.2, -0.1, 0.32, 0.3, 0xffc928).oval(0, -0.24, 0.34, 0.32, 0xff9cc2).spot(0, -0.24, 0.13, 0.12, 0xf0558f).spot(-0.2, -0.1, 0.12, 0.11, 0xf0558f).spot(0.2, -0.1, 0.14, 0.13, 0x7a4b2a).box(0, 0.16, 0.24, 0.08, 0xe8423f),
  perfume: (b) => b.box(0, 0.16, 0.6, 0.46, 0xb99af5, 0.14).box(0, -0.12, 0.2, 0.1, 0xf0bf25).oval(0, -0.27, 0.24, 0.24, 0xf7d76a).spot(-0.14, 0.12, 0.1, 0.26, 0xe3d6ff).spot(0.08, 0.2, 0.16, 0.14, 0x9468dc),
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
