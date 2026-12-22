// Окна фермы (этап 5): магазин с вкладками, панель постройки, выбор культуры для грядки, участок и новый район.
// Окна только показывают и спрашивают — действие выполняет сцена (колбэки), правила — src/farm/farm.ts.

import type Phaser from 'phaser';
import { BOOSTER_ICON } from '../data/boosters';
import { cozy, emptyBeds, limitOf, owned, period, plotWhyNot, priceOf, ready, typeOf, totalStars, upgradePrice, waitLeft, whyNot } from '../farm/farm';
import { canUpgrade, currency, def, lastPlotCozy, MAX_LEVEL, SEEDS, SHOP_BUILD, SHOP_DECO, type ItemType, type Seed } from '../data/buildings';
import { BARN, BED_YIELD, FLOWERS, GOODS, ORDERS, PENS, PRICE, RECIPES, recipesOf, type Good } from '../data/goods';
import { animals, barnLevel, barnSize, barnUsed, craftWhyNot, flowersNear, have, jobsOf, penOf, slots, workTime } from '../farm/chain';
import { farmNow } from '../farm/clock';
import { canFill, orderSlots } from '../farm/orders';
import { DISTRICT_RULES, districtOf, plotOffer, type District } from '../farm/map';
import { t, tk } from '../i18n';
import { pushBack } from '../backNav';
import { SaveService, type Building, type SaveData } from '../state/save';
import { ART, artKey, hasArt, type IconName } from './art';
import { addArrow, addFlow, addGood, goodName } from './goodArt';
import { addItemImage } from './itemArt';
import { addButton, addCloseButton, addIcon, addProgressBar, addRoundButton, addStar, addWindow, labelStyle, type Button, type ButtonKind, type Window } from './kit';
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

/** Что во что превращает постройка: загон — корм в товар на всех животных, переработка — первый рецепт. */
function flowOf(b: Pick<Building, 'type' | 'lv'>): { ins: [Good, number][]; out: [Good, number]; time: number } | null {
  const pen = PENS[typeOf(b)];
  if (pen) return { ins: pen.feed.slice(0, 1).map((g) => [g, animals(b)]), out: [pen.out, animals(b)], time: pen.time };
  const g = recipesOf(b.type)[0];
  return g ? { ins: RECIPES[g]!.need.map(([k, n]) => [k, n]), out: [g, 1], time: RECIPES[g]!.time } : null;
}

