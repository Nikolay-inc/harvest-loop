// UI-кит (этап 1Б.2): кнопки, окна, плашки, лента, полоса, звёзды и значки. Есть картинка в public/art/ (листы
// ui.png и icons.png из docs/ART.md) — элемент рисуется ей, растягиваясь 3- или 9-slice; нет картинки или
// ?art=code — графикой кодом в том же духе: тёплые цвета, тёмно-коричневый контур, нижняя кромка, блик.
// Все размеры — в координатах раскладки 1080×1920, x и y — центр элемента (кроме addCounter: левый край).

import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { ART, artKey, hasArt, type IconName, type UiPart } from './art';
import { bounce, countTo, pop } from './juice';
import { motionOn } from './motion';
import { drawIcon, drawStar, OUTLINE } from './icons';
import { MODAL, onTapOutside } from './outside';
import { isSoft, softIcon } from './softIcons';
import { C, FONT, hex, W } from './theme';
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

const SHADE: Record<ButtonKind, { face: number; light: number; lip: number; rim: number; text: boolean }> = {
  green: { face: 0x6fd13a, light: 0xc4f58a, lip: 0x3d9a26, rim: 0xe39a3a, text: true },
  orange: { face: 0xff9a2e, light: 0xffd08a, lip: 0xc9650f, rim: 0xb8743a, text: true },
  cream: { face: 0xfff1d6, light: 0xfffaf0, lip: 0xd9b98a, rim: 0xb8743a, text: false },
};

/** Глянцевая кнопка-«таблетка» кодом (как на ключевых кадрах): тень, контур, деревянный ободок, кромка, лицо, блик. */
function drawPill(g: Phaser.GameObjects.Graphics, w: number, h: number, kind: ButtonKind) {
  const s = SHADE[kind];
  const r = h / 2;
  const lw = Math.max(4, Math.round(h * 0.04));
  const rim = Math.round(h * 0.075);
  const lip = Math.round(h * 0.1);
  const x0 = -w / 2;
  const y0 = -h / 2;
  g.clear();
  g.fillStyle(0x000000, 0.22).fillRoundedRect(x0, y0 + lip, w, h, r);
  g.fillStyle(OUTLINE, 1).fillRoundedRect(x0 - lw / 2, y0 - lw / 2, w + lw, h + lw, r + lw / 2);
  g.fillStyle(s.rim, 1).fillRoundedRect(x0 + lw / 2, y0 + lw / 2, w - lw, h - lw, r - lw / 2);
  g.fillStyle(0xffffff, 0.25).fillRoundedRect(x0 + lw, y0 + lw, w - lw * 2, rim * 0.8, rim * 0.4);
  const ix = x0 + lw / 2 + rim;
  const iy = y0 + lw / 2 + rim;
  const iw = w - lw - rim * 2;
  const ih = h - lw - rim * 2;
  const ir = Math.max(4, r - lw / 2 - rim);
  g.fillStyle(OUTLINE, 0.6).fillRoundedRect(ix - 2, iy - 2, iw + 4, ih + 4, ir + 2);
  g.fillStyle(s.lip, 1).fillRoundedRect(ix, iy, iw, ih, ir);
  g.fillStyle(s.face, 1).fillRoundedRect(ix, iy, iw, ih - lip, Math.min(ir, (ih - lip) / 2));
  // Блик: светлая полоса сверху и маленькая искра слева.
  g.fillStyle(s.light, 0.85).fillRoundedRect(ix + ih * 0.35, iy + ih * 0.1, iw - ih * 0.7, ih * 0.22, ih * 0.11);
  g.fillStyle(0xffffff, 0.8).fillCircle(ix + ih * 0.28, iy + ih * 0.3, ih * 0.07);
}

export interface Button extends Phaser.GameObjects.Container {
  setLabel(text: string): void;
  /** Неактивная кнопка серая и не нажимается. */
  setEnabled(on: boolean): void;
}

