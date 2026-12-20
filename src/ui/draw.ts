// Простые элементы интерфейса, нарисованные кодом в стиле прототипа (до графики этапа 8): кнопки, плашки с валютой,
// значки урожая и монет, травяной фон. Всё в координатах раскладки 1080×1920.

import Phaser from 'phaser';
import { C, FONT, hex } from './theme';
import { TYPE } from './typo';
import type { ViewRect } from './viewport';

export type ButtonKind = 'primary' | 'ghost';

export interface Button extends Phaser.GameObjects.Container {
  setLabel(text: string): void;
}

/**
 * Кнопка: скруглённая плашка с тенью, растёт под подпись (w — минимум), срабатывает на отпускание над ней.
 * primary — оранжевая (главное действие), ghost — кремовая.
 */
export function addButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onClick: () => void,
  opts: { w?: number; h?: number; kind?: ButtonKind; size?: number } = {},
): Button {
  const kind = opts.kind ?? 'ghost';
  const h = opts.h ?? 120;
  const size = opts.size ?? TYPE.body;
  const face = kind === 'primary' ? C.primary : C.ghost;
  const edge = kind === 'primary' ? C.primaryDark : C.ghostDark;
  const color = kind === 'primary' ? C.text : C.ink;
  const g = scene.add.graphics();
  const text = scene.add.text(0, -4, label, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: '800', color }).setOrigin(0.5);
  const c = scene.add.container(x, y, [g, text]) as Button;
  let w = 0;
  const draw = () => {
    w = Math.max(opts.w ?? 0, text.width + size * 1.6);
    g.clear();
    g.fillStyle(0x000000, 0.18).fillRoundedRect(-w / 2, -h / 2 + 12, w, h, h * 0.3);
    g.fillStyle(edge, 1).fillRoundedRect(-w / 2, -h / 2 + 8, w, h, h * 0.3);
    g.fillStyle(face, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h * 0.3);
    c.setSize(w, h + 12);
  };
  draw();
  c.setLabel = (s: string) => {
    text.setText(s);
    draw();
  };
  c.setInteractive({ useHandCursor: true });
  let pressed = false;
  c.on('pointerdown', () => {
    pressed = true;
    c.setScale(0.96);
  });
  c.on('pointerout', () => {
    pressed = false;
    c.setScale(1);
  });
  c.on('pointerup', () => {
    c.setScale(1);
    if (!pressed) return;
    pressed = false;
    onClick();
  });
  return c;
}

/** Монета: золотой круг с ободком и бликом. */
export function drawCoin(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number) {
  g.fillStyle(0xc98a00, 1).fillCircle(x, y, r);
  g.fillStyle(C.coin, 1).fillCircle(x, y, r * 0.8);
  g.fillStyle(0xfff3a8, 1).fillCircle(x - r * 0.25, y - r * 0.25, r * 0.24);
}

/** Урожай: колос пшеницы (как значок урожая в прототипе). */
export function drawHarvest(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number) {
  g.lineStyle(r * 0.18, 0xb07a10, 1).lineBetween(x, y + r, x, y - r * 0.2);
  g.fillStyle(C.harvest, 1);
  for (let i = 0; i < 4; i++) {
    for (const sd of [-1, 1]) {
      const cy = y - r * 0.84 + i * r * 0.34;
      g.fillEllipse(x + sd * r * 0.2, cy, r * 0.36, r * 0.24);
    }
  }
  g.fillEllipse(x, y - r * 1.05, r * 0.24, r * 0.34);
}

export interface Pill extends Phaser.GameObjects.Container {
  setValue(n: number): void;
}

/** Плашка со значком и числом (валюта в шапке). x, y — левый край и середина по высоте. */
export function addPill(scene: Phaser.Scene, x: number, y: number, icon: 'coin' | 'harvest', value: number, w = 300): Pill {
  const h = 96;
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.12).fillRoundedRect(0, -h / 2 + 6, w, h, h / 2);
  g.fillStyle(C.cream, 0.95).fillRoundedRect(0, -h / 2, w, h, h / 2);
  if (icon === 'coin') drawCoin(g, h / 2, 0, 30);
  else drawHarvest(g, h / 2, 6, 30);
  const text = scene.add.text(h, -2, '', { fontFamily: FONT, fontSize: `${TYPE.number}px`, fontStyle: '800', color: C.ink }).setOrigin(0, 0.5);
  const c = scene.add.container(x, y, [g, text]) as Pill;
  c.setValue = (n: number) => void text.setText(new Intl.NumberFormat().format(n));
  c.setValue(value);
  return c;
}

/** Трава на всю видимую область с лёгкой «клеткой» (как поле фермы в прототипе). */
export function drawGrass(scene: Phaser.Scene, view: ViewRect, cell = 120): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(-10);
  g.fillStyle(C.grass, 1).fillRect(view.x, view.y, view.w, view.h);
  g.fillStyle(C.grassLine, 0.35);
  const x0 = Math.floor(view.x / cell) * cell;
  const y0 = Math.floor(view.y / cell) * cell;
  for (let y = y0; y < view.y + view.h; y += cell) {
    for (let x = x0; x < view.x + view.w; x += cell) {
      if ((Math.round(x / cell) + Math.round(y / cell)) % 2 === 0) g.fillRect(x, y, cell, cell);
    }
  }
  return g;
}

/** Трактор сверху (простая заглушка до графики): кабина, капот, четыре колеса. */
export function drawTractor(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number, color = C.primary) {
  g.fillStyle(0x2b2f33, 1);
  g.fillRoundedRect(x - s * 0.5, y - s * 0.05, s * 0.2, s * 0.44, s * 0.06);
  g.fillRoundedRect(x + s * 0.3, y - s * 0.05, s * 0.2, s * 0.44, s * 0.06);
  g.fillRoundedRect(x - s * 0.42, y - s * 0.5, s * 0.14, s * 0.26, s * 0.05);
  g.fillRoundedRect(x + s * 0.28, y - s * 0.5, s * 0.14, s * 0.26, s * 0.05);
  g.fillStyle(color, 1).fillRoundedRect(x - s * 0.3, y - s * 0.55, s * 0.6, s * 0.95, s * 0.14);
  g.fillStyle(0xd8f0fb, 1).fillRoundedRect(x - s * 0.22, y - s * 0.02, s * 0.44, s * 0.32, s * 0.08);
  g.lineStyle(s * 0.03, Phaser.Display.Color.ValueToColor(hex(color)).darken(25).color, 1).strokeRoundedRect(x - s * 0.3, y - s * 0.55, s * 0.6, s * 0.95, s * 0.14);
}
