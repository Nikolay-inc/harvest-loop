// Окна фермы (этап 5): магазин с вкладками, панель постройки, выбор культуры для грядки, участок и новый район.
// Окна только показывают и спрашивают — действие выполняет сцена (колбэки), правила — src/farm/farm.ts.

import type Phaser from 'phaser';
import { BOOSTER_ICON } from '../data/boosters';
import { coinsPerCycle, cozy, cycles, emptyBeds, limitOf, owned, period, plotWhyNot, priceOf, ready, typeOf, totalStars, upgradePrice, waitLeft, whyNot } from '../farm/farm';
import { canUpgrade, currency, def, lastPlotCozy, MAX_LEVEL, SEEDS, SHOP_BUILD, SHOP_DECO, type ItemType, type Seed } from '../data/buildings';
import { DISTRICT_RULES, districtOf, plotOffer, type District } from '../farm/map';
import { t, tk } from '../i18n';
import { pushBack } from '../backNav';
import type { Building, SaveData } from '../state/save';
import { ART, artKey, hasArt, type IconName } from './art';
import { addItemImage } from './itemArt';
import { addButton, addIcon, addRoundButton, addStar, addWindow, labelStyle, type Button, type ButtonKind, type Window } from './kit';
import { drawCrop } from './levelArt';
import { TYPE } from './typo';
import { currentView } from './viewport';

export const itemName = (type: ItemType) => tk(`item_${type}`);

/** Время словами: «12 мин», «1 ч 20 мин», меньше минуты — «меньше минуты». */
export function timeText(ms: number): string {
  const min = Math.ceil(ms / 60_000);
  if (ms < 60_000) return t('time_soon');
  if (min < 60) return t('time_min', { m: min });
  return min % 60 ? t('time_hm', { h: Math.floor(min / 60), m: min % 60 }) : t('time_h', { h: min / 60 });
}

type Text = Phaser.GameObjects.Text;
/** Ужать подпись, если не помещается. */
export function fitText(o: Text, w: number): Text {
  if (o.width > w) o.setScale(w / o.width);
  return o;
}
export function button(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void, w: number, kind: ButtonKind = 'cream', h = 112): Button {
  const b = addButton(scene, x, y, label, onClick, { kind, w, h });
  if (b.width > w) b.setScale(w / b.width).setData('baseScale', w / b.width);
  return b;
}
export const text = (scene: Phaser.Scene, x: number, y: number, s: string, size: number = TYPE.body, light = false) => scene.add.text(x, y, s, labelStyle(size, light)).setOrigin(0.5).setAlign('center');

/** Окно, которое закрывается и кнопкой «Назад». */
export function openWindow(scene: Phaser.Scene, opts: Parameters<typeof addWindow>[1]): Window {
  let off = () => {};
  const w = addWindow(scene, { ...opts, onClose: () => opts.onClose?.() });
  off = pushBack(() => w.close());
  w.once('destroy', () => off());
  return w;
}

/** Значок и подпись в ряд, середина — x. */
export function pair(scene: Phaser.Scene, c: Phaser.GameObjects.Container, x: number, y: number, icon: IconName, label: string, size: number = TYPE.body, max = 1000, light = false) {
  const o = scene.add.text(0, y - 2, label, labelStyle(size, light)).setOrigin(0, 0.5);
  const i = size * 1.35;
  fitText(o, max - i - 8);
  const w = i + 8 + o.displayWidth;
  o.setX(x - w / 2 + i + 8);
  c.add([addIcon(scene, x - w / 2 + i / 2, y, icon, i), o]);
}

/** Что даёт предмет: монеты за цикл, бустер, уют. */
function effect(b: Pick<Building, 'type' | 'lv'>): { icon: IconName; text: string } | null {
  const type = typeOf(b);
  const it = def(type);
  if (it.kind === 'prod') return { icon: 'coin', text: t('per_time', { n: coinsPerCycle(b), time: timeText(period(b)) }) };
  if (it.kind === 'work') return { icon: BOOSTER_ICON[it.booster!], text: t('per_time', { n: 1, time: timeText(period(b)) }) };
  if (type === 'barn') return { icon: 'harvest', text: t('barn_bonus', { n: 10 * (b.lv - 1) }) };
  if (it.cozy) return { icon: 'heart', text: `+${it.cozy * b.lv}` };
  return null;
}

