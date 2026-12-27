// Экран «Ярмарки» (задание 6): баннер с отсчётом, полоса до следующей ступени, вкладки «Награды» и «Задания недели».
// Награды — лента ступеней, которая ездит вбок: сверху бесплатная дорожка, снизу золотая. Окно только показывает и
// спрашивает: правила — src/data/pass.ts, что делать с наградой — решает сцена.

import type Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { BOOSTER_ICON } from '../data/boosters';
import { goldOdds, type Reward } from '../data/chests';
import { chestTractors } from '../data/tractors';
import { GEM } from '../data/gems';
import { buyPremium, canClaim, claimable, claimAll, claimTier, giftOf, PASS, passLeft, passNow, SEASON_DECO, tierOf, WEEKLY, weekEnd, type ClaimedAll, type Lane, type TierGift } from '../data/pass';
import { farmNow } from '../farm/clock';
import { t } from '../i18n';
import { SaveService, type SaveData } from '../state/save';
import { ART, artKey, hasArt } from './art';
import { button, fitText, gemLine, itemName, openWindow, pair, text } from './farmWindows';
import { addItemImage } from './itemArt';
import { pulse } from './juice';
import { addDot, addIcon, addProgressBar, addToast, setDot, type Window } from './kit';
import { addQuestIcon, questText } from './progressWindows';
import { addRewardRow, type Gain } from './rewardRow';
import { addScrollList, type ScrollList } from './scrollList';
import { addTimer } from './timer';
import { TYPE } from './typo';
import { currentView } from './viewport';

export interface PassHooks {
  /** Забрали: показать награду. chest — открыть сундук. */
  got(r: Reward, chest?: 'chest' | 'gold'): void;
  /** Забрали всё разом. */
  gotAll(all: ClaimedAll): void;
  /** Клевера не хватает. */
  more(): void;
}

const W = 1010;
const INNER = 930;
/** Ступень в ленте: ширина и высота карточки дорожки. */
const COL = 214;
const CARD = 196;

const giftGain = (g: TierGift): Gain & { chest?: 'chest' | 'gold' } => {
  if (g.chest) return { icon: g.chest === 'gold' ? 'chest_gold' : 'chest', chest: g.chest };
  if (g.item) return { item: g.item };
  if (g.gems) return { icon: GEM.icon, text: `${g.gems}` };
  if (g.harvest) return { icon: 'harvest', text: `${g.harvest}` };
  if (g.boosters) return { icon: BOOSTER_ICON[g.boosters[0]], text: `${g.boosters.length}` };
  return { icon: 'coin', text: `${g.coins ?? 0}` };
};

let tab: 'rewards' | 'tasks' = 'rewards';

