// Событие «Рынок» (этап 10.3): ящики едут по ленте, четыре дока под ней, ниже — очереди грузовиков. Тап по переднему
// грузовику — он встаёт в свободный док и забирает ящики своего цвета. Правила — src/core/market.ts, награды и
// расписание — src/data/market.ts.

import Phaser from 'phaser';
import { track } from '../analytics';
import { setMusic, sfx } from '../audio/sfx';
import { MarketGame, STAGES, type Docked, type MarketTruck } from '../core/market';
import { enterMarket, stageData, stageReward, winStage } from '../data/market';
import type { Reward } from '../data/chests';
import { farmNow } from '../farm/clock';
import { t } from '../i18n';
import { APP_BACK } from '../lifecycle';
import { Moment } from '../monetization/offers';
import { SaveService } from '../state/save';
import { artKey, ART, CROPS, hasArt } from '../ui/art';
import { around, box, Coach, coachOn, tutDone } from '../ui/coach';
import { fitText, pair, text } from '../ui/farmWindows';
import { bounce, countTo, flyTo, pop, shake } from '../ui/juice';
import { addBadge, addButton, addGrass, addIcon, addPlaque, addRoundButton, addToast, addWindow, labelStyle, type RoundButton } from '../ui/kit';
import { addUnit, CROP_COLOR, drawCrop, setTractorModel, type TrainUnit } from '../ui/levelArt';
import { confetti, dust, sparkles } from '../ui/particles';
import { openReward } from '../ui/progressWindows';
import { W } from '../ui/theme';
import { TYPE } from '../ui/typo';
import { currentView, edgeRows, stretchLayout } from '../ui/viewport';

/** Секунд на одно место ленты. */
const STEP = 0.24;
/** Сколько грузовиков очереди видно. */
const SHOWN = 4;
const Z = { belt: 10, crate: 12, tunnel: 20, truck: 30, fly: 40, hud: 100 };
const LINE = 0x4a2e1b;

interface Truck extends Phaser.GameObjects.Container {
  trailer: TrainUnit;
  label: Phaser.GameObjects.Text;
}

export class MarketScene extends Phaser.Scene {
  private stage = 1;
  private G!: MarketGame;
  private crates = new Map<number, Phaser.GameObjects.Container>();
  private docked = new Map<number, Truck>();
  private bays: Phaser.GameObjects.Graphics[] = [];
  private lanes: Phaser.GameObjects.Container[] = [];
  private preview!: Phaser.GameObjects.Container;
  private leftText!: Phaser.GameObjects.Text;
  private helpBtn!: RoundButton;
  private helpBadge: Phaser.GameObjects.Container | null = null;
  private clock = 0;
  private over = false;
  private flying = 0;
  private sent = 0;
  private coach: Coach | null = null;
  private y = { belt: 0, dock: 0, lane: 0, bottom: 0 };

  constructor() {
    super('Market');
  }

  init(data: { stage?: number }) {
    this.stage = Phaser.Math.Clamp(data.stage ?? SaveService.load().market.stage + 1, 1, STAGES);
    this.crates = new Map();
    this.docked = new Map();
    this.bays = [];
    this.lanes = [];
    this.helpBadge = null;
    this.clock = this.flying = this.sent = 0;
    this.over = false;
    this.coach = null;
  }

  create() {
    SaveService.update((d) => enterMarket(d, farmNow()));
    const save = SaveService.load();
    this.G = new MarketGame(stageData(save.market.event, this.stage));
    setTractorModel(save.tractorSkin);
    const bounds = stretchLayout(this, 320, { restartData: () => ({ stage: this.stage }) });
    const { topY, rowY } = edgeRows(bounds);
    const view = currentView(this);
    addGrass(this, view, { seed: 21 });
    if (hasArt(this, ART.bgLevel)) {
      const bg = this.add.image(view.x + view.w / 2, view.y + view.h / 2, artKey(ART.bgLevel));
      bg.setScale(Math.max(view.w / bg.width, view.h / bg.height));
    }

    addRoundButton(this, 40 + 62, topY, 'back', () => this.leave(), 62).setDepth(Z.hud);
    addPlaque(this, W / 2 + 60, topY, 620, 104).setDepth(Z.hud);
    fitText(this.add.text(W / 2 + 60, topY - 5, t('market_stage', { n: this.stage, all: STAGES }), labelStyle(TYPE.title)).setOrigin(0.5).setDepth(Z.hud + 1), 560);

    // Сверху вниз: подача, лента, доки, очереди, помощь.
    const top = topY + 90;
    const h = rowY - 95 - top;
    this.y = { belt: top + h * 0.17, dock: top + h * 0.385, lane: top + h * 0.525, bottom: rowY - 85 };
    this.drawBelt(top + h * 0.045);
    this.drawBays();
    this.drawYard();
    for (let i = 0; i < this.G.lanes.length; i++) this.lanes.push(this.add.container(0, 0).setDepth(Z.truck));
    this.G.lanes.forEach((_, i) => this.drawLane(i));

    this.helpBtn = addRoundButton(this, W / 2, rowY + 5, 'crate', () => this.useHelp(), 74).setDepth(Z.hud);
    this.helpBtn.setName('help');
    this.syncHelp();
    this.syncSupply();

    const back = () => this.leave();
    this.game.events.on(APP_BACK, back);
    this.input.keyboard?.on('keydown-ESC', back);
    this.events.once('shutdown', () => this.game.events.off(APP_BACK, back));
    this.teach();
    setMusic('level');
    track('market_start', { stage: this.stage });
  }

