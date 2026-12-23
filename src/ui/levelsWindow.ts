// Все уровни плиткой в три колонки: пройденный можно пройти ещё раз ради звёзд, текущий подсвечен, следующие — под замком.

import type Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { LEVEL_COUNT } from '../data/levels';
import { t } from '../i18n';
import type { SaveData } from '../state/save';
import { fitText, openWindow, pair, text } from './farmWindows';
import { bounce, pulse } from './juice';
import { addIcon, addStar, type Window } from './kit';
import { addScrollList } from './scrollList';
import { TYPE } from './typo';
import { currentView } from './viewport';

const COLS = 3;
const [CELL_W, CELL_H, STEP] = [286, 212, 230];

export function openLevels(scene: Phaser.Scene, d: SaveData, play: (level: number) => void): Window {
  const h = Math.min(1560, currentView(scene).h - 240);
  const win = openWindow(scene, { w: 980, h, title: t('levels_title') }).setName('levels') as Window;
  const c = win.content;
  const top = -h / 2 + 70;
  // Готовые уровни кончились — дальше идут собранные на ходу: в списке все, до которых дошли.
  const count = Math.max(LEVEL_COUNT, d.level);
  const got = Object.values(d.stars).reduce((s, n) => s + n, 0);
  pair(scene, c, 0, top + 62, 'star', `${got} / ${count * 3}`, TYPE.number);
  c.add(fitText(text(scene, 0, top + 128, t('replay_note'), TYPE.caption + 5), 860));

  const list = addScrollList(scene, 0, top + 172, 910, h - 300);
  c.add(list);
  const make = (n: number, x: number) => () => {
    const [stars, now, open] = [d.stars[n] ?? 0, n === d.level, n <= d.level];
    const cell = scene.add.container(x, 0).setName(`level_${n}`);
    const g = scene.add.graphics();
    g.fillStyle(now ? 0x2f7d1c : stars === 3 ? 0xe09a1a : open ? 0xcfae7c : 0xd3c3a2, 1).fillRoundedRect(-CELL_W / 2, -CELL_H / 2, CELL_W, CELL_H, 30);
    g.fillStyle(now ? 0xa6e36c : stars === 3 ? 0xffeeb0 : open ? 0xfffdf6 : 0xeadfc6, 1).fillRoundedRect(-CELL_W / 2 + 6, -CELL_H / 2 + 6, CELL_W - 12, CELL_H - 18, 25);
    const num = text(scene, 0, -42, String(n), TYPE.title);
    cell.add([g, num]);
    if (!open) {
      num.setAlpha(0.45);
      cell.add(addIcon(scene, 0, 42, 'lock', 78));
    } else if (now && !stars) cell.add(addIcon(scene, 0, 44, 'level', 96));
    else for (let k = 0; k < 3; k++) cell.add(addStar(scene, (k - 1) * 74, 42 + (k === 1 ? 6 : 0), 72, k < stars));
    cell.setSize(CELL_W, CELL_H).setInteractive({ useHandCursor: open });
    cell.on('pointerup', () => {
      if (!open) return void (sfx('error'), bounce(scene, cell, 0.06));
      sfx('tap');
      win.close();
      play(n);
    });
    if (now && pulse(scene, cell, 0.03)) cell.once('destroy', () => scene.tweens?.killTweensOf(cell));
    return cell;
  };
  for (let i = 0; i < count; i++) list.item(12 + Math.floor(i / COLS) * STEP, CELL_H, make(i + 1, ((i % COLS) - 1) * (CELL_W + 14)), String(i + 1));
  list.finish(24 + Math.ceil(count / COLS) * STEP);
  // Открывается на текущем: он в середине.
  list.scrollTo(Math.max(0, Math.floor((d.level - 1) / COLS) * STEP - (h - 300 - STEP) / 2));
  return win;
}
