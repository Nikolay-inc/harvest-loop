// Уровень кодом по ключевому кадру docs/art-ref/key_level.png (этап 1Б.3): грядки и культуры, деревянная рамка
// поля, песочная дорога, навес, гравийный двор, поезда сверху (трактор и прицепы, поворот на 4 стороны).
// Есть картинки листов crops / beds / tractors / trailers / tex_road / tex_gravel — рисуется ими, иначе кодом
// в той же стилистике: тёмно-коричневый контур, мягкая светотень, тёплый свет сверху слева.

import Phaser from 'phaser';
import { ART, artKey, hasArt, type Crop } from './art';
import { repaintGreen } from './repaint';
import { OUTLINE } from './icons';
import { rng } from './kit';
import { isTractor, type TractorId } from '../data/tractors';
import type { Dir, Load, TrainView } from '../level/trains';
import type { LevelLayout } from './levelLayout';
import { C } from './theme';
import { addSkin } from './tractorSkins';

/** Цвета культур из брифа стиля (docs/ART.md) — ими же красятся поезда. */
export const CROP_COLOR: Record<Crop, number> = {
  carrot: 0xff8a1f,
  cabbage: 0x45b844,
  wheat: 0xf0bf25,
  tomato: 0xe8423f,
  eggplant: 0x8a4fd0,
  blueberry: 0x3b78e0,
};

const V = (x: number, y: number) => new Phaser.Math.Vector2(x, y);
const shade = (c: number, k: number) => Phaser.Display.Color.ValueToColor(c).darken(k).color;
const tint = (c: number, k: number) => Phaser.Display.Color.ValueToColor(c).lighten(k).color;

/** Точки эллипса с поворотом (у Graphics нет повёрнутого эллипса). */
function ellipse(cx: number, cy: number, rx: number, ry: number, rot = 0, n = 22) {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    return V(cx + x * c - y * s, cy + x * s + y * c);
  });
}

function blob(g: Phaser.GameObjects.Graphics, pts: Phaser.Math.Vector2[], fill: number, lw: number) {
  g.fillStyle(fill, 1).fillPoints(pts, true);
  g.lineStyle(lw, OUTLINE, 1).strokePoints(pts, true);
}

/** Культура кодом в квадрате s × s вокруг (x, y). */
export function drawCrop(g: Phaser.GameObjects.Graphics, crop: Crop, x: number, y: number, s: number) {
  const lw = Math.max(1.5, s * 0.035);
  const leaf = 0x4caf3c;
  switch (crop) {
    case 'carrot': {
      for (const a of [-0.55, 0, 0.55]) blob(g, ellipse(x + Math.sin(a) * s * 0.17, y - s * 0.25 - Math.cos(a) * s * 0.1, s * 0.08, s * 0.2, a), a ? leaf : 0x6fcf4a, lw);
      const r = s * 0.2;
      const top = y - s * 0.1;
      const root = [...Array.from({ length: 9 }, (_, i) => V(x + Math.cos(Math.PI + (i / 8) * Math.PI) * r, top + Math.sin(Math.PI + (i / 8) * Math.PI) * r * 0.7)), V(x + s * 0.04, y + s * 0.42), V(x - s * 0.04, y + s * 0.42)];
      blob(g, root, CROP_COLOR.carrot, lw);
      g.fillStyle(0xffc07a, 0.8).fillEllipse(x - r * 0.45, top + s * 0.02, r * 0.35, r * 0.8);
      g.lineStyle(lw, 0xc9650f, 1).lineBetween(x - s * 0.08, y + s * 0.06, x + s * 0.02, y + s * 0.06).lineBetween(x - s * 0.02, y + s * 0.2, x + s * 0.06, y + s * 0.2);
      return;
    }
    case 'cabbage': {
      blob(g, ellipse(x, y + s * 0.02, s * 0.42, s * 0.38), 0x2f8f3a, lw);
      g.fillStyle(0x5cc24a, 1).fillEllipse(x, y - s * 0.02, s * 0.66, s * 0.58);
      g.fillStyle(0xa7e57a, 1).fillEllipse(x - s * 0.02, y - s * 0.06, s * 0.36, s * 0.3);
      g.lineStyle(lw, 0x2f8f3a, 0.9);
      for (const a of [-2.4, -1.6, -0.8, 0.2, 2.9]) g.lineBetween(x, y - s * 0.04, x + Math.cos(a) * s * 0.3, y - s * 0.04 + Math.sin(a) * s * 0.26);
      g.fillStyle(0xffffff, 0.45).fillEllipse(x - s * 0.14, y - s * 0.16, s * 0.14, s * 0.07);
      return;
    }
    case 'wheat': {
      const base = V(x, y + s * 0.42);
      for (const a of [-0.38, 0.38, 0]) {
        const len = a ? s * 0.72 : s * 0.82;
        const tx = base.x + Math.sin(a) * len;
        const ty = base.y - Math.cos(a) * len;
        g.lineStyle(s * 0.07, OUTLINE, 1).lineBetween(base.x, base.y, tx, ty);
        g.lineStyle(s * 0.035, 0xc9962a, 1).lineBetween(base.x, base.y, tx, ty);
        for (let i = 0; i < 4; i++) {
          const t = 0.5 + i * 0.13;
          const cx = base.x + (tx - base.x) * t;
          const cy = base.y + (ty - base.y) * t;
          for (const side of [-1, 1]) blob(g, ellipse(cx + side * Math.cos(a) * s * 0.06, cy + side * Math.sin(a) * s * 0.06, s * 0.05, s * 0.085, a + side * 0.5, 12), CROP_COLOR.wheat, lw * 0.8);
        }
        blob(g, ellipse(tx, ty, s * 0.045, s * 0.08, a, 12), 0xffe27a, lw * 0.8);
      }
      return;
    }
    case 'tomato': {
      for (const [dx, dy, r] of [
        [-0.15, 0.08, 0.23],
        [0.16, 0.04, 0.24],
      ] as const) {
        const cx = x + dx * s;
        const cy = y + dy * s;
        blob(g, ellipse(cx, cy, r * s, r * s * 0.92), CROP_COLOR.tomato, lw);
        g.fillStyle(0xffffff, 0.6).fillEllipse(cx - r * s * 0.4, cy - r * s * 0.35, r * s * 0.4, r * s * 0.25);
        for (let i = 0; i < 5; i++) {
          const a = -Math.PI / 2 + (i / 5) * Math.PI * 2;
          g.fillStyle(leaf, 1).fillTriangle(cx, cy - r * s * 0.75, cx + Math.cos(a) * r * s * 0.5, cy - r * s * 0.75 + Math.sin(a) * r * s * 0.35, cx + Math.cos(a + 0.6) * r * s * 0.2, cy - r * s * 0.75 + Math.sin(a + 0.6) * r * s * 0.15);
        }
      }
      return;
    }
    case 'eggplant': {
      blob(g, ellipse(x + s * 0.04, y + s * 0.06, s * 0.2, s * 0.36, -0.45), CROP_COLOR.eggplant, lw);
      g.fillStyle(0xc49bff, 0.7).fillPoints(ellipse(x - s * 0.06, y + s * 0.02, s * 0.05, s * 0.2, -0.45, 12), true);
      const cap = [V(x + s * 0.08, y - s * 0.34), V(x + s * 0.32, y - s * 0.22), V(x + s * 0.16, y - s * 0.12), V(x + s * 0.02, y - s * 0.02), V(x - s * 0.06, y - s * 0.2)];
      blob(g, cap, leaf, lw);
      g.lineStyle(s * 0.06, OUTLINE, 1).lineBetween(x + s * 0.14, y - s * 0.26, x + s * 0.24, y - s * 0.42);
      g.lineStyle(s * 0.035, 0x6b8f3a, 1).lineBetween(x + s * 0.14, y - s * 0.26, x + s * 0.24, y - s * 0.42);
      return;
    }
    case 'blueberry': {
      for (const a of [-0.7, 0.7]) blob(g, ellipse(x + Math.sin(a) * s * 0.26, y - s * 0.26, s * 0.09, s * 0.18, a), leaf, lw);
      for (const [dx, dy] of [
        [-0.17, -0.02],
        [0.15, -0.05],
        [0, 0.13],
        [-0.2, 0.24],
        [0.2, 0.22],
      ] as const) {
        const cx = x + dx * s;
        const cy = y + dy * s;
        blob(g, ellipse(cx, cy, s * 0.15, s * 0.15, 0, 16), CROP_COLOR.blueberry, lw);
        g.fillStyle(0x24508f, 1).fillCircle(cx + s * 0.02, cy - s * 0.04, s * 0.04);
        g.fillStyle(0xffffff, 0.55).fillCircle(cx - s * 0.06, cy - s * 0.06, s * 0.03);
      }
      return;
    }
  }
}