/**
 * Нажатие: сжатие до 0,94 на pointerdown, на отпускание над кнопкой — упругий возврат, звук и действие.
 * Неактивная (`setData('disabled', true)`) не реагирует.
 */
/** Зона нажатия маленьких кнопок: 44 pt на самом узком экране (360 точек — 1080 единиц). */
const MIN_HIT = 136;

/** hit — сторона зоны нажатия, если она больше самой кнопки. */
function pressable(c: Phaser.GameObjects.Container, onClick: () => void, hit = 0) {
  if (hit > c.width) c.setInteractive({ hitArea: new Phaser.Geom.Rectangle((c.width - hit) / 2, (c.height - hit) / 2, hit, hit), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true });
  else c.setInteractive({ useHandCursor: true });
  let pressed = false;
  const base = () => (c.getData('baseScale') as number | undefined) ?? 1;
  const release = (bouncy: boolean) => {
    c.scene.tweens.killTweensOf(c);
    if (bouncy && motionOn()) c.scene.tweens.add({ targets: c, scale: base(), duration: 260, ease: 'Back.Out' });
    else c.setScale(base());
  };
  c.on('pointerdown', () => {
    if (c.getData('disabled')) return;
    pressed = true;
    c.scene.tweens.killTweensOf(c);
    if (motionOn()) c.scene.tweens.add({ targets: c, scale: base() * 0.94, duration: 70, ease: 'Sine.Out' });
    else c.setScale(base() * 0.94);
  });
  c.on('pointerout', () => {
    if (!pressed) return;
    pressed = false;
    release(false);
  });
  c.on('pointerup', () => {
    if (!pressed) return;
    pressed = false;
    release(true);
    sfx('tap');
    onClick();
  });
}

/** Серый вид неактивного элемента: картинкам — серый оттенок, графике кодом и тексту — прозрачность. */
function greyOut(c: Phaser.GameObjects.Container, off: boolean) {
  c.setData('disabled', off);
  for (const ch of c.list) {
    if (ch instanceof Phaser.GameObjects.Image || ch instanceof Phaser.GameObjects.NineSlice) {
      if (off) ch.setTint(0x9a9a9a);
      else ch.clearTint();
      // Без WebGL оттенков нет — неактивное просто прозрачнее.
      if (c.scene.game.renderer.type === Phaser.CANVAS) ch.setAlpha(off ? 0.5 : 1);
    } else if (ch instanceof Phaser.GameObjects.Container) greyOut(ch, off);
    else (ch as unknown as Phaser.GameObjects.Components.Alpha).setAlpha?.(off ? 0.6 : 1);
  }
  if (off) c.disableInteractive();
  else c.setInteractive({ useHandCursor: true });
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
  c.setEnabled = (on: boolean) => greyOut(c, !on);
  return c;
}

/** Значок по имени: картинка icons/<name>, иначе кодом. size — сторона квадрата. */
export function addIcon(scene: Phaser.Scene, x: number, y: number, name: IconName, size: number): Phaser.GameObjects.Image | Phaser.GameObjects.Graphics {
  const key = artKey(ART.icon(name));
  if (hasArt(scene, ART.icon(name))) {
    const img = scene.add.image(x, y, key);
    return img.setScale(size / Math.max(img.width, img.height));
  }
  if (isSoft(name)) return scene.add.image(x, y, softIcon(scene, name)).setDisplaySize(size, size);
  const g = scene.add.graphics({ x, y });
  drawIcon(g, name, 0, 0, size);
  return g;
}

export type RoundKind = 'wood' | 'green';

export interface RoundButton extends Phaser.GameObjects.Container {
  /** Неактивная кнопка тусклая и не нажимается. */
  setEnabled(on: boolean): void;
}

