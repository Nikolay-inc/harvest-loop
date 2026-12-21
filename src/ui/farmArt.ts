// Ферма кодом по ключевым кадрам docs/art-ref/key_farm.png и key_farm_edit.png (этап 1Б.3): дом с красной крышей
// и трубой, красный амбар с серой крышей и сеном, яблоня, клумба в камнях, деревья леса на закрытых участках,
// деревянная табличка, пёс-помощник в комбинезоне и соломенной шляпе. Вид сверху под углом 3/4.
// Постройка рисуется в своём квадрате клеток (x, y — левый верх, s — сторона) и поднимается над ним крышей.
// Есть картинки листов farm_start / farm_land / dog — рисуется ими (FarmScene), иначе этими функциями.

import Phaser from 'phaser';
import { OUTLINE } from './icons';
import { drawFlower } from './kit';

const V = (x: number, y: number) => new Phaser.Math.Vector2(x, y);

function poly(g: Phaser.GameObjects.Graphics, pts: Phaser.Math.Vector2[], fill: number, lw: number) {
  g.fillStyle(fill, 1).fillPoints(pts, true);
  g.lineStyle(lw, OUTLINE, 1).strokePoints(pts, true);
}

function rect(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, fill: number, lw: number, r = 0) {
  g.fillStyle(OUTLINE, 1).fillRoundedRect(x - lw / 2, y - lw / 2, w + lw, h + lw, r + lw / 2);
  g.fillStyle(fill, 1).fillRoundedRect(x + lw / 2, y + lw / 2, w - lw, h - lw, Math.max(0, r - lw / 2));
}

/** Мягкая тень под постройкой. */
function shadow(g: Phaser.GameObjects.Graphics, cx: number, cy: number, w: number, h: number) {
  g.fillStyle(0x1d3a12, 0.22).fillEllipse(cx, cy, w, h);
}

/** Светящееся окно с рамой и ящиком цветов. */
function drawWindow(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, lw: number, flowers = true) {
  rect(g, x, y, w, h, 0xffd86a, lw, w * 0.15);
  g.fillStyle(0xfff3b0, 1).fillRect(x + w * 0.18, y + h * 0.14, w * 0.25, h * 0.3);
  g.lineStyle(lw * 0.8, 0xfff1d6, 1).lineBetween(x + w / 2, y + lw, x + w / 2, y + h - lw).lineBetween(x + lw, y + h / 2, x + w - lw, y + h / 2);
  if (!flowers) return;
  rect(g, x - w * 0.1, y + h, w * 1.2, h * 0.22, 0xa8642c, lw * 0.8, 3);
  for (let i = 0; i < 4; i++) drawFlower(g, x + w * (0.05 + i * 0.3), y + h - h * 0.02, w * 0.12, [0xffffff, 0xff8fb1, 0xffffff, 0xff5d7a][i]);
}

