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
  c.rect = () => ({ x: c.x - w / 2, y: c.y - h / 2, w, h });
  let was = '';
  c.put = (x, top, bottom, area) => {
    const up = top - h - 46 > area.y;
    const cx = Math.min(Math.max(x, area.x + w / 2 + 14), area.x + area.w - w / 2 - 14);
    c.setPosition(cx, up ? top - 40 - h / 2 : bottom + 40 + h / 2);
    const dx = Math.min(Math.max(x - cx, -w / 2 + 60), w / 2 - 60);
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

/** Культуры над пустой грядкой: нажали — `take`, закрытая — `locked`. */
export function addSeedBubble(scene: Phaser.Scene, d: SaveData, depth: number, take: (p: Phaser.Input.Pointer, crop: Seed) => void, locked: (level: number) => void): ToolBubble {
  const list = seedOrder(d.level, d.settings.lastCrop);
  const { c, body } = bubble(scene, list.length * CELL_W + 24, SEED_H, depth);
  let first = { x: 0, y: 0 };
  list.forEach((s, i) => {
    const x = (i - (list.length - 1) / 2) * CELL_W;
    const open = d.level >= SEEDS[s].level;
    const cell = scene.add.container(x, 0).setName(`seed_${s}`);
    if (open) {
      const g = scene.add.graphics();
      g.fillStyle(i ? 0xf3e2bf : 0xdcf2bd, 1).fillRoundedRect(-CELL_W / 2 + 6, -SEED_H / 2 + 14, CELL_W - 12, SEED_H - 28, 26);
      g.fillStyle(0xfffdf6, 1).fillRoundedRect(-CELL_W / 2 + 14, 74, CELL_W - 28, 58, 20);
      cell.add([g, addGood(scene, 0, -66, s, 118), fitText(text(scene, 0, 34, spanText(SEEDS[s].time * 1000), TYPE.caption + 2), CELL_W - 20)]);
      // Домик амбара и число: чего не хватает, то и сажать.
      cell.add([addItemImage(scene, -34, 102, 'barn', 54), fitText(text(scene, 26, 101, fmt(have(d, s)), TYPE.caption + 4), 62).setName('in_barn')]);
      if (!i) first = { x, y: -66 };
    } else {
      const pic = addGood(scene, 0, -66, s, 100).setAlpha(0.4);
      if ('setTint' in pic) (pic as Phaser.GameObjects.Image).setTint(0x8c8c8c);
      const note = text(scene, 0, 50, t('from_level', { n: SEEDS[s].level }), TYPE.caption - 3).setWordWrapWidth(CELL_W - 8).setAlpha(0.75);
      if (note.height > 80) note.setScale(80 / note.height);
      cell.add([pic, addIcon(scene, 34, -34, 'lock', 58), note]);
    }
    cell.setSize(CELL_W, SEED_H).setInteractive({ useHandCursor: open });
    cell.on('pointerdown', (p: Phaser.Input.Pointer) => (open ? take(p, s) : (bounce(scene, cell, 0.06), locked(SEEDS[s].level))));
    body.add(cell);
  });
  c.tool = 'seed';
  c.grip = () => ({ x: c.x + first.x, y: c.y + first.y });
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