/** Круглая кнопка со значком: деревянная (ui/btn_round) или зелёная — главное действие (ui/btn_round_green). */
export function addRoundButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  icon: IconName,
  onClick: () => void,
  r = 64,
  kind: RoundKind = 'wood',
): RoundButton {
  const c = scene.add.container(x, y) as RoundButton;
  // Зелёной круглой на листе ещё нет (ART-TODO): берём деревянную и кладём в середину глянцевое зелёное лицо.
  const own = kind === 'green' ? art(scene, 'btn_round_green') : null;
  const key = own ?? art(scene, 'btn_round');
  if (key) {
    const img = scene.add.image(0, 0, key);
    c.add(img.setScale((r * 2) / Math.max(img.width, img.height)));
    if (kind === 'green' && !own) {
      const g = scene.add.graphics();
      const face = r * 0.7;
      g.fillStyle(OUTLINE, 0.75).fillCircle(0, 0, face + 3);
      g.fillStyle(0x3d9a26, 1).fillCircle(0, 0, face);
      g.fillStyle(0x6fd13a, 1).fillCircle(0, -face * 0.08, face * 0.9);
      g.fillStyle(0xc4f58a, 0.85).fillEllipse(0, -face * 0.52, face * 1.15, face * 0.4);
      g.fillStyle(0xffffff, 0.8).fillCircle(-face * 0.55, -face * 0.35, face * 0.1);
      c.add(g);
    }
  } else {
    const g = scene.add.graphics();
    const lw = Math.max(4, r * 0.07);
    g.fillStyle(0x000000, 0.22).fillCircle(0, r * 0.1, r);
    g.fillStyle(OUTLINE, 1).fillCircle(0, 0, r + lw / 2);
    // Ободок: тёмное и светлое дерево.
    g.fillStyle(0x9a5a2a, 1).fillCircle(0, 0, r - lw / 2);
    g.fillStyle(0xd08a42, 1).fillCircle(0, -r * 0.04, r - lw / 2 - r * 0.06);
    g.fillStyle(0xffffff, 0.22).fillEllipse(0, -r * 0.62, r * 1.1, r * 0.3);
    const face = r * 0.72;
    g.fillStyle(OUTLINE, 0.7).fillCircle(0, 0, face + 3);
    if (kind === 'green') {
      g.fillStyle(0x3d9a26, 1).fillCircle(0, 0, face);
      g.fillStyle(0x6fd13a, 1).fillCircle(0, -face * 0.08, face * 0.9);
      g.fillStyle(0xc4f58a, 0.8).fillEllipse(0, -face * 0.55, face * 1.1, face * 0.38);
    } else {
      g.fillStyle(0xe8a95e, 1).fillCircle(0, 0, face);
      g.fillStyle(0xf6cf8f, 1).fillCircle(0, -face * 0.08, face * 0.9);
      g.fillStyle(0xffffff, 0.35).fillEllipse(0, -face * 0.55, face * 1.1, face * 0.34);
    }
    c.add(g);
  }
  // Билет «Ярмарки» широкий: в общем размере он теряется.
  c.add(addIcon(scene, 0, -r * 0.03, icon, r * (icon === 'pass_icon' ? 1.4 : 0.95)));
  c.setSize(r * 2, r * 2);
  pressable(c, onClick, MIN_HIT);
  c.setEnabled = (on: boolean) => {
    // Без цели нажатия кнопка просто тусклая (инструменты стройки), серый — у кнопок-действий (addButton).
    c.setData('disabled', !on).setAlpha(on ? 1 : 0.55);
    if (c.input) c.input.enabled = on;
  };
  return c;
}

/** Кружок с числом на углу кнопки (запас бустеров); text '+' — купить. */
export function addBadge(scene: Phaser.Scene, x: number, y: number, text: string, r = 30): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const plus = text === '+';
  g.fillStyle(OUTLINE, 1).fillCircle(0, 0, r + 4);
  g.fillStyle(plus ? 0x3d9a26 : 0xc8322f, 1).fillCircle(0, 0, r);
  g.fillStyle(plus ? 0x6fd13a : 0xe8423f, 1).fillCircle(0, -r * 0.08, r * 0.86);
  c.add(g);
  c.add(scene.add.text(0, -r * 0.08, text, labelStyle(Math.round(r * 1.25))).setOrigin(0.5));
  return c;
}