/** Дом фермера (2×2): оштукатуренные стены с балками, красная черепичная крыша, труба, арочная дверь. */
export function drawHouse(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number) {
  const lw = Math.max(3, s * 0.014);
  const base = y + s * 0.92;
  shadow(g, x + s / 2, base, s * 0.95, s * 0.2);
  const wallTop = base - s * 0.5;
  // Стены и каменный цоколь.
  rect(g, x + s * 0.1, wallTop, s * 0.8, s * 0.5, 0xf6e3c4, lw, 6);
  rect(g, x + s * 0.1, base - s * 0.08, s * 0.8, s * 0.08, 0xc9bca6, lw, 4);
  g.lineStyle(lw * 1.4, 0xa8642c, 1);
  g.lineBetween(x + s * 0.12, wallTop + s * 0.16, x + s * 0.88, wallTop + s * 0.16);
  for (const k of [0.32, 0.68]) g.lineBetween(x + s * k, wallTop + lw, x + s * k, base - s * 0.09);
  // Окна, дверь и ступеньки.
  drawWindow(g, x + s * 0.16, wallTop + s * 0.2, s * 0.13, s * 0.14, lw);
  drawWindow(g, x + s * 0.71, wallTop + s * 0.2, s * 0.13, s * 0.14, lw);
  const dx = x + s * 0.42;
  const dw = s * 0.16;
  const dTop = base - s * 0.3;
  g.fillStyle(OUTLINE, 1).fillRoundedRect(dx - lw, dTop - lw, dw + 2 * lw, s * 0.24 + lw, { tl: dw / 2, tr: dw / 2, bl: 0, br: 0 });
  g.fillStyle(0xb5402f, 1).fillRoundedRect(dx, dTop, dw, s * 0.24, { tl: dw / 2 - lw, tr: dw / 2 - lw, bl: 0, br: 0 });
  g.lineStyle(lw * 0.7, 0x8a2a1f, 1).lineBetween(dx + dw / 2, dTop + s * 0.04, dx + dw / 2, dTop + s * 0.24);
  g.fillStyle(0xffd86a, 1).fillCircle(dx + dw * 0.75, dTop + s * 0.14, lw);
  rect(g, dx - s * 0.04, base - s * 0.06, dw + s * 0.08, s * 0.06, 0xd5cbbd, lw, 3);
  // Фонари у двери.
  for (const lx of [dx - s * 0.04, dx + dw + s * 0.04]) {
    g.fillStyle(0xfff0a0, 0.45).fillCircle(lx, dTop + s * 0.06, s * 0.05);
    rect(g, lx - s * 0.018, dTop + s * 0.03, s * 0.036, s * 0.06, 0xffd86a, lw * 0.7, 2);
  }
  // Крыша: трапеция с рядами черепицы, мансардное окно.
  const roofBottom = wallTop + s * 0.04;
  const roofTop = wallTop - s * 0.36;
  const roof = [V(x + s * 0.02, roofBottom), V(x + s * 0.98, roofBottom), V(x + s * 0.8, roofTop), V(x + s * 0.2, roofTop)];
  poly(g, roof, 0xd9533f, lw);
  for (let i = 1; i < 5; i++) {
    const ty = roofBottom - ((roofBottom - roofTop) * i) / 5;
    const inset = ((s * 0.18) * i) / 5;
    g.lineStyle(lw * 0.8, 0xa8372a, 1).lineBetween(x + s * 0.04 + inset, ty, x + s * 0.96 - inset, ty);
  }
  g.fillStyle(0xff8a6e, 0.5).fillRect(x + s * 0.22, roofTop + lw, s * 0.56, s * 0.03);
  poly(g, [V(x + s * 0.42, roofBottom - s * 0.08), V(x + s * 0.58, roofBottom - s * 0.08), V(x + s * 0.58, roofBottom - s * 0.2), V(x + s * 0.5, roofBottom - s * 0.27), V(x + s * 0.42, roofBottom - s * 0.2)], 0xf6e3c4, lw);
  drawWindow(g, x + s * 0.455, roofBottom - s * 0.2, s * 0.09, s * 0.09, lw, false);
  // Труба из камня.
  rect(g, x + s * 0.68, roofTop - s * 0.1, s * 0.1, s * 0.2, 0xb9ad9c, lw, 3);
  rect(g, x + s * 0.665, roofTop - s * 0.12, s * 0.13, s * 0.04, 0x9a8e7d, lw, 2);
}

/** Где у дома труба — для дыма. */
export const houseChimney = (x: number, y: number, s: number) => ({ x: x + s * 0.73, y: y + s * 0.92 - s * 0.5 - s * 0.36 - s * 0.13 });

