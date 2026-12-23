// Рисунки дикой земли: картинки wild_*.png (map/tree_oak, map/stump…), куст и камень — farm_land. Нет картинки — яблоня без
// яблок (farm_start) или рисунок кодом, один раз в текстуру `wild:<имя>`.

import type Phaser from 'phaser';
import type { Wild } from '../farm/wild';
import { ART, artBox, artKey, hasArt } from './art';
import { drawForestTree } from './farmArt';
import { OUTLINE } from './icons';
import { CELL } from './itemArt';

/** Ширина предмета в клетках. */
const WIDTH: Record<Wild, number> = { tree_oak: 1.4, tree_pine: 1.05, tree_birch: 1.1, stump: 0.6, grass_tall: 0.62, log: 0.95, mushrooms: 0.5, rocks: 0.72, bush: 0.72 };
/** Чем заменить, пока листа нет: деревья — яблоня без яблок в трёх оттенках. */
const TREE = 'wild:tree';
const TINT: Partial<Record<Wild, number>> = { tree_oak: 0xffffff, tree_pine: 0xa9d6a4, tree_birch: 0xf4ffb8 };

/** Яблоня без яблок: красное в кроне становится листвой той же яркости. */
function plainTree(scene: Phaser.Scene): boolean {
  if (!hasArt(scene, ART.building('tree_apple'))) return false;
  if (scene.textures.exists(TREE)) return true;
  const src = scene.textures.get(artKey(ART.building('tree_apple'))).getSourceImage() as HTMLImageElement;
  const tex = scene.textures.createCanvas(TREE, src.width, src.height)!;
  const c = tex.getContext();
  c.drawImage(src, 0, 0);
  const crown = c.getImageData(0, 0, src.width, Math.round(src.height * 0.56));
  const px = crown.data;
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
    if (r < 70 || r < g * 1.25) continue;
    const l = (r + g + b) / 3;
    px[i] = l * 0.75;
    px[i + 1] = Math.min(255, l * 1.45);
    px[i + 2] = l * 0.2;
  }
  c.putImageData(crown, 0, 0);
  tex.refresh();
  return true;
}

