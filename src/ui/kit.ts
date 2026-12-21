// UI-кит (этап 1Б.2): кнопки, окна, плашки, лента, полоса, звёзды и значки. Есть картинка в public/art/ (листы
// ui.png и icons.png из docs/ART.md) — элемент рисуется ей, растягиваясь 3- или 9-slice; нет картинки или
// ?art=code — графикой кодом в том же духе: тёплые цвета, тёмно-коричневый контур, нижняя кромка, блик.
// Все размеры — в координатах раскладки 1080×1920, x и y — центр элемента (кроме addCounter: левый край).

import Phaser from 'phaser';
import { ART, artKey, hasArt, type IconName, type UiPart } from './art';
import { drawIcon, drawStar, OUTLINE } from './icons';
import { C, FONT, hex } from './theme';
import { TYPE } from './typo';
import type { ViewRect } from './viewport';

export type ButtonKind = 'green' | 'orange' | 'cream';

/** Подпись кнопки и плашки: жирный Nunito, светлый текст — с тёмной обводкой и тенью. */
export function labelStyle(size: number, light = true): Phaser.Types.GameObjects.Text.TextStyle {
  return light
    ? {
        fontFamily: FONT,
        fontSize: `${size}px`,
        fontStyle: '900',
        color: '#fffdf5',
        stroke: hex(OUTLINE),
        strokeThickness: Math.max(4, Math.round(size * 0.14)),
        shadow: { offsetX: 0, offsetY: Math.round(size * 0.07), color: '#4a2e1b', blur: 0, fill: true, stroke: true },
      }
    : { fontFamily: FONT, fontSize: `${size}px`, fontStyle: '900', color: C.ink };
}

/** Картинка элемента, если она есть и загружена. */
const art = (scene: Phaser.Scene, part: UiPart) => (hasArt(scene, ART.ui(part)) ? artKey(ART.ui(part)) : null);

/**
 * Растягиваемая картинка: 3-slice по ширине (высота — масштабом) или 9-slice. corner — доля короткой стороны
 * картинки, которая не растягивается.
 */
function sliced(scene: Phaser.Scene, key: string, w: number, h: number, mode: '3' | '9', corner: number): Phaser.GameObjects.NineSlice {
  const f = scene.textures.getFrame(key);
  if (mode === '3') {
    const s = h / f.height;
    const side = Math.round(Math.min(f.width / 2 - 1, f.height * corner));
    return scene.add.nineslice(0, 0, key, undefined, Math.max(side * 2 + 2, w / s), f.height, side, side, 0, 0).setScale(s);
  }
  const c = Math.round(Math.min(f.width, f.height) * corner);
  // Углы не крупнее четверти элемента: маленькое окно из большой картинки — масштабом.
  const s = Math.min(1, Math.min(w, h) / (c * 2.4));
  return scene.add.nineslice(0, 0, key, undefined, w / s, h / s, c, c, c, c).setScale(s);
}

const SHADE: Record<ButtonKind, { face: number; light: number; lip: number; text: boolean }> = {
  green: { face: 0x52c24a, light: 0x8be36b, lip: 0x2f8a32, text: true },
  orange: { face: 0xff9a2e, light: 0xffc66b, lip: 0xc9650f, text: true },
  cream: { face: 0xfff1d6, light: 0xfffaf0, lip: 0xcfae7c, text: false },
};

/** Кнопка-«таблетка» кодом: тень, нижняя кромка, лицо с бликом, контур. */
function drawPill(g: Phaser.GameObjects.Graphics, w: number, h: number, kind: ButtonKind) {
  const s = SHADE[kind];
  const r = h * 0.38;
  const lip = Math.round(h * 0.09);
  const lw = Math.max(4, Math.round(h * 0.045));
  g.clear();
  g.fillStyle(0x000000, 0.2).fillRoundedRect(-w / 2, -h / 2 + lip + 6, w, h, r);
  g.fillStyle(OUTLINE, 1).fillRoundedRect(-w / 2 - lw / 2, -h / 2 - lw / 2, w + lw, h + lw, r + lw / 2);
  g.fillStyle(s.lip, 1).fillRoundedRect(-w / 2 + lw / 2, -h / 2 + lw / 2, w - lw, h - lw, r);
  g.fillStyle(s.face, 1).fillRoundedRect(-w / 2 + lw / 2, -h / 2 + lw / 2, w - lw, h - lw - lip, r);
  g.fillStyle(s.light, 0.75).fillRoundedRect(-w / 2 + h * 0.22, -h / 2 + h * 0.14, w - h * 0.44, h * 0.2, h * 0.1);
}

