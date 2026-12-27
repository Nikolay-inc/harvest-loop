// Окна фермы (этап 5): магазин с вкладками, панель постройки, выбор культуры для грядки, участок.
// Окна только показывают и спрашивают — действие выполняет сцена (колбэки), правила — src/farm/farm.ts.

import type Phaser from 'phaser';
import { BOOSTER_ICON } from '../data/boosters';
import { barnBonus, hasAccess, limitOf, needsRoad, owned, period, plotWhyNot, priceOf, ready, seedOrder, typeOf, upgradeLock, upgradePrice, waitLeft, whyNot } from '../farm/farm';
import { canBuild, lookAt, nextBuild, SEEN, STOCK_NEW, tabCalls } from '../farm/alerts';
import { newInShop, seeShop, shopTabOf } from '../farm/unlocks';
import { BUILD, canUpgrade, currency, def, MAX_LEVEL, maxLevel, TOP_LEVEL, SEEDS, SHOP_BUILD, SHOP_DECO, type ItemType } from '../data/buildings';
import { BARN, FLOWERS, GOODS, levelOf, ORDERS, PENS, RECIPES, recipesOf, STALL, type Good } from '../data/goods';
import { dayKey } from '../data/quests';
import { animals, barnLevel, barnSize, barnUsed, craftWhyNot, dailyGood, feedsFor, flowersNear, have, jobsOf, penOf, recipeLock, slots, stallPrice, workTime } from '../farm/chain';
import { buildDone, buildLeft, nextBuildTime } from '../farm/build';
import { GEM, rushPrice } from '../data/gems';
import { farmNow } from '../farm/clock';
import { canFill, orderSlots } from '../farm/orders';
import { plotOffer } from '../farm/map';
import { seasonDeco } from '../data/pass';
import { fmt, t, tk } from '../i18n';
import { pushBack } from '../backNav';
import { SaveService, type Building, type SaveData } from '../state/save';
import { type IconName } from './art';
import { addArrow, addGood, goodName } from './goodArt';
import { addItemImage } from './itemArt';
import { pulse } from './juice';
import { motionOn } from './motion';
import { addButton, addCloseButton, addDot, addIcon, addProgressBar, addRoundButton, addStar, addWindow, labelStyle, setDot, type Button, type ButtonKind, type Window } from './kit';
import { addFlow, addRewardRow } from './rewardRow';
import { spanText } from '../farm/time';
import { addScrollList } from './scrollList';
import { addTimer } from './timer';
import { TYPE } from './typo';
import { currentView } from './viewport';

export const itemName = (type: ItemType) => tk(`item_${type}`);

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

/** Кнопка «подпись слева, цена справа»: цена — у края с отступом от рамки, подпись занимает остальное и ужимается. */
function labelPrice(scene: Phaser.Scene, b: Button, name: string, icon: IconName, price: string, w: number, size: number = TYPE.body) {
  const pad = 48;
  const o = scene.add.text(0, -6, price, labelStyle(TYPE.number, true)).setOrigin(1, 0.5);
  const i = TYPE.number * 1.35;
  fitText(o, w * 0.42 - i - 8).setX(w / 2 - pad);
  const left = o.x - o.displayWidth - 8 - i;
  b.add([addIcon(scene, left + i / 2, -4, icon, i), o, fitText(scene.add.text(-w / 2 + pad, -6, name, labelStyle(size)).setOrigin(0, 0.5), left - 16 + w / 2 - pad)]);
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
  if (it.kind === 'work') return { icon: BOOSTER_ICON[it.booster!], text: t('per_time', { n: 1, time: spanText(period(b)) }) };
  if (it.cozy) return { icon: 'cozy', text: `+${it.cozy * b.lv}` };
  return null;
}

// ── Магазин ───────────────────────────────────────────────────────────────────────────────────────────────────

export type ShopTab = 'build' | 'deco' | 'stock';
/** Последняя открытая вкладка и место в списке — чтобы после покупки вернуться туда же. Другая вкладка — с начала. */
const memory: { tab: ShopTab; pos: number } = { tab: 'build', pos: 0 };
const showTab = (tab: ShopTab) => {
  if (tab !== memory.tab) memory.pos = 0;
  memory.tab = tab;
};

