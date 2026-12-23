// Покупки за деньги (этап 9): лавка, стартовый набор с таймером, мягкое предложение «Без рекламы». Открываются,
// только если магазин доступен (`Store.available()`). Выдача — в Store.purchase, окна лишь показывают результат.

import type Phaser from 'phaser';
import type { Reward } from '../data/chests';
import { BOOSTER_ICON } from '../data/boosters';
import { t, tk } from '../i18n';
import { PRODUCT_KEYS, Store, type ProductKey } from '../monetization/iap';
import { onSale, PRODUCTS, STARTER_TRACTOR } from '../monetization/rules';
import { SaveService } from '../state/save';
import { CROPS, type IconName } from './art';
import { button, fitText, openWindow, pair, text } from './farmWindows';
import { addIcon, type Window } from './kit';
import { addSkin } from './tractorSkins';
import { addTimer } from './timer';
import { farmNow } from '../farm/clock';
import { TYPE } from './typo';
import { currentView } from './viewport';

export interface StoreHooks {
  /** Куплено: показать, что выдано. */
  bought(key: ProductKey, r: Reward): void;
  say(text: string): void;
}

const ICON: Record<ProductKey, IconName> = { starter: 'gift', noads: 'noads', boosts_s: 'tow', boosts_l: 'chest', coins_s: 'coin', coins_l: 'coin' };

async function buy(key: ProductKey, win: Window, on: StoreHooks) {
  const r = await Store.purchase(key);
  if (r.ok) {
    if (win.active) win.close();
    on.bought(key, r.reward);
  } else if (r.reason !== 'cancelled') on.say(t('buy_failed'));
}

/** Что внутри: значки с числами в ряд. */
function contents(scene: Phaser.Scene, c: Phaser.GameObjects.Container, x: number, y: number, key: ProductKey, gap: number, size: number = TYPE.body) {
  const { reward: r, noAds } = PRODUCTS[key];
  const list: [IconName, string][] = [];
  if (r.coins) list.push(['coin', `+${r.coins}`]);
  for (const k of ['tow', 'shed'] as const) {
    const n = r.boosters.filter((b) => b === k).length;
    if (n) list.push([BOOSTER_ICON[k], `+${n}`]);
  }
  if (noAds && list.length) list.push(['noads', '']);
  list.forEach(([icon, label], i) => pair(scene, c, x + (i - (list.length - 1) / 2) * gap, y, icon, label, size, gap + 24));
}

export function openStore(scene: Phaser.Scene, now: number, on: StoreHooks): Window {
  const d = SaveService.load();
  const list = PRODUCT_KEYS.filter((k) => onSale(d, k, now));
  const rowH = 196;
  const h = Math.min(currentView(scene).h - 200, 330 + list.length * rowH);
  const win = openWindow(scene, { w: 980, h, title: t('store_title') });
  const c = win.content;
  const step = Math.min(rowH, (h - 330) / list.length);
  list.forEach((key, i) => {
    const y = -h / 2 + 95 + step * (i + 0.5);
    const g = scene.add.graphics();
    g.fillStyle(0xcfae7c, 1).fillRoundedRect(-440, y - step / 2 + 6, 880, step - 12, 26);
    g.fillStyle(key === 'starter' ? 0xffeeb8 : 0xfffdf6, 1).fillRoundedRect(-435, y - step / 2 + 11, 870, step - 24, 22);
    c.add(g);
    c.add(addIcon(scene, -355, y, ICON[key], Math.min(130, step - 40) * (key === 'coins_l' ? 1.15 : 1)));
    const name = text(scene, -265, y - (PRODUCTS[key].reward.coins || PRODUCTS[key].reward.boosters.length ? 38 : 0), tk(`prod_${key}`), TYPE.body + 4).setOrigin(0, 0.5);
    c.add(fitText(name, 390));
    contents(scene, c, key === 'starter' ? -45 : -75, y + 38, key, key === 'starter' ? 112 : 200, key === 'starter' ? TYPE.caption : TYPE.body);
    c.add(button(scene, 300, y, Store.price(key), () => void buy(key, win, on), 240, 'green', 108).setName(`iap_${key}`));
  });
  c.add(
    button(scene, 0, h / 2 - 140, t('restore'), () => {
      void Store.restore().then((n) => {
        if (win.active && n > 0) win.close();
        on.say(n > 0 ? t('restored') : t(n < 0 ? 'buy_failed' : 'restore_none'));
      });
    }, 560, 'cream', 104).setName('restore'),
  );
  return win;
}

/** Стартовый набор: крупно модель, что внутри и сколько осталось. */
export function openStarter(scene: Phaser.Scene, on: StoreHooks): Window {
  const until = SaveService.load().shop.starterUntil;
  const win = openWindow(scene, { w: 900, h: 1120, title: t('prod_starter') });
  const c = win.content;
  const g = scene.add.graphics();
  g.fillStyle(0xcfae7c, 1).fillRoundedRect(-380, -440, 760, 450, 30).fillStyle(0xffeeb8, 1).fillRoundedRect(-374, -434, 748, 436, 26);
  c.add(g);
  CROPS.slice(0, 3).forEach((crop, i) => c.add([addSkin(scene, STARTER_TRACTOR, crop, 'trailer', 190).setPosition((i - 1) * 215, -115), addSkin(scene, STARTER_TRACTOR, crop, 'tractor', 205).setPosition((i - 1) * 215, -315)]));
  contents(scene, c, 0, 85, 'starter', 195);
  c.add(fitText(text(scene, 0, 175, t('starter_note')), 780));
  c.add(addTimer(scene, 0, 240, () => until - farmNow(), { size: TYPE.caption + 4, max: 780, wrap: (time) => t('starter_left', { time }) }));
  c.add(button(scene, 0, 375, Store.price('starter'), () => void buy('starter', win, on), 560, 'green', 134).setName('iap_starter'));
  return win;
}

export function openNoAds(scene: Phaser.Scene, on: StoreHooks): Window {
  const win = openWindow(scene, { w: 860, h: 860, title: t('prod_noads') });
  const c = win.content;
  c.add([addIcon(scene, 0, -190, 'noads', 240), text(scene, 0, 30, t('noads_note')).setWordWrapWidth(720)]);
  c.add(button(scene, 0, 200, Store.price('noads'), () => void buy('noads', win, on), 480, 'green', 124).setName('iap_noads'));
  c.add(button(scene, 0, 325, t('later'), () => win.close(), 320, 'cream', 96));
  return win;
}