export interface Button extends Phaser.GameObjects.Container {
  setLabel(text: string): void;
}

/** Нажатие: сжатие на pointerdown, срабатывает на отпускание над кнопкой. */
function pressable(c: Phaser.GameObjects.Container, onClick: () => void) {
  c.setInteractive({ useHandCursor: true });
  let pressed = false;
  const base = () => c.getData('baseScale') ?? 1;
  c.on('pointerdown', () => {
    pressed = true;
    c.setScale(base() * 0.95);
  });
  c.on('pointerout', () => {
    pressed = false;
    c.setScale(base());
  });
  c.on('pointerup', () => {
    c.setScale(base());
    if (!pressed) return;
    pressed = false;
    onClick();
  });
}

/**
 * Кнопка с подписью: растёт под подпись (w — минимум). green — главное действие, orange — второе, cream — тихое.
 * Картинка — ui/btn_<kind> (3-slice).
 */
export function addButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onClick: () => void,
  opts: { w?: number; h?: number; kind?: ButtonKind; size?: number } = {},
): Button {
  const kind = opts.kind ?? 'cream';
  const h = opts.h ?? 120;
  const size = opts.size ?? TYPE.body;
  const key = art(scene, `btn_${kind}`);
  const text = scene.add.text(0, -h * 0.05, label, labelStyle(size, SHADE[kind].text)).setOrigin(0.5);
  const c = scene.add.container(x, y) as Button;
  let face: Phaser.GameObjects.GameObject | null = null;
  const draw = () => {
    const w = Math.max(opts.w ?? 0, text.width + size * 1.8);
    face?.destroy();
    if (key) face = sliced(scene, key, w, h, '3', 0.45);
    else drawPill((face = scene.add.graphics()) as Phaser.GameObjects.Graphics, w, h, kind);
    c.addAt(face, 0);
    c.setSize(w, h);
  };
  c.add(text);
  draw();
  c.setLabel = (s: string) => {
    text.setText(s);
    draw();
  };
  pressable(c, onClick);
  return c;
}

/** Значок по имени: картинка icons/<name>, иначе кодом. size — сторона квадрата. */
export function addIcon(scene: Phaser.Scene, x: number, y: number, name: IconName, size: number): Phaser.GameObjects.Image | Phaser.GameObjects.Graphics {
  const key = artKey(ART.icon(name));
  if (hasArt(scene, ART.icon(name))) {
    const img = scene.add.image(x, y, key);
    return img.setScale(size / Math.max(img.width, img.height));
  }
  const g = scene.add.graphics({ x, y });
  drawIcon(g, name, 0, 0, size);
  return g;
}

/** Круглая деревянная кнопка со значком (ui/btn_round + icons/<icon>). */
export function addRoundButton(scene: Phaser.Scene, x: number, y: number, icon: IconName, onClick: () => void, r = 64): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const key = art(scene, 'btn_round');
  if (key) {
    const img = scene.add.image(0, 0, key);
    c.add(img.setScale((r * 2) / Math.max(img.width, img.height)));
  } else {
    const g = scene.add.graphics();
    g.fillStyle(0x000000, 0.2).fillCircle(0, 8, r);
    g.fillStyle(OUTLINE, 1).fillCircle(0, 0, r + 3);
    g.fillStyle(C.woodDark, 1).fillCircle(0, 0, r - 2);
    g.fillStyle(C.wood, 1).fillCircle(0, -4, r - 9);
    g.fillStyle(0xd9a066, 1).fillCircle(0, -4, r - 22);
    c.add(g);
  }
  c.add(addIcon(scene, 0, -4, icon, r * 1.05));
  c.setSize(r * 2, r * 2);
  pressable(c, onClick);
  return c;
}

/** Красная круглая кнопка «закрыть» (ui/btn_close). */
export function addCloseButton(scene: Phaser.Scene, x: number, y: number, onClick: () => void, r = 44): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const key = art(scene, 'btn_close');
  if (key) {
    const img = scene.add.image(0, 0, key);
    c.add(img.setScale((r * 2) / Math.max(img.width, img.height)));
  } else {
    const g = scene.add.graphics();
    g.fillStyle(OUTLINE, 1).fillCircle(0, 0, r + 3);
    g.fillStyle(0xb8322f, 1).fillCircle(0, 0, r - 2);
    g.fillStyle(0xe8423f, 1).fillCircle(0, -4, r - 8);
    g.lineStyle(r * 0.2, 0xffffff, 1);
    g.lineBetween(-r * 0.32, -r * 0.36, r * 0.32, r * 0.28).lineBetween(r * 0.32, -r * 0.36, -r * 0.32, r * 0.28);
    c.add(g);
  }
  c.setSize(r * 2, r * 2);
  pressable(c, onClick);
  return c;
}