/** Грядка кодом: мягкий земляной квадрат с комочками (alt — чуть другой оттенок для шахматки). */
export function drawBed(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number, alt: boolean, seed: number) {
  const m = s * 0.06;
  g.fillStyle(C.soilDark, 1).fillRoundedRect(x + m, y + m, s - 2 * m, s - 2 * m, s * 0.14);
  g.fillStyle(alt ? 0x75492a : C.soil, 1).fillRoundedRect(x + m, y + m, s - 2 * m, s - 2 * m - s * 0.06, s * 0.14);
  const rand = rng(seed);
  for (let i = 0; i < 5; i++) g.fillStyle(rand() < 0.5 ? 0x8a5a36 : C.soilDark, 0.8).fillCircle(x + m * 2 + rand() * (s - m * 4), y + m * 2 + rand() * (s - m * 5), s * (0.03 + rand() * 0.03));
}

/** Поле: тёмная земля в деревянной рамке со столбиками по углам, грядки, культуры. null — пустая клетка. */
export interface FieldView {
  box: Phaser.GameObjects.Container;
  /** Культура в клетке [ряд][столбец] — отдельный объект (центр клетки), чтобы сцена могла его забрать. */
  crops: (FieldObject | null)[][];
  /** Стога поверх грядок [ряд][столбец]. */
  hay: (FieldObject | null)[][];
}

export type FieldObject = Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
/** Что лежит в клетке поля: культура, сорняк; тыква — в левой верхней из своих четырёх клеток, остальные — null. */
export type FieldItem = Crop | 'weed' | 'pumpkin';

/** Сорняк, тыква или стог: картинка листа crops, иначе кодом. s — сторона квадрата. */
export function addExtra(scene: Phaser.Scene, kind: 'weed' | 'pumpkin' | 'haystack', x: number, y: number, s: number): FieldObject {
  if (hasArt(scene, ART.crop(kind))) return fitImage(scene, x, y, ART.crop(kind), s);
  const g = scene.add.graphics({ x, y });
  if (kind === 'weed') {
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + (i - 3) * 0.42;
      const [tx, ty] = [Math.cos(a) * s * 0.44, s * 0.3 + Math.sin(a) * s * 0.7];
      g.lineStyle(s * 0.16, OUTLINE, 1).lineBetween(0, s * 0.3, tx, ty);
      g.lineStyle(s * 0.09, i % 2 ? 0x4f9a2f : 0x78c043, 1).lineBetween(0, s * 0.3, tx, ty);
    }
  } else if (kind === 'pumpkin') {
    g.fillStyle(OUTLINE, 1).fillEllipse(0, s * 0.04, s * 0.96, s * 0.82);
    for (const [dx, w, c] of [[-0.24, 0.42, 0xe8761a], [0.24, 0.42, 0xe8761a], [0, 0.46, 0xff9a30]] as const) g.fillStyle(c, 1).fillEllipse(dx * s, s * 0.04, w * s, s * 0.74);
    g.fillStyle(0x5a8f3a, 1).fillRoundedRect(-s * 0.05, -s * 0.46, s * 0.1, s * 0.18, s * 0.03);
  } else {
    g.fillStyle(OUTLINE, 1).fillCircle(0, 0, s * 0.47);
    g.fillStyle(0xe8b93a, 1).fillCircle(0, 0, s * 0.43);
    const rand = rng(9);
    for (let i = 0; i < 26; i++) {
      const [a, r] = [rand() * 6.28, rand() * s * 0.34];
      const [hx, hy] = [Math.cos(a) * r, Math.sin(a) * r];
      g.lineStyle(s * 0.03, rand() < 0.5 ? 0xc8922a : 0xffe08a, 1).lineBetween(hx, hy, hx + (rand() - 0.5) * s * 0.2, hy + s * 0.1);
    }
  }
  return g;
}