  update(_t: number, delta: number) {
    if (!this.over) this.coach?.update();
    if (this.over || this.coach?.active) return;
    this.clock += Math.min(delta / 1000, 0.1);
    while (this.clock >= STEP && !this.over) {
      this.clock -= STEP;
      this.tick();
    }
    this.place();
  }

  // ── Лента ─────────────────────────────────────────────────────────────────────────────────────────────────────

  /** Точка ленты p (место, можно дробное) → x. Лента выезжает из левого туннеля и уходит в правый. */
  private beltX(p: number): number {
    const x0 = 70;
    return x0 + ((p + 0.5) * (W - 2 * x0)) / this.G.data.belt;
  }
  private get crateSize() {
    return Math.min(104, ((W - 140) / this.G.data.belt) * 0.94);
  }

  private drawBelt(previewY: number) {
    const y = this.y.belt;
    const g = this.add.graphics().setDepth(Z.belt);
    g.fillStyle(LINE, 1).fillRoundedRect(20, y - 78, W - 40, 156, 34);
    g.fillStyle(0xa9b1b8, 1).fillRoundedRect(28, y - 70, W - 56, 140, 28);
    g.fillStyle(0x5d666e, 1).fillRoundedRect(36, y - 56, W - 72, 112, 20);
    // Планки едут вместе с лентой.
    const ribs = this.add.graphics().setDepth(Z.belt + 0.1);
    const step = (W - 140) / this.G.data.belt;
    this.events.on('update', () => {
      ribs.clear().lineStyle(6, 0x4b535a, 1);
      const shift = (this.over ? 0 : this.clock / STEP) * step;
      for (let x = 70 + (shift % step); x < W - 60; x += step) ribs.lineBetween(x, y - 52, x, y + 52);
    });
    // Туннели по краям прячут место, где лента замыкается.
    const tn = this.add.graphics().setDepth(Z.tunnel);
    for (const x of [0, W - 92]) {
      tn.fillStyle(LINE, 1).fillRoundedRect(x - 4, y - 106, 100, 206, 24);
      tn.fillStyle(0xb5652b, 1).fillRoundedRect(x + 4, y - 98, 84, 190, 18);
      tn.fillStyle(0xd98a4a, 1).fillRoundedRect(x + 4, y - 98, 84, 34, 16);
      for (let k = 1; k < 5; k++) tn.lineStyle(4, 0x8f4c1c, 0.7).lineBetween(x + 6, y - 64 + k * 32, x + 86, y - 64 + k * 32);
    }
    // Что приедет дальше.
    addPlaque(this, W / 2, previewY + 6, W - 90, 92).setDepth(Z.tunnel);
    this.preview = this.add.container(0, previewY).setDepth(Z.tunnel + 1);
    this.leftText = this.add.text(W - 85, previewY, '', labelStyle(TYPE.number)).setOrigin(1, 0.5).setDepth(Z.tunnel + 1);
  }