/** Точка «доступно»: коралловая, с кремовым ободком, мягко пульсирует. Когда гореть — farm/alerts.ts. */
export function addDot(scene: Phaser.Scene, x: number, y: number, r = 19): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(OUTLINE, 1).fillCircle(0, 0, r + 8);
  g.fillStyle(0xfff1d6, 1).fillCircle(0, 0, r + 5);
  g.fillStyle(0xd9382c, 1).fillCircle(0, 0, r);
  g.fillStyle(0xff6a4d, 1).fillCircle(0, -r * 0.1, r * 0.86);
  g.fillStyle(0xffffff, 0.6).fillEllipse(-r * 0.28, -r * 0.42, r * 0.55, r * 0.36);
  // У Graphics нет размеров: без зоны getBounds кнопки с точкой уезжает в угол, и обучение подсвечивает не её.
  const c = scene.add.container(x, y, [g, scene.add.zone(0, 0, r * 2, r * 2)]).setName('dot');
  if (motionOn()) scene.tweens.add({ targets: g, scale: 1.14, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  g.once('destroy', () => scene.tweens?.killTweensOf(g));
  return c;
}
/** Зажечь или погасить точку на кнопке или карточке. */
export function setDot(scene: Phaser.Scene, host: Phaser.GameObjects.Container, on: boolean, x = 48, y = -48) {
  const was = host.getByName('dot');
  if (on && !was) host.add(addDot(scene, x, y));
  if (!on) was?.destroy();
}

/** Кремовая подпись-«таблетка» с тёмным текстом (подсказки, пояснения). */
export function addNote(scene: Phaser.Scene, x: number, y: number, text: string): Phaser.GameObjects.Container {
  const label = scene.add.text(0, 0, text, labelStyle(TYPE.body, false)).setOrigin(0.5).setAlign('center');
  const w = label.width + 96;
  const h = label.height + 48;
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.2).fillRoundedRect(-w / 2, -h / 2 + 8, w, h, h / 2);
  g.fillStyle(OUTLINE, 1).fillRoundedRect(-w / 2 - 3, -h / 2 - 3, w + 6, h + 6, h / 2 + 3);
  g.fillStyle(0xfff1d6, 1).fillRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, h / 2 - 2);
  c.add([g, label]);
  c.setSize(w, h);
  return c;
}

/** Всплывающая подсказка: кремовая подпись, сама исчезает. */
export function addToast(scene: Phaser.Scene, x: number, y: number, text: string, hold = 1300): Phaser.GameObjects.Container {
  const c = addNote(scene, x, y, text).setDepth(20000).setAlpha(0);
  // Длинная подпись сжимается, чтобы не упереться в края экрана.
  const fit = Math.min(1, (W - 80) / c.width);
  c.setScale(0.9 * fit);
  scene.tweens.chain({
    targets: c,
    tweens: [
      { alpha: 1, scale: fit, duration: 160, ease: 'Back.Out' },
      { alpha: 0, y: y - 40, delay: hold, duration: 260, onComplete: () => c.destroy() },
    ],
  });
  return c;
}

