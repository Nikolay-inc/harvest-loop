// Заглушки уровня кодом до этапа 2 (поезда) и графики 1Б.3. Кнопки, плашки, значки и трава — UI-кит src/ui/kit.ts.

import Phaser from 'phaser';
import { C, hex } from './theme';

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
