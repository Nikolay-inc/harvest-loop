// Окна ежедневного (этап 10): награда за вход на 7 дней, приглашение на уровень дня и на «Рынок».

import type Phaser from 'phaser';
import { STAGES } from '../core/market';
import { BOOSTER_ICON } from '../data/boosters';
import { LOGIN, loginDay } from '../data/daily';
import { BEDS_PER_HELP, HELP_MAX } from '../data/market';
import { t } from '../i18n';
import type { SaveData } from '../state/save';
import type { IconName } from './art';
import { button, fitText, openWindow, pair, text, timeText } from './farmWindows';
import { pulse } from './juice';
import { addIcon, addProgressBar, type Window } from './kit';
import { TYPE } from './typo';

/** Семь дней: прошлые — с галочкой, сегодняшний — яркий; «Забрать» выдаёт. */
export function openLogin(scene: Phaser.Scene, d: SaveData, day: string, onTake: () => void): Window {
  const today = loginDay(d, day);
  const win = openWindow(scene, { w: 960, h: 1130, title: t('login_title') });
  const c = win.content;
  c.add(fitText(text(scene, 0, -445, t('login_note')), 820));
  LOGIN.forEach((r, i) => {
    const n = i + 1;
    const big = n === 7;
    const row = Math.floor(i / 3);
    const [w, h] = big ? [850, 210] : [270, 250];
    const card = scene.add.container(big ? 0 : ((i % 3) - 1) * 290, big ? 235 : -260 + row * 266);
    const g = scene.add.graphics();
    g.fillStyle(n === today ? 0x6fbf3a : 0xcfae7c, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 26);
    g.fillStyle(n === today ? 0xfff3c4 : n < today ? 0xefe3cc : 0xfffdf6, 1).fillRoundedRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 15, 21);
    card.add(g);
    card.add(fitText(text(scene, 0, -h / 2 + 38, t('login_day', { n }), TYPE.caption + 4), w - 40));
    if (big) {
      card.add([addIcon(scene, -150, 24, 'gift', 135), addIcon(scene, 20, 24, 'coin', 100)]);
      card.add(text(scene, 85, 24, `+${r.coins}`, TYPE.number).setOrigin(0, 0.5));
    } else {
      const icons: [IconName, string][] = [...(r.coins ? [['coin', `+${r.coins}`] as [IconName, string]] : []), ...r.boosters.map((b) => [BOOSTER_ICON[b], ''] as [IconName, string])];
      const k = icons.length;
      icons.forEach(([icon, label], j) => {
        const x = (j - (k - 1) / 2) * 82;
        card.add(addIcon(scene, x, 10, icon, k > 1 ? 82 : 116));
        if (label) card.add(text(scene, x, 90, label, TYPE.body));
      });
      if (!r.coins) card.add(text(scene, 0, 90, `+${r.boosters.length}`, TYPE.body));
    }
    if (n < today) card.add(addIcon(scene, w / 2 - 38, -h / 2 + 40, 'check', 72));
    c.add(card);
    if (n === today) pulse(scene, card, 0.03);
  });
  c.add(button(scene, 0, 435, t('take'), () => (win.close(), onTake()), 460, 'green', 128).setName('login_take'));
  return win;
}

/** Уровень дня: что за него дают. */
export function openDaily(scene: Phaser.Scene, onPlay: () => void): Window {
  const win = openWindow(scene, { w: 860, h: 860, title: t('daily_title') });
  const c = win.content;
  c.add([addIcon(scene, 0, -200, 'calendar', 230), text(scene, 0, 10, t('daily_note')).setWordWrapWidth(720)]);
  pair(scene, c, -170, 135, 'harvest', '×2', TYPE.number);
  pair(scene, c, 170, 135, 'star', '+1', TYPE.number);
  c.add(button(scene, 0, 295, t('play'), () => (win.close(), onPlay()), 460, 'green', 128).setName('daily_play'));
  return win;
}

/** «Рынок»: этап, помощь с грядок и сколько осталось. */
export function openMarket(scene: Phaser.Scene, d: SaveData, left: number, onPlay: () => void): Window {
  const done = d.market.stage >= STAGES;
  const win = openWindow(scene, { w: 900, h: 1040, title: t('market_title') });
  const c = win.content;
  c.add(addIcon(scene, 0, -310, 'crate', 220));
  c.add(text(scene, 0, -150, t(done ? 'market_all' : 'market_note')).setWordWrapWidth(760));
  c.add([addProgressBar(scene, 0, -5, 640, 64, d.market.stage / STAGES), text(scene, 0, -9, `${d.market.stage}/${STAGES}`, TYPE.body, true)]);
  pair(scene, c, 0, 85, 'crate', t('market_help_note', { have: d.market.help, beds: d.market.help >= HELP_MAX ? BEDS_PER_HELP : d.market.beds, all: BEDS_PER_HELP }), TYPE.caption + 6, 780);
  c.add(fitText(text(scene, 0, 155, t('starter_left', { time: timeText(left) }), TYPE.caption + 4), 760));
  c.add(button(scene, 0, 330, t(done ? 'close' : 'play'), () => (win.close(), done || onPlay()), 460, 'green', 128).setName('market_play'));
  return win;
}

/** Предложить напоминания перед системным вопросом. */
export function openNotifyAsk(scene: Phaser.Scene, onYes: () => void): Window {
  const win = openWindow(scene, { w: 860, h: 800, title: t('set_notify') });
  const c = win.content;
  c.add([addIcon(scene, 0, -190, 'calendar', 200), text(scene, 0, 10, t('notify_note')).setWordWrapWidth(720)]);
  c.add(button(scene, 0, 160, t('notify_yes'), () => (win.close(), onYes()), 460, 'green', 124));
  c.add(button(scene, 0, 290, t('later'), () => win.close(), 320, 'cream', 96));
  return win;
}