  private crate(c: number, size: number): Phaser.GameObjects.Container {
    const box = this.add.container(0, 0);
    const g = this.add.graphics();
    const s = size;
    g.fillStyle(LINE, 1).fillRoundedRect(-s / 2, -s / 2, s, s, s * 0.16);
    g.fillStyle(CROP_COLOR[CROPS[c]], 1).fillRoundedRect(-s / 2 + 4, -s / 2 + 4, s - 8, s - 8, s * 0.13);
    g.fillStyle(0xe5b070, 1).fillRoundedRect(-s * 0.36, -s * 0.36, s * 0.72, s * 0.72, s * 0.08);
    g.fillStyle(0xc98a4a, 1).fillRect(-s * 0.36, s * 0.2, s * 0.72, s * 0.05);
    box.add(g);
    if (hasArt(this, ART.crop(CROPS[c]))) {
      const img = this.add.image(0, -s * 0.03, artKey(ART.crop(CROPS[c])));
      box.add(img.setScale((s * 0.68) / Math.max(img.width, img.height)));
    } else {
      const cg = this.add.graphics();
      drawCrop(cg, CROPS[c], 0, 0, s * 0.66);
      box.add(cg);
    }
    return box;
  }

  private tick() {
    for (const e of this.G.tick()) {
      if (e.type === 'supply') {
        this.crates.set(e.slot, this.crate(e.c, this.crateSize).setDepth(Z.crate));
        this.syncSupply();
      } else if (e.type === 'load') this.take(e.slot, e.truck);
      else if (e.type === 'win') this.finish(() => this.win());
      else if (e.type === 'jam') this.finish(() => this.jam());
    }
  }

  private place() {
    const B = this.G.data.belt;
    for (const [slot, o] of this.crates) {
      const p = (slot + this.G.turn) % B;
      o.setPosition(this.beltX(p) + (this.clock / STEP - 0) * ((W - 140) / B), this.y.belt);
    }
  }

  /** Ящик летит с ленты в прицеп; полный грузовик уезжает, когда долетел последний. */
  private take(slot: number, tr: Docked) {
    const o = this.crates.get(slot);
    const view = this.docked.get(tr.id);
    this.crates.delete(slot);
    if (!o || !view) return void o?.destroy();
    const n = tr.n;
    this.flying++;
    o.setDepth(Z.fly);
    this.tweens.add({ targets: o, scale: 0.55, duration: 300 });
    flyTo(this, o, { x: view.x, y: view.y - 80 }, () => {
      this.flying--;
      o.destroy();
      if (!view.active) return;
      view.trailer.setFill({ n: Math.max(1, Math.round((n / tr.cap) * 3)) });
      view.label.setText(`${n}/${tr.cap}`);
      bounce(this, view, 0.06);
      sfx('pop');
      if (n === tr.cap) this.away(tr.id, view);
    }, 0, 300);
  }

  private away(id: number, view: Truck) {
    this.docked.delete(id);
    sfx('leave');
    sparkles(this, view.x, view.y, Z.fly);
    dust(this, view.x, view.y + 90, Z.truck - 1);
    this.tweens.add({ targets: view, y: view.y + 420, alpha: 0, duration: 480, ease: 'Quad.In', onComplete: () => view.destroy() });
  }

  private syncSupply() {
    const { supply } = this.G.data;
    this.preview.removeAll(true);
    supply.slice(this.G.next, this.G.next + 9).forEach((c, i) => this.preview.add(this.crate(c, 66).setPosition(W - 260 - i * 80, 0)));
    this.leftText.setText(`${supply.length - this.G.next}`);
  }

  // ── Доки и очереди ────────────────────────────────────────────────────────────────────────────────────────────

  private dockX(k: number): number {
    return 40 + ((k + 0.5) * (W - 80)) / this.G.docks.length;
  }

  private drawBays() {
    this.bays.forEach((b) => b.destroy());
    const n = this.G.docks.length;
    const w = Math.min(230, (W - 80) / n - 14);
    this.bays = this.G.docks.map((_, k) => {
      const g = this.add.graphics({ x: this.dockX(k), y: this.y.dock }).setDepth(Z.belt - 1);
      g.fillStyle(LINE, 1).fillRoundedRect(-w / 2, -165, w, 330, 24);
      g.fillStyle(0xcfc6b4, 1).fillRoundedRect(-w / 2 + 7, -158, w - 14, 316, 18);
      g.fillStyle(0xf6c93c, 1);
      for (const x of [-w / 2 + 16, w / 2 - 26]) for (let i = 0; i < 6; i++) g.fillRect(x, -146 + i * 50, 10, 28);
      return g;
    });
  }

  /** Грузовик: прицеп сверху (к ленте), трактор снизу, число — сколько мест. */
  private truck(tr: MarketTruck, cell: number, label: string): Truck {
    const c = this.add.container(0, 0) as Truck;
    const body = this.add.container(0, 0).setRotation(Math.PI);
    const tractor = addUnit(this, CROPS[tr.c], 'tractor', cell).setPosition(0, -cell * 0.5);
    c.trailer = addUnit(this, CROPS[tr.c], 'trailer', cell).setPosition(0, cell * 0.5) as TrainUnit;
    body.add([c.trailer, tractor]);
    c.label = this.add.text(0, -cell * 0.45, label, labelStyle(TYPE.number)).setOrigin(0.5);
    c.add([body, c.label]);
    return c;
  }