/** Деревянная панель или кремовое окно (ui/panel_wood, ui/window_cream — 9-slice). */
export function addPanel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, kind: 'wood' | 'cream' = 'cream'): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const key = art(scene, kind === 'wood' ? 'panel_wood' : 'window_cream');
  if (key) {
    c.add(sliced(scene, key, w, h, '9', 0.28));
  } else {
    const g = scene.add.graphics();
    const r = 36;
    g.fillStyle(0x000000, 0.22).fillRoundedRect(-w / 2, -h / 2 + 12, w, h, r);
    g.fillStyle(OUTLINE, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r);
    if (kind === 'wood') {
      g.fillStyle(C.woodDark, 1).fillRoundedRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, r - 4);
      g.fillStyle(C.wood, 1).fillRoundedRect(-w / 2 + 22, -h / 2 + 22, w - 44, h - 44, r - 16);
      // Доски: светлые и тёмные полосы поперёк.
      const planks = Math.max(2, Math.round((h - 44) / 90));
      const ph = (h - 44) / planks;
      for (let i = 1; i < planks; i++) g.fillStyle(C.woodDark, 0.6).fillRect(-w / 2 + 22, -h / 2 + 22 + i * ph - 2, w - 44, 4);
      g.fillStyle(0xffffff, 0.12).fillRoundedRect(-w / 2 + 22, -h / 2 + 22, w - 44, 18, 9);
    } else {
      g.fillStyle(0xcfae7c, 1).fillRoundedRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, r - 4);
      g.fillStyle(C.cream, 1).fillRoundedRect(-w / 2 + 14, -h / 2 + 12, w - 28, h - 30, r - 10);
      g.lineStyle(3, 0xe8d4a8, 1).strokeRoundedRect(-w / 2 + 30, -h / 2 + 28, w - 60, h - 62, r - 18);
    }
    c.add(g);
  }
  c.setSize(w, h);
  return c;
}

/** Деревянная плашка (ui/plaque, 3-slice). */
export function addPlaque(scene: Phaser.Scene, x: number, y: number, w: number, h: number): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const key = art(scene, 'plaque');
  if (key) {
    c.add(sliced(scene, key, w, h, '3', 0.4));
  } else {
    const g = scene.add.graphics();
    const r = h * 0.32;
    g.fillStyle(0x000000, 0.18).fillRoundedRect(-w / 2, -h / 2 + 7, w, h, r);
    g.fillStyle(OUTLINE, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r);
    g.fillStyle(C.woodDark, 1).fillRoundedRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, r - 3);
    g.fillStyle(C.wood, 1).fillRoundedRect(-w / 2 + 11, -h / 2 + 9, w - 22, h - 24, r - 7);
    g.fillStyle(0xffffff, 0.14).fillRoundedRect(-w / 2 + h * 0.3, -h / 2 + 14, w - h * 0.6, h * 0.14, h * 0.07);
    c.add(g);
  }
  c.setSize(w, h);
  return c;
}

export interface Counter extends Phaser.GameObjects.Container {
  setValue(n: number): void;
}

/** Счётчик в шапке: плашка, значок у левого края, число. x — левый край, y — середина. */
export function addCounter(scene: Phaser.Scene, x: number, y: number, icon: IconName, value: number, w = 300, h = 96): Counter {
  const c = scene.add.container(x + w / 2, y) as Counter;
  c.add(addPlaque(scene, 0, 0, w, h));
  c.add(addIcon(scene, -w / 2 + h * 0.42, -2, icon, h * 1.05));
  const text = scene.add.text(-w / 2 + h * 0.98, -h * 0.05, '', labelStyle(TYPE.number)).setOrigin(0, 0.5);
  c.add(text);
  c.setValue = (n: number) => void text.setText(new Intl.NumberFormat().format(n));
  c.setValue(value);
  c.setSize(w, h);
  return c;
}