// ── Магазин ───────────────────────────────────────────────────────────────────────────────────────────────────

export type ShopTab = 'build' | 'deco' | 'stock';
/** Последняя открытая вкладка и страница — чтобы вернуться туда же. */
const memory: { tab: ShopTab; page: Record<ShopTab, number> } = { tab: 'build', page: { build: 0, deco: 0, stock: 0 } };

export function openShop(scene: Phaser.Scene, d: SaveData, on: { buy(t: ItemType): void; unstore(index: number): void }, tab?: ShopTab): Window {
  const view = currentView(scene);
  const h = Math.min(1560, view.h - 240);
  const win = openWindow(scene, { w: 1010, h, title: t('shop_title') });
  const c = win.content;
  if (tab) memory.tab = tab;
  const body = scene.add.container(0, 0);
  c.add(body);
  const top = -h / 2 + 60;
  const rows = h > 1450 ? 3 : 2;
  const cardW = 440;
  const cardH = Math.min(360, (h - 420) / rows - 16);

  const draw = () => {
    body.removeAll(true);
    (['build', 'deco', 'stock'] as ShopTab[]).forEach((k, i) =>
      body.add(button(scene, (i - 1) * 300, top + 60, t(`tab_${k}`), () => {
        memory.tab = k;
        draw();
      }, 286, memory.tab === k ? 'orange' : 'cream', 104)),
    );
    const list = cards();
    const pages = Math.max(1, Math.ceil(list.length / (rows * 2)));
    const page = Math.min(memory.page[memory.tab], pages - 1);
    if (!list.length) body.add(text(scene, 0, 0, t('stock_empty')).setWordWrapWidth(760));
    list.slice(page * rows * 2, (page + 1) * rows * 2).forEach((make, i) => {
      const card = scene.add.container((i % 2 ? 1 : -1) * (cardW / 2 + 12), top + 150 + cardH / 2 + Math.floor(i / 2) * (cardH + 16));
      make(card);
      body.add(card);
    });
    if (pages > 1) {
      const y = h / 2 - 125;
      const go = (n: number) => () => {
        memory.page[memory.tab] = n;
        draw();
      };
      const prev = addRoundButton(scene, -170, y, 'back', go(page - 1), 56);
      const next = addRoundButton(scene, 170, y, 'back', go(page + 1), 56);
      (next.list[next.list.length - 1] as Phaser.GameObjects.Image).setScale(-(next.list[next.list.length - 1] as Phaser.GameObjects.Image).scaleX, (next.list[next.list.length - 1] as Phaser.GameObjects.Image).scaleY);
      prev.setEnabled(page > 0);
      next.setEnabled(page < pages - 1);
      body.add([prev, next, text(scene, 0, y, `${page + 1}/${pages}`)]);
    }
  };

  const base = (card: Phaser.GameObjects.Container, type: ItemType, name: string, dim: boolean) => {
    const g = scene.add.graphics();
    g.fillStyle(0xcfae7c, 1).fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 26);
    g.fillStyle(dim ? 0xefe3cc : 0xfffdf6, 1).fillRoundedRect(-cardW / 2 + 4, -cardH / 2 + 4, cardW - 8, cardH - 12, 23);
    g.fillStyle(0xa8d86c, dim ? 0.3 : 0.75).fillEllipse(-105, 40, 190, 74);
    const img = addItemImage(scene, -105, -14, type, Math.min(def(type).kind === 'deco' || canUpgrade(type) ? 190 : 140, cardH - 170));
    if (dim) img.setTint(0x9a9a9a).setAlpha(0.8);
    card.add([g, img, fitText(text(scene, 0, -cardH / 2 + 36, name), cardW - 40)]);
  };

  const cards = (): ((c: Phaser.GameObjects.Container) => void)[] => {
    if (memory.tab === 'stock') {
      // Одинаковые предметы — одной карточкой с числом.
      const groups = new Map<string, { index: number; type: ItemType; lv: number; n: number }>();
      d.inventory.forEach((it, index) => {
        const key = `${it.type}:${it.lv}`;
        const g = groups.get(key);
        if (g) g.n++;
        else groups.set(key, { index, type: typeOf(it), lv: it.lv, n: 1 });
      });
      return [...groups.values()].map((g) => (card) => {
        base(card, g.type, itemName(g.type), false);
        card.add(text(scene, 110, -30, `×${g.n}`, TYPE.number));
        if (g.lv > 1) pair(scene, card, 110, 30, 'star', String(g.lv));
        card.add(button(scene, 0, cardH / 2 - 62, t('place'), () => (win.close(), on.unstore(g.index)), 380, 'green', 92));
      });
    }
    // Доступное — впереди, закрытое районом — в конце.
    const rank = (k: ItemType) => ({ district: 3, level: 2, farmer: 2, limit: 1, money: 0, null: 0 })[String(whyNot(d, k)) as 'null'];
    const list = (memory.tab === 'build' ? SHOP_BUILD : SHOP_DECO).slice().sort((a, b) => rank(a) - rank(b) || def(a).level - def(b).level);
    return list.map((type) => (card) => {
      const why = whyNot(d, type);
      const it = def(type);
      base(card, type, itemName(type), why === 'district' || why === 'level' || why === 'farmer');
      // Доход: сколько — крупно, за какое время — строкой ниже.
      const e = effect({ type, lv: 1 });
      const timed = it.kind === 'prod' || it.kind === 'work';
      if (e) pair(scene, card, 105, -54, e.icon, timed ? `+${it.coins ?? 1}` : e.text, TYPE.body, 210);
      if (timed) card.add(fitText(text(scene, 105, -2, timeText((it.period ?? 0) * 1000), TYPE.caption + 3), 210));
      const max = limitOf(d, type);
      if (Number.isFinite(max)) card.add(text(scene, 105, 44, `${owned(d, type)}/${max}`, TYPE.caption + 3));
      const y = cardH / 2 - 62;
      if (why === 'district') return pair(scene, card, 0, y, 'lock', t(it.era === 2 ? 'district_1' : 'district_2'), TYPE.body, cardW - 40);
      if (why === 'level') return pair(scene, card, 0, y, 'lock', t('level_title', { n: it.level }), TYPE.body, cardW - 40);
      if (why === 'farmer') return pair(scene, card, 0, y, 'lock', t('farmer_level', { n: it.farmer! }), TYPE.body, cardW - 40);
      if (why === 'limit') return card.add(fitText(text(scene, 0, y, t(type === 'bed' ? 'limit_bed' : 'limit')), cardW - 40));
      const b = button(scene, 0, y, '', () => (win.close(), on.buy(type)), 380, why ? 'cream' : 'green', 92).setName(`buy_${type}`);
      pair(scene, b, 0, -4, currency(type) === 'harvest' ? 'harvest' : 'coin', String(priceOf(d, type)), TYPE.number, 340, true);
      if (why) b.setEnabled(false);
      card.add(b);
    });
  };
  draw();
  return win;
}