  /** Гравийный двор под очередями: полоса на каждую. */
  private drawYard() {
    const [x, y, w, h] = [30, this.y.lane - 6, W - 60, this.y.bottom - this.y.lane + 6];
    const g = this.add.graphics().setDepth(Z.belt - 2);
    g.fillStyle(LINE, 1).fillRoundedRect(x, y, w, h, 34).fillStyle(0xb9b3a8, 1).fillRoundedRect(x + 8, y + 8, w - 16, h - 16, 27);
    if (hasArt(this, ART.tex('gravel'))) {
      const tile = this.add.tileSprite(x + w / 2, y + h / 2, w - 44, h - 44, artKey(ART.tex('gravel'))).setDepth(Z.belt - 1.9);
      tile.setTileScale(0.6);
    }
    const n = this.G.lanes.length;
    const line = this.add.graphics().setDepth(Z.belt - 1.8);
    line.fillStyle(0xffffff, 0.75);
    for (let i = 1; i < n; i++) {
      const lx = (this.laneX(i - 1) + this.laneX(i)) / 2;
      for (let ly = y + 34; ly < y + h - 50; ly += 62) line.fillRoundedRect(lx - 4, ly, 8, 34, 4);
    }
  }

  private laneX(i: number) {
    const n = this.G.lanes.length;
    return W / 2 + (i - (n - 1) / 2) * Math.min(300, (W - 90) / n);
  }

  private drawLane(i: number) {
    const lane = this.lanes[i];
    lane.removeAll(true);
    const list = this.G.lanes[i];
    const x = this.laneX(i);
    const room = this.y.bottom - this.y.lane;
    // Передний — крупно, за ним хвостом остальные.
    const step = Math.min(165, (room - 390) / (SHOWN - 2));
    for (let k = Math.min(SHOWN, list.length) - 1; k >= 0; k--) {
      const tr = this.truck(list[k], k ? 104 : 150, String(list[k].cap));
      tr.setPosition(x, this.y.lane + 165 + (k ? 235 + (k - 1) * step : 0)).setAlpha(k ? 0.85 : 1);
      lane.addAt(tr, 0);
      if (k) continue;
      tr.setSize(Math.min(210, (W - 60) / this.G.lanes.length), 310).setName(`lane${i}`);
      tr.setInteractive({ useHandCursor: true }).on('pointerup', () => this.send(i));
    }
    if (list.length > SHOWN) lane.add(addBadge(this, x + 70, this.y.bottom - 40, `+${list.length - SHOWN}`, 34));
  }

  private send(i: number) {
    if (this.over) return;
    const front = this.lanes[i].list.find((o) => o.name === `lane${i}`) as Truck | undefined;
    const tr = this.G.lanes[i][0];
    const k = this.G.send(i);
    if (k < 0) {
      if (front) shake(this, front, 10);
      sfx('error');
      if (tr) addToast(this, W / 2, this.y.dock, t('market_full')).setDepth(Z.hud + 5);
      return;
    }
    sfx('launch');
    this.sent++;
    const d = this.G.docks[k]!;
    const from = front ? { x: front.x, y: front.y } : { x: this.laneX(i), y: this.y.lane };
    this.drawLane(i);
    const view = this.truck(tr, 172, `0/${tr.cap}`).setPosition(from.x, from.y).setDepth(Z.truck + 1) as Truck;
    this.docked.set(d.id, view);
    dust(this, from.x, from.y + 60, Z.truck - 1);
    this.tweens.add({ targets: view, x: this.dockX(k), y: this.y.dock, duration: 260, ease: 'Back.Out' });
  }

  // ── Помощь: ещё один док ──────────────────────────────────────────────────────────────────────────────────────

  private syncHelp() {
    const n = SaveService.load().market.help;
    this.helpBadge?.destroy();
    this.helpBadge = addBadge(this, W / 2 + 56, this.helpBtn.y - 52, String(n), 30).setDepth(Z.hud + 1);
    this.helpBtn.setEnabled(n > 0 && this.G.docks.length < 5);
  }