export function openPass(scene: Phaser.Scene, on: PassHooks): Window {
  tab = 'rewards';
  const h = Math.min(1640, currentView(scene).h - 190);
  const win = openWindow(scene, { w: W, h, title: t('pass_title') }).setName('pass') as Window;
  const c = win.content;
  const top = -h / 2 - 30;
  // Невысокий экран: баннер ниже, лента целиком.
  const bannerH = Math.max(150, Math.min(290, h - 1290));
  addBanner(scene, c, 0, top + 34 + bannerH / 2, INNER, bannerH);
  c.add(timerNote(scene, INNER / 2 - 20, top + 34 + bannerH - 44));
  const body = scene.add.container(0, 0);
  c.add(body);
  const headY = top + 34 + bannerH + 72;
  const tabsY = headY + 108;
  const areaY = tabsY + 68;
  const footY = h / 2 - 145;
  const areaH = footY - 88 - areaY;
  let list: ScrollList | null = null;
  let pos = -1;

  const act = <T>(fn: (d: SaveData) => T | null, show: (r: T) => void) => {
    let r: T | null = null;
    SaveService.update((d) => void (r = fn(d)));
    if (!r) return;
    sfx('coin');
    draw();
    show(r);
  };

  const show = (k: typeof tab) => {
    if (tab === k) return;
    if (list && tab === 'rewards') pos = list.pos;
    list = null;
    tab = k;
    draw();
  };

  const draw = () => {
    if (!win.active) return;
    if (list && tab === 'rewards') pos = list.pos;
    list = null;
    body.removeAll(true);
    const d = SaveService.load();
    const tier = tierOf(d);
    const max = tier >= PASS.tiers;
    const part = max ? 1 : (d.pass.points % PASS.perTier) / PASS.perTier;
    body.add(fitText(text(scene, -INNER / 2 + 10, headY - 4, t('pass_tier', { n: tier }), TYPE.body + 4).setOrigin(0, 0.5), 290));
    body.add([addProgressBar(scene, 175, headY, 560, 64, part), text(scene, 175, headY - 4, max ? `${PASS.tiers}/${PASS.tiers}` : `${d.pass.points % PASS.perTier}/${PASS.perTier}`, TYPE.body, true), addIcon(scene, -110, headY, 'pass_point', 104)]);
    (['rewards', 'tasks'] as const).forEach((k, i) => {
      const b = button(scene, (i - 0.5) * 460, tabsY, t(`pass_${k}`), () => show(k), 440, tab === k ? 'orange' : 'cream', 100).setName(`pass_tab_${k}`);
      if (k === 'rewards') setDot(scene, b, tab !== k && claimable(d).length > 0, b.width / 2 - 14, -40);
      body.add(b);
    });
    if (tab === 'rewards') rewards(d, tier);
    else tasks(d);
  };

  const rewards = (d: SaveData, tier: number) => {
    // Лента лежит на картине ярмарки: сверху флажки, снизу тыквы.
    addPicture(scene, body, ART.pass('pass_bg'), 0, areaY + areaH / 2, INNER, areaH);
    const mid = areaH / 2;
    const gap = Math.min(170, areaH / 2 - CARD / 2 - 14);
    const strip = addScrollList(scene, 0, areaY, INNER - 12, areaH, undefined, { across: true, fade: 0xfbefd3 });
    list = strip;
    body.add(strip);
    // Золотая дорожка и до покупки ярче: видно, что в ней лежит.
    for (let n = 1; n <= PASS.tiers; n++)
      strip.item(10 + (n - 1) * COL, COL, () => {
        const col = scene.add.container(0, mid);
        const g = scene.add.graphics();
        const line = (x1: number, x2: number, lit: boolean) => g.fillStyle(0x4a2e1b, 1).fillRect(x1, -12, x2 - x1, 24).fillStyle(lit ? 0xf5b92e : 0xd9c39a, 1).fillRect(x1, -7, x2 - x1, 14);
        if (n > 1) line(-COL / 2 - 1, 0, n <= tier);
        if (n < PASS.tiers) line(0, COL / 2 + 1, n < tier);
        g.fillStyle(0x4a2e1b, 1).fillCircle(0, 0, 38).fillStyle(n <= tier ? 0xf5b92e : 0xefe0c0, 1).fillCircle(0, 0, 32);
        col.add([g, text(scene, 0, -3, String(n), TYPE.body, n <= tier)]);
        col.add([card(d, 'free', n, tier).setY(-gap), card(d, 'paid', n, tier).setY(gap)]);
        return col;
      }, `tier_${n}`);
    strip.finish(20 + PASS.tiers * COL);
    const first = claimable(d)[0]?.[1] ?? Math.min(PASS.tiers, tier + 1);
    strip.scrollTo(pos >= 0 ? pos : (first - 1) * COL - INNER / 2 + COL / 2 + 10);

    const ready = claimable(d).length;
    const gold = !d.pass.premium;
    const w = gold ? 440 : 620;
    if (ready) body.add(button(scene, gold ? -230 : 0, footY, t('pass_all'), () => act((q) => claimAll(q), on.gotAll), w, 'green', 128).setName('pass_all'));
    if (gold) {
      const b = button(scene, 230, footY, '', () => openGold(scene, { ...on, bought: draw }), w, 'orange', 128).setName('pass_gold');
      // Кнопок две, место узкое: подпись над ценой.
      b.add(fitText(text(scene, 0, -31, t('pass_open'), TYPE.caption + 4, true), w - 70));
      pair(scene, b, 0, 21, GEM.icon, String(PASS.price), TYPE.body + 4, 200, true);
      body.add(b);
    }
    // Забирать нечего — показать, где взять очки.
    if (!ready) body.add(button(scene, gold ? -230 : 0, footY, t('pass_earn'), () => show('tasks'), gold ? 440 : 620, 'green', 128).setName('pass_earn'));
  };

  const card = (d: SaveData, lane: Lane, n: number, tier: number) => {
    const gift = giftOf(d, lane, n);
    const taken = d.pass[lane].includes(n);
    const can = canClaim(d, lane, n);
    const closed = lane === 'paid' && !d.pass.premium;
    const box = scene.add.container(0, 0).setName(`pass_${lane}_${n}`);
    const g = scene.add.graphics();
    const [edge, face] = lane === 'paid' ? [0xe0a11c, 0xffeeb8] : [0xb98a52, 0xfffdf6];
    g.fillStyle(0x4a2e1b, 1).fillRoundedRect(-CARD / 2 - 3, -CARD / 2 - 3, CARD + 6, CARD + 6, 29);
    g.fillStyle(can ? 0x56b331 : edge, 1).fillRoundedRect(-CARD / 2, -CARD / 2, CARD, CARD, 26);
    g.fillStyle(taken ? 0xe9dcc2 : can ? 0xeaffcf : face, 1).fillRoundedRect(-CARD / 2 + 9, -CARD / 2 + 9, CARD - 18, CARD - 22, 19);
    // Пустая зона во всю карточку: по ней обучение подсвечивает её целиком.
    box.add([g, scene.add.zone(0, 0, CARD, CARD)]);
    const { chest, text: count, ...pic } = giftGain(gift);
    const what = scene.add.container(0, count ? -22 : -2, [addRewardRow(scene, 0, 0, [pic], { size: count ? 104 : 138, max: CARD })]);
    if (count) what.add(fitText(text(scene, 0, 82, count, TYPE.body + 4), CARD - 40));
    box.add(what);
    if (taken) {
      what.setAlpha(0.4);
      box.add(addIcon(scene, 0, 0, 'check', 104));
    } else if (closed) box.add(addIcon(scene, CARD / 2 - 28, CARD / 2 - 32, 'lock', 58));
    if (can) {
      box.add(addDot(scene, CARD / 2 - 16, -CARD / 2 + 16));
      pulse(scene, what, 0.06);
    }
    box.setSize(CARD, CARD).setInteractive({ useHandCursor: true }).on('pointerup', () => {
      if (taken) return;
      if (can) return act((q) => claimTier(q, lane, n), (r) => on.got(r, chest));
      sfx('tap');
      if (closed) return void openGold(scene, { ...on, bought: draw });
      const name = gift.item ? `${itemName(gift.item)} · ` : '';
      if (n > tier) addToast(scene, scene.cameras.main.midPoint.x, win.y + scene.cameras.main.midPoint.y + footY - 130, name + t('pass_need', { n }), 1500);
    });
    return box;
  };

  const tasks = (d: SaveData) => {
    // Сначала — зачем это: задание → очки → подарок.
    const g = scene.add.graphics();
    g.fillStyle(0xe0a11c, 1).fillRoundedRect(-445, areaY - 12, 890, 132, 28).fillStyle(0xffeeb8, 1).fillRoundedRect(-439, areaY - 6, 878, 120, 23);
    const [y1, y2] = [areaY + 28, areaY + 82];
    const arrow = (x: number) => g.fillStyle(0x4a2e1b, 1).fillTriangle(x - 9, y2 - 14, x - 9, y2 + 14, x + 13, y2);
    arrow(-62);
    arrow(62);
    const strip = addScrollList(scene, 0, areaY + 132, INNER, footY + 22 - areaY - 132);
    list = strip;
    body.add([g, fitText(text(scene, 0, y1, t('pass_tasks_note'), TYPE.body - 2), 840), addIcon(scene, -122, y2, 'quests', 66), addIcon(scene, 0, y2, 'pass_point', 66), addIcon(scene, 122, y2, 'chest', 66), strip]);
    const rowH = 168;
    d.pass.tasks.forEach((q, i) =>
      strip.item(12 + i * rowH, rowH, () => {
        const row = scene.add.container(0, 0).setName(`week_${q.id}`);
        const g = scene.add.graphics();
        g.fillStyle(q.claimed ? 0x6fbf3a : 0xcfae7c, 1).fillRoundedRect(-445, -78, 890, 156, 26).fillStyle(q.claimed ? 0xefe3cc : 0xfffdf6, 1).fillRoundedRect(-440, -73, 880, 143, 22);
        row.add(g);
        // Пустая зона во всю карточку: по ней обучение подсвечивает её целиком.
        row.add([scene.add.zone(0, 0, 890, 156), addQuestIcon(scene, -370, -2, q.id, 108)]);
        row.add(fitText(text(scene, -295, -36, questText(q)).setOrigin(0, 0.5), 520));
        row.add([addProgressBar(scene, -60, 30, 470, 50, q.progress / q.goal), text(scene, -60, 26, `${q.progress}/${q.goal}`, TYPE.caption + 4, true)]);
        if (q.claimed) row.add(addIcon(scene, 335, -2, 'check', 100));
        else row.add(addRewardRow(scene, 335, -2, [{ icon: 'pass_point', text: `+${WEEKLY[q.id].points}` }], { size: 88, max: 196 }));
        return row;
      }, q.id),
    );
    strip.finish(24 + d.pass.tasks.length * rowH);
    body.add(addTimer(scene, 0, h / 2 - 76, () => weekEnd(passNow(SaveService.load(), farmNow())) - passNow(SaveService.load(), farmNow()), { size: TYPE.caption + 4, max: 820, wrap: (time) => t('quests_left', { time }) }));
  };
  draw();
  return win;
}

