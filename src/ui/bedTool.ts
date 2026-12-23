// Посадка и сбор жестом (задание 3, пункт 1): пузырь с культурами над пустой грядкой, серп над спелой и значок в руке,
// пока палец ведут по грядкам. Здесь только вид; жесты — FarmScene, правила — src/farm/farm.ts (bedsAlong, nearestBed).

import type Phaser from 'phaser';
import { SEEDS, type Seed } from '../data/buildings';
import { seedOrder } from '../farm/farm';
import { have } from '../farm/chain';
import { fmt, t } from '../i18n';
import type { SaveData } from '../state/save';
import { fitText, text } from './farmWindows';
import { addGood } from './goodArt';
import { addItemImage } from './itemArt';
import { OUTLINE } from './icons';
import { bounce, pop } from './juice';
import { addIcon } from './kit';
import { motionOn } from './motion';
import { spanText } from '../farm/time';
import { TYPE } from './typo';

export type Tool = { kind: 'seed'; crop: Seed } | { kind: 'sickle' };

/** Пузырь у грядки: сам встаёт над ней (или под ней, если сверху тесно), хвостик смотрит на грядку. */
export interface ToolBubble extends Phaser.GameObjects.Container {
  /** Грядка, над которой висит. */
  bed: string;
  tool: 'seed' | 'sickle';
  /** Поставить у точки: верх и низ грядки на экране, границы — куда пузырю можно. */
  put(x: number, top: number, bottom: number, area: { x: number; y: number; w: number; h: number }): void;
  /** Место пузыря на экране. */
  rect(): { x: number; y: number; w: number; h: number };
  /** Середина инструмента на экране — откуда тянуть. */
  grip(): { x: number; y: number };
}

const CELL_W = 156;
/** Пузырь с культурами: внизу — сколько такой культуры уже в амбаре. */
const SEED_H = 310;

function bubble(scene: Phaser.Scene, w: number, h: number, depth: number): { c: ToolBubble; body: Phaser.GameObjects.Container } {
  const c = scene.add.container(0, 0).setDepth(depth) as ToolBubble;
  const tail = scene.add.graphics();
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.2).fillRoundedRect(-w / 2 - 6, -h / 2 + 4, w + 12, h + 10, 44);
  g.fillStyle(OUTLINE, 1).fillRoundedRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12, 44);
  g.fillStyle(0xfff6e4, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 38);
  const body = scene.add.container(0, 0);
  // Сам пузырь тоже ловит палец: промах между культурами не сажает и не двигает карту.
  const stop = scene.add.zone(0, 0, w, h).setInteractive();
  c.add([g, tail, stop, body]);
  c.rect = () => ({ x: c.x - (w * k0) / 2, y: c.y - (h * k0) / 2, w: w * k0, h: h * k0 });
  let was = '';
  /** Масштаб: высокий пузырь ужимается, чтобы встать целиком с той стороны грядки, где места больше. */
  let k0 = 1;
  c.put = (x, top, bottom, area) => {
    const [above, below] = [top - 46 - area.y, area.y + area.h - bottom - 46];
    const up = above > h || above >= below;
    k0 = Math.min(1, Math.max(0.62, (up ? above : below) / h), area.w / (w + 28));
    c.setScale(k0);
    const cx = Math.min(Math.max(x, area.x + (w * k0) / 2 + 14), area.x + area.w - (w * k0) / 2 - 14);
    c.setPosition(cx, up ? top - 40 - (h * k0) / 2 : bottom + 40 + (h * k0) / 2);
    const dx = Math.min(Math.max((x - cx) / k0, -w / 2 + 60), w / 2 - 60);
    const sig = `${up}:${Math.round(dx)}`;
    if (sig === was) return;
    was = sig;
    const [e, k] = [up ? h / 2 : -h / 2, up ? 1 : -1];
    tail.clear();
    tail.fillStyle(OUTLINE, 1).fillTriangle(dx - 34, e, dx + 34, e, dx, e + 42 * k);
    tail.fillStyle(0xfff6e4, 1).fillTriangle(dx - 26, e - 6 * k, dx + 26, e - 6 * k, dx, e + 30 * k);
  };
  return { c, body };
}