// ── Панель постройки ──────────────────────────────────────────────────────────────────────────────────────────

export function openItem(scene: Phaser.Scene, d: SaveData, b: Building, now: number, on: { collect(): void; upgrade(): void; move(): void; store(): void; /** Ролик: цикл готов сейчас; нет — кнопки нет. */ hurry?: () => void }): Window {
  const type = typeOf(b);
  const it = def(type);
  const price = upgradePrice(b);
  const h = 1080;
  const win = openWindow(scene, { w: 900, h, title: itemName(type) });
  const c = win.content;
  const g = scene.add.graphics();
  g.fillStyle(0xa8d86c, 0.75).fillEllipse(-190, -170, 340, 120);
  c.add([g, addItemImage(scene, -190, -265, type, 330)]);
  for (let i = 0; i < MAX_LEVEL; i++) c.add(addStar(scene, 190 + (i - 1) * 100, -350, 90, i < b.lv));
  const now1 = effect(b);
  if (now1) pair(scene, c, 190, -245, now1.icon, now1.text, TYPE.body, 380);
  // Производство: сколько накоплено и когда следующее.
  if (it.kind === 'prod' || it.kind === 'work') {
    const n = cycles(b, now);
    const max = it.kind === 'prod' ? 4 : 1;
    const left = waitLeft(b, now);
    c.add(fitText(text(scene, 190, -165, t('stored', { n, max })), 380));
    c.add(fitText(text(scene, 190, -105, left ? t('next_in', { time: timeText(left) }) : t('stored_full'), TYPE.caption + 3), 380));
  }
  // Улучшение: что станет и сколько стоит.
  const box = scene.add.graphics();
  box.fillStyle(0xe8d4a8, 1).fillRoundedRect(-390, -40, 780, 230, 26).fillStyle(0xfffdf6, 1).fillRoundedRect(-385, -35, 770, 218, 23);
  c.add(box);
  if (price === null) c.add(text(scene, 0, 72, t('max_level'), TYPE.number));
  else {
    const next = effect({ type: b.type, lv: b.lv + 1 });
    if (next) pair(scene, c, 0, 12, next.icon, `${now1?.text ?? ''} → ${next.text}`, TYPE.body, 720);
    const up = button(scene, 0, 115, '', () => (win.close(), on.upgrade()), 620, 'green', 116);
    const label = scene.add.text(-270, -6, t('upgrade'), labelStyle(TYPE.body)).setOrigin(0, 0.5);
    fitText(label, 320);
    up.add(label);
    pair(scene, up, 180, -4, 'harvest', String(price), TYPE.number, 230, true);
    if (d.harvest < price) {
      up.setEnabled(false);
      c.add(fitText(text(scene, 0, 214, t('need_harvest', { n: price - d.harvest }), TYPE.caption + 3), 760));
    }
    c.add(up);
  }
  const y = h / 2 - 175;
  if (ready(b, now)) c.add(button(scene, 0, y - 125, t('collect'), () => (win.close(), on.collect()), 620, 'orange'));
  else if (on.hurry && waitLeft(b, now)) {
    const go = button(scene, 0, y - 125, '', () => (win.close(), on.hurry!()), 620, 'orange').setName('ad_hurry');
    pair(scene, go, 0, -4, 'video', t('ad_hurry'), TYPE.body + 4, 560, true);
    c.add(go);
  }
  if (it.fixed) c.add(button(scene, 0, y, t('move'), () => (win.close(), on.move()), 620));
  else {
    c.add(button(scene, -200, y, t('move'), () => (win.close(), on.move()), 380));
    c.add(button(scene, 200, y, t('to_store'), () => (win.close(), on.store()), 380));
  }
  return win;
}