/** Культура или тыква в точке: картинка листа crops, иначе кодом. s — сторона квадрата. */
export function addCropIcon(scene: Phaser.Scene, crop: FieldItem, x: number, y: number, s: number): FieldObject {
  if (crop === 'weed' || crop === 'pumpkin') return addExtra(scene, crop, x, y, s);
  if (hasArt(scene, ART.crop(crop))) return fitImage(scene, x, y, ART.crop(crop), s);
  const g = scene.add.graphics({ x, y });
  drawCrop(g, crop, 0, 0, s);
  return g;
}

export function addField(scene: Phaser.Scene, l: LevelLayout, grid: (FieldItem | null)[][], hayAt: [number, number][] = []): FieldView {
  const c = scene.add.container(0, 0);
  const g = scene.add.graphics();
  const { frame: f, field } = l;
  const t = f.t;
  // Рамка-бревно: контур, тёмное и светлое дерево, блик.
  g.fillStyle(0x000000, 0.22).fillRoundedRect(f.x, f.y + t * 0.6, f.w, f.h, t * 1.6);
  g.fillStyle(OUTLINE, 1).fillRoundedRect(f.x, f.y, f.w, f.h, t * 1.6);
  g.fillStyle(0xa8642c, 1).fillRoundedRect(f.x + 3, f.y + 3, f.w - 6, f.h - 6, t * 1.4);
  g.fillStyle(0xd99b55, 1).fillRoundedRect(f.x + 3, f.y + 3, f.w - 6, f.h - 6 - t * 0.35, t * 1.4);
  g.fillStyle(0xffffff, 0.22).fillRoundedRect(f.x + t, f.y + 4, f.w - 2 * t, t * 0.3, t * 0.15);
  g.fillStyle(OUTLINE, 1).fillRect(field.x - 2, field.y - 2, field.cell * field.n + 4, field.cell * field.n + 4);
  g.fillStyle(C.soilDark, 1).fillRect(field.x, field.y, field.cell * field.n, field.cell * field.n);
  c.add(g);
  const useArt = hasArt(scene, ART.bed(false, false));
  const cropArt = CROP_ART(scene);
  const crops: FieldView['crops'] = [];
  const cropLayer: Phaser.GameObjects.GameObject[] = [];
  for (let r = 0; r < field.n; r++) {
    crops.push([]);
    for (let k = 0; k < field.n; k++) {
      const x = field.x + k * field.cell;
      const y = field.y + r * field.cell;
      const alt = (r + k) % 2 === 1;
      if (useArt) c.add(scene.add.image(x + field.cell / 2, y + field.cell / 2, artKey(ART.bed(false, alt))).setDisplaySize(field.cell, field.cell));
      else drawBed(g, x, y, field.cell, alt, r * 31 + k * 7 + 1);
      const crop = grid[r]?.[k];
      if (!crop) {
        crops[r].push(null);
        continue;
      }
      let obj: FieldObject;
      if (crop === 'weed') obj = addExtra(scene, 'weed', x + field.cell / 2, y + field.cell / 2, field.cell * 0.86);
      else if (crop === 'pumpkin') obj = addExtra(scene, 'pumpkin', x + field.cell, y + field.cell, field.cell * 1.8);
      else if (cropArt) obj = fitImage(scene, x + field.cell / 2, y + field.cell / 2, ART.crop(crop), field.cell * 0.82);
      else {
        obj = scene.add.graphics({ x: x + field.cell / 2, y: y + field.cell / 2 });
        drawCrop(obj, crop, 0, 0, field.cell * 0.84);
      }
      crops[r].push(obj);
      cropLayer.push(obj);
    }
  }
  c.add(cropLayer);
  const hay: FieldView['hay'] = crops.map((row) => row.map(() => null));
  for (const [k, r] of hayAt) {
    const stack = addExtra(scene, 'haystack', field.x + (k + 0.5) * field.cell, field.y + (r + 0.5) * field.cell, field.cell * 0.94);
    hay[r][k] = stack;
    c.add(stack);
  }
  // Столбики по углам с болтом.
  const post = scene.add.graphics();
  for (const [px, py] of [
    [f.x + t, f.y + t],
    [f.x + f.w - t, f.y + t],
    [f.x + t, f.y + f.h - t],
    [f.x + f.w - t, f.y + f.h - t],
  ]) {
    post.fillStyle(OUTLINE, 1).fillCircle(px, py, t * 1.45);
    post.fillStyle(0xb8743a, 1).fillCircle(px, py, t * 1.2);
    post.fillStyle(0xe2ad6b, 1).fillCircle(px, py - t * 0.1, t * 0.95);
    post.lineStyle(2, 0xb8743a, 1).strokeCircle(px, py - t * 0.1, t * 0.55);
    post.fillStyle(0x8a929b, 1).fillCircle(px, py - t * 0.1, t * 0.28);
  }
  c.add(post);
  return { box: c, crops, hay };
}

const CROP_ART = (scene: Phaser.Scene) => hasArt(scene, ART.crop('carrot'));

/** Картинка, вписанная в квадрат size. */
function fitImage(scene: Phaser.Scene, x: number, y: number, name: string, size: number): Phaser.GameObjects.Image {
  const img = scene.add.image(x, y, artKey(name));
  return img.setScale(size / Math.max(img.width, img.height));
}

