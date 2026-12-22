// Окна прокачки (этап 6): награда (сундук открывается и отдаёт содержимое), звёзды со списком пройденных уровней,
// уровень фермера, задания дня, гараж. Окна только показывают и спрашивают — действие выполняет сцена.

import type Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { BOOSTER_ICON } from '../data/boosters';
import { def, type ItemType } from '../data/buildings';
import { CHEST, chestStars, chestsReady, farmerReward, farmerUnlocks, type Reward } from '../data/chests';
import { claimQuest, claimQuestChest, questChestReady, questDone, questReward, QUESTS } from '../data/quests';
import { COLLECTION, TRACTOR_IDS, wayOf, type TractorId } from '../data/tractors';
import { FARMER_MAX, farmerLevel, totalStars, xpFor } from '../farm/farm';
import { t, tk } from '../i18n';
import { SaveService, type SaveData } from '../state/save';
import { ART, artKey, CROPS, hasArt, type Crop, type IconName } from './art';
import { button, fitText, itemName, openWindow, pair, text } from './farmWindows';
import { addItemImage } from './itemArt';
import { pop, pulse, shake } from './juice';
import { addIcon, addProgressBar, addRoundButton, addStar, labelStyle, type Window } from './kit';
import { drawCrop } from './levelArt';
import { motionOn } from './motion';
import { sparkles } from './particles';
import { addSkin } from './tractorSkins';
import { TYPE } from './typo';
import { currentView } from './viewport';

export const tractorName = (id: TractorId) => tk(`tractor_${id}`);

/** Светлая карточка внутри окна; dim — недоступно. */
function plate(scene: Phaser.Scene, c: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number, dim = false, edge = 0xcfae7c) {
  const g = scene.add.graphics();
  g.fillStyle(edge, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, 26);
  g.fillStyle(dim ? 0xefe3cc : 0xfffdf6, 1).fillRoundedRect(x - w / 2 + 5, y - h / 2 + 5, w - 10, h - 13, 22);
  c.add(g);
}

/** Стрелки страниц: «‹ 1/3 ›». */
function pager(scene: Phaser.Scene, c: Phaser.GameObjects.Container, y: number, page: number, pages: number, go: (n: number) => void) {
  if (pages < 2) return;
  const prev = addRoundButton(scene, -170, y, 'back', () => go(page - 1), 56);
  const next = addRoundButton(scene, 170, y, 'back', () => go(page + 1), 56);
  const arrow = next.list[next.list.length - 1] as Phaser.GameObjects.Image;
  arrow.setScale(-arrow.scaleX, arrow.scaleY);
  prev.setEnabled(page > 0);
  next.setEnabled(page < pages - 1);
  c.add([prev, next, text(scene, 0, y, `${page + 1}/${pages}`)]);
}