  private useHelp(): boolean {
    if (this.G.docks.length >= 5 || SaveService.load().market.help < 1) return false;
    SaveService.update((d) => void d.market.help--);
    track('market_help', { stage: this.stage });
    this.G.addDock();
    this.drawBays();
    this.G.docks.forEach((d, k) => {
      const v = d && this.docked.get(d.id);
      if (v) this.tweens.add({ targets: v, x: this.dockX(k), duration: 260 });
    });
    pop(this, this.bays[4]);
    sfx('place');
    this.syncHelp();
    return true;
  }

  // ── Итог ──────────────────────────────────────────────────────────────────────────────────────────────────────

  /** Дождаться, пока долетят ящики. */
  private finish(show: () => void) {
    this.over = true;
    const wait = () => (this.flying ? void this.time.delayedCall(80, wait) : void this.time.delayedCall(500, show));
    wait();
  }

  private win() {
    let r: Reward | null = null;
    SaveService.update((d) => void (r = winStage(d, this.stage)));
    const got = r as Reward | null;
    Moment.won(-1, 0, false, 0);
    track('market_win', { stage: this.stage });
    sfx('win');
    const view = currentView(this);
    confetti(this, view.x + view.w / 2, view.y, view.w);
    const last = this.stage >= STAGES;
    const c = addWindow(this, { w: 880, h: 800, title: t(last ? 'market_done' : 'market_win'), closable: false }).content;
    const coin = addIcon(this, 0, -170, 'coin', 190);
    const n = this.add.text(0, 0, '+0', labelStyle(TYPE.bonus, false)).setOrigin(0.5);
    c.add([coin, n]);
    countTo(this, 0, got?.coins ?? 0, (v) => void n.setText(`+${v}`));
    const next = [5, 10, STAGES].find((k) => k > this.stage);
    if (next) {
      const p = stageReward(SaveService.load(), SaveService.load().market.event, next);
      pair(this, c, 0, 105, p.tractor ? 'garage' : p.item ? 'gift' : 'chest', t('market_next', { n: next }), TYPE.body, 760);
    }
    if (last) c.add(addButton(this, 0, 260, t('to_farm'), () => this.leave(), { kind: 'green', w: 420 }));
    else {
      c.add(addButton(this, -200, 260, t('to_farm'), () => this.leave(), { kind: 'cream', w: 340 }));
      c.add(addButton(this, 200, 260, t('next'), () => this.scene.restart({ stage: this.stage + 1 }), { kind: 'green', w: 340 }));
    }
    if (got && (got.item || got.tractor || got.boosters.length)) openReward(this, t('market_gift'), { ...got, coins: 0 });
  }

  private jam() {
    Moment.lost();
    track('market_fail', { stage: this.stage });
    sfx('lose');
    const help = SaveService.load().market.help;
    const can = help > 0 && this.G.docks.length < 5;
    const win = addWindow(this, { w: 880, h: can ? 860 : 740, title: t('market_jam'), closable: false });
    const c = win.content;
    c.add(addIcon(this, 0, can ? -230 : -170, 'crate', 170));
    c.add(text(this, 0, can ? -75 : -10, t('market_jam_note')).setWordWrapWidth(740));
    if (can) {
      const b = addButton(this, 0, 95, t('market_help', { n: help }), () => {
        win.close();
        if (this.useHelp()) this.over = false;
      }, { kind: 'orange', w: 560 });
      c.add(b.setName('use_help'));
    }
    const y = can ? 275 : 220;
    c.add(addButton(this, -200, y, t('to_farm'), () => this.leave(), { kind: 'cream', w: 340 }));
    c.add(addButton(this, 200, y, t('retry'), () => this.scene.restart({ stage: this.stage }), { kind: 'green', w: 340 }));
  }

  private leave() {
    this.scene.start('Farm');
  }

  // ── Обучение ──────────────────────────────────────────────────────────────────────────────────────────────────

  private teach() {
    if (!coachOn() || tutDone('market')) return;
    const y = this.y;
    const best = () => this.G.lanes.findIndex((l) => l[0] && l[0].c === this.G.data.supply[0]);
    const lane = () => this.lanes[Math.max(0, best())]?.list.find((o) => o.name.startsWith('lane')) as Truck | undefined;
    this.coach = new Coach(
      this,
      'market',
      [
        { id: 'belt', text: t('coach_market_belt'), when: () => true, hole: () => box(W / 2, y.belt, W - 40, 220), tap: true },
        { id: 'send', text: t('coach_market_send'), when: () => !this.sent, hole: () => around(lane()) },
        { id: 'full', text: t('coach_market_full'), when: () => this.sent > 0, hole: () => box(W / 2, y.dock, W - 40, 350), tap: true },
      ],
      () => !!this.coach?.did('full'),
    );
  }
}