/** Культуры над пустой грядкой: нажали — `take`, закрытая — `locked`. Больше ROW культур — несколько рядов пониже. */
const ROW = 6;
export function addSeedBubble(scene: Phaser.Scene, d: SaveData, depth: number, take: (p: Phaser.Input.Pointer, crop: Seed) => void, locked: (level: number) => void): ToolBubble {
  const list = seedOrder(d.level);
  /** Прошлый выбор — на своём месте, но подсвечен: палец обучения берёт его. */
  const last = Math.max(0, list.findIndex((s) => s === d.settings.lastCrop && SEEDS[s].level <= d.level));
  const rows = Math.ceil(list.length / ROW);
  const cols = Math.ceil(list.length / rows);
  /** Клетка: высота, где картинка, время и запас, размер картинки. */
  const L = rows > 1 ? { h: 226, pic: -52, time: 20, stock: 70, box: 48, size: 98 } : { h: SEED_H, pic: -66, time: 34, stock: 102, box: 58, size: 118 };
  const pad = rows > 1 ? 4 : 14;
  const { c, body } = bubble(scene, cols * CELL_W + 24, rows * L.h + (rows > 1 ? 24 : 0), depth);
  let first = { x: 0, y: 0 };
  list.forEach((s, i) => {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, list.length - row * cols);
    const [x, y] = [((i % cols) - (inRow - 1) / 2) * CELL_W, (row - (rows - 1) / 2) * L.h];
    const open = d.level >= SEEDS[s].level;
    const cell = scene.add.container(x, y).setName(`seed_${s}`);
    if (open) {
      const g = scene.add.graphics();
      g.fillStyle(i === last ? 0xdcf2bd : 0xf3e2bf, 1).fillRoundedRect(-CELL_W / 2 + 6, -L.h / 2 + pad, CELL_W - 12, L.h - pad * 2, 26);
      g.fillStyle(0xfffdf6, 1).fillRoundedRect(-CELL_W / 2 + 14, L.stock - L.box / 2 + 1, CELL_W - 28, L.box, 20);
      cell.add([g, addGood(scene, 0, L.pic, s, L.size), fitText(text(scene, 0, L.time, spanText(SEEDS[s].time * 1000), TYPE.caption + 2), CELL_W - 20)]);
      // Домик амбара и число: чего не хватает, то и сажать.
      cell.add([addItemImage(scene, -34, L.stock, 'barn', L.box - 4), fitText(text(scene, 26, L.stock - 1, fmt(have(d, s)), TYPE.caption + 4), 62).setName('in_barn')]);
      if (i === last) first = { x, y: y + L.pic };
    } else {
      const pic = addGood(scene, 0, L.pic, s, L.size * 0.85).setAlpha(0.4);
      if ('setTint' in pic) (pic as Phaser.GameObjects.Image).setTint(0x8c8c8c);
      const note = text(scene, 0, rows > 1 ? 44 : 50, t('from_level', { n: SEEDS[s].level }), TYPE.caption - 3).setWordWrapWidth(CELL_W - 8).setAlpha(0.75);
      if (note.height > 80) note.setScale(80 / note.height);
      cell.add([pic, addIcon(scene, 34, L.pic + 32, 'lock', 58), note]);
    }
    cell.setSize(CELL_W, L.h).setInteractive({ useHandCursor: open });
    cell.on('pointerdown', (p: Phaser.Input.Pointer) => (open ? take(p, s) : (bounce(scene, cell, 0.06), locked(SEEDS[s].level))));
    body.add(cell);
  });
  c.tool = 'seed';
  c.grip = () => ({ x: c.x + first.x * c.scale, y: c.y + first.y * c.scale });
  pop(scene, body);
  return c;
}

/** Серп над спелой грядкой. */
export function addSickleBubble(scene: Phaser.Scene, depth: number, take: (p: Phaser.Input.Pointer) => void): ToolBubble {
  const { c, body } = bubble(scene, 200, 190, depth);
  const cell = scene.add.container(0, 0).setName('sickle').setSize(200, 190).setInteractive({ useHandCursor: true });
  const pic = addIcon(scene, 0, 0, 'tool_sickle', 150);
  cell.add(pic);
  cell.on('pointerdown', take);
  if (motionOn()) scene.tweens.add({ targets: pic, angle: { from: -9, to: 9 }, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  body.add(cell);
  c.tool = 'sickle';
  c.grip = () => ({ x: c.x, y: c.y });
  pop(scene, body);
  return c;
}

/** То, что едет под пальцем: мешочек с культурой или серп — чуть выше, чтобы палец его не закрывал. */
export function addHeldTool(scene: Phaser.Scene, tool: Tool, depth: number): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0).setDepth(depth);
  if (tool.kind === 'sickle') {
    const pic = addIcon(scene, 0, -66, 'tool_sickle', 170);
    c.add(pic);
    if (motionOn()) scene.tweens.add({ targets: pic, angle: { from: -16, to: 14 }, duration: 170, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
  } else c.add([addIcon(scene, 0, -76, 'seed_bag', 160), addGood(scene, 0, -58, tool.crop, 84)]);
  return c;
}

/** Семечки падают из мешочка на грядку. */
export function dropSeeds(scene: Phaser.Scene, from: { x: number; y: number }, to: { x: number; y: number }, depth: number) {
  if (!motionOn()) return;
  for (const [i, dx] of [-22, 0, 22].entries()) {
    const s = scene.add.graphics({ x: from.x + dx * 0.4, y: from.y }).setDepth(depth);
    s.fillStyle(OUTLINE, 1).fillEllipse(0, 0, 18, 24).fillStyle(0xf0c060, 1).fillEllipse(0, 0, 11, 17);
    scene.tweens.add({ targets: s, x: to.x + dx, y: to.y + (i % 2) * 12, duration: 190, delay: i * 25, ease: 'Quad.In', onComplete: () => s.destroy() });
  }
}