// ── Награда ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Что выпало: окно с карточками. chest — сначала трясётся и открывается сундук. Награда уже выдана. */
export function openReward(scene: Phaser.Scene, title: string, r: Reward, opts: { chest?: boolean; note?: string; onClose?: () => void } = {}): Window {
  const cards: { draw: (c: Phaser.GameObjects.Container) => void; label: string }[] = [];
  const icon = (name: IconName, label: string) => cards.push({ draw: (c) => c.add(addIcon(scene, 0, -28, name, 130)), label });
  if (r.coins) icon('coin', `+${r.coins}`);
  for (const k of ['tow', 'shed', 'turn'] as const) {
    const n = r.boosters.filter((b) => b === k).length;
    if (n) icon(BOOSTER_ICON[k], `+${n}`);
  }
  if (r.item) cards.push({ draw: (c) => c.add(addItemImage(scene, 0, -28, r.item!, 150)), label: itemName(r.item) });
  if (r.tractor) cards.push({ draw: (c) => c.add(addSkin(scene, r.tractor!, 'carrot', 'tractor', 150).setY(-28)), label: tractorName(r.tractor) });
  const rows = Math.ceil(cards.length / 3);
  const top = opts.chest ? 330 : 90;
  const note = opts.note ? 100 : 0;
  const h = top + note + rows * 250 + 270;
  const win = openWindow(scene, { w: 880, h, title, onClose: opts.onClose });
  const c = win.content;
  const y = -h / 2 + 60;
  const show = (delay: number) => {
    cards.forEach((card, i) => {
      const row = Math.floor(i / 3);
      const inRow = Math.min(3, cards.length - row * 3);
      const box = scene.add.container((i % 3 - (inRow - 1) / 2) * 260, y + top - 60 + note + 125 + row * 250);
      plate(scene, box, 0, 0, 240, 230);
      card.draw(box);
      box.add(fitText(text(scene, 0, 74, card.label, TYPE.body), 215));
      // Одна награда — крупно.
      if (cards.length === 1) box.setScale(1.15);
      c.add(box);
      pop(scene, box, delay + i * 130);
    });
  };
  if (opts.chest) {
    const closed = addIcon(scene, 0, y + 140, 'chest', 270);
    c.add(closed);
    const open = () => {
      if (!win.active) return;
      closed.destroy();
      const o = addIcon(scene, 0, y + 140, 'chest_open', 290);
      c.add(o);
      pop(scene, o);
      const m = o.getWorldTransformMatrix();
      sparkles(scene, m.tx, m.ty, 20001);
      sfx('chest');
      show(120);
    };
    if (motionOn()) {
      shake(scene, closed, 10);
      scene.time.delayedCall(600, open);
    } else open();
  } else show(150);
  if (opts.note) c.add(fitText(text(scene, 0, y + top - 60 + 45, opts.note), 780));
  c.add(button(scene, 0, h / 2 - 150, t('take'), () => win.close(), 460, 'green', 124));
  return win;
}

// ── Звёзды ────────────────────────────────────────────────────────────────────────────────────────────────────

/** Звёзды: сколько до сундука и пройденные уровни — любой можно перепройти. */
export function openStars(scene: Phaser.Scene, d: SaveData, on: { chest(): void; play(level: number): void }): Window {
  const view = currentView(scene);
  const h = Math.min(1500, view.h - 260);
  const win = openWindow(scene, { w: 980, h, title: t('stars_title') });
  const c = win.content;
  const top = -h / 2 + 70;
  const total = chestStars(d);
  const ready = chestsReady(d);
  // Сундук: полоса до следующего или кнопка «Открыть».
  plate(scene, c, 0, top + 120, 860, 230);
  const chest = addIcon(scene, -320, top + 112, 'chest', 180);
  c.add(chest);
  if (ready) {
    pulse(scene, chest, 0.07);
    c.add(fitText(text(scene, 95, top + 62, t('chest_ready', { n: ready })), 600));
    c.add(button(scene, 95, top + 150, t('open'), () => (win.close(), on.chest()), 420, 'green', 108).setName('chest_open'));
  } else {
    const have = total % CHEST.stars;
    c.add(fitText(text(scene, 95, top + 72, t('chest_next', { n: CHEST.stars - have })), 600));
    const bar = addProgressBar(scene, 60, top + 150, 480, 56, have / CHEST.stars);
    c.add([bar, text(scene, 60, top + 146, `${have}/${CHEST.stars}`, TYPE.body, true), addIcon(scene, 350, top + 146, 'star', 76)]);
  }
  c.add(fitText(text(scene, 0, top + 285, t('replay_note'), TYPE.caption + 4), 860));
  // Пройденные уровни: последняя страница — свежие.
  const body = scene.add.container(0, 0);
  c.add(body);
  const cols = 5;
  const rows = Math.max(3, Math.floor((h - 590) / 168));
  const last = Object.keys(d.stars).length ? Math.max(...Object.keys(d.stars).map(Number)) : 0;
  const pages = Math.max(1, Math.ceil(last / (cols * rows)));
  const draw = (page: number) => {
    body.removeAll(true);
    for (let i = 0; i < cols * rows; i++) {
      const n = page * cols * rows + i + 1;
      if (n > last) break;
      const got = d.stars[n] ?? 0;
      const cell = scene.add.container(((i % cols) - (cols - 1) / 2) * 172, top + 400 + Math.floor(i / cols) * 168);
      plate(scene, cell, 0, 0, 158, 152, false, got === 3 ? 0xf0b429 : 0xcfae7c);
      cell.add(text(scene, 0, -26, String(n), TYPE.number));
      for (let k = 0; k < 3; k++) cell.add(addStar(scene, (k - 1) * 43, 34, 42, k < got));
      cell.setSize(158, 152).setInteractive({ useHandCursor: true }).on('pointerup', () => {
        sfx('tap');
        win.close();
        on.play(n);
      });
      body.add(cell);
    }
    pager(scene, body, h / 2 - 115, page, pages, draw);
  };
  if (last) draw(pages - 1);
  else body.add(text(scene, 0, top + 520, t('stars_empty')).setWordWrapWidth(740));
  return win;
}