/** Что даёт золотая дорожка и сколько стоит. */
export function openGold(scene: Phaser.Scene, on: { more(): void; bought(): void }): Window {
  const d = SaveService.load();
  const win = openWindow(scene, { w: 920, h: 1330, title: t('pass_open') }).setName('gold') as Window;
  const c = win.content;
  const g = scene.add.graphics();
  g.fillStyle(0xe0a11c, 1).fillRoundedRect(-410, -555, 820, 420, 30).fillStyle(0xffeeb8, 1).fillRoundedRect(-402, -547, 804, 402, 24);
  c.add(g);
  SEASON_DECO.forEach((type, i) => c.add(addItemImage(scene, (i - 1) * 255, -405, type, 236)));
  c.add(addRewardRow(scene, 0, -215, [{ icon: GEM.icon }, { icon: 'chest_gold' }, { icon: 'tow' }, { icon: 'coin' }], { size: 118, max: 780, lines: 1 }));
  // Что выпадает из золотого сундука и как часто — правило магазинов приложений.
  const odds = goldOdds(d);
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const model = chestTractors(d)[0];
  c.add(addIcon(scene, -345, -65, 'chest_gold', 104));
  c.add(addRewardRow(scene, 62, -65, [{ icon: 'coin', text: '100%' }, { icon: 'tow', text: '100%' }, { icon: 'cozy', text: pct(odds.decor) }, ...(model ? [{ tractor: model, text: pct(odds.tractor) }] : [])], { size: 74, max: 700, lines: 1 }).setName('gold_odds'));
  const note = text(scene, 0, 148, t('pass_open_note'), TYPE.body - 2).setWordWrapWidth(810);
  c.add(note.setScale(Math.min(1, 270 / note.height)));
  gemLine(scene, c, 0, 342, d.gems, PASS.price);
  const poor = d.gems < PASS.price;
  const b = button(scene, 0, 480, '', () => {
    win.close();
    if (poor) return on.more();
    let ok = false;
    SaveService.update((q) => void (ok = buyPremium(q)));
    if (!ok) return;
    sfx('win');
    on.bought();
  }, 560, poor ? 'cream' : 'green', 134).setName('gold_yes');
  pair(scene, b, 0, -4, GEM.icon, poor ? '+' : String(PASS.price), TYPE.number, 420, !poor);
  c.add(b);
  return win;
}

