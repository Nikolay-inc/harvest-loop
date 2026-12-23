// Значки кодом (этап 1Б.2) — запасная графика для листа icons.png (docs/ART.md, лист 14): тот же набор и порядок.
// Рисуются в Graphics вокруг центра (x, y) в квадрате s × s: простые формы, тёмно-коричневый контур как в брифе стиля.

import Phaser from 'phaser';
import type { IconName } from './art';
import type { SoftIcon } from './softIcons';
import { C } from './theme';

/** Контур рисованной графики (бриф стиля, docs/ART.md). */
export const OUTLINE = 0x4a2e1b;

const star = (x: number, y: number, r: number, inner = 0.48) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * inner : r;
    return new Phaser.Math.Vector2(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  });

/** Звезда: золотая (on) или серая. */
export function drawStar(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number, on = true) {
  const r = s * 0.5;
  const lw = Math.max(2, s * 0.06);
  g.fillStyle(on ? 0xffc928 : 0xb9b2a4, 1).fillPoints(star(x, y + r * 0.04, r), true);
  g.fillStyle(on ? 0xffe57a : 0xd6d0c4, 1).fillPoints(star(x - r * 0.06, y - r * 0.06, r * 0.55), true);
  g.lineStyle(lw, OUTLINE, 1).strokePoints(star(x, y + r * 0.04, r), true);
}

/** Монета: золотой круг с ободком и бликом. */
export function drawCoin(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number) {
  const r = s * 0.46;
  g.fillStyle(0xd99a00, 1).fillCircle(x, y, r);
  g.fillStyle(C.coin, 1).fillCircle(x, y - r * 0.05, r * 0.78);
  g.fillStyle(0xfff3a8, 1).fillCircle(x - r * 0.28, y - r * 0.3, r * 0.2);
  g.lineStyle(Math.max(2, s * 0.06), OUTLINE, 1).strokeCircle(x, y, r);
}

/** Клевер: четыре листа-сердечка — премиальная валюта. */
export function drawClover(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number) {
  const r = s * 0.5;
  const leaf = (grow: number, color: number) => {
    g.fillStyle(color, 1);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const [cx, cy] = [Math.cos(a), Math.sin(a)];
      for (const k of [-1, 1]) g.fillCircle(x + (cx * 0.52 - k * cy * 0.22) * r, y + (cy * 0.52 + k * cx * 0.22) * r, r * (0.3 + grow));
      g.fillCircle(x + cx * 0.28 * r, y + cy * 0.28 * r, r * (0.22 + grow));
    }
  };
  leaf(0.07, OUTLINE);
  leaf(0, 0x3fa93a);
  leaf(-0.12, 0x7bdb5a);
}

/** Урожай: сноп из трёх колосьев с зёрнами, перевязанный лентой. */
export function drawHarvest(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number) {
  const r = s * 0.5;
  const lw = Math.max(1.5, s * 0.035);
  const base = { x, y: y + r * 0.9 };
  const ears = [
    { a: -0.42, len: 1.45 },
    { a: 0.42, len: 1.45 },
    { a: 0, len: 1.7 },
  ];
  for (const e of ears) {
    const tx = base.x + Math.sin(e.a) * r * e.len;
    const ty = base.y - Math.cos(e.a) * r * e.len;
    g.lineStyle(r * 0.16, OUTLINE, 1).lineBetween(base.x, base.y, tx, ty);
    g.lineStyle(r * 0.08, 0xc9962a, 1).lineBetween(base.x, base.y, tx, ty);
    // Зёрна — парами вдоль верхней половины колоса.
    const nx = Math.cos(e.a);
    const ny = Math.sin(e.a);
    for (let i = 0; i < 4; i++) {
      const t = 0.55 + i * 0.13;
      const cx = base.x + (tx - base.x) * t;
      const cy = base.y + (ty - base.y) * t;
      for (const side of [-1, 1]) {
        const gx = cx + side * nx * r * 0.13;
        const gy = cy + side * ny * r * 0.13;
        g.fillStyle(OUTLINE, 1).fillCircle(gx, gy, r * 0.15 + lw);
        g.fillStyle(C.harvest, 1).fillCircle(gx, gy, r * 0.15);
      }
    }
    g.fillStyle(OUTLINE, 1).fillCircle(tx, ty, r * 0.12 + lw);
    g.fillStyle(0xffe57a, 1).fillCircle(tx, ty, r * 0.12);
  }
  g.fillStyle(OUTLINE, 1).fillRoundedRect(x - r * 0.3 - lw, y + r * 0.42 - lw, r * 0.6 + lw * 2, r * 0.22 + lw * 2, r * 0.06);
  g.fillStyle(0xe8423f, 1).fillRoundedRect(x - r * 0.3, y + r * 0.42, r * 0.6, r * 0.22, r * 0.05);
}