/** Кольцевая дорога вокруг поля: песок с тёмным краем и камешками (или плитка tiles/tex_road). */
export function addRoad(scene: Phaser.Scene, l: LevelLayout): Phaser.GameObjects.GameObject {
  const r = l.road;
  const radius = r.width * 1.1;
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.15).fillRoundedRect(r.x, r.y + 8, r.w, r.h, radius);
  g.fillStyle(C.roadDark, 1).fillRoundedRect(r.x, r.y, r.w, r.h, radius);
  if (hasArt(scene, ART.tex('road'))) {
    const tile = scene.add.tileSprite(r.x + r.w / 2, r.y + r.h / 2, r.w - 12, r.h - 12, artKey(ART.tex('road')));
    const mask = scene.add.graphics().setVisible(false).fillRoundedRect(r.x + 6, r.y + 6, r.w - 12, r.h - 12, radius - 6);
    tile.setMask(mask.createGeometryMask());
    return scene.add.container(0, 0, [g, tile]);
  }
  g.fillStyle(C.road, 1).fillRoundedRect(r.x + 6, r.y + 6, r.w - 12, r.h - 12, radius - 6);
  // Колея посередине полосы и камешки.
  const rand = rng(11);
  g.lineStyle(3, C.roadDark, 0.35).strokeRoundedRect(r.x + r.width * 0.5, r.y + r.width * 0.5, r.w - r.width, r.h - r.width, radius * 0.5);
  for (let i = 0; i < 70; i++) {
    const side = Math.floor(rand() * 4);
    const along = rand();
    const across = 10 + rand() * (r.width - 20);
    const x = side < 2 ? r.x + along * r.w : side === 2 ? r.x + across : r.x + r.w - across;
    const y = side >= 2 ? r.y + along * r.h : side === 0 ? r.y + across : r.y + r.h - across;
    g.fillStyle(rand() < 0.5 ? C.roadDark : 0xf3d7a6, 0.7).fillEllipse(x, y, 6 + rand() * 8, 4 + rand() * 5);
  }
  return g;
}

/** Поезд под навесом: сколько мест занимает и цвет его культуры. */
export interface Parked {
  len: number;
  crop: Crop;
}

/**
 * Навес — открытая стоянка, как она видна сверху: светлый настил, пустые места размечены пунктиром, под каждым поездом —
 * площадка цвета его культуры. Крыша — узкий карниз сзади, столбы только по краям: технику ничто не закрывает.
 * slots — длина навеса в клетках поездов. Осталось не больше двух мест — разметка краснеет.
 */
export function addShed(scene: Phaser.Scene, l: LevelLayout, slots: number, parked: Parked[] = []): Phaser.GameObjects.Container {
  const { x, y, w, h } = l.shed;
  const c = scene.add.container(0, 0);
  const g = scene.add.graphics();
  c.add(g);
  const roof = h * 0.24;
  const bay = (w - 16) / slots;
  const [top, low] = [y + roof + 6, y + h - 8];
  g.fillStyle(0x000000, 0.2).fillRoundedRect(x, y + roof * 0.5 + 8, w, h - roof * 0.5, 16);
  g.fillStyle(OUTLINE, 1).fillRoundedRect(x - 2, y + roof * 0.5, w + 4, h - roof * 0.5, 16);
  g.fillStyle(0xe9c890, 1).fillRoundedRect(x + 3, y + roof * 0.5, w - 6, h - roof * 0.5 - 5, 12);
  // Доски настила.
  g.fillStyle(0xd9b377, 1);
  for (let k = 1; k < 4; k++) g.fillRect(x + 8, y + roof + (k * (h - roof)) / 4 - 2, w - 16, 3);
  // Площадки занятых мест.
  let used = 0;
  for (const p of parked) {
    const px = x + 8 + used * bay + 4;
    const color = CROP_COLOR[p.crop];
    g.fillStyle(color, 0.32).fillRoundedRect(px, top, p.len * bay - 8, low - top, 16);
    g.lineStyle(5, color, 1).strokeRoundedRect(px, top, p.len * bay - 8, low - top, 16);
    used += p.len;
  }
  // Свободные места — пунктир.
  const tight = parked.length > 0 && slots - used <= 2;
  g.lineStyle(4, tight ? 0xd9382c : 0x9a6b36, tight ? 0.95 : 0.75);
  for (let i = used; i < slots; i++) dashedRect(g, x + 8 + i * bay + 8, top + 3, bay - 16, low - top - 6);
  // Тень от карниза и сам карниз.
  g.fillStyle(0x4a2e1b, 0.22).fillRect(x + 4, y + roof - 2, w - 8, 9);
  if (hasArt(scene, ART.yard('shed_roof'))) {
    // Куски внахлёст (20 %), крайние — по краям навеса.
    const probe = scene.textures.getFrame(artKey(ART.yard('shed_roof')));
    const s = roof / probe.height;
    const piece = probe.width * s;
    const n = Math.max(2, Math.ceil((w + 16 - piece) / (piece * 0.8)) + 1);
    const step = (w + 16 - piece) / (n - 1);
    for (let i = 0; i < n; i++) c.add(scene.add.image(x - 8 + piece / 2 + i * step, y + roof / 2, artKey(ART.yard('shed_roof'))).setScale(s));
    return c;
  }
  g.fillStyle(OUTLINE, 1).fillRoundedRect(x - 8, y - 3, w + 16, roof + 6, 10);
  const tw = 40;
  const row = (roof - 4) / 2;
  for (let r = 0; r < 2; r++) {
    for (let k = 0; k * tw < w + 8; k++) g.fillStyle(r % 2 ? 0xd0623a : 0xc9573a, 1).fillRoundedRect(x - 4 + k * tw, y + 1 + r * row, Math.min(tw - 4, w + 8 - k * tw), row - 1, 6);
  }
  g.fillStyle(0xffffff, 0.2).fillRect(x, y + 2, w, 4);
  return c;
}