/** Амбар (2×2): красные стены, белая отделка, двустворчатая дверь с крестом, серая ломаная крыша, сено. */
export function drawBarn(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number) {
  const lw = Math.max(3, s * 0.014);
  const base = y + s * 0.92;
  shadow(g, x + s / 2, base, s * 0.98, s * 0.2);
  const wallTop = base - s * 0.48;
  rect(g, x + s * 0.12, wallTop, s * 0.76, s * 0.48, 0xc8423b, lw, 4);
  g.lineStyle(lw * 0.7, 0xa3322c, 1);
  for (let i = 1; i < 6; i++) g.lineBetween(x + s * (0.12 + i * 0.127), wallTop + lw, x + s * (0.12 + i * 0.127), base - lw);
  // Ворота с белой рамой и крестом.
  const gx = x + s * 0.32;
  const gw = s * 0.36;
  const gy = base - s * 0.32;
  rect(g, gx, gy, gw, s * 0.32, 0xfff6e4, lw, 3);
  for (const half of [0, 1]) {
    const hx = gx + s * 0.03 + half * (gw / 2 - s * 0.015);
    const hw = gw / 2 - s * 0.045;
    g.fillStyle(0xb5352f, 1).fillRect(hx, gy + s * 0.03, hw, s * 0.27);
    g.lineStyle(lw * 1.2, 0xfff6e4, 1).lineBetween(hx, gy + s * 0.03, hx + hw, gy + s * 0.3).lineBetween(hx + hw, gy + s * 0.03, hx, gy + s * 0.3);
  }
  // Ломаная крыша.
  const rb = wallTop + s * 0.03;
  const roof = [V(x + s * 0.04, rb), V(x + s * 0.96, rb), V(x + s * 0.86, rb - s * 0.2), V(x + s * 0.68, rb - s * 0.36), V(x + s * 0.32, rb - s * 0.36), V(x + s * 0.14, rb - s * 0.2)];
  poly(g, roof, 0x6b6f78, lw);
  g.lineStyle(lw * 0.8, 0x50545c, 1);
  for (let i = 1; i < 4; i++) g.lineBetween(x + s * (0.1 + i * 0.03), rb - (s * 0.36 * i) / 4, x + s * (0.9 - i * 0.03), rb - (s * 0.36 * i) / 4);
  g.fillStyle(0x9aa1ab, 0.6).fillRect(x + s * 0.34, rb - s * 0.35, s * 0.32, s * 0.025);
  // Чердачное окно и фонарь.
  rect(g, x + s * 0.44, rb - s * 0.28, s * 0.12, s * 0.12, 0xfff6e4, lw, 2);
  g.fillStyle(0x8a2a1f, 1).fillRect(x + s * 0.46, rb - s * 0.26, s * 0.08, s * 0.08);
  g.fillStyle(0xfff0a0, 0.5).fillCircle(x + s * 0.5, gy - s * 0.05, s * 0.04);
  rect(g, x + s * 0.485, gy - s * 0.07, s * 0.03, s * 0.045, 0xffd86a, lw * 0.6, 2);
  // Тюки сена справа.
  for (const [hx, hy] of [
    [0.8, 0.86],
    [0.92, 0.9],
    [0.86, 0.76],
  ] as const) {
    g.fillStyle(OUTLINE, 1).fillEllipse(x + s * hx, y + s * hy, s * 0.16 + lw * 2, s * 0.11 + lw * 2);
    g.fillStyle(0xf0c24a, 1).fillEllipse(x + s * hx, y + s * hy, s * 0.16, s * 0.11);
    g.lineStyle(lw * 0.7, 0xc9962a, 1).strokeEllipse(x + s * hx, y + s * hy, s * 0.09, s * 0.06);
  }
}

/** Яблоня (1×1): ствол, пышная крона из кругов, красные яблоки. */
export function drawAppleTree(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number) {
  const lw = Math.max(3, s * 0.025);
  const cx = x + s / 2;
  const base = y + s * 0.92;
  shadow(g, cx, base, s * 0.8, s * 0.22);
  rect(g, cx - s * 0.08, base - s * 0.42, s * 0.16, s * 0.42, 0x8d5a32, lw, 4);
  const blobs: [number, number, number][] = [
    [0, -0.75, 0.38],
    [-0.3, -0.55, 0.3],
    [0.3, -0.55, 0.3],
    [0, -1.02, 0.3],
    [-0.2, -0.95, 0.24],
    [0.22, -0.92, 0.25],
  ];
  for (const [bx, by, r] of blobs) g.fillStyle(OUTLINE, 1).fillCircle(cx + bx * s, base + by * s, r * s + lw);
  for (const [bx, by, r] of blobs) g.fillStyle(0x3f9a3a, 1).fillCircle(cx + bx * s, base + by * s, r * s);
  for (const [bx, by, r] of blobs) g.fillStyle(0x62bf4a, 1).fillCircle(cx + bx * s - r * s * 0.15, base + by * s - r * s * 0.2, r * s * 0.7);
  g.fillStyle(0x9be06a, 0.8).fillCircle(cx - s * 0.12, base - s * 1.1, s * 0.1);
  for (const [ax, ay] of [
    [-0.28, -0.5],
    [0.2, -0.62],
    [-0.05, -0.85],
    [0.32, -0.88],
    [-0.3, -0.98],
  ] as const) {
    g.fillStyle(OUTLINE, 1).fillCircle(cx + ax * s, base + ay * s, s * 0.075 + lw / 2);
    g.fillStyle(0xe8423f, 1).fillCircle(cx + ax * s, base + ay * s, s * 0.075);
    g.fillStyle(0xffb3a8, 1).fillCircle(cx + ax * s - s * 0.025, base + ay * s - s * 0.025, s * 0.022);
  }
}