/** Красная круглая кнопка «закрыть» (ui/btn_close). */
export function addCloseButton(scene: Phaser.Scene, x: number, y: number, onClick: () => void, r = 44, hit = MIN_HIT): Phaser.GameObjects.Container {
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
  pressable(c, onClick, hit);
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
    g.fillStyle(0xa8642c, 1).fillRoundedRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, r - 3);
    g.fillStyle(0xe2ad6b, 1).fillRoundedRect(-w / 2 + 12, -h / 2 + 10, w - 24, h - 25, r - 8);
    // Волокна дерева и два гвоздика по краям, как на плашках ключевых кадров.
    g.lineStyle(2, 0xc98a4a, 0.7);
    for (const k of [0.32, 0.62]) g.lineBetween(-w / 2 + h * 0.4, -h / 2 + 10 + (h - 25) * k, w / 2 - h * 0.4, -h / 2 + 10 + (h - 25) * k);
    g.fillStyle(0xffffff, 0.3).fillRoundedRect(-w / 2 + h * 0.3, -h / 2 + 14, w - h * 0.6, h * 0.12, h * 0.06);
    g.fillStyle(0x8a929b, 1).fillCircle(w / 2 - h * 0.24, 0, Math.max(3, h * 0.05));
    c.add(g);
  }
  c.setSize(w, h);
  return c;
}

export interface Counter extends Phaser.GameObjects.Container {
  /** Новое число: animate — накрутить и подпрыгнуть значком (пополнение). */
  setValue(n: number, animate?: boolean): void;
  /** Где значок на экране — цель для flyTo. */
  iconPoint(): { x: number; y: number };
}

/** Счётчик в шапке: плашка, значок у левого края, число. x — левый край, y — середина. */
export function addCounter(scene: Phaser.Scene, x: number, y: number, icon: IconName, value: number, w = 300, h = 96, padRight = 22): Counter {
  const c = scene.add.container(x + w / 2, y) as Counter;
  c.add(addPlaque(scene, 0, 0, w, h));
  const ico = addIcon(scene, -w / 2 + h * 0.42, -2, icon, h * 1.05);
  c.add(ico);
  const text = scene.add.text(-w / 2 + h * 0.98, -h * 0.05, '', labelStyle(TYPE.number)).setOrigin(0, 0.5);
  c.add(text);
  const fmt = new Intl.NumberFormat();
  let shown = value;
  // Длинное число сжимается, чтобы не вылезти за плашку (padRight — место справа, например под «+»).
  const room = w - h * 0.98 - padRight;
  const put = (n: number) => {
    text.setScale(1).setText(fmt.format(n));
    if (text.width > room) text.setScale(room / text.width);
  };
  c.setValue = (n: number, animate = false) => {
    if (!animate) {
      shown = n;
      put(n);
      return;
    }
    bounce(scene, ico, 0.25);
    countTo(scene, shown, n, (v) => put(v));
    shown = n;
  };
  c.iconPoint = () => {
    const m = c.getWorldTransformMatrix();
    return { x: m.tx + (-w / 2 + h * 0.42) * m.scaleX, y: m.ty };
  };
  c.setValue(value);
  c.setSize(w, h);
  return c;
}