// ── Уровень фермера ───────────────────────────────────────────────────────────────────────────────────────────

export function openFarmer(scene: Phaser.Scene, d: SaveData): Window {
  const lv = farmerLevel(d.farmerXp);
  const win = openWindow(scene, { w: 900, h: 1000, title: t('farmer_title', { n: lv }) });
  const c = win.content;
  c.add(fitText(text(scene, 0, -360, t('farmer_note')).setWordWrapWidth(760), 760));
  if (lv >= FARMER_MAX) {
    c.add(text(scene, 0, -60, t('max_level'), TYPE.title));
    return win;
  }
  const [from, to] = [xpFor(lv), xpFor(lv + 1)];
  c.add([addProgressBar(scene, 0, -235, 700, 72, (d.farmerXp - from) / (to - from)), text(scene, 0, -240, `${d.farmerXp - from}/${to - from}`, TYPE.body, true)]);
  // Награда следующего уровня и ближайшее, что откроется в магазине.
  const r = farmerReward(lv + 1);
  plate(scene, c, 0, -70, 780, 180);
  c.add(fitText(text(scene, 0, -118, t('farmer_next', { n: lv + 1 })), 720));
  pair(scene, c, r.boosters.length ? -140 : 0, -42, 'coin', `+${r.coins}`, TYPE.number, 260);
  if (r.boosters.length) pair(scene, c, 160, -42, BOOSTER_ICON[r.boosters[0]], '+1', TYPE.number, 260);
  const next = farmerUnlocks(lv, FARMER_MAX).sort((a, b) => unlockAt(a) - unlockAt(b))[0];
  if (next) {
    plate(scene, c, 0, 190, 780, 290);
    c.add([addItemImage(scene, -210, 180, next, 220), fitText(text(scene, 130, 130, itemName(next), TYPE.number), 420)]);
    pair(scene, c, 130, 220, 'lock', t('farmer_level', { n: unlockAt(next) }), TYPE.body, 420);
  }
  return win;
}
const unlockAt = (type: ItemType) => def(type).farmer ?? 0;

// ── Задания дня ───────────────────────────────────────────────────────────────────────────────────────────────

const QUEST_ICON: Record<string, IconName> = { harvest: 'harvest', win: 'check', perfect: 'star', perfect2: 'star', spare: 'moves', train: 'garage', booster: 'tow', tow: 'tow', shed: 'shed_plus', upgrade: 'build', farmcoins: 'coin', bed: 'harvest', plant: 'shop', deco: 'heart', orders: 'crate' };