/** Клумба (1×1): кольцо камней, лаванда, ромашки и подсолнух. */
export function drawFlowerbed(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number) {
  const lw = Math.max(2, s * 0.02);
  const cx = x + s / 2;
  const cy = y + s * 0.62;
  shadow(g, cx, cy + s * 0.12, s * 0.95, s * 0.5);
  g.fillStyle(0x6b4226, 1).fillEllipse(cx, cy, s * 0.86, s * 0.5);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const sx = cx + Math.cos(a) * s * 0.43;
    const sy = cy + Math.sin(a) * s * 0.25;
    g.fillStyle(OUTLINE, 1).fillCircle(sx, sy, s * 0.07 + lw / 2);
    g.fillStyle(0xc9bca6, 1).fillCircle(sx, sy, s * 0.07);
    g.fillStyle(0xe8e0d2, 1).fillCircle(sx - s * 0.015, sy - s * 0.02, s * 0.03);
  }
  // Лаванда сзади, цветы спереди.
  for (let i = 0; i < 4; i++) {
    const lx = cx - s * 0.24 + i * s * 0.09;
    g.lineStyle(lw, 0x4caf3c, 1).lineBetween(lx, cy - s * 0.02, lx, cy - s * 0.3);
    for (let k = 0; k < 4; k++) g.fillStyle(0x9b6fd8, 1).fillEllipse(lx, cy - s * 0.3 + k * s * 0.05, s * 0.05, s * 0.06);
  }
  g.fillStyle(OUTLINE, 1).fillCircle(cx + s * 0.2, cy - s * 0.2, s * 0.11);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    g.fillStyle(0xffc928, 1).fillEllipse(cx + s * 0.2 + Math.cos(a) * s * 0.07, cy - s * 0.2 + Math.sin(a) * s * 0.07, s * 0.06, s * 0.06);
  }
  g.fillStyle(0x8a5a32, 1).fillCircle(cx + s * 0.2, cy - s * 0.2, s * 0.045);
  const colors = [0xff8fb1, 0xffffff, 0xff5d7a, 0xffffff, 0xc79bff, 0xff8fb1];
  colors.forEach((c, i) => drawFlower(g, cx - s * 0.28 + (i % 3) * s * 0.2 + (i > 2 ? s * 0.1 : 0), cy - s * 0.04 + (i > 2 ? s * 0.1 : 0), s * 0.07, c));
}

/** Дерево леса на закрытом участке: круглая крона, светлая сверху слева. base — земля под деревом. */
export function drawForestTree(g: Phaser.GameObjects.Graphics, x: number, base: number, r: number, light: number, dark: number) {
  const lw = Math.max(3, r * 0.05);
  g.fillStyle(0x1d3a12, 0.25).fillEllipse(x + r * 0.1, base, r * 1.6, r * 0.45);
  g.fillStyle(OUTLINE, 1).fillRect(x - r * 0.12 - lw / 2, base - r * 0.5, r * 0.24 + lw, r * 0.5);
  g.fillStyle(0x7a4b2a, 1).fillRect(x - r * 0.12, base - r * 0.5, r * 0.24, r * 0.48);
  const blobs: [number, number, number][] = [
    [0, -1.0, 0.72],
    [-0.5, -0.75, 0.52],
    [0.5, -0.75, 0.52],
    [0, -1.5, 0.5],
  ];
  for (const [bx, by, br] of blobs) g.fillStyle(OUTLINE, 1).fillCircle(x + bx * r, base + by * r, br * r + lw);
  for (const [bx, by, br] of blobs) g.fillStyle(dark, 1).fillCircle(x + bx * r, base + by * r, br * r);
  for (const [bx, by, br] of blobs) g.fillStyle(light, 1).fillCircle(x + bx * r - br * r * 0.2, base + by * r - br * r * 0.22, br * r * 0.62);
}

