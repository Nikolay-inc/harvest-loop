// «Строка наград» (задание 3, пункт 2): что получил игрок — картинка и число рядом, ничего ни на что не наезжает.
// Одна на всю игру: окно победы, сундуки, задания дня, заказы, уровень фермера, карточки магазина. Раскладка — rowLayout.ts.

import type Phaser from 'phaser';
import { BOOSTER_ICON } from '../data/boosters';
import type { ItemType } from '../data/buildings';
import type { Reward } from '../data/chests';
import type { Good } from '../data/goods';
import type { TractorId } from '../data/tractors';
import type { IconName } from './art';
import { addArrow, addGood } from './goodArt';
import { OUTLINE } from './icons';
import { addItemImage } from './itemArt';
import { addIcon, labelStyle } from './kit';
import { placeRow } from './rowLayout';
import { addSkin } from './tractorSkins';

/** Одна пара. Картинка — что-то одно; xp — зелёный кружок опыта, как у уровня фермера в шапке. */
export interface Gain {
  icon?: IconName;
  good?: Good;
  item?: ItemType;
  tractor?: TractorId;
  xp?: true;
  text?: string;
}

export function gainsOf(r: Reward): Gain[] {
  const out: Gain[] = r.coins ? [{ icon: 'coin', text: `+${r.coins}` }] : [];
  for (const k of ['tow', 'shed', 'turn'] as const) {
    const n = r.boosters.filter((b) => b === k).length;
    if (n) out.push({ icon: BOOSTER_ICON[k], text: `+${n}` });
  }
  if (r.item) out.push({ item: r.item });
  if (r.tractor) out.push({ tractor: r.tractor });
  return out;
}
export const gainsOfBag = (bag: Partial<Record<Good, number>>): Gain[] => (Object.entries(bag) as [Good, number][]).filter(([, n]) => n > 0).map(([good, n]) => ({ good, text: `+${n}` }));

/** Картинка пары в квадрате size. */
export function addGainPic(scene: Phaser.Scene, g: Gain, size: number): Phaser.GameObjects.Image | Phaser.GameObjects.Graphics | Phaser.GameObjects.Container {
  if (g.good) return addGood(scene, 0, 0, g.good, size) as Phaser.GameObjects.Image;
  if (g.item) return addItemImage(scene, 0, 0, g.item, size);
  if (g.tractor) return addSkin(scene, g.tractor, 'carrot', 'tractor', size);
  if (g.xp) {
    const dot = scene.add.graphics();
    return dot.fillStyle(OUTLINE, 1).fillCircle(0, 0, size * 0.42).fillStyle(0x6fd13a, 1).fillCircle(0, 0, size * 0.32).fillStyle(0xffffff, 0.5).fillCircle(-size * 0.1, -size * 0.11, size * 0.08);
  }
  return addIcon(scene, 0, 0, g.icon ?? 'gift', size) as Phaser.GameObjects.Image;
}

export interface RewardRow extends Phaser.GameObjects.Container {
  /** Пары по порядку: контейнер с картинкой в нуле и числом справа. */
  slots: { box: Phaser.GameObjects.Container; label: Phaser.GameObjects.Text | null; gain: Gain }[];
  /** Сменить число: остальные пары подвинутся, если оно стало шире. */
  setText(i: number, s: string): void;
  /** Высота строки с учётом второй. */
  rowH: number;
}

export interface RowOptions {
  /** Картинка — квадрат такой стороны. */
  size: number;
  /** Ширина, за которую нельзя вылезать. */
  max: number;
  lines?: 1 | 2;
  /** Светлые числа с обводкой — на цветном фоне. */
  light?: boolean;
  /** Прижать к левому краю: x — левый край строки. */
  left?: boolean;
  /** Размер числа, доля картинки. */
  font?: number;
}

export function addRewardRow(scene: Phaser.Scene, x: number, y: number, gains: readonly Gain[], o: RowOptions): RewardRow {
  const row = scene.add.container(x, y).setName('reward_row') as RewardRow;
  row.slots = gains.map((gain) => {
    const label = gain.text ? scene.add.text(0, -o.size * 0.03, gain.text, labelStyle(Math.round(o.size * (o.font ?? 0.56)), !!o.light)).setOrigin(0, 0.5) : null;
    const box = scene.add.container(0, 0, [addGainPic(scene, gain, o.size)]);
    if (label) box.add(label);
    row.add(box);
    return { box, label, gain };
  });
  const place = () => {
    const p = placeRow(row.slots.map((s) => s.label?.width ?? 0), o.size, o.max, o.lines ?? 2);
    row.rowH = p.h;
    row.slots.forEach((s, i) => {
      const at = p.slots[i];
      s.box.setPosition(at.x + (o.left ? p.w / 2 : 0), at.y).setScale(p.scale);
      s.label?.setX((at.text - at.x) / p.scale);
    });
  };
  row.setText = (i, s) => {
    const { label } = row.slots[i];
    if (!label || label.text === s) return;
    const was = label.width;
    label.setText(s);
    if (label.width !== was) place();
  };
  place();
  return row;
}

/** «Вход → выход»: что берёт постройка и что даёт; числа — справа от своих картинок. */
export function addFlow(scene: Phaser.Scene, x: number, y: number, ins: readonly (readonly [Good, number])[], out: readonly [Good, number], size: number, max: number): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const gains = (list: readonly (readonly [Good, number])[]): Gain[] => list.map(([good, n]) => ({ good, ...(n > 1 ? { text: `×${n}` } : {}) }));
  let w = 0;
  const part = (list: readonly (readonly [Good, number])[]) => {
    const row = addRewardRow(scene, w, 0, gains(list), { size, max: 9999, lines: 1, left: true });
    const last = row.slots[row.slots.length - 1];
    w += last.box.x + (last.label ? last.label.x + last.label.width : size / 2);
    c.add(row);
  };
  if (ins.length) {
    part(ins);
    const s = size * 0.5;
    c.add(addArrow(scene, w + size * 0.16 + s / 2, 0, s));
    w += s + size * 0.32;
  }
  part([out]);
  for (const o of c.list) (o as Phaser.GameObjects.Container).x -= w / 2;
  if (w > max) c.setScale(max / w);
  return c;
}