/** Лента заголовка окна (ui/ribbon, 3-slice) с подписью. */
export function addRibbon(scene: Phaser.Scene, x: number, y: number, w: number, label: string, h = 120, /** Наибольшая ширина подписи. */ max = Infinity): Phaser.GameObjects.Container {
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
  const title = scene.add.text(0, key ? -h * 0.06 : -h * 0.12, label, labelStyle(TYPE.title)).setOrigin(0.5);
  // Длинный заголовок (армянский, греческий) сжимается до лицевой части ленты, без хвостов.
  c.add(title.setScale(Math.min(1, Math.min(max, w - h * 1.5) / title.width)));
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
  let last = -1;
  c.setProgress = (v: number) => {
    const fw = Math.max(h - inset * 2, (w - inset * 2) * Phaser.Math.Clamp(v, 0, 1));
    const fh = h - inset * 2;
    // Та же длина — рамка остаётся прежней.
    if (fw === last) return;
    last = fw;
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

export interface Window extends Phaser.GameObjects.Container {
  /** Содержимое окна: координаты от центра окна. */
  content: Phaser.GameObjects.Container;
  close(): void;
}

/**
 * Окно поверх экрана: затемнение (тап по нему — закрыть), кремовое окно 9-slice, лента-заголовок, крестик,
 * появление с отскоком. Глубина — над всем (20000). onClose — после того, как окно исчезло.
 */
/** В окне держат или ещё катится список (scrollList.ts). */
const listBusy = (o: unknown): boolean => {
  const { busy, list } = o as { busy?: boolean; list?: unknown[] };
  return busy === true || (list ?? []).some(listBusy);
};

export function addWindow(scene: Phaser.Scene, opts: { w: number; h: number; title?: string; onClose?: () => void; closable?: boolean }): Window {
  const cam = scene.cameras.main;
  const cx = cam.midPoint.x;
  const cy = cam.midPoint.y;
  const root = scene.add.container(0, 0).setDepth(20000) as Window;
  const dim = scene.add.rectangle(cx, cy, cam.width / cam.zoom + 4, cam.height / cam.zoom + 4, 0x2a1a0e, 0.55).setInteractive();
  const win = scene.add.container(cx, cy);
  // Тап по пустому месту окна не проваливается на затемнение и не закрывает его.
  win.add(scene.add.zone(0, 0, opts.w, opts.h).setInteractive());
  win.add(addPanel(scene, 0, 0, opts.w, opts.h, 'cream'));
  const body = scene.add.container(0, opts.title ? 30 : 0);
  win.add(body);
  if (opts.title) win.add(addRibbon(scene, 0, -opts.h / 2 + 10, Math.min(opts.w + 60, Math.max(420, opts.title.length * 44 + 220)), opts.title, 120, opts.w - (opts.closable === false ? 0 : 2 * 84))); // крестик не касается букв
  let closing = false;
  root.close = () => {
    if (closing) return;
    closing = true;
    const done = () => {
      root.destroy();
      opts.onClose?.();
    };
    if (!motionOn()) return done();
    scene.tweens.add({ targets: dim, alpha: 0, duration: 160 });
    scene.tweens.add({ targets: win, scale: 0.85, alpha: 0, duration: 160, ease: 'Sine.In', onComplete: done });
  };
  if (opts.closable !== false) {
    win.add(addCloseButton(scene, opts.w / 2 - 18, -opts.h / 2 + 18, () => root.close(), 46).setName('close'));
    // Мимо окна тапают случайно, особенно прокручивая список: закрывает крестик (и «Назад»), остальное — настройка.
    if (MODAL.tapOutside) onTapOutside(scene, dim, () => root.close(), () => listBusy(win));
  }
  root.add([dim, win]);
  root.content = body;
  if (motionOn()) {
    dim.setAlpha(0);
    scene.tweens.add({ targets: dim, alpha: 1, duration: 180 });
    pop(scene, win);
  }
  sfx('pop');
  return root;
}

/** Детерминированный генератор случайных чисел (одна и та же поляна при каждом запуске). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Пучок травы и цветок — детали поляны кодом. */
export function drawTuft(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number, color = C.grassDark) {
  g.fillStyle(color, 1);
  g.fillTriangle(x - s * 0.5, y, x - s * 0.15, y, x - s * 0.45, y - s * 0.8);
  g.fillTriangle(x - s * 0.2, y, x + s * 0.2, y, x, y - s);
  g.fillTriangle(x + s * 0.15, y, x + s * 0.5, y, x + s * 0.45, y - s * 0.75);
}

export function drawFlower(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number, color: number) {
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    g.fillStyle(color, 1).fillCircle(x + Math.cos(a) * s * 0.42, y + Math.sin(a) * s * 0.42, s * 0.34);
  }
  g.fillStyle(0xffd23f, 1).fillCircle(x, y, s * 0.26);
}

const FLOWERS = [0xffffff, 0xffffff, 0xff8fb1, 0xc79bff, 0xffd23f];

/**
 * Трава на всю видимую область: плитка tiles/tex_grass, иначе кодом — солнечная поляна как на ключевых кадрах:
 * мягкие светлые пятна, пучки травы, мелкие цветы. density — доля деталей (0 — гладкая трава).
 */
export function addGrass(scene: Phaser.Scene, view: ViewRect, opts: { seed?: number; density?: number } = {}): Phaser.GameObjects.GameObject {
  const name = ART.tex('grass');
  if (hasArt(scene, name)) {
    return scene.add.tileSprite(view.x + view.w / 2, view.y + view.h / 2, view.w, view.h, artKey(name)).setDepth(-10);
  }
  const g = scene.add.graphics().setDepth(-10);
  const rand = rng(opts.seed ?? 7);
  const density = opts.density ?? 1;
  g.fillStyle(C.grass, 1).fillRect(view.x, view.y, view.w, view.h);
  // Пятна света и тени — крупные мягкие эллипсы.
  const blots = Math.round(((view.w * view.h) / 60000) * Math.max(0.4, density));
  for (let i = 0; i < blots; i++) {
    const x = view.x + rand() * view.w;
    const y = view.y + rand() * view.h;
    const light = rand() < 0.6;
    g.fillStyle(light ? C.grassLight : C.grassDark, light ? 0.45 : 0.25).fillEllipse(x, y, 120 + rand() * 220, 60 + rand() * 110);
  }
  const details = Math.round(((view.w * view.h) / 9000) * density);
  for (let i = 0; i < details; i++) {
    const x = view.x + rand() * view.w;
    const y = view.y + rand() * view.h;
    if (rand() < 0.7) drawTuft(g, x, y, 14 + rand() * 12, rand() < 0.5 ? C.grassDark : C.grassLine);
    else drawFlower(g, x, y, 10 + rand() * 6, FLOWERS[Math.floor(rand() * FLOWERS.length)]);
  }
  return g;
}

/**
 * Рука-указатель обучения: кончик пальца — в (x, y), сама рука ниже и правее; покачивается к цели.
 * Картинка ui/hand (палец вверх-влево), иначе — перчатка кодом. Глубина — над миром (15000).
 */
export function addPointer(scene: Phaser.Scene, x: number, y: number, size = 150): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y).setDepth(15000);
  const key = art(scene, 'hand');
  if (key) {
    const img = scene.add.image(0, 0, key).setOrigin(0.05, 0.05);
    img.setScale(size / Math.max(img.width, img.height));
    c.add(img);
  } else {
    const g = scene.add.graphics();
    const u = size / 100;
    g.setRotation(-Math.PI / 4);
    // Палец и ладонь — от кончика (0, 0) вниз; поворот уводит руку вниз-вправо.
    const part = (px: number, py: number, w: number, h: number, r: number) => {
      g.fillStyle(OUTLINE, 1).fillRoundedRect((px - w / 2 - 4) * u, (py - 4) * u, (w + 8) * u, (h + 8) * u, (r + 4) * u);
    };
    const face = (px: number, py: number, w: number, h: number, r: number, col: number) => {
      g.fillStyle(col, 1).fillRoundedRect((px - w / 2) * u, py * u, w * u, h * u, r * u);
    };
    part(0, 0, 22, 56, 11);
    part(4, 40, 56, 50, 18);
    face(0, 0, 22, 56, 11, 0xffffff);
    face(4, 40, 56, 50, 18, 0xffffff);
    g.fillStyle(0xd9d2c8, 1).fillRoundedRect(-24 * u, 74 * u, 56 * u, 16 * u, 8 * u);
    g.lineStyle(3 * u, 0xc9bfb2, 1).lineBetween(-10 * u, 46 * u, -10 * u, 62 * u).lineBetween(8 * u, 46 * u, 8 * u, 62 * u);
    c.add(g);
  }
  if (motionOn()) scene.tweens.add({ targets: c, x: x + size * 0.12, y: y + size * 0.12, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  return c;
}