/** Деревянная табличка на столбике (основание в x, base). */
export function drawSign(g: Phaser.GameObjects.Graphics, x: number, base: number, s: number) {
  const lw = Math.max(3, s * 0.03);
  shadow(g, x, base, s * 0.6, s * 0.14);
  rect(g, x - s * 0.06, base - s * 0.6, s * 0.12, s * 0.6, 0x8d5a32, lw, 3);
  rect(g, x - s * 0.4, base - s * 0.8, s * 0.8, s * 0.36, 0xd99b55, lw, 6);
  g.lineStyle(lw * 0.7, 0xb8743a, 1).lineBetween(x - s * 0.34, base - s * 0.62, x + s * 0.34, base - s * 0.62);
  g.fillStyle(0x8a929b, 1).fillCircle(x - s * 0.32, base - s * 0.72, lw).fillCircle(x + s * 0.32, base - s * 0.72, lw);
}

/** Дорожка: толстая песочная линия по точкам с тёмным краем. */
export function drawPath(g: Phaser.GameObjects.Graphics, pts: Phaser.Math.Vector2[], w: number) {
  const curve = new Phaser.Curves.Spline(pts);
  const ps = curve.getPoints(48);
  g.fillStyle(0xc39457, 1);
  for (const p of ps) g.fillCircle(p.x, p.y, w / 2 + 5);
  g.fillStyle(0xe2bd82, 1);
  for (const p of ps) g.fillCircle(p.x, p.y, w / 2);
  g.fillStyle(0xc39457, 0.6);
  ps.forEach((p, i) => {
    if (i % 5 === 2) g.fillEllipse(p.x + (i % 2 ? w * 0.2 : -w * 0.2), p.y, w * 0.12, w * 0.08);
  });
}

/**
 * Пёс-помощник (как на кадре фермы): соломенная шляпа, синий комбинезон, машет лапой. Контейнер с ногами в (x, y),
 * h — рост. Лапа — отдельный объект `paw` для анимации (поворот вокруг плеча).
 */