/** Рамка пунктиром: место, которое ещё свободно. */
function dashedRect(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number) {
  const side = (x1: number, y1: number, x2: number, y2: number) => {
    const len = Math.hypot(x2 - x1, y2 - y1);
    const n = Math.max(2, Math.round(len / 22));
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i + 0.2) / n, (i + 0.8) / n];
      g.lineBetween(x1 + (x2 - x1) * a, y1 + (y2 - y1) * a, x1 + (x2 - x1) * b, y1 + (y2 - y1) * b);
    }
  };
  side(x, y, x + w, y);
  side(x, y + h, x + w, y + h);
  side(x, y, x, y + h);
  side(x + w, y, x + w, y + h);
}

/** Машинный двор: гравий в каменном бортике, едва заметные клетки. */
export function addYard(scene: Phaser.Scene, l: LevelLayout): Phaser.GameObjects.GameObject {
  const { area: a, cell, cols, rows } = l.yard;
  const g = scene.add.graphics();
  const pad = l.yard.x - a.x;
  g.fillStyle(0x000000, 0.18).fillRoundedRect(a.x, a.y + 8, a.w, a.h, pad * 1.6);
  g.fillStyle(OUTLINE, 1).fillRoundedRect(a.x, a.y, a.w, a.h, pad * 1.6);
  g.fillStyle(C.gravelDark, 1).fillRoundedRect(a.x + 3, a.y + 3, a.w - 6, a.h - 6, pad * 1.5);
  // Бортик из камней.
  const rand = rng(5);
  const stone = (x: number, y: number) => {
    const r = pad * (0.32 + rand() * 0.1);
    g.fillStyle(0xd5cbbd, 1).fillCircle(x, y, r);
    g.fillStyle(0xeee6da, 1).fillCircle(x - r * 0.2, y - r * 0.25, r * 0.5);
  };
  const step = pad * 0.85;
  for (let x = a.x + pad; x < a.x + a.w - pad / 2; x += step) {
    stone(x, a.y + pad * 0.5);
    stone(x, a.y + a.h - pad * 0.5);
  }
  for (let y = a.y + pad * 1.4; y < a.y + a.h - pad; y += step) {
    stone(a.x + pad * 0.5, y);
    stone(a.x + a.w - pad * 0.5, y);
  }
  const inner = { x: l.yard.x, y: l.yard.y, w: cols * cell, h: rows * cell };
  if (hasArt(scene, ART.tex('gravel'))) {
    const tile = scene.add.tileSprite(inner.x + inner.w / 2, inner.y + inner.h / 2, inner.w, inner.h, artKey(ART.tex('gravel')));
    return scene.add.container(0, 0, [g, tile, yardGrid(scene, l)]);
  }
  g.fillStyle(C.gravel, 1).fillRoundedRect(inner.x, inner.y, inner.w, inner.h, 12);
  for (let i = 0; i < (inner.w * inner.h) / 700; i++) {
    g.fillStyle(rand() < 0.5 ? C.gravelDark : 0xd8cfc2, 0.7).fillCircle(inner.x + rand() * inner.w, inner.y + rand() * inner.h, 1.5 + rand() * 2.5);
  }
  return scene.add.container(0, 0, [g, yardGrid(scene, l)]);
}

function yardGrid(scene: Phaser.Scene, l: LevelLayout) {
  const { x, y, cell, cols, rows } = l.yard;
  const g = scene.add.graphics();
  g.lineStyle(3, 0xffffff, 0.16);
  for (let i = 1; i < cols; i++) g.lineBetween(x + i * cell, y + 6, x + i * cell, y + rows * cell - 6);
  for (let i = 1; i < rows; i++) g.lineBetween(x + 6, y + i * cell, x + cols * cell - 6, y + i * cell);
  return g;
}

const ROT: Record<Dir, number> = { up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 };

/** Трактор сверху кодом, нос вверх, в клетке c вокруг (0, 0): большие задние колёса под крыльями, узкий капот, кабина. */
export function drawTractor(g: Phaser.GameObjects.Graphics, crop: Crop, c: number) {
  const col = CROP_COLOR[crop];
  const dark = shade(col, 22);
  const lw = Math.max(2, c * 0.03);
  const part = (x: number, y: number, w: number, h: number, r: number, fill: number) => {
    g.fillStyle(OUTLINE, 1).fillRoundedRect(x - lw, y - lw, w + 2 * lw, h + 2 * lw, r + lw / 2);
    g.fillStyle(fill, 1).fillRoundedRect(x, y, w, h, r);
  };
  const tyre = (x: number, y: number, w: number, h: number) => {
    part(x, y, w, h, w * 0.3, 0x34383d);
    g.lineStyle(Math.max(1.5, c * 0.016), 0x5a5f66, 1);
    for (let k = 1; k < 6; k++) g.lineBetween(x + 2, y + (h * k) / 6, x + w - 2, y + (h * k) / 6);
  };
  g.fillStyle(0x000000, 0.22).fillRoundedRect(-c * 0.44, -c * 0.36, c * 0.92, c * 0.86, c * 0.14);
  // Колёса: задние широкие и далеко в стороны, передние маленькие.
  tyre(-c * 0.47, -c * 0.02, c * 0.2, c * 0.44);
  tyre(c * 0.27, -c * 0.02, c * 0.2, c * 0.44);
  tyre(-c * 0.31, -c * 0.44, c * 0.11, c * 0.2);
  tyre(c * 0.2, -c * 0.44, c * 0.11, c * 0.2);
  // Капот: узкий, с полосой блика, фары и выхлопная труба.
  part(-c * 0.16, -c * 0.48, c * 0.32, c * 0.56, c * 0.1, dark);
  g.fillStyle(col, 1).fillRoundedRect(-c * 0.13, -c * 0.46, c * 0.26, c * 0.5, c * 0.08);
  g.fillStyle(tint(col, 24), 1).fillRoundedRect(-c * 0.09, -c * 0.43, c * 0.07, c * 0.42, c * 0.035);
  g.fillStyle(0xfff3a0, 1).fillCircle(-c * 0.1, -c * 0.46, c * 0.04).fillCircle(c * 0.1, -c * 0.46, c * 0.04);
  g.fillStyle(OUTLINE, 1).fillCircle(c * 0.07, -c * 0.18, c * 0.05);
  g.fillStyle(0x5a5f66, 1).fillCircle(c * 0.07, -c * 0.18, c * 0.03);
  // Крылья над задними колёсами (шины видны спереди и сзади).
  part(-c * 0.49, c * 0.06, c * 0.24, c * 0.28, c * 0.08, col);
  part(c * 0.25, c * 0.06, c * 0.24, c * 0.28, c * 0.08, col);
  // Кабина: цветная рама и кремовая крыша.
  part(-c * 0.23, -c * 0.02, c * 0.46, c * 0.44, c * 0.09, dark);
  g.fillStyle(0xe8dcc4, 1).fillRoundedRect(-c * 0.19, c * 0.01, c * 0.38, c * 0.36, c * 0.07);
  g.fillStyle(0xfff6e4, 1).fillRoundedRect(-c * 0.17, c * 0.02, c * 0.3, c * 0.26, c * 0.06);
}