export function openShop(scene: Phaser.Scene, d: SaveData, on: { buy(t: ItemType): void; unstore(index: number): void }, tab?: ShopTab, focus?: ItemType): Window {
  const view = currentView(scene);
  const h = Math.min(1560, view.h - 240);
  const win = openWindow(scene, { w: 1010, h, title: t('shop_title') });
  const c = win.content;
  if (focus) tab = shopTabOf(focus);
  if (tab) showTab(tab);
  /** Новинки, которые игрок видит впервые: метка держится, пока магазин открыт, потом её больше нет. */
  const fresh = new Set<ItemType>();
  const body = scene.add.container(0, 0);
  c.add(body);
  const top = -h / 2 + 60;
  const cardW = 440;
  // Карточке постройки нужна строка «вход → выход» — она выше.
  let cardH = 0;
  const listH = h - 278;
  /** Карточка и есть превью: видна хотя бы на 60 % — посмотрел, точка на магазине гаснет (у самой карточки — в следующий раз). */
  let rows: string[] = [];
  const look = (pos: number) => {
    const can = rows.length ? canBuild(SaveService.load()) : [];
    lookAt(can.filter((type) => {
      const y = rowY(Math.floor(rows.indexOf(type) / 2)) - pos;
      return Math.min(y + cardH, listH) - Math.max(y, 0) >= cardH * 0.6;
    }).map(SEEN.build));
  };
  const rowY = (row: number) => 14 + row * (cardH + 18);
  const list = addScrollList(scene, 0, top + 130, 940, listH, (pos) => ((memory.pos = pos), look(pos)));
  c.add(list);

  const draw = () => {
    body.removeAll(true);
    // Склад открыт — новое на нём увидели.
    if (memory.tab === 'stock' && SaveService.load().flags[STOCK_NEW]) SaveService.update((q) => void delete q.flags[STOCK_NEW]);
    let first: ItemType | undefined;
    if (memory.tab !== 'stock') {
      const seen = memory.tab;
      const news = newInShop(SaveService.load(), seen);
      news.forEach((type) => fresh.add(type));
      first = news[0];
      if (news.length) SaveService.update((q) => seeShop(q, seen));
    }
    const now = SaveService.load();
    (['build', 'deco', 'stock'] as ShopTab[]).forEach((k, i) => {
      const tab = button(scene, (i - 1) * 300, top + 60, t(`tab_${k}`), () => {
        showTab(k);
        draw();
      }, 286, memory.tab === k ? 'orange' : 'cream', 104).setName(`tab_${k}`);
      setDot(scene, tab, tabCalls(now, k), tab.width / 2 - 14, -42);
      body.add(tab);
    });
    cardH = memory.tab === 'build' ? 480 : 360;
    const all = cards();
    const was = memory.pos;
    rows = [];
    list.reset();
    if (!all.length) body.add(text(scene, 0, 0, t('stock_empty')).setWordWrapWidth(760));
    all.forEach(([key, make], i) =>
      list.item(rowY(Math.floor(i / 2)), cardH, () => {
        const card = scene.add.container((i % 2 ? 1 : -1) * (cardW / 2 + 11), 0);
        make(card);
        return card;
      }, key),
    );
    list.finish(28 + Math.ceil(all.length / 2) * (cardH + 18));
    list.scrollTo(was);
    // Точка на вкладке звала к новинке — её и показываем.
    if (first) list.reveal(first);
    if (memory.tab === 'build') rows = all.map(([type]) => type);
    look(list.pos);
  };

  const base = (card: Phaser.GameObjects.Container, type: ItemType, name: string, dim: boolean) => {
    const g = scene.add.graphics();
    g.fillStyle(0xcfae7c, 1).fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 26);
    g.fillStyle(dim ? 0xefe3cc : 0xfffdf6, 1).fillRoundedRect(-cardW / 2 + 4, -cardH / 2 + 4, cardW - 8, cardH - 12, 23);
    const y = -cardH / 2 + 166;
    g.fillStyle(0xa8d86c, dim ? 0.3 : 0.75).fillEllipse(-105, y + 54, 190, 74);
    const img = addItemImage(scene, -105, y, type, def(type).kind === 'deco' || canUpgrade(type) ? 190 : 140);
    if (dim) img.setTint(0x9a9a9a).setAlpha(0.8);
    card.add([g, img, fitText(text(scene, 0, -cardH / 2 + 36, name), cardW - 40)]);
  };

  const cards = (): [string, (c: Phaser.GameObjects.Container) => void][] => {
    if (memory.tab === 'stock') {
      // Одинаковые предметы — одной карточкой с числом.
      const groups = new Map<string, { index: number; type: ItemType; lv: number; n: number }>();
      d.inventory.forEach((it, index) => {
        const key = `${it.type}:${it.lv}`;
        const g = groups.get(key);
        if (g) g.n++;
        else groups.set(key, { index, type: typeOf(it), lv: it.lv, n: 1 });
      });
      return [...groups].map(([key, g]) => [key, (card) => {
        base(card, g.type, itemName(g.type), false);
        card.add(text(scene, 110, -30, `×${g.n}`, TYPE.number));
        if (g.lv > 1) pair(scene, card, 110, 30, 'star', String(g.lv));
        card.add(button(scene, 0, cardH / 2 - 62, t('place'), () => (win.close(), on.unstore(g.index)), 380, 'green', 92));
      }]);
    }
    // Один список по уровню, с которого продаётся: купленное и доступное сверху, ближайшее закрытое — следом.
    // Декор сезона — первым: он здесь ненадолго.
    const types: ItemType[] = memory.tab === 'build' ? [...SHOP_BUILD] : [...SHOP_DECO];
    types.sort((a, b) => def(a).level - def(b).level);
    if (memory.tab === 'deco') types.unshift(...seasonDeco(d));
    return types.map((type) => [type, (card) => {
      const why = whyNot(d, type);
      const it = def(type);
      base(card, type, itemName(type), why === 'level');
      // Справа от рисунка — за какое время и сколько уже стоит; под рисунком крупно — «вход → выход» или что даёт.
      const e = effect({ type, lv: 1 });
      const flow = flowOf({ type, lv: 1 });
      const timed = flow?.time ?? it.period;
      const mid = -cardH / 2 + 150;
      if (memory.tab !== 'build') {
        if (e) pair(scene, card, 105, mid - 8, e.icon, e.text, TYPE.body, 210);
      } else if (flow) card.add(addFlow(scene, 0, 72, flow.ins, flow.out, 92, 400));
      else if (e) pair(scene, card, 0, 72, e.icon, timed ? '+1' : e.text, TYPE.number, 400);
      else if (type === 'bed') seedOrder(d.level).filter((s) => SEEDS[s].level <= d.level).slice(-4).forEach((s, i, all) => card.add(addGood(scene, (i - (all.length - 1) / 2) * 98, 72, s, 88))); // что на ней растёт
      if (fresh.has(type)) card.add(addNewTag(scene, -cardW / 2 + 78, -cardH / 2 + 106));
      if (type === focus) {
        // Сюда привела карточка «Новое на ферме».
        const glow = scene.add.graphics().setName('shop_focus');
        glow.lineStyle(12, 0xff9a2e, 1).strokeRoundedRect(-cardW / 2 + 2, -cardH / 2 + 2, cardW - 4, cardH - 8, 26);
        if (motionOn()) scene.tweens.add({ targets: glow, alpha: 0.35, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
        glow.once('destroy', () => scene.tweens?.killTweensOf(glow));
        card.add(glow);
      }
      if (timed) card.add(fitText(text(scene, 105, mid - 46, spanText(timed * 1000), TYPE.body), 210));
      const max = limitOf(d, type);
      if (Number.isFinite(max)) card.add(fitText(text(scene, 105, mid + (timed ? 6 : e && memory.tab !== 'build' ? 58 : 14), t('owned_of', { n: owned(d, type), max }), TYPE.body), 184));
      // Сколько строить — с каской: само время рядом уже занято производством.
      if (nextBuildTime(d, type)) pair(scene, card, 105, mid + (timed ? 58 : 64), 'helmet', spanText(nextBuildTime(d, type)), TYPE.caption + 4, 200);
      const y = cardH / 2 - 62;
      if (why === 'level') return pair(scene, card, 0, y, 'lock', t('from_level', { n: it.level }), TYPE.body, cardW - 40);
      if (why === 'limit') return card.add(fitText(text(scene, 0, y, t(type === 'bed' ? 'limit_bed' : 'limit')), cardW - 40));
      const b = button(scene, 0, y, '', () => (win.close(), on.buy(type)), 380, why ? 'cream' : 'green', 92).setName(`buy_${type}`);
      pair(scene, b, 0, -4, ({ harvest: 'harvest', coins: 'coin', gems: GEM.icon } as const)[currency(type)], String(priceOf(d, type)), TYPE.number, 340, true);
      if (why) b.setEnabled(false);
      card.add(b);
      if (memory.tab === 'build' && type === nextBuild(d)) card.add(addDot(scene, cardW / 2 - 34, -cardH / 2 + 36));
    }]);
  };
  draw();
  if (focus) list.reveal(focus);
  return win;
}

/** Метка «NEW» в углу карточки. */
function addNewTag(scene: Phaser.Scene, x: number, y: number) {
  const label = fitText(scene.add.text(0, -2, t('shop_new'), labelStyle(TYPE.caption + 4, true)).setOrigin(0.5), 130);
  const [w, h] = [label.displayWidth + 40, 54];
  const g = scene.add.graphics();
  g.fillStyle(0x4a2e1b, 1).fillRoundedRect(-w / 2 - 4, -h / 2 - 4, w + 8, h + 8, 20);
  g.fillStyle(0xe8423f, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 17);
  return scene.add.container(x, y, [g, label]).setAngle(-7).setName('shop_new');
}

// ── Панель постройки ──────────────────────────────────────────────────────────────────────────────────────────

export interface ItemHooks {
  collect(): void;
  upgrade(): void;
  move(): void;
  store(): void;
  /** Ролик: начатое готово сейчас; нет — кнопки нет. */
  hurry?: () => void;
  /** Не ждать за клевер: сцена спросит подтверждение. */
  rush(): void;
  /** То же для стройки: ролик сокращает срок, клевер — готово сразу. */
  hurryBuild?: () => void;
  rushBuild(): void;
  /** Провести дорожку: рядом с постройкой появляется дорожка в руке. */
  road(): void;
}

/** Зелёная кнопка «Улучшить» с ценой; не хватает — серая, под ней — сколько есть из скольких. */
function upgradeButton(scene: Phaser.Scene, c: Phaser.GameObjects.Container, d: SaveData, price: number, y: number, w: number, onClick: () => void, name = t('upgrade')) {
  const up = button(scene, 0, y, '', onClick, w, 'green', 116).setName('upgrade');
  labelPrice(scene, up, name, 'coin', fmt(price), w);
  c.add(up);
  if (d.coins >= price) return;
  up.setEnabled(false);
  pair(scene, c, 0, y + 96, 'coin', `${fmt(d.coins)} / ${fmt(price)}`, TYPE.caption + 5, 760);
}

/** Нижний ряд: переместить и, если можно, убрать на склад. */
function moveRow(scene: Phaser.Scene, win: Window, type: ItemType, y: number, on: Pick<ItemHooks, 'move' | 'store'>, storable = true) {
  if (def(type).fixed || !storable) return void win.content.add(button(scene, 0, y, t('move'), () => (win.close(), on.move()), 620));
  win.content.add(button(scene, -200, y, t('move'), () => (win.close(), on.move()), 380));
  win.content.add(button(scene, 200, y, t('to_store'), () => (win.close(), on.store()), 380));
}

/** Строка стройки: каска и сколько осталось, под ней — ролик (короче на час) и клевер. y — середина времени. */
function buildRow(scene: Phaser.Scene, win: Window, c: Phaser.GameObjects.Container, b: Building, y: number, on: Pick<ItemHooks, 'hurryBuild' | 'rushBuild'>, title = t('upgrading')) {
  const left = () => buildLeft(b, farmNow());
  c.add([addIcon(scene, -250, y + 4, 'helmet', 96), addTimer(scene, 40, y, left, { size: TYPE.body + 4, max: 460, wrap: (time) => `${title} · ${time}`, done: t('build_ready') }).setName('build_row')]);
  if (on.hurryBuild) {
    const go = button(scene, -115, y + 108, '', () => (win.close(), on.hurryBuild!()), 390, 'orange', 108).setName('ad_build');
    pair(scene, go, 0, -4, 'video', left() > BUILD.adMs ? `−${spanText(BUILD.adMs)}` : t('ad_hurry'), TYPE.body + 2, 340, true);
    c.add(go);
  }
  const gem = button(scene, on.hurryBuild ? 205 : 0, y + 108, '', () => (win.close(), on.rushBuild()), on.hurryBuild ? 210 : 560, 'green', 108).setName('gem_build');
  const price = String(rushPrice(left()));
  if (on.hurryBuild) pair(scene, gem, 0, -4, GEM.icon, price, TYPE.number, 170, true);
  else labelPrice(scene, gem, t('ad_hurry'), GEM.icon, price, 560, TYPE.body + 4);
  c.add(gem);
}

/** Новая постройка строится: что будет, сколько ждать, чем ускорить. */
export function openSite(scene: Phaser.Scene, id: string, on: ItemHooks): Window | null {
  const find = () => SaveService.load().buildings.find((q) => q.id === id);
  const b = find();
  if (!b?.build) return null;
  const type = typeOf(b);
  const h = 1000;
  const win = openWindow(scene, { w: 860, h, title: itemName(type) }).setName('site') as Window;
  const c = win.content;
  const g = scene.add.graphics();
  g.fillStyle(0xa8d86c, 0.75).fillEllipse(0, -130, 380, 120);
  c.add([g, addItemImage(scene, 0, -225, type, 320)]);
  const bar = addProgressBar(scene, 0, 0, 600, 60, buildDone(b, farmNow()));
  c.add(bar);
  buildRow(scene, win, c, b, 90, on, t('building_now'));
  c.add(button(scene, 0, h / 2 - 115, t('move'), () => (win.close(), on.move()), 420, 'cream', 104));
  const ev = scene.time.addEvent({ delay: 500, loop: true, callback: () => {
    const q = find();
    if (!q?.build) return win.close();
    bar.setProgress(buildDone(q, farmNow()));
  } });
  win.once('destroy', () => ev.remove());
  return win;
}

/** Место под строку про дорогу наверху окна. */
const ROAD_ROW = 84;
/** Есть ли подъезд и что он даёт; нет — нажатие сразу ведёт к дорожке. */
function roadRow(scene: Phaser.Scene, win: Window, c: Phaser.GameObjects.Container, d: SaveData, b: Building, y: number, on: Pick<ItemHooks, 'road'>) {
  const ok = hasAccess(d, b);
  const [w, h] = [800, 74];
  const row = scene.add.container(0, y).setName(ok ? 'road_yes' : 'road_no');
  const g = scene.add.graphics();
  g.fillStyle(ok ? 0x9ccf6a : 0xd98a3a, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  g.fillStyle(ok ? 0xeaf8d6 : 0xffe8c4, 1).fillRoundedRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8, h / 2 - 4);
  row.add(g);
  pair(scene, row, ok ? 0 : -24, 0, ok ? 'check' : 'noroad', t(ok ? 'road_yes' : 'road_no'), TYPE.body, ok ? w - 60 : w - 120);
  if (!ok) {
    row.add([addArrow(scene, w / 2 - 48, 0, 44), scene.add.zone(0, 0, w, h + 30).setInteractive({ useHandCursor: true }).on('pointerup', () => (win.close(), on.road()))]);
  }
  c.add(row);
}

/** «Собрать» или не ждать: ролик и клевер. */
function finishButton(scene: Phaser.Scene, win: Window, c: Phaser.GameObjects.Container, b: Building, now: number, y: number, on: ItemHooks) {
  if (ready(b, now)) c.add(button(scene, 0, y, t('collect'), () => (win.close(), on.collect()), 620, 'orange'));
  else if (waitLeft(b, now)) {
    const price = String(rushPrice(waitLeft(b, now)));
    if (on.hurry) {
      const go = button(scene, -115, y, '', () => (win.close(), on.hurry!()), 390, 'orange').setName('ad_hurry');
      pair(scene, go, 0, -4, 'video', t('ad_hurry'), TYPE.body + 2, 340, true);
      c.add(go);
    }
    const gem = button(scene, on.hurry ? 205 : 0, y, '', () => (win.close(), on.rush()), on.hurry ? 210 : 620, 'green').setName('gem_rush');
    // Рядом с роликом понятно и по цене, одной кнопке нужны слова.
    if (on.hurry) pair(scene, gem, 0, -4, GEM.icon, price, TYPE.number, 170, true);
    else labelPrice(scene, gem, t('ad_hurry'), GEM.icon, price, 620, TYPE.body + 4);
    c.add(gem);
  }
}

/** Подтверждение перед тратой клевера; не хватает — путь туда, где его взять. */
export function openRush(scene: Phaser.Scene, b: Building, on: { yes(): void; more(): void }, wait: () => number = () => waitLeft(b, farmNow())): Window {
  const win = openWindow(scene, { w: 820, h: 800, title: t('ad_hurry') });
  const c = win.content;
  const price = rushPrice(wait());
  const have = SaveService.load().gems;
  c.add([addItemImage(scene, 0, -170, typeOf(b), 250), addTimer(scene, 0, 20, wait, { size: TYPE.number, max: 600, done: t(b.build ? 'build_ready' : 'stored_full') })]);
  gemLine(scene, c, 0, 105, have, price);
  const go = button(scene, 0, 235, '', () => (win.close(), have < price ? on.more() : on.yes()), 480, have < price ? 'cream' : 'green', 130).setName('rush_yes');
  pair(scene, go, 0, -4, GEM.icon, have < price ? '+' : String(price), TYPE.number, 420, have >= price);
  c.add(go);
  return win;
}

/** Сколько клевера есть; на цену не хватает — «есть / нужно». */
export function gemLine(scene: Phaser.Scene, c: Phaser.GameObjects.Container, x: number, y: number, have: number, price: number) {
  if (have < price) pair(scene, c, x, y, GEM.icon, `${have} / ${price}`, TYPE.body, 600);
  else pair(scene, c, x, y, GEM.icon, t('have_coins', { n: fmt(have) }), TYPE.body, 600);
}

/** Что такое клевер и где его брать — когда магазина нет. */
export function openGemInfo(scene: Phaser.Scene): Window {
  const win = openWindow(scene, { w: 820, h: 760, title: t(GEM.name) });
  const c = win.content;
  c.add([addIcon(scene, 0, -170, GEM.icon, 230), text(scene, 0, 45, t('gem_note')).setWordWrapWidth(690)]);
  c.add(button(scene, 0, 250, t('close'), () => win.close(), 380, 'cream', 116));
  return win;
}

/** Сколько звёзд уровня показать: 4-я и 5-я появляются, когда до них дошло дело. */
const starsShown = (d: SaveData, b: Building) => (maxLevel(typeOf(b)) > MAX_LEVEL && (b.lv > MAX_LEVEL || (b.lv === MAX_LEVEL && !upgradeLock(d, b))) ? TOP_LEVEL : MAX_LEVEL);

export function openItem(scene: Phaser.Scene, d: SaveData, b: Building, now: number, on: ItemHooks): Window {
  const type = typeOf(b);
  const it = def(type);
  const price = upgradePrice(b);
  const lock = upgradeLock(d, b);
  // Кнопке «Готово сейчас» — своё место, чтобы не легла на строку под «Улучшить».
  const h = (ready(b, now) || (!b.build && waitLeft(b, now)) ? 1190 : 1080) + (needsRoad(type) ? ROAD_ROW : 0);
  const win = openWindow(scene, { w: 900, h, title: itemName(type) });
  const c = win.content;
  if (needsRoad(type)) roadRow(scene, win, c, d, b, -h / 2 + 124, on);
  const g = scene.add.graphics();
  g.fillStyle(0xa8d86c, 0.75).fillEllipse(-190, -170, 340, 120);
  c.add([g, addItemImage(scene, -190, -265, type, 330)]);
  const stars = starsShown(d, b);
  for (let i = 0; i < stars; i++) c.add(addStar(scene, 190 + (i - (stars - 1) / 2) * (stars > MAX_LEVEL ? 74 : 100), -350, stars > MAX_LEVEL ? 70 : 90, i < b.lv));
  const flow = flowOf(b);
  const now1 = effect(b);
  if (flow) c.add(addFlow(scene, 190, -240, flow.ins, flow.out, 84, 380));
  else if (now1) pair(scene, c, 190, -245, now1.icon, now1.text, TYPE.body, 380);
  // Загон: сколько корма и товара уже в амбаре.
  if (penOf(b) && flow) {
    const goods = [...feedsFor(d, penOf(b)!), flow.out[0]];
    // Кормов много — строка во всю ширину окна, чуть ниже подсказки справа: иначе числа не прочесть.
    const wide = goods.length > 3;
    const y = wide ? -66 : -74;
    c.add(addItemImage(scene, -350, y, 'barn', wide ? 50 : 60));
    c.add(addRewardRow(scene, -300, y, goods.map((good) => ({ good, text: fmt(have(d, good)) })), { size: wide ? 48 : 56, max: wide ? 670 : 280, lines: 1, left: true, font: 0.64 }).setName('in_barn'));
  }
  // Чем занята: сколько ещё ждать, нет корма, готово.
  if (it.kind === 'pen' || it.kind === 'work') {
    const left = waitLeft(b, now);
    const pen = penOf(b);
    const idle = pen && !jobsOf(b).length;
    if (left) c.add(addTimer(scene, 190, -160, () => waitLeft(b, farmNow()), { size: TYPE.body, max: 380, done: t('stored_full') }));
    else c.add(fitText(text(scene, 190, -160, t(idle ? 'no_feed' : 'stored_full')), 380));
    if (idle) c.add(fitText(text(scene, 190, -105, feedsFor(d, pen).map(goodName).join(' / '), TYPE.caption + 3), 380));
    else if (type === 'apiary' && flowersNear(d, b) < FLOWERS.count) c.add(fitText(text(scene, 190, -105, t('bees_hint', { n: FLOWERS.count }), TYPE.caption + 3), 380));
  }
  // Улучшение: что станет и сколько стоит.
  const box = scene.add.graphics();
  box.fillStyle(0xe8d4a8, 1).fillRoundedRect(-390, -40, 780, 230, 26).fillStyle(0xfffdf6, 1).fillRoundedRect(-385, -35, 770, 218, 23);
  c.add(box);
  if (b.build) buildRow(scene, win, c, b, 8, on);
  else if (price === null) c.add(text(scene, 0, 72, t('max_level'), TYPE.number));
  else {
    const up = { type: b.type, lv: b.lv + 1 };
    const next = effect(up);
    if (flow) {
      const o = text(scene, 44, 10, `×${flow.out[1]} → ×${flowOf(up)!.out[1]}`, TYPE.number);
      c.add([addGood(scene, o.x - o.width / 2 - 50, 12, flow.out[0], 76), o]);
    } else if (next) pair(scene, c, 0, 12, next.icon, `${now1?.text ?? ''} → ${next.text}`, TYPE.body, 720);
    if (lock) pair(scene, c, 0, 115, 'lock', t('from_level', { n: lock }), TYPE.body, 620);
    else upgradeButton(scene, c, d, price, 115, 620, () => (win.close(), on.upgrade()));
  }
  const y = h / 2 - 175;
  if (!b.build || ready(b, now)) finishButton(scene, win, c, b, now, y - 125, on);
  moveRow(scene, win, type, y, on, !b.build);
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
  const o = text(scene, x, y + size * 0.74, `${Math.min(has, 99)}/${n}`, TYPE.caption + 4);
  if (has < n) o.setColor('#c8322f');
  c.add([addGood(scene, x, y, g, size), o]);
}

// ── Амбар и лавка ─────────────────────────────────────────────────────────────────────────────────────────────

/** Амбар почти полон: пора продавать. */
const TIGHT = 0.9;

/** Амбар: что лежит, сколько места, улучшение. Продажа — в лавке. */
export function openBarn(scene: Phaser.Scene, on: Pick<ItemHooks, 'upgrade' | 'move' | 'hurryBuild' | 'rushBuild'> & { stall?: () => void }): Window {
  const COLS = 4;
  const [cw, ch, gap] = [222, 214, 12];
  // Высота — по числу товаров: от одного до четырёх рядов.
  const rows = Math.ceil(GOODS.filter((g) => have(SaveService.load(), g)).length / COLS);
  const h = 860 + (ch + gap) * Math.min(4, Math.max(1, rows));
  const win = openWindow(scene, { w: 1010, h, title: itemName('barn') });
  const top = -h / 2;
  const list = addScrollList(scene, 0, top + 240, 960, h - 720);
  win.content.add(list);
  const update = live(
    scene,
    win,
    () => ((d) => JSON.stringify([d.barn, d.harvest, d.coins, barnLevel(d), d.buildings.some((b) => b.type === 'barn' && b.build)]))(SaveService.load()),
    (c) => {
      const d = SaveService.load();
      const [used, size] = [barnUsed(d), barnSize(d)];
      const tight = used >= size * TIGHT;
      const bonus = Math.round(100 * (barnBonus(d) - 1));
      const bx = bonus ? -110 : 0;
      c.add(addProgressBar(scene, bx, top + 130, 580, 66, Math.min(1, used / size)));
      c.add(text(scene, bx, top + 126, `${used}/${size}`, TYPE.number, true).setColor(used > size ? '#ffd0c0' : '#ffffff'));
      if (bonus) pair(scene, c, 330, top + 130, 'harvest', `+${bonus}%`, TYPE.body, 220);
      if (tight || !used) c.add(fitText(text(scene, 0, top + 205, t(used ? 'barn_tight' : 'barn_empty'), TYPE.caption + 5), 880).setName('barn_hint'));
      const goods = GOODS.filter((g) => have(d, g));
      const make = (g: Good, x: number) => () => {
        const o = scene.add.container(0, 0);
        o.add([card(scene, x, 0, cw, ch), addGood(scene, x - 52, -30, g, 98), fitText(text(scene, x + 54, -30, `×${have(d, g)}`, TYPE.body + 4), 92)]);
        o.add(fitText(text(scene, x, 66, goodName(g), TYPE.caption + 3), cw - 26));
        return o;
      };
      list.reset();
      goods.forEach((g, i) => list.item(4 + Math.floor(i / COLS) * (ch + gap), ch, make(g, ((i % COLS) - (COLS - 1) / 2) * (cw + gap)), g));
      list.finish(Math.ceil(goods.length / COLS) * (ch + gap));
      const y = h / 2 - 290;
      // Окно остаётся открытым: новые места видно сразу, и можно расширить ещё раз.
      const grow = () => (on.upgrade(), update());
      const barn = d.buildings.find((b) => b.type === 'barn');
      const price = barn ? upgradePrice(barn) : null;
      if (barn?.build) buildRow(scene, win, c, barn, y - 48, on);
      else if (barn && price !== null) upgradeButton(scene, c, d, price, y, 640, grow, t('barn_more', { n: barn.lv < MAX_LEVEL ? BARN.perLevel : BARN.more }));
      const { stall } = on;
      c.add(button(scene, stall ? 240 : 0, h / 2 - 112, t('move'), () => (win.close(), on.move()), 380, 'cream', 104));
      if (!stall) return;
      const go = button(scene, -205, h / 2 - 112, t('sell_in_stall'), () => (win.close(), stall()), 480, tight ? 'orange' : 'cream', 104).setName('to_stall');
      if (tight && pulse(scene, go, 0.04)) go.once('destroy', () => scene.tweens?.killTweensOf(go));
      c.add(go);
    },
  );
  return win;
}

/** Лавка: продажа. Первым — товар дня по повышенной цене. */
export function openStall(scene: Phaser.Scene, on: { sell(g: Good, n: number): void; move(): void }): Window {
  const today = () => dayKey(farmNow());
  const [cw, ch, gap, big] = [298, 300, 12, 250];
  // Порядок «товар дня — первый, остальные как в амбаре».
  const order = (d: SaveData) => {
    const best = dailyGood(d, today());
    return { best, rest: GOODS.filter((g) => have(d, g) && g !== best) };
  };
  const first = order(SaveService.load());
  const h = 480 + (first.best ? big + gap : 0) + (ch + gap) * Math.min(3, Math.ceil(first.rest.length / 3) || (first.best ? 0 : 1));
  const win = openWindow(scene, { w: 1010, h, title: itemName('stall') });
  const top = -h / 2;
  const list = addScrollList(scene, 0, top + 180, 960, h - 370);
  win.content.add(list);
  const update = live(
    scene,
    win,
    () => ((d) => JSON.stringify([d.barn, today(), d.stall]))(SaveService.load()),
    (c) => {
      const d = SaveService.load();
      const { best, rest } = order(d);
      c.add(fitText(text(scene, 0, top + 128, t('in_barn', { n: `${barnUsed(d)}/${barnSize(d)}` }), TYPE.body), 860).setName('stall_barn'));
      if (!best && !rest.length) c.add(fitText(text(scene, 0, top + 340, t('stall_empty'), TYPE.body), 860));
      const sale = (o: Phaser.GameObjects.Container, g: Good, x: number, y: number, w: number, k: number, kind: ButtonKind, name: string) => {
        const b = button(scene, x, y, '', () => {
          on.sell(g, k);
          update();
        }, w, kind, 88).setName(name);
        pair(scene, b, 0, -3, 'coin', fmt(stallPrice(d, g, today()) * k), 34, w - 30, kind !== 'cream');
        o.add(b);
      };
      const pay = (o: Phaser.GameObjects.Container, g: Good, x: number, y: number, one: number, all: number, both: number) => {
        const n = have(d, g);
        if (n === 1) return sale(o, g, x, y, both, 1, 'orange', `sell_${g}`);
        sale(o, g, x - (both - one) / 2, y, one, 1, 'cream', `sell1_${g}`);
        sale(o, g, x + (both - all) / 2, y, all, n, 'orange', `sell_${g}`);
      };
      const daily = (g: Good) => () => {
        const o = scene.add.container(0, 0);
        const w = 3 * cw + 2 * 14;
        o.add([card(scene, 0, 0, w, big, false, 0xf0a020), addGood(scene, -345, 0, g, 180)]);
        const badge = fitText(text(scene, 105, -82, `${t('day_good')} ×${fmt(STALL.mult)}`, TYPE.body, true), 590);
        const g0 = scene.add.graphics();
        g0.fillStyle(0xe2571f, 1).fillRoundedRect(105 - badge.displayWidth / 2 - 26, -82 - 30, badge.displayWidth + 52, 60, 30);
        o.add([g0, badge.setName('day_good')]);
        o.add(fitText(text(scene, -215, -14, `${goodName(g)} ×${have(d, g)}`, TYPE.body + 4).setOrigin(0, 0.5), 630));
        pay(o, g, 105, 66, 220, 380, 624);
        return o;
      };
      const make = (g: Good, x: number) => () => {
        const o = scene.add.container(0, 0);
        o.add([card(scene, x, 0, cw, ch), addGood(scene, x - 58, -62, g, 124), fitText(text(scene, x + 72, -72, `×${have(d, g)}`, TYPE.number), 120)]);
        o.add(fitText(text(scene, x, 26, goodName(g), TYPE.caption + 4), cw - 30));
        pay(o, g, x, 92, 126, 146, 276);
        return o;
      };
      list.reset();
      const from = best ? big + gap : 0;
      if (best) list.item(4, big, daily(best), best);
      rest.forEach((g, i) => list.item(4 + from + Math.floor(i / 3) * (ch + gap), ch, make(g, ((i % 3) - 1) * (cw + 14)), g));
      list.finish(from + Math.ceil(rest.length / 3) * (ch + gap));
      c.add(button(scene, 0, h / 2 - 104, t('move'), () => (win.close(), on.move()), 420, 'cream', 100).setName('stall_move'));
    },
  );
  return win;
}

// ── Рецепты ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Мельница, пекарня…: очередь сверху, рецепты «нужно → получится» с временем. */
export function openCraft(scene: Phaser.Scene, id: string, on: ItemHooks & { craft(g: Good): void }): Window {
  const find = () => SaveService.load().buildings.find((q) => q.id === id)!;
  const type = typeOf(find());
  // Рецепты по порядку открытия: все, что уже есть из чего делать, и один ближайший — с замком.
  const all = recipesOf(type).sort((a, b) => levelOf(a) - levelOf(b));
  const shut = all.filter((g) => recipeLock(SaveService.load(), g));
  const list = all.filter((g) => !shut.includes(g) || g === shut[0]);
  const ROW = Math.min(200, (currentView(scene).h - 240 - 870 - ROAD_ROW) / list.length);
  const h = 870 + list.length * ROW + ROAD_ROW;
  const win = openWindow(scene, { w: 980, h, title: itemName(type) });
  const top = -h / 2 + ROAD_ROW;
  const update = live(
    scene,
    win,
    () => {
      const [d, b, now] = [SaveService.load(), find(), farmNow()];
      return b ? JSON.stringify([d.barn, b.lv, b.build && rushPrice(buildLeft(b, now)), d.coins >= (upgradePrice(b) ?? 0), jobsOf(b).map((j) => [j.g, j.end, j.end <= now]), waitLeft(b, now) && rushPrice(waitLeft(b, now))]) : '';
    },
    (c) => {
      const [d, b, now] = [SaveService.load(), find(), farmNow()];
      if (!b) return;
      roadRow(scene, win, c, d, b, -h / 2 + 124, on);
      // Очередь: место на уровень постройки, закрытые — со звездой.
      const jobs = jobsOf(b);
      const places = starsShown(d, b);
      const wide = places > MAX_LEVEL ? 164 : 226;
      for (let i = 0; i < places; i++) {
        const [x, y] = [(i - (places - 1) / 2) * (wide + (places > MAX_LEVEL ? 14 : 24)), top + 190];
        const j = jobs[i];
        c.add(card(scene, x, y, wide, 190, i >= slots(b), j && j.end <= now ? 0x6fbf3a : undefined));
        if (j) {
          const done = j.end <= now;
          c.add([addGood(scene, x, y - 24, j.g, 108), done ? fitText(text(scene, x, y + 60, t('collect'), TYPE.caption + 3), wide - 26) : addTimer(scene, x, y + 60, () => j.end - farmNow(), { size: TYPE.caption + 3, max: wide - 26 })]);
          if (done) c.add(scene.add.zone(x, y, wide, 190).setInteractive({ useHandCursor: true }).on('pointerup', () => (win.close(), on.collect())));
        } else if (i >= slots(b)) c.add([addIcon(scene, x, y - 18, 'lock', 84), addStar(scene, x - 24, y + 58, 48, true), text(scene, x + 24, y + 56, String(i + 1), TYPE.body)]);
        else c.add(fitText(text(scene, x, y, t('slot_free'), TYPE.caption + 4), wide - 26));
      }
      const body = c;
      list.forEach((g, i) => {
        const y = 0;
        const c = scene.add.container(0, top + 300 + (i + 0.5) * ROW).setScale(ROW / 200);
        body.add(c);
        const r = RECIPES[g]!;
        const locked = recipeLock(d, g);
        const why = craftWhyNot(d, b, g);
        c.add(card(scene, 0, y, 880, 186, !!locked));
        r.need.forEach(([k, n], q) => need(scene, c, -375 + q * 116, y - 22, k, n, have(d, k), 88));
        c.add([addArrow(scene, -34, y - 18, 56), addGood(scene, 60, y - 26, g, 116)]);
        c.add(fitText(text(scene, 60, y + 56, spanText(workTime(d, b, r.time)), TYPE.caption + 3), 180));
        if (locked) return void pair(scene, c, 290, y, 'lock', t('from_level', { n: locked }), TYPE.body, 260);
        c.add(fitText(text(scene, 296, y + 58, t('in_barn', { n: have(d, g) }), TYPE.caption + 3), 250).setName(`in_barn_${g}`));
        const go = button(scene, 290, y - 28, t('craft'), () => {
          on.craft(g);
          update();
        }, 260, 'green', 108).setName(`craft_${g}`);
        go.setEnabled(!why);
        c.add(go);
      });
      const y = h / 2 - 160;
      const price = upgradePrice(b);
      if (b.build) buildRow(scene, win, c, b, y - 188, on);
      else if (price === null) c.add(text(scene, 0, y - 145, t('max_level')));
      else if (upgradeLock(d, b)) pair(scene, c, 0, y - 145, 'lock', t('from_level', { n: upgradeLock(d, b)! }), TYPE.body, 620);
      else upgradeButton(scene, c, d, price, y - 150, 620, () => (win.close(), on.upgrade()));
      if (!b.build || ready(b, now)) finishButton(scene, win, c, b, now, y - 280, on);
    },
  );
  moveRow(scene, win, type, h / 2 - 115 + 10, on, !find().build);
  return win;
}

// ── Доска заказов ─────────────────────────────────────────────────────────────────────────────────────────────

export function openOrders(scene: Phaser.Scene, on: { fill(i: number): void; drop(i: number): void; move(): void }): Window {
  const n = orderSlots(SaveService.load());
  const row = 236;
  const h = Math.min(330 + n * row, currentView(scene).h - 240);
  const win = openWindow(scene, { w: 1020, h, title: itemName('orders') }).setName('orders') as Window;
  const list = addScrollList(scene, 0, -h / 2 + 116, 960, h - 280);
  win.content.add(list);
  const update = live(
    scene,
    win,
    () => {
      const d = SaveService.load();
      return JSON.stringify([d.barn, d.orders.list.map((o) => [o.want, o.coins])]);
    },
    () => {
      const d = SaveService.load();
      const make = (i: number) => () => {
        const [y, c] = [0, scene.add.container(0, 0)];
        const o = d.orders.list[i];
        if (!o?.want.length) {
          c.add([card(scene, 0, y, 930, row - 18, true), addTimer(scene, 0, y - 4, () => (o?.at ?? 0) - farmNow(), { size: TYPE.body, max: 820, wrap: (time) => t('order_soon', { time }) })]);
          return c;
        }
        const ok = canFill(d, o);
        c.add(orderCard(scene, 930, row - 18, ok));
        o.want.forEach(([g, k], q) => need(scene, c, -385 + q * 132, y - 24, g, k, have(d, g), 104));
        // Монеты крупно, ниже — опыт фермера и уют.
        c.add(addRewardRow(scene, 82, y - 46, [{ icon: 'coin', text: `+${o.coins}` }], { size: 84, max: 250, font: 0.62 }));
        c.add(addRewardRow(scene, 82, y + 46, [{ xp: true, text: `+${o.xp}` }, { icon: 'cozy', text: `+${ORDERS.cozy}` }], { size: 54, max: 250, font: 0.7 }));
        // Выполнить нельзя — вместо кнопки плоский серый кружок: взгляд цепляется только за готовые.
        const go = ok ? addRoundButton(scene, 296, y - 4, 'check', () => (win.close(), on.fill(i)), 78, 'green').setName('order_send') : waiting(scene, 296, y - 4);
        if (ok && pulse(scene, go, 0.06)) go.once('destroy', () => scene.tweens?.killTweensOf(go));
        c.add([go, addCloseButton(scene, 410, y - 4, () => {
          on.drop(i);
          update();
        }, 36, 104)]); // шире нельзя: рядом «Выполнить»
        return c;
      };
      list.reset();
      for (let i = 0; i < n; i++) list.item(i * row, row, make(i), String(i));
      list.finish(n * row);
    },
  );
  win.content.add(button(scene, 0, h / 2 - 105, t('move'), () => (win.close(), on.move()), 420, 'cream', 100));
  return win;
}

/** Карточка заказа: готовый — светло-зелёный в толстой зелёной рамке, остальные — обычные. */
function orderCard(scene: Phaser.Scene, w: number, h: number, ok: boolean): Phaser.GameObjects.GameObject {
  if (!ok) return card(scene, 0, 0, w, h, false);
  const g = scene.add.graphics();
  g.fillStyle(0x2f7d1c, 1).fillRoundedRect(-w / 2 - 5, -h / 2 - 5, w + 10, h + 12, 31);
  g.fillStyle(0x5fc931, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 26);
  g.fillStyle(0xeefbdc, 1).fillRoundedRect(-w / 2 + 12, -h / 2 + 12, w - 24, h - 24, 16);
  return g;
}
/** Погасшая галочка: заказ ещё не собран. */
function waiting(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(0xcdbd9c, 1).fillCircle(0, 0, 58);
  g.fillStyle(0xe3d7bd, 1).fillCircle(0, 0, 50);
  g.lineStyle(11, 0xb5a37e, 1).beginPath().moveTo(-21, 2).lineTo(-6, 17).lineTo(22, -15).strokePath();
  return scene.add.container(x, y, [g, scene.add.zone(0, 0, 116, 116)]).setName('order_wait');
}

// ── Участок ───────────────────────────────────────────────────────────────────────────────────────────

/** Купить участок. Закрытый по уровню сюда не попадает — о нём говорит подсказка на карте. */
export function openPlotWindow(scene: Phaser.Scene, d: SaveData, p: number, onBuy: () => void): Window {
  const o = plotOffer(d.plots, p);
  const why = plotWhyNot(d, p);
  const h = 640;
  const win = openWindow(scene, { w: 880, h, title: t('plot_title') });
  const c = win.content;
  const top = -h / 2 + 110;
  c.add(text(scene, 0, top + 70, t('plot_note')).setWordWrapWidth(740));
  const b = button(scene, 0, h / 2 - 190, '', () => (win.close(), onBuy()), 560, 'green', 130);
  pair(scene, b, 0, -4, 'coin', String(o.price), TYPE.number, 500, true);
  c.add(b);
  if (why) b.setEnabled(false);
  if (why === 'money') pair(scene, c, 0, h / 2 - 290, 'coin', `${d.coins} / ${o.price}`, TYPE.body, 740);
  return win;
}