// ── Грядка ────────────────────────────────────────────────────────────────────────────────────────────────────

let plantAll = true;
export function openSeeds(scene: Phaser.Scene, d: SaveData, onPick: (s: Seed, all: boolean) => void): Window {
  const empty = emptyBeds(d).length;
  const win = openWindow(scene, { w: 960, h: empty > 1 ? 1180 : 1010, title: t('seeds_title') });
  const c = win.content;
  const top = -(empty > 1 ? 590 : 505) + 90;
  (Object.keys(SEEDS) as Seed[]).forEach((s, i) => {
    const def1 = SEEDS[s];
    const open = d.level >= def1.level;
    const card = scene.add.container(((i % 3) - 1) * 288, top + 190 + Math.floor(i / 3) * 400);
    const g = scene.add.graphics();
    g.fillStyle(0xcfae7c, 1).fillRoundedRect(-135, -185, 270, 370, 26);
    g.fillStyle(open ? 0xfffdf6 : 0xefe3cc, 1).fillRoundedRect(-131, -181, 262, 358, 23);
    card.add(g);
    if (hasArt(scene, ART.crop(s))) {
      const img = scene.add.image(0, -85, artKey(ART.crop(s)));
      card.add(img.setScale(150 / Math.max(img.width, img.height)).setAlpha(open ? 1 : 0.45));
    } else {
      const cg = scene.add.graphics({ x: 0, y: -85 });
      drawCrop(cg, s, 0, 0, 150);
      card.add(cg.setAlpha(open ? 1 : 0.45));
    }
    card.add(fitText(text(scene, 0, 22, tk(`crop_${s}`)), 235));
    if (open) {
      pair(scene, card, 0, 80, 'coin', `+${def1.coins}`, TYPE.body, 230);
      card.add(fitText(text(scene, 0, 138, timeText(def1.time * 1000), TYPE.caption + 3), 230));
      card.setSize(270, 370).setInteractive({ useHandCursor: true });
      card.on('pointerup', () => (win.close(), onPick(s, plantAll && empty > 1)));
    } else pair(scene, card, 0, 100, 'lock', String(def1.level), TYPE.body, 230);
    c.add(card);
  });
  if (empty > 1) {
    let b: Button;
    const draw = () => {
      b?.destroy();
      b = button(scene, 0, 590 - 175, t(plantAll ? 'plant_all' : 'plant_one', { n: empty }), () => {
        plantAll = !plantAll;
        draw();
      }, 700, plantAll ? 'orange' : 'cream', 104);
      c.add(b);
    };
    draw();
  }
  return win;
}