/** Прицеп сверху кодом в клетке c вокруг (0, 0): открытый кузов, сцепка вперёд, fill грядок внутри. */
export function drawTrailer(g: Phaser.GameObjects.Graphics, crop: Crop, c: number, fill: number) {
  const col = CROP_COLOR[crop];
  const lw = Math.max(2, c * 0.03);
  g.lineStyle(c * 0.07, OUTLINE, 1).lineBetween(0, -c * 0.36, 0, -c * 0.6);
  g.lineStyle(c * 0.04, 0x9aa1a8, 1).lineBetween(0, -c * 0.36, 0, -c * 0.6);
  g.fillStyle(0x000000, 0.2).fillRoundedRect(-c * 0.33, -c * 0.32, c * 0.66, c * 0.76, c * 0.08);
  for (const x of [-c * 0.4, c * 0.3]) {
    g.fillStyle(OUTLINE, 1).fillRoundedRect(x - lw, -c * 0.12 - lw, c * 0.1 + 2 * lw, c * 0.24 + 2 * lw, c * 0.04);
    g.fillStyle(0x34383d, 1).fillRoundedRect(x, -c * 0.12, c * 0.1, c * 0.24, c * 0.03);
  }
  g.fillStyle(OUTLINE, 1).fillRoundedRect(-c * 0.32 - lw, -c * 0.38 - lw, c * 0.64 + 2 * lw, c * 0.76 + 2 * lw, c * 0.09);
  g.fillStyle(shade(col, 18), 1).fillRoundedRect(-c * 0.32, -c * 0.38, c * 0.64, c * 0.76, c * 0.08);
  g.fillStyle(col, 1).fillRoundedRect(-c * 0.32, -c * 0.38, c * 0.64, c * 0.7, c * 0.08);
  // Кузов изнутри: тёмное дно с досками.
  g.fillStyle(shade(col, 38), 1).fillRoundedRect(-c * 0.24, -c * 0.3, c * 0.48, c * 0.58, c * 0.05);
  g.lineStyle(Math.max(1, c * 0.012), shade(col, 48), 1);
  for (let k = 1; k < 4; k++) g.lineBetween(-c * 0.24 + (c * 0.48 * k) / 4, -c * 0.28, -c * 0.24 + (c * 0.48 * k) / 4, c * 0.26);
  g.fillStyle(0xffffff, 0.25).fillRoundedRect(-c * 0.3, -c * 0.37, c * 0.6, c * 0.05, c * 0.025);
  for (let k = 0; k < Math.min(3, fill); k++) drawCrop(g, crop, 0, -c * 0.18 + k * c * 0.19, c * 0.3);
}

/**
 * Кучка урожая в кузове (trains/pile_<культура>_<n>, n — сколько отсеков из трёх заполнено), прижата к началу кузова —
 * к сцепке. x, top — середина и верх картинки прицепа, tw и th — её размер на экране (нос прицепа вверх).
 */
export function addPile(scene: Phaser.Scene, crop: Crop, n: number, x: number, top: number, tw: number, th: number): Phaser.GameObjects.Image {
  const img = scene.add.image(x, top + th * PILE_TOP, artKey(ART.pile(crop, n as 1 | 2 | 3))).setOrigin(0.5, 0);
  return img.setScale((tw * PILE_W) / img.width);
}

/** Кузов на картинке прицепа: начало (доля высоты от верха, после сцепки) и ширина кучки (доля ширины). */
const PILE_TOP = 0.17;
const PILE_W = 0.58;

export interface TrainUnit extends Phaser.GameObjects.Container {
  /** Груз прицепа: урожай, сорняки, тыква; у трактора ничего не делает. */
  setFill(load: Load): void;
}

const EMPTY: Load = { n: 0 };

/** Модель тракторов на уровне (коллекция, этап 6.2) — ставит сцена из сохранения. */
let model: TractorId = 'classic';
export function setTractorModel(id: string) {
  model = isTractor(id) ? id : 'classic';
}