/** left — сколько осталось до новых заданий, словами. */
export function openQuests(scene: Phaser.Scene, left: string, onReward: (r: Reward, chest: boolean) => void): Window {
  const win = openWindow(scene, { w: 980, h: 1330, title: t('quests_title') });
  const c = win.content;
  const top = -665 + 80;
  const body = scene.add.container(0, 0);
  c.add(body);
  const claim = (fn: (d: SaveData) => Reward | null, chest: boolean) => {
    let r: Reward | null = null;
    SaveService.update((d) => void (r = fn(d)));
    if (!r) return;
    sfx('coin');
    if (chest) win.close();
    else draw();
    onReward(r, chest);
  };
  const draw = () => {
    body.removeAll(true);
    const d = SaveService.load();
    body.add(fitText(text(scene, 0, top + 45, t('quests_left', { time: left }), TYPE.caption + 4), 820));
    d.quests.list.forEach((q, i) => {
      const y = top + 215 + i * 270;
      const done = questDone(q);
      plate(scene, body, 0, y, 880, 250, q.claimed, done && !q.claimed ? 0x6fbf3a : 0xcfae7c);
      if ((CROPS as readonly string[]).includes(q.id)) {
        if (hasArt(scene, ART.crop(q.id as Crop))) {
          const img = scene.add.image(-345, y - 5, artKey(ART.crop(q.id as Crop)));
          body.add(img.setScale(140 / Math.max(img.width, img.height)));
        } else {
          const g = scene.add.graphics({ x: -345, y: y - 5 });
          drawCrop(g, q.id as Crop, 0, 0, 140);
          body.add(g);
        }
      } else body.add(addIcon(scene, -345, y - 5, QUEST_ICON[q.id] ?? 'quests', 140));
      body.add(fitText(scene.add.text(-250, y - 62, questText(q), labelStyle(TYPE.body, false)).setOrigin(0, 0.5), 650));
      const r = questReward(d, i);
      if (q.claimed) body.add([addIcon(scene, -215, y + 42, 'check', 74), fitText(scene.add.text(-165, y + 40, t('quest_claimed'), labelStyle(TYPE.body, false)).setOrigin(0, 0.5), 500)]);
      else if (done) body.add(button(scene, 90, y + 42, t('take_reward', { n: r.coins }), () => claim((d) => claimQuest(d, i), false), 600, 'green', 108));
      else {
        body.add([addProgressBar(scene, -50, y + 44, 400, 56, q.progress / q.goal), text(scene, -50, y + 40, `${q.progress}/${q.goal}`, TYPE.body, true)]);
        pair(scene, body, 275, y + (r.boosters.length ? 12 : 42), 'coin', `+${r.coins}`, TYPE.body, 220);
        if (r.boosters.length) pair(scene, body, 275, y + 76, BOOSTER_ICON[r.boosters[0]], '+1', TYPE.body, 220);
      }
    });
    // Сундук за все три.
    const y = top + 1035;
    const ready = questChestReady(d);
    const chest = addIcon(scene, -310, y, d.quests.chestClaimed ? 'chest_open' : 'chest', 170);
    body.add(chest);
    if (ready) {
      pulse(scene, chest, 0.07);
      body.add(button(scene, 90, y, t('open'), () => claim((d) => claimQuestChest(d), true), 460, 'green', 124));
    } else body.add(text(scene, 100, y, t(d.quests.chestClaimed ? 'quests_done' : 'quests_chest')).setWordWrapWidth(560));
  };
  draw();
  return win;
}

export const questText = (q: { id: string; goal: number }) => {
  if (QUESTS[q.id]?.group === 'crop') return t('quest_crop', { crop: tk(`crop_${q.id}`), n: q.goal });
  return tk(`quest_${q.id === 'perfect2' ? 'perfect' : q.id}`, { n: q.goal });
};

// ── Гараж ─────────────────────────────────────────────────────────────────────────────────────────────────────