/** Значок по имени листа icons.png. */
export function drawIcon(g: Phaser.GameObjects.Graphics, name: Exclude<IconName, SoftIcon>, x: number, y: number, s: number) {
  const r = s * 0.5;
  const lw = Math.max(2, s * 0.06);
  const line = () => g.lineStyle(lw, OUTLINE, 1);
  switch (name) {
    case 'coin':
      return drawCoin(g, x, y, s);
    case 'harvest':
      return drawHarvest(g, x, y, s);
    case 'star':
      return drawStar(g, x, y, s * 0.96);
    case 'heart': {
      const pts = Array.from({ length: 40 }, (_, i) => {
        const t = (i / 40) * Math.PI * 2;
        const hx = 16 * Math.sin(t) ** 3;
        const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        return new Phaser.Math.Vector2(x + (hx / 17) * r * 0.9, y + (hy / 17) * r * 0.9 + r * 0.05);
      });
      g.fillStyle(0xff5f8f, 1).fillPoints(pts, true);
      g.fillStyle(0xffb3c8, 1).fillCircle(x - r * 0.38, y - r * 0.3, r * 0.14);
      line();
      return void g.strokePoints(pts, true);
    }
    case 'chest':
    case 'chest_open':
    case 'chest_gold':
    case 'chest_gold_open': {
      const open = name === 'chest_open' || name === 'chest_gold_open';
      const gold = name === 'chest_gold' || name === 'chest_gold_open';
      if (open) {
        g.fillStyle(0xfff0a0, 0.55).fillCircle(x, y - r * 0.15, r * 0.95);
        g.fillStyle(0xffd84a, 1).fillEllipse(x, y - r * 0.05, r * 1.2, r * 0.4);
      }
      g.fillStyle(gold ? 0x6b3f22 : 0xa8642c, 1).fillRoundedRect(x - r * 0.85, y - r * 0.1, r * 1.7, r * 0.95, r * 0.12);
      line().strokeRoundedRect(x - r * 0.85, y - r * 0.1, r * 1.7, r * 0.95, r * 0.12);
      const lidY = open ? y - r * 0.85 : y - r * 0.6;
      g.fillStyle(gold ? 0xf2b632 : 0xc27a38, 1).fillRoundedRect(x - r * 0.85, lidY, r * 1.7, r * 0.5, { tl: r * 0.35, tr: r * 0.35, bl: 0, br: 0 });
      line().strokeRoundedRect(x - r * 0.85, lidY, r * 1.7, r * 0.5, { tl: r * 0.35, tr: r * 0.35, bl: 0, br: 0 });
      g.fillStyle(0xffc928, 1).fillRect(x - r * 0.85, y + r * 0.2, r * 1.7, r * 0.14);
      g.fillStyle(0xffc928, 1).fillRoundedRect(x - r * 0.16, y - r * 0.2, r * 0.32, r * 0.4, r * 0.06);
      line().strokeRoundedRect(x - r * 0.16, y - r * 0.2, r * 0.32, r * 0.4, r * 0.06);
      return gold ? drawClover(g, x, y + r * 0.45, r * 0.62) : undefined;
    }
    case 'gem':
      return drawClover(g, x, y, s);
    case 'gems_s':
    case 'offer_s':
      drawClover(g, x + r * 0.4, y + r * 0.3, s * 0.6);
      return drawClover(g, x - r * 0.25, y - r * 0.15, s * 0.72);
    case 'gems_m':
    case 'gems_l':
    case 'offer_m':
    case 'offer_l': {
      const basket = name.endsWith('_m');
      const n = basket ? 5 : 8;
      for (let i = 0; i < n; i++) drawClover(g, x + r * (((i * 0.37) % 1.2) - 0.6), y - r * (0.1 + ((i * 0.23) % 0.55)), s * 0.42);
      g.fillStyle(basket ? 0xb5803f : 0x8d5a32, 1).fillRoundedRect(x - r * 0.85, y, r * 1.7, r * 0.85, r * (basket ? 0.3 : 0.08));
      return void line().strokeRoundedRect(x - r * 0.85, y, r * 1.7, r * 0.85, r * (basket ? 0.3 : 0.08));
    }
    case 'offer_timer':
      // Красный будильник.
      g.fillStyle(0xe8423f, 1).fillCircle(x, y, r * 0.85).fillStyle(0xfff3d6, 1).fillCircle(x, y, r * 0.6);
      line().strokeCircle(x, y, r * 0.85);
      return void line().lineBetween(x, y, x - r * 0.3, y - r * 0.2).lineBetween(x, y, x + r * 0.35, y - r * 0.32);
    case 'pass_icon':
      // Билет на ярмарку с клевером.
      g.fillStyle(0xffd24a, 1).fillRoundedRect(x - r * 0.9, y - r * 0.55, r * 1.8, r * 1.1, r * 0.16);
      g.fillStyle(0xffe795, 1).fillRoundedRect(x - r * 0.74, y - r * 0.4, r * 1.48, r * 0.8, r * 0.1);
      line().strokeRoundedRect(x - r * 0.9, y - r * 0.55, r * 1.8, r * 1.1, r * 0.16);
      return drawClover(g, x, y, r * 0.8);
    case 'pass_premium':
    case 'pass_point': {
      // Розетка с лентами: красная со звездой — ярмарка, зелёная с колосом — очки сезона.
      const [rim, face] = name === 'pass_premium' ? [0xe8423f, 0xffc928] : [0x3d9a26, 0xfff3d6];
      for (const k of [-1, 1]) {
        const tail = [[k * 0.1, 0.3], [k * 0.55, 0.3], [k * 0.62, 0.98], [k * 0.36, 0.8], [k * 0.12, 0.98]].map(([a, b]) => new Phaser.Math.Vector2(x + a * r, y + b * r));
        g.fillStyle(rim, 1).fillPoints(tail, true);
        line().strokePoints(tail, true, true);
      }
      g.fillStyle(rim, 1).fillCircle(x, y - r * 0.18, r * 0.76);
      line().strokeCircle(x, y - r * 0.18, r * 0.76);
      g.fillStyle(face, 1).fillCircle(x, y - r * 0.18, r * 0.52);
      return name === 'pass_premium' ? drawStar(g, x, y - r * 0.18, r * 0.8) : drawHarvest(g, x, y - r * 0.18, r * 0.72);
    }
    case 'tow': {
      for (let i = 0; i < 3; i++) {
        g.lineStyle(r * 0.16, 0x8a8f96, 1).strokeEllipse(x, y - r * 0.8 + i * r * 0.34, r * 0.28, r * 0.42);
      }
      g.lineStyle(r * 0.26, OUTLINE, 1).beginPath().arc(x, y + r * 0.3, r * 0.48, Math.PI * 0.05, Math.PI * 1.05, false).strokePath();
      g.lineStyle(r * 0.16, 0xc9ced4, 1).beginPath().arc(x, y + r * 0.3, r * 0.48, Math.PI * 0.05, Math.PI * 1.05, false).strokePath();
      return void g.fillStyle(0xc9ced4, 1).fillCircle(x + r * 0.48, y + r * 0.32, r * 0.1);
    }
    case 'shed_plus': {
      g.fillStyle(0xb5502c, 1).fillTriangle(x - r * 0.9, y + r * 0.1, x + r * 0.5, y + r * 0.1, x - r * 0.2, y - r * 0.6);
      line().strokeTriangle(x - r * 0.9, y + r * 0.1, x + r * 0.5, y + r * 0.1, x - r * 0.2, y - r * 0.6);
      g.fillStyle(0xc9a46b, 1).fillRect(x - r * 0.75, y + r * 0.1, r * 0.12, r * 0.7).fillRect(x + r * 0.23, y + r * 0.1, r * 0.12, r * 0.7);
      g.fillStyle(0x45b844, 1).fillCircle(x + r * 0.5, y + r * 0.45, r * 0.42);
      line().strokeCircle(x + r * 0.5, y + r * 0.45, r * 0.42);
      return void g.fillStyle(0xffffff, 1).fillRect(x + r * 0.28, y + r * 0.39, r * 0.44, r * 0.12).fillRect(x + r * 0.44, y + r * 0.23, r * 0.12, r * 0.44);
    }
    case 'turn': {
      g.lineStyle(r * 0.34, OUTLINE, 1).beginPath().arc(x, y, r * 0.55, Math.PI * 0.9, Math.PI * 2.15, false).strokePath();
      g.lineStyle(r * 0.22, 0x3b78e0, 1).beginPath().arc(x, y, r * 0.55, Math.PI * 0.9, Math.PI * 2.15, false).strokePath();
      const ax = x + Math.cos(Math.PI * 2.15) * r * 0.55;
      const ay = y + Math.sin(Math.PI * 2.15) * r * 0.55;
      g.fillStyle(0x3b78e0, 1).fillTriangle(ax - r * 0.34, ay - r * 0.05, ax + r * 0.3, ay - r * 0.12, ax + r * 0.02, ay + r * 0.42);
      return void line().strokeTriangle(ax - r * 0.34, ay - r * 0.05, ax + r * 0.3, ay - r * 0.12, ax + r * 0.02, ay + r * 0.42);
    }
    case 'moves': {
      g.lineStyle(r * 0.3, OUTLINE, 1).strokeCircle(x, y, r * 0.72);
      g.lineStyle(r * 0.18, 0x5a5f66, 1).strokeCircle(x, y, r * 0.72);
      g.lineStyle(r * 0.16, 0x5a5f66, 1);
      for (const a of [-Math.PI / 2 + Math.PI, Math.PI / 6, (5 * Math.PI) / 6]) g.lineBetween(x, y, x + Math.cos(a) * r * 0.7, y - Math.sin(a) * r * 0.7);
      g.fillStyle(0xff8a1f, 1).fillCircle(x, y, r * 0.22);
      return void line().strokeCircle(x, y, r * 0.22);
    }
    case 'lock': {
      g.lineStyle(r * 0.3, OUTLINE, 1).beginPath().arc(x, y - r * 0.15, r * 0.38, Math.PI, 0, false).strokePath();
      g.lineStyle(r * 0.18, 0xa0a6ad, 1).beginPath().arc(x, y - r * 0.15, r * 0.38, Math.PI, 0, false).strokePath();
      g.fillStyle(0xffc928, 1).fillRoundedRect(x - r * 0.62, y - r * 0.15, r * 1.24, r * 0.95, r * 0.16);
      line().strokeRoundedRect(x - r * 0.62, y - r * 0.15, r * 1.24, r * 0.95, r * 0.16);
      return void g.fillStyle(OUTLINE, 1).fillCircle(x, y + r * 0.22, r * 0.12).fillRect(x - r * 0.05, y + r * 0.22, r * 0.1, r * 0.3);
    }
    case 'gear': {
      const teeth = 8;
      g.fillStyle(0x9aa1a8, 1);
      for (let i = 0; i < teeth; i++) {
        const a = (i / teeth) * Math.PI * 2;
        const pts = [-0.16, 0.16].flatMap((d) => [
          new Phaser.Math.Vector2(x + Math.cos(a + d) * r * 0.62, y + Math.sin(a + d) * r * 0.62),
          new Phaser.Math.Vector2(x + Math.cos(a + d * 0.7) * r * 0.92, y + Math.sin(a + d * 0.7) * r * 0.92),
        ]);
        g.fillPoints([pts[0], pts[1], pts[3], pts[2]], true);
      }
      g.fillCircle(x, y, r * 0.68);
      line().strokeCircle(x, y, r * 0.68);
      g.fillStyle(0xe8e2d4, 1).fillCircle(x, y, r * 0.26);
      return void line().strokeCircle(x, y, r * 0.26);
    }
    case 'shop': {
      g.lineStyle(r * 0.26, OUTLINE, 1).beginPath().arc(x, y - r * 0.05, r * 0.55, Math.PI, 0, false).strokePath();
      g.lineStyle(r * 0.14, 0xc98a4a, 1).beginPath().arc(x, y - r * 0.05, r * 0.55, Math.PI, 0, false).strokePath();
      const pts = [
        new Phaser.Math.Vector2(x - r * 0.9, y - r * 0.05),
        new Phaser.Math.Vector2(x + r * 0.9, y - r * 0.05),
        new Phaser.Math.Vector2(x + r * 0.65, y + r * 0.8),
        new Phaser.Math.Vector2(x - r * 0.65, y + r * 0.8),
      ];
      g.fillStyle(0xd9a05a, 1).fillPoints(pts, true);
      g.lineStyle(Math.max(1, lw * 0.6), 0xa8642c, 1);
      for (let i = 1; i < 3; i++) g.lineBetween(x - r * (0.9 - i * 0.08), y - r * 0.05 + i * r * 0.28, x + r * (0.9 - i * 0.08), y - r * 0.05 + i * r * 0.28);
      return void line().strokePoints(pts, true);
    }
    case 'garage': {
      // Трактор спереди: кабина, капот, два больших колеса.
      g.fillStyle(0x2b2f33, 1).fillRoundedRect(x - r * 0.95, y + r * 0.05, r * 0.45, r * 0.8, r * 0.12).fillRoundedRect(x + r * 0.5, y + r * 0.05, r * 0.45, r * 0.8, r * 0.12);
      g.fillStyle(0xe8423f, 1).fillRoundedRect(x - r * 0.55, y - r * 0.75, r * 1.1, r * 1.35, r * 0.18);
      line().strokeRoundedRect(x - r * 0.55, y - r * 0.75, r * 1.1, r * 1.35, r * 0.18);
      g.fillStyle(0xd8f0fb, 1).fillRoundedRect(x - r * 0.38, y - r * 0.6, r * 0.76, r * 0.5, r * 0.08);
      return void g.fillStyle(0xffe57a, 1).fillCircle(x - r * 0.3, y + r * 0.3, r * 0.11).fillCircle(x + r * 0.3, y + r * 0.3, r * 0.11);
    }
    case 'quests': {
      g.fillStyle(0xfff3d6, 1).fillRect(x - r * 0.55, y - r * 0.7, r * 1.1, r * 1.4);
      line().strokeRect(x - r * 0.55, y - r * 0.7, r * 1.1, r * 1.4);
      for (const yy of [-0.7, 0.7]) {
        g.fillStyle(0xe8d4a8, 1).fillRoundedRect(x - r * 0.72, y + yy * r - r * 0.14, r * 1.44, r * 0.28, r * 0.14);
        line().strokeRoundedRect(x - r * 0.72, y + yy * r - r * 0.14, r * 1.44, r * 0.28, r * 0.14);
      }
      g.lineStyle(Math.max(1, lw * 0.7), 0xb59a6a, 1);
      for (let i = 0; i < 3; i++) g.lineBetween(x - r * 0.35, y - r * 0.3 + i * r * 0.28, x + r * 0.35, y - r * 0.3 + i * r * 0.28);
      return void g.fillStyle(0xe8423f, 1).fillRect(x + r * 0.15, y + r * 0.5, r * 0.18, r * 0.42);
    }
    case 'back': {
      const pts = [
        new Phaser.Math.Vector2(x - r * 0.8, y),
        new Phaser.Math.Vector2(x - r * 0.05, y - r * 0.7),
        new Phaser.Math.Vector2(x - r * 0.05, y - r * 0.3),
        new Phaser.Math.Vector2(x + r * 0.75, y - r * 0.3),
        new Phaser.Math.Vector2(x + r * 0.75, y + r * 0.3),
        new Phaser.Math.Vector2(x - r * 0.05, y + r * 0.3),
        new Phaser.Math.Vector2(x - r * 0.05, y + r * 0.7),
      ];
      g.fillStyle(0xfff8ec, 1).fillPoints(pts, true);
      return void line().strokePoints(pts, true);
    }
    case 'build': {
      // Молоток наискось: толстая деревянная ручка, крупная стальная головка с бойком.
      const a = -Math.PI / 4;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // u — вдоль ручки (к головке), v — поперёк.
      const pt = (u: number, v: number) => new Phaser.Math.Vector2(x + (u * ca - v * sa) * r, y + (u * sa + v * ca) * r);
      const handle = [pt(-0.95, -0.13), pt(0.45, -0.13), pt(0.45, 0.13), pt(-0.95, 0.13)];
      g.fillStyle(0xc98a4a, 1).fillPoints(handle, true);
      g.fillStyle(0xe2ad6b, 1).fillPoints([pt(-0.9, -0.12), pt(0.4, -0.12), pt(0.4, -0.02), pt(-0.9, -0.02)], true);
      line().strokePoints(handle, true);
      const head = [pt(0.3, -0.62), pt(0.72, -0.62), pt(0.72, 0.38), pt(0.62, 0.5), pt(0.4, 0.5), pt(0.3, 0.38)];
      g.fillStyle(0x8a929b, 1).fillPoints(head, true);
      g.fillStyle(0xd5dae0, 1).fillPoints([pt(0.33, -0.58), pt(0.46, -0.58), pt(0.46, 0.4), pt(0.33, 0.36)], true);
      return void line().strokePoints(head, true);
    }
    case 'level': {
      // Флажок финиша: пройти уровень.
      g.lineStyle(r * 0.26, OUTLINE, 1).lineBetween(x - r * 0.45, y - r * 0.85, x - r * 0.45, y + r * 0.85);
      g.lineStyle(r * 0.12, 0xc98a4a, 1).lineBetween(x - r * 0.45, y - r * 0.8, x - r * 0.45, y + r * 0.8);
      const flag = [new Phaser.Math.Vector2(x - r * 0.4, y - r * 0.8), new Phaser.Math.Vector2(x + r * 0.8, y - r * 0.4), new Phaser.Math.Vector2(x - r * 0.4, y + r * 0.05)];
      g.fillStyle(0xff8a1f, 1).fillPoints(flag, true);
      return void line().strokePoints(flag, true, true);
    }
    case 'store': {
      // Ящик-склад: доски, диагональная планка.
      const w = r * 1.5;
      const h = r * 1.25;
      g.fillStyle(0xc98a4a, 1).fillRoundedRect(x - w / 2, y - h / 2 + r * 0.1, w, h, r * 0.1);
      g.fillStyle(0xa8642c, 1).fillRect(x - w / 2, y - h / 2 + r * 0.1, w, r * 0.22);
      g.fillStyle(0xa8642c, 1).fillRect(x - w / 2, y + h / 2 - r * 0.12, w, r * 0.12);
      g.lineStyle(r * 0.16, 0xa8642c, 1).lineBetween(x - w / 2 + r * 0.12, y + h / 2 - r * 0.05, x + w / 2 - r * 0.12, y - h / 2 + r * 0.4);
      return void line().strokeRoundedRect(x - w / 2, y - h / 2 + r * 0.1, w, h, r * 0.1);
    }
    case 'check': {
      const pts = [
        new Phaser.Math.Vector2(x - r * 0.75, y + r * 0.02),
        new Phaser.Math.Vector2(x - r * 0.45, y - r * 0.28),
        new Phaser.Math.Vector2(x - r * 0.18, y + r * 0.02),
        new Phaser.Math.Vector2(x + r * 0.5, y - r * 0.68),
        new Phaser.Math.Vector2(x + r * 0.8, y - r * 0.38),
        new Phaser.Math.Vector2(x - r * 0.18, y + r * 0.62),
      ];
      g.fillStyle(0xfffdf5, 1).fillPoints(pts, true);
      return void line().strokePoints(pts, true);
    }
    case 'video':
    case 'noads': {
      // Экран с треугольником «смотреть»; «без рекламы» — он же, перечёркнут.
      g.fillStyle(0x5b7fd6, 1).fillRoundedRect(x - r * 0.85, y - r * 0.62, r * 1.7, r * 1.24, r * 0.26);
      g.fillStyle(0x86a6f0, 1).fillRoundedRect(x - r * 0.78, y - r * 0.55, r * 1.56, r * 0.42, r * 0.2);
      line().strokeRoundedRect(x - r * 0.85, y - r * 0.62, r * 1.7, r * 1.24, r * 0.26);
      const tri = [new Phaser.Math.Vector2(x - r * 0.24, y - r * 0.36), new Phaser.Math.Vector2(x + r * 0.42, y), new Phaser.Math.Vector2(x - r * 0.24, y + r * 0.36)];
      g.fillStyle(0xffffff, 1).fillPoints(tri, true);
      line().strokePoints(tri, true);
      if (name === 'video') return;
      g.lineStyle(r * 0.42, OUTLINE, 1).lineBetween(x - r * 0.68, y + r * 0.72, x + r * 0.68, y - r * 0.72);
      return void g.lineStyle(r * 0.26, 0xe8423f, 1).lineBetween(x - r * 0.68, y + r * 0.72, x + r * 0.68, y - r * 0.72);
    }
    case 'noroad': {
      // Дорожка, перечёркнутая красным: к постройке нет подъезда.
      g.fillStyle(OUTLINE, 1).fillCircle(x, y, r * 0.98);
      g.fillStyle(0xfff6e4, 1).fillCircle(x, y, r * 0.86);
      g.fillStyle(0xe2bd82, 1).fillTriangle(x - r * 0.5, y + r * 0.66, x + r * 0.5, y + r * 0.66, x + r * 0.16, y - r * 0.66).fillTriangle(x - r * 0.5, y + r * 0.66, x - r * 0.16, y - r * 0.66, x + r * 0.16, y - r * 0.66);
      g.lineStyle(r * 0.12, 0x9a7442, 1).lineBetween(x, y + r * 0.56, x, y + r * 0.24).lineBetween(x, y + r * 0.02, x, y - r * 0.22);
      g.lineStyle(r * 0.34, OUTLINE, 1).lineBetween(x - r * 0.56, y - r * 0.56, x + r * 0.56, y + r * 0.56);
      g.lineStyle(r * 0.2, 0xe8423f, 1).lineBetween(x - r * 0.56, y - r * 0.56, x + r * 0.56, y + r * 0.56);
      break;
    }
    case 'tool_sickle': {
      // Серп: лезвие-полумесяц и деревянная ручка снизу справа.
      g.lineStyle(r * 0.34, OUTLINE, 1).lineBetween(x + r * 0.28, y + r * 0.3, x + r * 0.74, y + r * 0.8);
      g.lineStyle(r * 0.2, 0xb9793f, 1).lineBetween(x + r * 0.28, y + r * 0.3, x + r * 0.72, y + r * 0.78);
      const arc = (cx: number, cy: number, q: number, from: number, to: number) => Array.from({ length: 19 }, (_, i) => ((a) => new Phaser.Math.Vector2(cx + Math.cos(a) * q, cy + Math.sin(a) * q))(from + ((to - from) * i) / 18));
      const blade = [...arc(x - r * 0.06, y - r * 0.1, r * 0.8, Math.PI * 0.28, Math.PI * 1.78), ...arc(x + r * 0.12, y - r * 0.06, r * 0.56, Math.PI * 1.72, Math.PI * 0.34)];
      g.fillStyle(0xdfe6ec, 1).fillPoints(blade, true);
      line().strokePoints(blade, true, true);
      return void g.lineStyle(r * 0.07, 0xffffff, 0.9).strokePoints(arc(x - r * 0.06, y - r * 0.1, r * 0.7, Math.PI * 0.75, Math.PI * 1.45));
    }
    case 'seed_bag': {
      // Мешочек с семенами: перевязанный верх и круглый бок (культуру рисует тот, кто показывает).
      const bag = [[-0.4, -0.5], [-0.62, -0.9], [-0.2, -0.78], [0, -0.92], [0.2, -0.78], [0.62, -0.9], [0.4, -0.5], [0.78, 0.1], [0.72, 0.66], [0.4, 0.88], [-0.4, 0.88], [-0.72, 0.66], [-0.78, 0.1]].map(([a, b]) => new Phaser.Math.Vector2(x + a * r, y + b * r));
      g.fillStyle(0xe2bd84, 1).fillPoints(bag, true);
      g.fillStyle(0xf3d9a8, 1).fillEllipse(x - r * 0.12, y + r * 0.24, r * 1.05, r * 1);
      line().strokePoints(bag, true, true);
      return void g.fillStyle(0xe8423f, 1).fillRoundedRect(x - r * 0.46, y - r * 0.58, r * 0.92, r * 0.2, r * 0.1);
    }
    case 'calendar': {
      // Листок календаря со звездой — уровень дня.
      g.fillStyle(0xfffaf0, 1).fillRoundedRect(x - r * 0.75, y - r * 0.62, r * 1.5, r * 1.42, r * 0.2);
      g.fillStyle(0xe8423f, 1).fillRoundedRect(x - r * 0.75, y - r * 0.62, r * 1.5, r * 0.44, { tl: r * 0.2, tr: r * 0.2, bl: 0, br: 0 });
      line().strokeRoundedRect(x - r * 0.75, y - r * 0.62, r * 1.5, r * 1.42, r * 0.2);
      for (const k of [-0.36, 0.36]) {
        g.fillStyle(0xd5dae0, 1).fillRoundedRect(x + (k - 0.09) * r, y - r * 0.86, r * 0.18, r * 0.42, r * 0.08);
        line().strokeRoundedRect(x + (k - 0.09) * r, y - r * 0.86, r * 0.18, r * 0.42, r * 0.08);
      }
      const star = Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const q = (i % 2 ? 0.2 : 0.45) * r;
        return new Phaser.Math.Vector2(x + Math.cos(a) * q, y + r * 0.3 + Math.sin(a) * q);
      });
      return void g.fillStyle(0xffb91f, 1).fillPoints(star, true);
    }
    case 'crate': {
      // Ящик с овощами — «Рынок».
      for (const [dx, dy, c] of [[-0.42, -0.2, 0xe8423f], [0.42, -0.2, 0x8a4fd0], [0, -0.34, 0xff8a1f]] as const) {
        g.fillStyle(c, 1).fillCircle(x + dx * r, y + dy * r, r * 0.34);
        line().strokeCircle(x + dx * r, y + dy * r, r * 0.34);
      }
      g.fillStyle(0xd99b55, 1).fillRoundedRect(x - r * 0.85, y - r * 0.08, r * 1.7, r * 0.84, r * 0.1);
      g.fillStyle(0xb5742f, 1).fillRect(x - r * 0.85, y + r * 0.28, r * 1.7, r * 0.1);
      return void line().strokeRoundedRect(x - r * 0.85, y - r * 0.08, r * 1.7, r * 0.84, r * 0.1);
    }
    case 'gift': {
      // Подарок: красная коробка, жёлтая лента с бантом.
      g.fillStyle(0xe8423f, 1).fillRoundedRect(x - r * 0.68, y - r * 0.12, r * 1.36, r * 0.95, r * 0.1);
      g.fillStyle(0xc92f2f, 1).fillRect(x - r * 0.68, y + r * 0.02, r * 1.36, r * 0.14);
      g.fillStyle(0xffd23f, 1).fillRect(x - r * 0.15, y - r * 0.1, r * 0.3, r * 0.92);
      line().strokeRoundedRect(x - r * 0.68, y - r * 0.12, r * 1.36, r * 0.95, r * 0.1);
      g.fillStyle(0xff6a55, 1).fillRoundedRect(x - r * 0.8, y - r * 0.42, r * 1.6, r * 0.38, r * 0.1);
      g.fillStyle(0xffd23f, 1).fillRect(x - r * 0.17, y - r * 0.42, r * 0.34, r * 0.38);
      line().strokeRoundedRect(x - r * 0.8, y - r * 0.42, r * 1.6, r * 0.38, r * 0.1);
      for (const k of [-1, 1]) {
        g.fillStyle(0xffd23f, 1).fillEllipse(x + k * r * 0.3, y - r * 0.64, r * 0.54, r * 0.34);
        line().strokeEllipse(x + k * r * 0.3, y - r * 0.64, r * 0.54, r * 0.34);
      }
      return;
    }
    default: {
      // Новый значок в ALL_ICONS (art.ts) — нужна и его графика кодом.
      const missing: never = name;
      throw new Error(`no code icon: ${String(missing)}`);
    }
  }
}