/** Одно звено поезда носом вверх, центр — (0, 0): трактор или прицеп (с кучкой урожая по заполненности). c — клетка. */
export function addUnit(scene: Phaser.Scene, crop: Crop, kind: 'tractor' | 'combine' | 'trailer', c: number, fill: Load = EMPTY): TrainUnit {
  const box = scene.add.container(0, 0) as TrainUnit;
  const art = hasArt(scene, ART.tractor(crop)) && hasArt(scene, ART.trailer(crop));
  if (kind === 'combine') {
    addCombine(scene, box, crop, c);
    box.setFill = () => undefined;
    return box;
  }
  if (kind === 'tractor') {
    if (model !== 'classic') box.add(addSkin(scene, model, crop, 'tractor', c * 0.95));
    else if (art) box.add(fitImage(scene, 0, 0, ART.tractor(crop), c * 0.95));
    else {
      const g = scene.add.graphics();
      drawTractor(g, crop, c);
      box.add(g);
    }
    box.setFill = () => undefined;
    return box;
  }
  // Сверху кузова — груз: кучка урожая от сцепки, дольки тыквы — в следующих отсеках, целая тыква — на весь прицеп.
  const cargo = scene.add.container(0, 0);
  const height = c * 0.95;
  let pile: ((n: number) => void) | null = null;
  if (art) {
    const tr = fitImage(scene, 0, 0, ART.trailer(crop), height);
    // У модели — свои колёса и борта, картинка того же размера: груз ложится так же.
    const [tw, th] = [tr.displayWidth, tr.displayHeight];
    if (model === 'classic') box.add(tr);
    else {
      tr.destroy();
      box.add(addSkin(scene, model, crop, 'trailer', height));
    }
    box.add(cargo);
    pile = (n) => void cargo.add(addPile(scene, crop, n, 0, -th / 2, tw, th));
  } else {
    const g = scene.add.graphics();
    box.add([g, cargo]);
    pile = (n) => {
      g.clear();
      drawTrailer(g, crop, c, n);
    };
    pile(0);
  }
  let shown = '';
  box.setFill = (load: Load) => {
    const parts = Math.min(load.pumpkin ?? 0, load.n);
    const key = `${load.n}|${parts}`;
    if (key === shown) return;
    shown = key;
    cargo.removeAll(true);
    if (parts >= 3) {
      cargo.add(addExtra(scene, 'pumpkin', 0, height * 0.06, c * 0.56));
      return;
    }
    const n = Math.max(0, Math.min(3, load.n - parts));
    if (n > 0 || !art) pile!(n);
    for (let i = 0; i < parts; i++) cargo.add(addExtra(scene, 'pumpkin', 0, height * (-0.2 + (n + i) * 0.22), c * 0.34));
  };
  box.setFill(fill);
  return box;
}

/** Угол поворота звена (нос вверх) по направлению 0–3: вверх, вправо, вниз, влево. */
export const DIR_ROT = [0, Math.PI / 2, Math.PI, -Math.PI / 2] as const;

/**
 * Поезд: контейнер в центре клетки головы (x0, y0 — левый верх сетки, c — сторона клетки), повёрнут по dir.
 * Прицепы — в локальных координатах ниже головы, поворот уводит их назад от направления.
 */
export function addTrain(scene: Phaser.Scene, x0: number, y0: number, c: number, t: TrainView): Phaser.GameObjects.Container {
  const box = scene.add.container(x0 + (t.x + 0.5) * c, y0 + (t.y + 0.5) * c).setRotation(ROT[t.dir]);
  if (t.tarp) {
    box.add(addTarp(scene, c, t.trailers + 1));
    if (t.key) box.add(addKey(scene, c).setRotation(-ROT[t.dir]));
    return box;
  }
  for (let k = t.trailers; k >= 1; k--) box.add(addUnit(scene, t.cars?.[k - 1] ?? t.crop, 'trailer', c, t.fill?.[k - 1]).setY(k * c));
  box.add(addUnit(scene, t.crop, t.comb ? 'combine' : 'tractor', c));
  if (t.key) box.add(addKey(scene, c).setRotation(-ROT[t.dir]));
  return box;
}

/** Комбайн носом вверх: широкая жатка впереди, на крыше — значок культуры (цвет картинки один на всех). */
/** Комбайн на листе один, зелёный: корпус перекрашивается в цвет культуры, как у тракторов. Текстура — одна на культуру. */
function combineKey(scene: Phaser.Scene, crop: Crop): string {
  const key = `combine:${crop}`;
  if (scene.textures.exists(key)) return key;
  const src = scene.textures.get(artKey(ART.yard('combine'))).getSourceImage() as HTMLImageElement;
  const tex = scene.textures.createCanvas(key, src.width, src.height)!;
  const ctx = tex.getContext();
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, src.width, src.height);
  repaintGreen(img.data, CROP_COLOR[crop]);
  ctx.putImageData(img, 0, 0);
  tex.refresh();
  return key;
}

function addCombine(scene: Phaser.Scene, box: Phaser.GameObjects.Container, crop: Crop, c: number) {
  if (hasArt(scene, ART.yard('combine'))) {
    const img = scene.add.image(0, 0, combineKey(scene, crop)).setRotation(Math.PI);
    box.add(img.setScale((c * 1.02) / Math.max(img.width, img.height)));
  }
  else {
    const g = scene.add.graphics();
    drawTractor(g, crop, c * 0.9);
    g.fillStyle(OUTLINE, 1).fillRoundedRect(-c * 0.49, -c * 0.52, c * 0.98, c * 0.2, c * 0.05);
    g.fillStyle(0xd8b13a, 1).fillRoundedRect(-c * 0.46, -c * 0.49, c * 0.92, c * 0.14, c * 0.04);
    g.lineStyle(c * 0.03, OUTLINE, 1);
    for (let i = 1; i < 7; i++) g.lineBetween(-c * 0.46 + (c * 0.92 * i) / 7, -c * 0.49, -c * 0.46 + (c * 0.92 * i) / 7, -c * 0.35);
    box.add(g);
  }
  const disc = scene.add.graphics();
  disc.fillStyle(OUTLINE, 1).fillCircle(0, c * 0.16, c * 0.23).fillStyle(CROP_COLOR[crop], 1).fillCircle(0, c * 0.16, c * 0.2).fillStyle(0xfff6e4, 1).fillCircle(0, c * 0.16, c * 0.16);
  box.add(disc);
  if (CROP_ART(scene)) box.add(fitImage(scene, 0, c * 0.16, ART.crop(crop), c * 0.27));
  else {
    const g = scene.add.graphics();
    drawCrop(g, crop, 0, c * 0.16, c * 0.26);
    box.add(g);
  }
}