/** Картинка, обрезанная под прямоугольник, в тёмной рамке. */
export function addPicture(scene: Phaser.Scene, c: Phaser.GameObjects.Container, name: string, x: number, y: number, w: number, h: number) {
  const g = scene.add.graphics();
  g.fillStyle(0x4a2e1b, 1).fillRect(x - w / 2 - 6, y - h / 2 - 6, w + 12, h + 12);
  c.add(g);
  if (!hasArt(scene, name)) return void g.fillStyle(0xfbefd3, 1).fillRect(x - w / 2, y - h / 2, w, h);
  const img = scene.add.image(x, y, artKey(name));
  const k = Math.max(w / img.width, h / img.height);
  const [cw, ch] = [w / k, h / k];
  c.add(img.setScale(k).setCrop((img.width - cw) / 2, (img.height - ch) / 2, cw, ch));
}

function addBanner(scene: Phaser.Scene, c: Phaser.GameObjects.Container, x: number, y: number, w: number, h: number) {
  const g = scene.add.graphics();
  g.fillStyle(0x4a2e1b, 1).fillRect(x - w / 2 - 6, y - h / 2 - 6, w + 12, h + 12);
  c.add(g);
  const name = ART.pass('pass_banner');
  if (!hasArt(scene, name)) return void g.fillStyle(0x8ed0f0, 1).fillRect(x - w / 2, y - h / 2, w, h);
  const img = scene.add.image(x, 0, artKey(name));
  const k = w / img.width;
  const ch = h / k;
  // Трактор и шатёр — ниже середины картинки.
  const from = Math.min(img.height - ch, img.height * 0.68 - ch / 2);
  c.add(img.setScale(k).setCrop(0, from, img.width, ch).setY(y - (from + ch / 2 - img.height / 2) * k));
}

/** «Осталось …» на тёмной табличке; right — правый край. */
function timerNote(scene: Phaser.Scene, right: number, y: number) {
  const w = 380;
  const g = scene.add.graphics();
  g.fillStyle(0x2a1a0e, 0.72).fillRoundedRect(-w / 2, -32, w, 64, 32);
  return scene.add.container(right - w / 2, y, [g, addTimer(scene, 0, -2, () => passLeft(SaveService.load(), farmNow()), { size: TYPE.caption + 4, light: true, max: w - 36, wrap: (time) => t('starter_left', { time }) })]);
}