// ── Участок и район ───────────────────────────────────────────────────────────────────────────────────────────

/** Строка условия: галочка или замок, значок, подпись. */
function rule(scene: Phaser.Scene, c: Phaser.GameObjects.Container, y: number, ok: boolean, icon: IconName, label: string) {
  const g = scene.add.graphics();
  g.fillStyle(ok ? 0xdff3c4 : 0xf6dfc8, 1).fillRoundedRect(-370, y - 52, 740, 104, 24);
  c.add([g, addIcon(scene, -310, y, icon, 76), fitText(scene.add.text(-250, y - 2, label, labelStyle(TYPE.body, false)).setOrigin(0, 0.5), 500), addIcon(scene, 315, y, ok ? 'check' : 'lock', 64)]);
}

export function openPlotWindow(scene: Phaser.Scene, d: SaveData, p: number, onBuy: () => void): Window {
  const o = plotOffer(d.plots, p);
  const why = plotWhyNot(d, p);
  const need = lastPlotCozy(districtOf(p));
  const rules: [boolean, IconName, string][] = [];
  if (d.level < o.level) rules.push([false, 'harvest', t('need_level', { n: o.level })]);
  if (o.last) rules.push([cozy(d) >= need, 'heart', t('need_cozy', { n: need, have: cozy(d) })]);
  const h = 640 + rules.length * 120;
  const win = openWindow(scene, { w: 880, h, title: t('plot_title') });
  const c = win.content;
  const top = -h / 2 + 110;
  c.add(text(scene, 0, top + 70, t('plot_note')).setWordWrapWidth(740));
  rules.forEach((r, i) => rule(scene, c, top + 210 + i * 120, ...r));
  const b = button(scene, 0, h / 2 - 190, '', () => (win.close(), onBuy()), 560, 'green', 130);
  pair(scene, b, 0, -4, 'coin', String(o.price), TYPE.number, 500, true);
  c.add(b);
  if (why) b.setEnabled(false);
  if (why === 'money') c.add(fitText(text(scene, 0, h / 2 - 290, t('need_coins', { n: o.price - d.coins }), TYPE.caption + 3), 740));
  return win;
}

export function openDistrictWindow(scene: Phaser.Scene, d: SaveData, k: District, canOpen: boolean, onOpen: () => void): Window {
  const r = DISTRICT_RULES[k];
  const win = openWindow(scene, { w: 900, h: 980, title: t(k === 1 ? 'district_1' : 'district_2') });
  const c = win.content;
  const row = k === 1 ? (['smithy', 'bakery', 'dairy'] as const) : (['workshop', 'cheese', 'townhall'] as const);
  row.forEach((type, i) => c.add(addItemImage(scene, (i - 1) * 240, -290, type, 210)));
  c.add(text(scene, 0, -115, t(k === 1 ? 'district_1_note' : 'district_2_note')).setWordWrapWidth(760));
  rule(scene, c, 30, d.level >= r.level, 'harvest', t('need_level', { n: r.level }));
  rule(scene, c, 150, totalStars(d) >= r.stars, 'star', t('need_stars', { n: r.stars, have: totalStars(d) }));
  const b = button(scene, 0, 310, t('open'), () => (win.close(), onOpen()), 560, 'green', 130);
  if (!canOpen) b.setEnabled(false);
  c.add(b);
  return win;
}