/** Брезент на весь поезд (len клеток от головы вниз) со стрелкой направления: что под ним — не видно. */
function addTarp(scene: Phaser.Scene, c: number, len: number): Phaser.GameObjects.Container {
  const box = scene.add.container(0, 0);
  const cy = ((len - 1) * c) / 2;
  if (hasArt(scene, ART.yard('tarp'))) {
    // Картинка лежит поперёк состава и растянута на все его клетки.
    box.add(scene.add.image(0, cy, artKey(ART.yard('tarp'))).setRotation(Math.PI / 2).setDisplaySize(len * c * 0.98, c * 0.94));
  } else {
    const g = scene.add.graphics();
    const [w, h] = [c * 0.86, len * c - c * 0.1];
    g.fillStyle(OUTLINE, 1).fillRoundedRect(-w / 2, cy - h / 2, w, h, c * 0.16);
    g.fillStyle(0x6fa83a, 1).fillRoundedRect(-w / 2 + 4, cy - h / 2 + 4, w - 8, h - 8, c * 0.13);
    g.fillStyle(0x8cc653, 1).fillRoundedRect(-w * 0.3, cy - h * 0.42, w * 0.6, h * 0.84, c * 0.1);
    box.add(g);
  }
  const disc = scene.add.graphics();
  disc.fillStyle(0x2f5a1c, 0.75).fillCircle(0, 0, c * 0.34);
  box.add([disc, addArrow(scene, 0, 0, c * 0.5)]);
  return box;
}

/** Белая стрелка вверх. */
function addArrow(scene: Phaser.Scene, x: number, y: number, s: number): FieldObject {
  if (hasArt(scene, ART.yard('entry_arrow'))) return fitImage(scene, x, y, ART.yard('entry_arrow'), s);
  const g = scene.add.graphics({ x, y });
  g.fillStyle(0xffffff, 1).fillRect(-s * 0.1, -s * 0.05, s * 0.2, s * 0.55).fillTriangle(-s * 0.28, 0, s * 0.28, 0, 0, -s * 0.5);
  return g;
}

/** Ключ от шлагбаума в кружке — на голове поезда. */
function addKey(scene: Phaser.Scene, c: number): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(OUTLINE, 1).fillCircle(0, 0, c * 0.31).fillStyle(0xfff6e4, 1).fillCircle(0, 0, c * 0.27);
  const box = scene.add.container(0, 0, [g]);
  if (hasArt(scene, ART.yard('key'))) box.add(fitImage(scene, 0, 0, ART.yard('key'), c * 0.46).setRotation(-0.6));
  else {
    g.lineStyle(c * 0.06, 0xe0a010, 1).strokeCircle(-c * 0.09, 0, c * 0.08).lineBetween(0, 0, c * 0.19, 0).lineBetween(c * 0.17, 0, c * 0.17, c * 0.08);
  }
  return box;
}

/** Шлагбаум: закрытые клетки двора в полоску и перекладина через них. Возвращает контейнер — открыть и убрать его. */
export function addGate(scene: Phaser.Scene, l: LevelLayout, cells: [number, number][]): Phaser.GameObjects.Container {
  const { x, y, cell: c } = l.yard;
  const across = cells.every(([, r]) => r === cells[0][1]);
  const len = cells.length * c;
  const box = scene.add.container(x + (Math.min(...cells.map((q) => q[0])) + (across ? cells.length : 1) / 2) * c, y + (Math.min(...cells.map((q) => q[1])) + (across ? 1 : cells.length) / 2) * c);
  const g = scene.add.graphics();
  g.fillStyle(0xe8423f, 0.2).fillRoundedRect(-len / 2 + 4, -c / 2 + 4, len - 8, c - 8, c * 0.12);
  g.lineStyle(4, 0xe8423f, 0.75).strokeRoundedRect(-len / 2 + 4, -c / 2 + 4, len - 8, c - 8, c * 0.12);
  box.add(g);
  if (hasArt(scene, ART.yard('barrier'))) {
    const img = scene.add.image(0, 0, artKey(ART.yard('barrier')));
    box.add(img.setScale((len * 0.96) / img.width));
  } else {
    const [w, h] = [len * 0.92, c * 0.24];
    g.fillStyle(OUTLINE, 1).fillRoundedRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, h / 2);
    g.fillStyle(0xfff6e4, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    for (let i = 0; i < 5; i++) g.fillStyle(0xe8423f, 1).fillRect(-w / 2 + w * (0.1 + i * 0.18), -h / 2, w * 0.09, h);
    g.fillStyle(0xe0a010, 1).fillCircle(-w / 2 + h * 0.4, 0, h * 0.75);
  }
  return box.setRotation(across ? 0 : Math.PI / 2);
}

/** Стрелка-поворот на клетке двора: жёлтая плитка со стрелкой по направлению d (0–3). */
export function addTurnArrow(scene: Phaser.Scene, l: LevelLayout, cx: number, cy: number, d: 0 | 1 | 2 | 3): Phaser.GameObjects.Container {
  const { x, y, cell: c } = l.yard;
  const g = scene.add.graphics();
  g.fillStyle(OUTLINE, 1).fillRoundedRect(-c * 0.41, -c * 0.41, c * 0.82, c * 0.82, c * 0.16);
  g.fillStyle(0xd98a12, 1).fillRoundedRect(-c * 0.37, -c * 0.37, c * 0.74, c * 0.74, c * 0.13);
  g.fillStyle(0xf5b52e, 1).fillRoundedRect(-c * 0.33, -c * 0.33, c * 0.66, c * 0.66, c * 0.11);
  return scene.add.container(x + (cx + 0.5) * c, y + (cy + 0.5) * c, [g, addArrow(scene, 0, 0, c * 0.56)]).setRotation(DIR_ROT[d]);
}