/** Лента заголовка окна (ui/ribbon, 3-slice) с подписью. */
export function addRibbon(scene: Phaser.Scene, x: number, y: number, w: number, label: string, h = 120): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const key = art(scene, 'ribbon');
  if (key) {
    c.add(sliced(scene, key, w, h, '3', 0.6));
  } else {
    const g = scene.add.graphics();
    const tail = h * 0.55;
    const band = (dx: number, dir: number) => {
      const pts = [
        new Phaser.Math.Vector2(dx, -h * 0.28),
        new Phaser.Math.Vector2(dx + dir * tail, -h * 0.28),
        new Phaser.Math.Vector2(dx + dir * tail * 0.7, h * 0.12),
        new Phaser.Math.Vector2(dx + dir * tail, h * 0.5),
        new Phaser.Math.Vector2(dx, h * 0.5),
      ];
      g.fillStyle(0xa82a27, 1).fillPoints(pts, true);
      g.lineStyle(5, OUTLINE, 1).strokePoints(pts, true);
    };
    band(-w / 2 + tail * 0.4, -1);
    band(w / 2 - tail * 0.4, 1);
    const main = [
      new Phaser.Math.Vector2(-w / 2 + tail * 0.4, -h * 0.5),
      new Phaser.Math.Vector2(w / 2 - tail * 0.4, -h * 0.5),
      new Phaser.Math.Vector2(w / 2 - tail * 0.4, h * 0.3),
      new Phaser.Math.Vector2(-w / 2 + tail * 0.4, h * 0.3),
    ];
    g.fillStyle(0xe8423f, 1).fillPoints(main, true);
    g.fillStyle(0xff7a6e, 0.8).fillRect(-w / 2 + tail * 0.4 + 6, -h * 0.5 + 10, w - tail * 0.8 - 12, h * 0.12);
    g.lineStyle(5, OUTLINE, 1).strokePoints(main, true);
    c.add(g);
  }
  c.add(scene.add.text(0, key ? -h * 0.06 : -h * 0.12, label, labelStyle(TYPE.title)).setOrigin(0.5));
  c.setSize(w, h);
  return c;
}

export interface ProgressBar extends Phaser.GameObjects.Container {
  setProgress(p: number): void;
}

/** Полоса прогресса (ui/bar_empty + ui/bar_fill, 3-slice). */
export function addProgressBar(scene: Phaser.Scene, x: number, y: number, w: number, h: number, p = 0): ProgressBar {
  const c = scene.add.container(x, y) as ProgressBar;
  const empty = art(scene, 'bar_empty');
  const full = art(scene, 'bar_fill');
  const inset = Math.round(h * 0.16);
  if (empty) c.add(sliced(scene, empty, w, h, '3', 0.5));
  else {
    const g = scene.add.graphics();
    g.fillStyle(OUTLINE, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    g.fillStyle(0x5a4632, 1).fillRoundedRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, h / 2 - 5);
    c.add(g);
  }
  let fill: Phaser.GameObjects.GameObject | null = null;
  c.setProgress = (v: number) => {
    const fw = Math.max(h - inset * 2, (w - inset * 2) * Phaser.Math.Clamp(v, 0, 1));
    const fh = h - inset * 2;
    fill?.destroy();
    if (full) {
      const s = sliced(scene, full, fw, fh, '3', 0.5);
      s.setOrigin(0, 0.5).setX(-w / 2 + inset);
      fill = s;
    } else {
      const g = scene.add.graphics();
      g.fillStyle(0x3f9a2f, 1).fillRoundedRect(-w / 2 + inset, -fh / 2, fw, fh, fh / 2);
      g.fillStyle(0x6fd34a, 1).fillRoundedRect(-w / 2 + inset, -fh / 2, fw, fh * 0.8, fh * 0.4);
      g.fillStyle(0xffffff, 0.35).fillRoundedRect(-w / 2 + inset + fh * 0.3, -fh / 2 + fh * 0.14, Math.max(0, fw - fh * 0.6), fh * 0.18, fh * 0.09);
      fill = g;
    }
    c.add(fill);
  };
  c.setProgress(p);
  c.setSize(w, h);
  return c;
}

/** Звезда за уровень (ui/star_on, ui/star_off). */
export function addStar(scene: Phaser.Scene, x: number, y: number, size: number, on = true): Phaser.GameObjects.Image | Phaser.GameObjects.Graphics {
  const key = art(scene, on ? 'star_on' : 'star_off');
  if (key) {
    const img = scene.add.image(x, y, key);
    return img.setScale(size / Math.max(img.width, img.height));
  }
  const g = scene.add.graphics({ x, y });
  drawStar(g, 0, 0, size, on);
  return g;
}

/** Трава на всю видимую область: плитка tiles/tex_grass, иначе кодом — светлые и тёмные клетки, как в прототипе. */
export function addGrass(scene: Phaser.Scene, view: ViewRect, cell = 120): Phaser.GameObjects.GameObject {
  const name = ART.tex('grass');
  if (hasArt(scene, name)) {
    return scene.add.tileSprite(view.x + view.w / 2, view.y + view.h / 2, view.w, view.h, artKey(name)).setDepth(-10);
  }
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