type G = Phaser.GameObjects.Graphics;
const oval = (g: G, x: number, y: number, w: number, h: number, c: number, lw = 4) => g.fillStyle(OUTLINE, 1).fillEllipse(x, y, w + lw * 2, h + lw * 2).fillStyle(c, 1).fillEllipse(x, y, w, h);
const shade = (g: G, w: number) => g.fillStyle(0x1d3a12, 0.22).fillEllipse(64, 116, w, 18);
/** Кодом: холст 128×128, низ — 120. */
const DRAW: Record<Wild, (g: G) => void> = {
  tree_oak: (g) => drawForestTree(g, 64, 118, 48, 0x6cbd4e, 0x408d38),
  tree_pine: (g) => {
    shade(g, 70);
    g.fillStyle(OUTLINE, 1).fillRect(54, 92, 20, 28).fillStyle(0x7a4b2a, 1).fillRect(58, 92, 12, 24);
    for (const [y, w, c] of [[98, 88, 0x347a32], [70, 70, 0x3f8f3a], [44, 50, 0x56a646]]) {
      g.fillStyle(OUTLINE, 1).fillTriangle(64, y - 44, 64 - w / 2 - 5, y + 4, 64 + w / 2 + 5, y + 4);
      g.fillStyle(c, 1).fillTriangle(64, y - 36, 64 - w / 2 + 2, y, 64 + w / 2 - 2, y);
    }
  },
  tree_birch: (g) => {
    drawForestTree(g, 64, 118, 44, 0xa6d95a, 0x74b43e);
    g.fillStyle(OUTLINE, 1).fillRect(56, 88, 16, 32).fillStyle(0xf6f0e2, 1).fillRect(59, 88, 10, 29).fillStyle(0x4a4038, 1).fillRect(59, 96, 5, 3).fillRect(64, 105, 5, 3);
  },
  stump: (g) => {
    shade(g, 104);
    g.fillStyle(OUTLINE, 1).fillRoundedRect(24, 62, 80, 58, 14).fillStyle(0x8d5a32, 1).fillRoundedRect(29, 66, 70, 50, 11);
    g.fillStyle(0x6f4324, 1).fillRect(44, 84, 5, 28).fillRect(74, 88, 5, 24);
    oval(g, 64, 64, 74, 34, 0xe2ad6b);
    g.lineStyle(4, 0xb9793f, 1).strokeEllipse(64, 64, 48, 20).strokeEllipse(64, 64, 22, 9);
  },
  grass_tall: (g) => {
    for (const [x, h, d] of [[24, 56, -14], [42, 78, -8], [60, 92, 2], [80, 80, 9], [100, 58, 15]]) g.fillStyle(0x3f8f2f, 1).fillTriangle(x - 9, 118, x + 9, 118, x + d, 118 - h).fillStyle(0x7cc94a, 1).fillTriangle(x - 4, 116, x + 6, 116, x + d, 122 - h);
  },
  log: (g) => {
    shade(g, 124);
    g.fillStyle(OUTLINE, 1).fillRoundedRect(6, 74, 108, 44, 20).fillStyle(0x9a6238, 1).fillRoundedRect(11, 79, 98, 34, 15);
    g.fillStyle(0x7d4b28, 1).fillRect(24, 90, 34, 4).fillRect(44, 102, 40, 4).fillStyle(0x6fb544, 1).fillEllipse(44, 80, 40, 10);
    oval(g, 104, 96, 28, 36, 0xe2ad6b);
    g.lineStyle(3, 0xb9793f, 1).strokeEllipse(104, 96, 14, 19);
  },
  mushrooms: (g) => {
    for (const [x, y, k] of [[42, 118, 1], [86, 116, 0.75]]) {
      g.fillStyle(OUTLINE, 1).fillRoundedRect(x - 13 * k, y - 44 * k, 26 * k, 46 * k, 8).fillStyle(0xfff1d6, 1).fillRoundedRect(x - 9 * k, y - 42 * k, 18 * k, 40 * k, 6);
      g.fillStyle(OUTLINE, 1).slice(x, y - 36 * k, 38 * k, Math.PI, 0).fillPath().fillStyle(0xe8423f, 1).slice(x, y - 39 * k, 32 * k, Math.PI, 0).fillPath();
      g.fillStyle(0xffffff, 1).fillCircle(x - 13 * k, y - 50 * k, 5 * k).fillCircle(x + 10 * k, y - 54 * k, 6 * k);
    }
  },
  rocks: (g) => {
    shade(g, 112);
    oval(g, 48, 92, 68, 50, 0xa9a39a);
    oval(g, 88, 102, 44, 32, 0x968f86);
    g.fillStyle(0xcfc9bf, 1).fillEllipse(40, 80, 32, 14).fillEllipse(84, 94, 18, 8);
  },
  bush: (g) => {
    shade(g, 104);
    for (const [x, y, r] of [[38, 92, 27], [90, 92, 27], [64, 78, 34]]) g.fillStyle(OUTLINE, 1).fillCircle(x, y, r + 4);
    for (const [x, y, r] of [[38, 92, 27], [90, 92, 27], [64, 78, 34]]) g.fillStyle(0x4f9c40, 1).fillCircle(x, y, r).fillStyle(0x7cc756, 1).fillCircle(x - 6, y - 8, r * 0.55);
  },
};

export function addWild(scene: Phaser.Scene, kind: Wild, x: number, y: number, k: number, flip: boolean): Phaser.GameObjects.Image {
  const name = [`map/${kind}`, kind === 'rocks' ? ART.map('rock') : null].find((n) => n && hasArt(scene, n));
  const tint = !name && plainTree(scene) ? TINT[kind] : undefined;
  const key = name ? artKey(name) : tint ? TREE : `wild:${kind}`;
  if (!name && !tint && !scene.textures.exists(key)) {
    const g = scene.make.graphics({}, false);
    DRAW[kind](g);
    g.generateTexture(key, 128, 128);
    g.destroy();
  }
  // Ширина и низ — по непрозрачной части: тень и поля картинки не в счёт.
  const [l, , r, b] = name ? artBox(name) : [0, 0, 1, 0.94];
  const ox = (l + r) / 2;
  const img = scene.add.image(x, y, key).setOrigin(flip ? 1 - ox : ox, b).setFlipX(flip);
  if (tint) img.setTint(tint);
  return img.setScale((WIDTH[kind] * k * CELL) / (img.width * (r - l)));
}