let lookCrop = 0;
/** Коллекция тракторов: тап — выбрать свою, купить за монеты или узнать, где взять. */
let garagePage = 0;
export function openGarage(scene: Phaser.Scene, on: { pick(id: TractorId): void; buy(id: TractorId): void; how(text: string): void; /** Показывать ли особую модель, которой ещё нет. */ special(id: TractorId): boolean; shop(): void }): Window {
  const view = currentView(scene);
  const h = Math.min(1560, view.h - 240);
  const win = openWindow(scene, { w: 1010, h, title: t('garage_title') });
  const c = win.content;
  const body = scene.add.container(0, 0);
  c.add(body);
  const crop = CROPS[lookCrop++ % CROPS.length];
  const top = -h / 2 + 70;
  const cw = 298;
  const ch = Math.min(335, (h - 330) / 4 - 14);
  const draw = () => {
    body.removeAll(true);
    const d = SaveService.load();
    body.add(fitText(text(scene, 0, top + 45, t('garage_note', { n: d.tractorsOwned.filter((id) => COLLECTION.includes(id as TractorId)).length, all: COLLECTION.length }), TYPE.caption + 4), 880));
    // Обычные модели — первой страницей; особые (набор, события) — отдельной, если такая есть или продаётся.
    const special = TRACTOR_IDS.filter((id) => !COLLECTION.includes(id) && (d.tractorsOwned.includes(id) || on.special(id)));
    const pages = special.length ? 2 : 1;
    const page = Math.min(garagePage, pages - 1);
    if (pages > 1) pager(scene, body, h / 2 - 125, page, pages, (n) => ((garagePage = n), draw()));
    (page ? special : COLLECTION).forEach((id, i) => {
      const own = d.tractorsOwned.includes(id);
      const used = d.tractorSkin === id;
      const way = wayOf(id);
      const card = scene.add.container(((i % 3) - 1) * (cw + 14), top + 95 + ch / 2 + Math.floor(i / 3) * (ch + 14));
      plate(scene, card, 0, 0, cw, ch, !own, used ? 0x6fbf3a : 0xcfae7c);
      card.add(addSkin(scene, id, crop, 'tractor', ch - 172).setY(-4).setAlpha(own ? 1 : 0.6));
      card.add(fitText(text(scene, 0, -ch / 2 + 34, tractorName(id), TYPE.caption + 6), cw - 34));
      const y = ch / 2 - 40;
      if (used) pair(scene, card, 0, y, 'check', t('tractor_used'), TYPE.caption + 4, cw - 40);
      else if (own) card.add(fitText(text(scene, 0, y, t('tractor_pick'), TYPE.caption + 4), cw - 40));
      else if (way.by === 'coins') pair(scene, card, 0, y, 'coin', String(way.n), TYPE.body, cw - 40);
      else if (way.by === 'stars') pair(scene, card, 0, y, 'star', `${Math.min(totalStars(d), way.n)}/${way.n}`, TYPE.body, cw - 40);
      else if (way.by === 'event') pair(scene, card, 0, y, 'crate', t('market_title'), TYPE.caption + 4, cw - 40);
      else if (way.by === 'shop') pair(scene, card, 0, y, 'gift', t('prod_starter'), TYPE.caption + 4, cw - 40);
      else pair(scene, card, 0, y, 'chest', t('tractor_chest'), TYPE.caption + 4, cw - 40);
      card.setSize(cw, ch).setInteractive({ useHandCursor: true }).on('pointerup', () => {
        if (used) return;
        if (own) {
          sfx('tap');
          on.pick(id);
          return draw();
        }
        if (way.by === 'coins') {
          win.close();
          return void openTractor(scene, id, way.n, d.coins, () => on.buy(id));
        }
        if (way.by === 'shop') return void (win.close(), on.shop());
        sfx('error');
        shake(scene, card, 8);
        on.how(way.by === 'stars' ? t('tractor_need_stars', { n: way.n }) : t(way.by === 'event' ? 'tractor_need_event' : 'tractor_need_chest'));
      });
      body.add(card);
    });
  };
  draw();
  return win;
}

function openTractor(scene: Phaser.Scene, id: TractorId, price: number, coins: number, onBuy: () => void): Window {
  const win = openWindow(scene, { w: 860, h: 1000, title: tractorName(id) });
  const c = win.content;
  plate(scene, c, 0, -90, 720, 560);
  CROPS.slice(0, 3).forEach((crop, i) => {
    const x = (i - 1) * 215;
    c.add([addSkin(scene, id, crop, 'trailer', 215).setPosition(x, 35), addSkin(scene, id, crop, 'tractor', 235).setPosition(x, -195)]);
  });
  c.add(fitText(text(scene, 0, 225, coins < price ? t('need_coins', { n: price - coins }) : t('tractor_note'), TYPE.caption + 4), 740));
  const b = button(scene, 0, 335, '', () => (win.close(), onBuy()), 520, 'green', 130);
  pair(scene, b, 0, -4, 'coin', String(price), TYPE.number, 460, true);
  if (coins < price) b.setEnabled(false);
  c.add(b);
  return win;
}