/** Что даёт предмет: бустер по времени, уют. */
function effect(b: Pick<Building, 'type' | 'lv'>): { icon: IconName; text: string } | null {
  const it = def(typeOf(b));
  if (it.kind === 'work') return { icon: BOOSTER_ICON[it.booster!], text: t('per_time', { n: 1, time: timeText(period(b)) }) };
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
      // Производство: «вход → выход» значками, за какое время — строкой ниже.
      const e = effect({ type, lv: 1 });
      const flow = flowOf({ type, lv: 1 });
      const timed = flow?.time ?? it.period;
      if (flow) card.add(addFlow(scene, 105, -54, flow.ins, flow.out, 66, 216));
      else if (e) pair(scene, card, 105, -54, e.icon, timed ? '+1' : e.text, TYPE.body, 210);
      if (timed) card.add(fitText(text(scene, 105, 6, timeText(timed * 1000), TYPE.caption + 3), 210));
      const max = limitOf(d, type);
      if (Number.isFinite(max)) card.add(text(scene, 105, 50, `${owned(d, type)}/${max}`, TYPE.caption + 3));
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

export interface ItemHooks {
  collect(): void;
  upgrade(): void;
  move(): void;
  store(): void;
  /** Ролик: начатое готово сейчас; нет — кнопки нет. */
  hurry?: () => void;
}

/** Зелёная кнопка «Улучшить» с ценой; не хватает — серая, под ней — сколько ещё нужно. */
function upgradeButton(scene: Phaser.Scene, c: Phaser.GameObjects.Container, d: SaveData, price: number, y: number, w: number, onClick: () => void, name = t('upgrade')) {
  const up = button(scene, 0, y, '', onClick, w, 'green', 116).setName('upgrade');
  up.add(fitText(scene.add.text(-w / 2 + 40, -6, name, labelStyle(TYPE.body)).setOrigin(0, 0.5), w * 0.52));
  pair(scene, up, w * 0.29, -4, 'harvest', String(price), TYPE.number, w * 0.37, true);
  c.add(up);
  if (d.harvest >= price) return;
  up.setEnabled(false);
  c.add(fitText(text(scene, 0, y + 98, t('need_harvest', { n: price - d.harvest }), TYPE.caption + 3), w));
}

/** Нижний ряд: переместить и, если можно, убрать на склад. */
function moveRow(scene: Phaser.Scene, win: Window, type: ItemType, y: number, on: Pick<ItemHooks, 'move' | 'store'>) {
  if (def(type).fixed) return void win.content.add(button(scene, 0, y, t('move'), () => (win.close(), on.move()), 620));
  win.content.add(button(scene, -200, y, t('move'), () => (win.close(), on.move()), 380));
  win.content.add(button(scene, 200, y, t('to_store'), () => (win.close(), on.store()), 380));
}

/** «Собрать» или ролик «Готово сейчас». */
function finishButton(scene: Phaser.Scene, win: Window, c: Phaser.GameObjects.Container, b: Building, now: number, y: number, on: ItemHooks) {
  if (ready(b, now)) c.add(button(scene, 0, y, t('collect'), () => (win.close(), on.collect()), 620, 'orange'));
  else if (on.hurry && waitLeft(b, now)) {
    const go = button(scene, 0, y, '', () => (win.close(), on.hurry!()), 620, 'orange').setName('ad_hurry');
    pair(scene, go, 0, -4, 'video', t('ad_hurry'), TYPE.body + 4, 560, true);
    c.add(go);
  }
}

export function openItem(scene: Phaser.Scene, d: SaveData, b: Building, now: number, on: ItemHooks): Window {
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
  const flow = flowOf(b);
  const now1 = effect(b);
  if (flow) c.add(addFlow(scene, 190, -240, flow.ins, flow.out, 84, 380));
  else if (now1) pair(scene, c, 190, -245, now1.icon, now1.text, TYPE.body, 380);
  // Чем занята: сколько ещё ждать, нет корма, готово.
  if (it.kind === 'pen' || it.kind === 'work') {
    const left = waitLeft(b, now);
    const pen = penOf(b);
    const idle = pen && !jobsOf(b).length;
    c.add(fitText(text(scene, 190, -160, idle ? t('no_feed') : left ? timeText(left) : t('stored_full')), 380));
    if (idle) c.add(fitText(text(scene, 190, -105, pen.feed.map(goodName).join(' / '), TYPE.caption + 3), 380));
    else if (type === 'apiary' && flowersNear(d, b) < FLOWERS.count) c.add(fitText(text(scene, 190, -105, t('bees_hint', { n: FLOWERS.count }), TYPE.caption + 3), 380));
  }
  // Улучшение: что станет и сколько стоит.
  const box = scene.add.graphics();
  box.fillStyle(0xe8d4a8, 1).fillRoundedRect(-390, -40, 780, 230, 26).fillStyle(0xfffdf6, 1).fillRoundedRect(-385, -35, 770, 218, 23);
  c.add(box);
  if (price === null) c.add(text(scene, 0, 72, t('max_level'), TYPE.number));
  else {
    const up = { type: b.type, lv: b.lv + 1 };
    const next = effect(up);
    if (flow) {
      const o = text(scene, 44, 10, `×${flow.out[1]} → ×${flowOf(up)!.out[1]}`, TYPE.number);
      c.add([addGood(scene, o.x - o.width / 2 - 50, 12, flow.out[0], 76), o]);
    } else if (next) pair(scene, c, 0, 12, next.icon, `${now1?.text ?? ''} → ${next.text}`, TYPE.body, 720);
    upgradeButton(scene, c, d, price, 115, 620, () => (win.close(), on.upgrade()));
  }
  const y = h / 2 - 175;
  finishButton(scene, win, c, b, now, y - 125, on);
  moveRow(scene, win, type, y, on);
  return win;
}

/** Окно, которое следит за сохранением: раз в секунду и после действий перерисовывается, если изменилось sig. */
function live(scene: Phaser.Scene, win: Window, sig: () => string, draw: (body: Phaser.GameObjects.Container) => void): () => void {
  const body = scene.add.container(0, 0);
  win.content.add(body);
  let was = '';
  const update = () => {
    const now = sig();
    if (now === was) return;
    was = now;
    body.removeAll(true);
    draw(body);
  };
  update();
  const ev = scene.time.addEvent({ delay: 1000, loop: true, callback: update });
  win.once('destroy', () => ev.remove());
  return update;
}

const card = (scene: Phaser.Scene, x: number, y: number, w: number, h: number, dim = false, edge = 0xcfae7c) => {
  const g = scene.add.graphics();
  g.fillStyle(edge, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, 26);
  return g.fillStyle(dim ? 0xefe3cc : 0xfffdf6, 1).fillRoundedRect(x - w / 2 + 5, y - h / 2 + 5, w - 10, h - 13, 22);
};
/** «Есть/нужно»: не хватает — красным. */
function need(scene: Phaser.Scene, c: Phaser.GameObjects.Container, x: number, y: number, g: Good, n: number, has: number, size: number) {
  const o = text(scene, x, y + size * 0.66, `${Math.min(has, 99)}/${n}`, TYPE.caption + 4);
  if (has < n) o.setColor('#c8322f');
  c.add([addGood(scene, x, y, g, size), o]);
}

// ── Амбар и лавка ─────────────────────────────────────────────────────────────────────────────────────────────

/** Амбар: что лежит и продажа — по одной штуке или всё сразу. Лавка открывает его же (at). */
export function openBarn(scene: Phaser.Scene, at: 'barn' | 'stall', on: { sell(g: Good, n: number): void; upgrade(): void; move(): void }): Window {
  // Высота — по числу товаров: от одного до трёх рядов.
  const h = 1560 - 312 * (3 - Math.min(3, Math.max(1, Math.ceil(GOODS.filter((g) => have(SaveService.load(), g)).length / 3))));
  const win = openWindow(scene, { w: 1010, h, title: itemName(at) });
  const top = -h / 2;
  const [cw, ch] = [298, 300];
  let page = 0;
  const update = live(
    scene,
    win,
    () => ((d) => JSON.stringify([d.barn, d.harvest >= (barnPrice(d) ?? 0), barnLevel(d), page]))(SaveService.load()),
    (c) => {
      const d = SaveService.load();
      const [used, size] = [barnUsed(d), barnSize(d)];
      const bonus = 10 * (barnLevel(d) - 1);
      const bx = bonus ? -110 : 0;
      c.add(addProgressBar(scene, bx, top + 130, 580, 66, Math.min(1, used / size)));
      c.add(text(scene, bx, top + 126, `${used}/${size}`, TYPE.number, true));
      if (bonus) pair(scene, c, 330, top + 130, 'harvest', `+${bonus}%`, TYPE.body, 220);
      c.add(fitText(text(scene, 0, top + 205, t(used ? 'barn_note' : 'barn_empty'), TYPE.caption + 5), 880));
      const list = GOODS.filter((g) => have(d, g));
      const pages = Math.max(1, Math.ceil(list.length / 9));
      page = Math.min(page, pages - 1);
      list.slice(page * 9, page * 9 + 9).forEach((g, i) => {
        const [x, y] = [((i % 3) - 1) * (cw + 14), top + 395 + Math.floor(i / 3) * (ch + 12)];
        const n = have(d, g);
        c.add([card(scene, x, y, cw, ch), addGood(scene, x - 58, y - 62, g, 124), text(scene, x + 72, y - 72, `×${n}`, TYPE.number)]);
        c.add(fitText(text(scene, x, y + 26, goodName(g), TYPE.caption + 4), cw - 30));
        const sale = (dx: number, w: number, k: number, kind: ButtonKind, name: string) => {
          const b = button(scene, x + dx, y + 92, '', () => {
            on.sell(g, k);
            update();
          }, w, kind, 88).setName(name);
          pair(scene, b, 0, -3, 'coin', String(PRICE[g] * k), 34, w - 30, kind !== 'cream');
          c.add(b);
        };
        if (n === 1) sale(0, 250, 1, 'orange', `sell_${g}`);
        else {
          sale(-74, 126, 1, 'cream', `sell1_${g}`);
          sale(64, 146, n, 'orange', `sell_${g}`);
        }
      });
      const y = h / 2 - 290;
      if (pages > 1)
        for (const [dx, step] of [[-380, -1], [380, 1]] as const) {
          const b = addRoundButton(scene, dx, y + 10, 'back', () => {
            page += step;
            update();
          }, 50);
          if (step > 0) (b.list[b.list.length - 1] as Phaser.GameObjects.Image).scaleX *= -1;
          b.setEnabled(page + step >= 0 && page + step < pages);
          c.add(b);
        }
      const price = barnPrice(d);
      if (price === null) c.add(fitText(text(scene, 0, y + 6, t('max_level')), 600));
      else upgradeButton(scene, c, d, price, y, 640, () => (win.close(), on.upgrade()), t('barn_more', { n: BARN.perLevel }));
      c.add(button(scene, 0, h / 2 - 112, t('move'), () => (win.close(), on.move()), 420, 'cream', 100));
    },
  );
  return win;
}
const barnPrice = (d: SaveData) => ((b) => (b ? upgradePrice(b) : null))(d.buildings.find((b) => b.type === 'barn'));

// ── Рецепты ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Мельница, пекарня…: очередь сверху, рецепты «нужно → получится» с временем. */
export function openCraft(scene: Phaser.Scene, id: string, on: ItemHooks & { craft(g: Good): void }): Window {
  const find = () => SaveService.load().buildings.find((q) => q.id === id)!;
  const type = typeOf(find());
  const list = recipesOf(type);
  const h = (on.hurry ? 870 : 740) + list.length * 200;
  const win = openWindow(scene, { w: 980, h, title: itemName(type) });
  const top = -h / 2;
  const update = live(
    scene,
    win,
    () => {
      const [d, b, now] = [SaveService.load(), find(), farmNow()];
      return b ? JSON.stringify([d.barn, b.lv, d.harvest >= (upgradePrice(b) ?? 0), jobsOf(b).map((j) => [j.g, j.end, j.end <= now ? 0 : timeText(j.end - now)])]) : '';
    },
    (c) => {
      const [d, b, now] = [SaveService.load(), find(), farmNow()];
      if (!b) return;
      // Очередь: место на уровень постройки, закрытые — со звездой.
      const jobs = jobsOf(b);
      for (let i = 0; i < MAX_LEVEL; i++) {
        const [x, y] = [(i - 1) * 250, top + 190];
        const j = jobs[i];
        c.add(card(scene, x, y, 226, 190, i >= slots(b), j && j.end <= now ? 0x6fbf3a : undefined));
        if (j) {
          const done = j.end <= now;
          c.add([addGood(scene, x, y - 24, j.g, 108), fitText(text(scene, x, y + 60, done ? t('collect') : timeText(j.end - now), TYPE.caption + 3), 200)]);
          if (done) c.add(scene.add.zone(x, y, 226, 190).setInteractive({ useHandCursor: true }).on('pointerup', () => (win.close(), on.collect())));
        } else if (i >= slots(b)) c.add([addIcon(scene, x, y - 18, 'lock', 84), addStar(scene, x - 24, y + 58, 48, true), text(scene, x + 24, y + 56, String(i + 1), TYPE.body)]);
        else c.add(fitText(text(scene, x, y, t('slot_free'), TYPE.caption + 4), 200));
      }
      list.forEach((g, i) => {
        const y = top + 400 + i * 200;
        const r = RECIPES[g]!;
        const why = craftWhyNot(d, b, g);
        c.add(card(scene, 0, y, 880, 186));
        r.need.forEach(([k, n], q) => need(scene, c, -375 + q * 116, y - 22, k, n, have(d, k), 88));
        c.add([addArrow(scene, -34, y - 18, 56), addGood(scene, 60, y - 26, g, 116)]);
        c.add(fitText(text(scene, 60, y + 56, timeText(workTime(d, b, r.time)), TYPE.caption + 3), 190));
        const go = button(scene, 290, y - 6, t('craft'), () => {
          on.craft(g);
          update();
        }, 260, 'green', 108).setName(`craft_${g}`);
        go.setEnabled(!why);
        c.add(go);
      });
      const y = h / 2 - 160;
      const price = upgradePrice(b);
      if (price === null) c.add(text(scene, 0, y - 145, t('max_level')));
      else upgradeButton(scene, c, d, price, y - 150, 620, () => (win.close(), on.upgrade()));
      if (on.hurry) finishButton(scene, win, c, b, now, y - 280, on);
    },
  );
  moveRow(scene, win, type, h / 2 - 115 + 10, on);
  return win;
}

// ── Доска заказов ─────────────────────────────────────────────────────────────────────────────────────────────

export function openOrders(scene: Phaser.Scene, on: { fill(i: number): void; drop(i: number): void; move(): void }): Window {
  const n = orderSlots(SaveService.load());
  const row = 236;
  const h = 330 + n * row;
  const win = openWindow(scene, { w: 1020, h, title: itemName('orders') }).setName('orders') as Window;
  const top = -h / 2;
  const update = live(
    scene,
    win,
    () => {
      const [d, now] = [SaveService.load(), farmNow()];
      return JSON.stringify([d.barn, d.orders.list.map((o) => [o.want, o.coins, o.want.length ? '' : timeText(Math.max(0, o.at - now))])]);
    },
    (c) => {
      const [d, now] = [SaveService.load(), farmNow()];
      for (let i = 0; i < n; i++) {
        const y = top + 230 + i * row;
        const o = d.orders.list[i];
        if (!o?.want.length) {
          c.add([card(scene, 0, y, 930, row - 18, true), fitText(text(scene, 0, y - 4, t('order_soon', { time: timeText(Math.max(0, (o?.at ?? 0) - now)) })), 820)]);
          continue;
        }
        const ok = canFill(d, o);
        c.add(card(scene, 0, y, 930, row - 18, false, ok ? 0x6fbf3a : undefined));
        o.want.forEach(([g, k], q) => need(scene, c, -385 + q * 132, y - 24, g, k, have(d, g), 104));
        pair(scene, c, 100, y - 44, 'coin', `+${o.coins}`, TYPE.number, 240);
        // Опыт фермера — зелёный кружок, как у его уровня в шапке.
        const xp = scene.add.graphics();
        xp.fillStyle(0x4a2e1b, 1).fillCircle(8, y + 44, 21).fillStyle(0x6fd13a, 1).fillCircle(8, y + 44, 16);
        c.add([xp, fitText(scene.add.text(36, y + 41, `+${o.xp}`, labelStyle(36, false)).setOrigin(0, 0.5), 70), addIcon(scene, 134, y + 44, 'heart', 46), scene.add.text(162, y + 41, `+${ORDERS.cozy}`, labelStyle(36, false)).setOrigin(0, 0.5)]);
        const go = addRoundButton(scene, 296, y - 4, 'check', () => (win.close(), on.fill(i)), 72, 'green').setName(ok ? 'order_send' : 'order_wait');
        go.setEnabled(ok);
        c.add([go, addCloseButton(scene, 410, y - 4, () => {
          on.drop(i);
          update();
        }, 36)]);
      }
    },
  );
  win.content.add(button(scene, 0, h / 2 - 105, t('move'), () => (win.close(), on.move()), 420, 'cream', 100));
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
      card.add([addGood(scene, -38, 82, s, 62), text(scene, 36, 80, `+${BED_YIELD.n}`)]);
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
  const row = k === 1 ? (['pigsty', 'bakery', 'dairy'] as const) : (['cheese', 'apiary', 'townhall'] as const);
  row.forEach((type, i) => c.add(addItemImage(scene, (i - 1) * 240, -290, type, 210)));
  c.add(text(scene, 0, -115, t(k === 1 ? 'district_1_note' : 'district_2_note')).setWordWrapWidth(760));
  rule(scene, c, 30, d.level >= r.level, 'harvest', t('need_level', { n: r.level }));
  rule(scene, c, 150, totalStars(d) >= r.stars, 'star', t('need_stars', { n: r.stars, have: totalStars(d) }));
  const b = button(scene, 0, 310, t('open'), () => (win.close(), onOpen()), 560, 'green', 130);
  if (!canOpen) b.setEnabled(false);
  c.add(b);
  return win;
}