export function addDog(scene: Phaser.Scene, x: number, y: number, h: number): Phaser.GameObjects.Container & { paw: Phaser.GameObjects.Graphics } {
  const s = h;
  const lw = Math.max(3, s * 0.012);
  const fur = 0xb9773a;
  const furLight = 0xfff6e4;
  const blue = 0x3f6fc4;
  const c = scene.add.container(x, y) as Phaser.GameObjects.Container & { paw: Phaser.GameObjects.Graphics };
  const g = scene.add.graphics();
  g.fillStyle(0x1d3a12, 0.25).fillEllipse(0, 0, s * 0.5, s * 0.08);
  // Хвост.
  g.lineStyle(s * 0.07 + lw * 2, OUTLINE, 1).beginPath().arc(s * 0.2, -s * 0.22, s * 0.12, Math.PI * 0.5, Math.PI * 1.6, true).strokePath();
  g.lineStyle(s * 0.07, fur, 1).beginPath().arc(s * 0.2, -s * 0.22, s * 0.12, Math.PI * 0.5, Math.PI * 1.6, true).strokePath();
  g.fillStyle(furLight, 1).fillCircle(s * 0.2, -s * 0.34, s * 0.035);
  // Ноги в штанинах и лапы.
  for (const lx of [-0.1, 0.1]) {
    rect(g, s * lx - s * 0.07, -s * 0.2, s * 0.14, s * 0.16, blue, lw, s * 0.03);
    g.fillStyle(OUTLINE, 1).fillEllipse(s * lx, -s * 0.03, s * 0.17 + lw * 2, s * 0.08 + lw * 2);
    g.fillStyle(furLight, 1).fillEllipse(s * lx, -s * 0.03, s * 0.17, s * 0.08);
  }
  // Туловище: белая грудка, комбинезон с лямками и пуговицами.
  rect(g, -s * 0.15, -s * 0.46, s * 0.3, s * 0.3, furLight, lw, s * 0.1);
  rect(g, -s * 0.15, -s * 0.34, s * 0.3, s * 0.18, blue, lw, s * 0.06);
  rect(g, -s * 0.08, -s * 0.38, s * 0.16, s * 0.1, blue, lw, s * 0.02);
  g.fillStyle(0x34599f, 1).fillRect(-s * 0.13, -s * 0.46, s * 0.04, s * 0.1).fillRect(s * 0.09, -s * 0.46, s * 0.04, s * 0.1);
  g.fillStyle(0xffc928, 1).fillCircle(-s * 0.06, -s * 0.36, s * 0.016).fillCircle(s * 0.06, -s * 0.36, s * 0.016);
  rect(g, -s * 0.035, -s * 0.3, s * 0.07, s * 0.05, 0x34599f, lw * 0.6, 3);
  // Левая лапа на боку.
  rect(g, -s * 0.24, -s * 0.42, s * 0.1, s * 0.2, fur, lw, s * 0.05);
  g.fillStyle(OUTLINE, 1).fillCircle(-s * 0.19, -s * 0.22, s * 0.055 + lw);
  g.fillStyle(furLight, 1).fillCircle(-s * 0.19, -s * 0.22, s * 0.055);
  // Голова: уши, морда, глаза, нос, язык.
  const hy = -s * 0.64;
  for (const side of [-1, 1]) {
    const ear = [V(side * s * 0.14, hy - s * 0.1), V(side * s * 0.27, hy - s * 0.04), V(side * s * 0.25, hy + s * 0.12), V(side * s * 0.16, hy + s * 0.08)];
    poly(g, ear, 0x8a5226, lw);
  }
  g.fillStyle(OUTLINE, 1).fillEllipse(0, hy, s * 0.36 + lw * 2, s * 0.32 + lw * 2);
  g.fillStyle(fur, 1).fillEllipse(0, hy, s * 0.36, s * 0.32);
  g.fillStyle(furLight, 1).fillEllipse(-s * 0.02, hy + s * 0.06, s * 0.24, s * 0.2);
  g.fillStyle(furLight, 1).fillEllipse(-s * 0.02, hy - s * 0.06, s * 0.08, s * 0.14);
  for (const ex of [-0.08, 0.05]) {
    g.fillStyle(0x2a1a10, 1).fillEllipse(s * ex, hy - s * 0.01, s * 0.05, s * 0.065);
    g.fillStyle(0xffffff, 1).fillCircle(s * ex + s * 0.01, hy - s * 0.025, s * 0.012);
  }
  g.fillStyle(0x2a1a10, 1).fillEllipse(-s * 0.015, hy + s * 0.05, s * 0.06, s * 0.04);
  g.fillStyle(OUTLINE, 1).fillEllipse(-s * 0.015, hy + s * 0.1, s * 0.09, s * 0.06);
  g.fillStyle(0xff7a8a, 1).fillEllipse(-s * 0.015, hy + s * 0.115, s * 0.06, s * 0.045);
  // Соломенная шляпа с красной лентой.
  g.fillStyle(OUTLINE, 1).fillEllipse(0, hy - s * 0.13, s * 0.48 + lw * 2, s * 0.12 + lw * 2);
  g.fillStyle(0xf2c45a, 1).fillEllipse(0, hy - s * 0.13, s * 0.48, s * 0.12);
  g.fillStyle(OUTLINE, 1).fillRoundedRect(-s * 0.13 - lw, hy - s * 0.27 - lw, s * 0.26 + lw * 2, s * 0.15 + lw, { tl: s * 0.1, tr: s * 0.1, bl: 0, br: 0 });
  g.fillStyle(0xf6d27a, 1).fillRoundedRect(-s * 0.13, hy - s * 0.27, s * 0.26, s * 0.15, { tl: s * 0.09, tr: s * 0.09, bl: 0, br: 0 });
  g.fillStyle(0xe8423f, 1).fillRect(-s * 0.13, hy - s * 0.18, s * 0.26, s * 0.04);
  g.lineStyle(lw * 0.6, 0xc9962a, 1).lineBetween(-s * 0.2, hy - s * 0.12, s * 0.2, hy - s * 0.12);
  c.add(g);
  // Правая лапа машет: рисуется от плеча вверх, поворачивается вокруг плеча.
  const paw = scene.add.graphics({ x: s * 0.15, y: -s * 0.4 });
  rect(paw, -s * 0.04, -s * 0.2, s * 0.1, s * 0.22, fur, lw, s * 0.05);
  paw.fillStyle(OUTLINE, 1).fillCircle(s * 0.01, -s * 0.22, s * 0.065 + lw);
  paw.fillStyle(furLight, 1).fillCircle(s * 0.01, -s * 0.22, s * 0.065);
  paw.fillStyle(0xff9fb0, 1).fillCircle(s * 0.01, -s * 0.21, s * 0.025);
  for (const px of [-0.03, 0.01, 0.05]) paw.fillStyle(0xff9fb0, 1).fillCircle(s * px, -s * 0.26, s * 0.012);
  paw.setRotation(0.35);
  c.add(paw);
  c.paw = paw;
  return c;
}
