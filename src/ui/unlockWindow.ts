// «Что открылось» (задача 18): карточка «Новое на ферме» после уровня и блок над сундуком в окне нового уровня фермера.
// Окно только показывает; что именно открылось и когда об этом сказать — src/farm/unlocks.ts и FarmScene.

import type Phaser from 'phaser';
import type { ItemType } from '../data/buildings';
import type { Good } from '../data/goods';
import { nextUnlock, type Unlock } from '../farm/unlocks';
import { t, tk } from '../i18n';
import type { IconName } from './art';
import { button, fitText, openWindow, text } from './farmWindows';
import { addGood } from './goodArt';
import { addItemImage } from './itemArt';
import { pop } from './juice';
import { addIcon, type Window } from './kit';
import { TYPE } from './typo';

/** Сколько открытий видно, остальные — «и ещё N». */
const SHOWN = 4;

function addPic(scene: Phaser.Scene, x: number, y: number, u: Unlock, size: number) {
  if (u.kind === 'building' || u.kind === 'deco' || u.id === 'orders') return addItemImage(scene, x, y, u.icon as ItemType, size);
  if (u.kind === 'crop' || u.kind === 'good') return addGood(scene, x, y, u.icon as Good, size);
  return addIcon(scene, x, y, u.icon as IconName, size);
}

/** Что с этим делать; у товаров, бустеров и заказов хватает названия. */
const hint = (u: Unlock) => (u.kind === 'crop' ? t('unlock_plant') : u.buyable ? t('unlock_buy') : '');
/** Ещё одна такая же постройка — с «+1». */
const nameOf = (u: Unlock) => tk(u.nameKey) + (u.n && u.id !== 'bed' ? ` +${u.n}` : '');

/** Карточка «Новое на ферме»: до четырёх новинок; «В магазин» — если что-то из них там продаётся. */
export function openUnlocks(scene: Phaser.Scene, list: readonly Unlock[], onShop: (type: ItemType) => void): Window {
  const seen = list.slice(0, SHOWN);
  const more = list.length - seen.length;
  const rows = Math.ceil(seen.length / 2);
  const [w, cw, ch] = [940, 400, 330];
  const h = 130 + rows * (ch + 20) + (more ? 70 : 0) + 190;
  const win = openWindow(scene, { w, h, title: t('unlock_new_farm') }).setName('unlocks') as Window;
  const c = win.content;
  const top = -h / 2 + 90;
  seen.forEach((u, i) => {
    // Последняя карточка неполного ряда — по середине.
    const alone = i === seen.length - 1 && i % 2 === 0;
    const card = scene.add.container(alone ? 0 : (i % 2 ? 1 : -1) * (cw / 2 + 10), top + ch / 2 + Math.floor(i / 2) * (ch + 20));
    const g = scene.add.graphics();
    g.fillStyle(0xcfae7c, 1).fillRoundedRect(-cw / 2, -ch / 2, cw, ch, 26);
    g.fillStyle(0xfffdf6, 1).fillRoundedRect(-cw / 2 + 5, -ch / 2 + 5, cw - 10, ch - 13, 22);
    g.fillStyle(0xa8d86c, 0.75).fillEllipse(0, 8, 210, 66);
    const note = hint(u);
    card.add([g, addPic(scene, 0, -52, u, 180), fitText(text(scene, 0, note ? 70 : 92, nameOf(u)), cw - 40)]);
    if (note) card.add(fitText(text(scene, 0, 122, note, TYPE.caption + 4).setAlpha(0.75), cw - 40));
    c.add(card);
    pop(scene, card, 150 + i * 110);
  });
  if (more) c.add(fitText(text(scene, 0, top + rows * (ch + 20) + 26, t('unlock_more', { n: more })).setName('unlock_more'), w - 120));
  const first = list.find((u) => u.buyable);
  const y = h / 2 - 120;
  if (first) {
    c.add(button(scene, -212, y, t('unlock_later'), () => win.close(), 390, 'cream', 124).setName('unlock_later'));
    c.add(button(scene, 212, y, t('unlock_shop'), () => (win.close(), onShop(first.id as ItemType)), 390, 'green', 124).setName('unlock_shop'));
  } else c.add(button(scene, 0, y, t('ok'), () => win.close(), 460, 'green', 124).setName('unlock_later'));
  return win;
}

/** Блок в окне нового уровня фермера: грядки и новинки фермы, а нет ничего — что откроется дальше. null — открыто всё. */
export function addFarmerNews(scene: Phaser.Scene, beds: readonly Unlock[], fresh: readonly Unlock[], level: number): { box: Phaser.GameObjects.Container; h: number } | null {
  const next = beds.length || fresh.length ? null : nextUnlock(level);
  if (!beds.length && !fresh.length && !next) return null;
  const shown = fresh.slice(0, SHOWN);
  // Длинное название — в две строки.
  const names = shown.map((u) => fitText(text(scene, 0, 0, nameOf(u), TYPE.caption + 4).setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(200), 200));
  const [w, title, line, pics] = [860, next ? 0 : 74, 92, shown.length ? 150 + Math.max(...names.map((o) => o.displayHeight)) : 0];
  const more = Math.max(0, fresh.length - SHOWN);
  const h = 40 + title + (beds.length || next ? line : 0) + pics + (more ? 50 : 0);
  const box = scene.add.container(0, 0).setName('farmer_news');
  const g = scene.add.graphics();
  g.fillStyle(0x4a2e1b, 1).fillRoundedRect(-w / 2 - 6, -h / 2 - 6, w + 12, h + 12, 42);
  g.fillStyle(0xfff6e0, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 36);
  box.add(g);
  let y = -h / 2 + 20;
  if (title) box.add(fitText(text(scene, 0, y + title / 2, t('unlock_title'), TYPE.body + 6), w - 80));
  y += title;
  for (const u of next ? [next] : beds) {
    const label = next ? t('unlock_next', { n: u.level, what: nameOf(u) }) : t('unlock_beds', { n: u.n ?? 0, max: u.max ?? 0 });
    const o = fitText(text(scene, 0, y + line / 2, label).setName(next ? 'farmer_next' : 'farmer_beds'), w - 190);
    const all = 84 + 16 + o.displayWidth;
    o.setX(-all / 2 + 100 + o.displayWidth / 2);
    box.add([addPic(scene, -all / 2 + 42, y + line / 2, u, 84), o]);
    y += line;
  }
  shown.forEach((u, i) => {
    const x = (i - (shown.length - 1) / 2) * 206;
    box.add([addPic(scene, x, y + 70, u, 124), names[i].setPosition(x, y + 140)]);
  });
  y += pics;
  if (more) box.add(text(scene, 0, y + 18, t('unlock_more', { n: more }), TYPE.caption + 4));
  return { box, h };
}
