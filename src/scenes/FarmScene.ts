// Ферма — главный экран (план: тропы уровней нет). Этап 1Б.3: экран по ключевым кадрам docs/art-ref/key_farm.png и
// key_farm_edit.png. Сверху — урожай, монеты и уют на деревянных плашках; по бокам — круглые кнопки значками
// (магазин, гараж, задания, стройка, настройки с аккаунтом); в центре — усадьба на открытых участках, вокруг лес
// закрытых участков; внизу — пёс-помощник и большая зелёная кнопка уровня.
// Режим стройки (молоток): пёс прячется, на открытой земле проступает сетка клеток, тап по постройке выделяет её
// клетки, внизу — «повернуть / на склад / отменить / готово». Перестановка, магазин, гараж и задания — этап 5;
// пока их кнопки показывают «Скоро появится». Ферма пока стартовая (src/data/farmStart.ts) — сохранение построек — 5.1.

import Phaser from 'phaser';
import { popBack, pushBack } from '../backNav';
import { Account } from '../cloud/account';
import { cozyOf, MAP_COLS, MAP_ROWS, openCenter, openPlots, plotOf, PLOT_CELLS, PLOT_COLS, PLOT_ROWS, START_FARM, type Placed } from '../data/farmStart';
import { t } from '../i18n';
import { SaveService } from '../state/save';
import { ART, artKey, hasArt, type IconName } from '../ui/art';
import { openAuthDialog } from '../ui/AuthDialog';
import { addDog, drawAppleTree, drawBarn, drawFlowerbed, drawForestTree, drawHouse, drawPath, drawSign, houseChimney } from '../ui/farmArt';
import { addButton, addCounter, addRoundButton, addToast, drawFlower, drawTuft, rng, type RoundButton } from '../ui/kit';
import { OUTLINE } from '../ui/icons';
import { C, FONT, W } from '../ui/theme';
import { TYPE } from '../ui/typo';
import { currentView, edgeRows, stretchLayout, type ViewRect } from '../ui/viewport';
import { versionLabel } from '../version';

/** Клетка карты — 44 pt узкого экрана (план, шаг 5.1). */
export const CELL = 132;

/** Пары цветов крон леса: светлая шапка и тёмная тень. */
const FOREST = [
  [0x5aac45, 0x347a32],
  [0x6cbd4e, 0x408d38],
  [0x4f9c40, 0x2c6a2e],
  [0x7cc756, 0x4a9a3e],
] as const;

const BUILDING_ART: Record<Placed['type'], Parameters<typeof ART.building>[0]> = { house: 'house_1', barn: 'barn_1', tree: 'tree_apple', flowers: 'flowerbed' };

type Faded = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.AlphaSingle;

/** Слой интерфейса: мир фермы сортируется по высоте на экране (глубина = y), интерфейс всегда над ним. */
const HUD = 10000;

export class FarmScene extends Phaser.Scene {
  private ox = 0;
  private oy = 0;
  private plots: boolean[] = [];
  private items: Placed[] = [];
  private sprites = new Map<Placed, Phaser.GameObjects.Image | Phaser.GameObjects.Graphics>();
  private mode: 'play' | 'build' = 'play';
  private grid!: Phaser.GameObjects.Graphics;
  private selection!: Phaser.GameObjects.Graphics;
  private frame!: Phaser.GameObjects.Graphics;
  private selected: Placed | null = null;
  private playUi: Faded[] = [];
  private playBtn!: Phaser.GameObjects.Container;
  private buildUi!: Phaser.GameObjects.Container;
  private tools: RoundButton[] = [];
  private buildBtn!: RoundButton;
  private dog!: ReturnType<typeof addDog>;
  private dogY = 0;
  private offBack: (() => void) | null = null;
  private toastY = 0;

  constructor() {
    super('Farm');
  }

  create() {
    this.mode = 'play';
    this.selected = null;
    this.sprites.clear();
    const bounds = stretchLayout(this);
    const { topY, rowY } = edgeRows(bounds);
    const view = currentView(this);
    const save = SaveService.load();
    this.plots = openPlots(save.plots);
    this.items = START_FARM.map((b) => ({ ...b }));
    this.toastY = rowY - 220;

    // Открытая земля — посередине между шапкой с кнопками и нижним рядом.
    const center = openCenter(this.plots);
    this.ox = W / 2 - center.x * CELL;
    this.oy = (topY + 50 + rowY - 120) / 2 - center.y * CELL;
    this.drawWorld(view);

    // Шапка: урожай, монеты, уют.
    const cw = (W - 80 - 2 * 20) / 3;
    const harvest = addCounter(this, 40, topY, 'harvest', save.harvest, cw);
    const coins = addCounter(this, 40 + cw + 20, topY, 'coin', save.coins, cw);
    const cozy = addCounter(this, 40 + 2 * (cw + 20), topY, 'heart', cozyOf(this.items), cw);
    for (const o of [harvest, coins, cozy]) o.setDepth(HUD);

    // Боковые кнопки значками.
    const soon = () => addToast(this, W / 2, this.toastY, t('soon'));
    const side = (x: number, row: number, icon: IconName, onClick: () => void) => addRoundButton(this, x, topY + 175 + row * 160, icon, onClick, 68).setDepth(HUD) as RoundButton;
    side(40 + 68, 0, 'shop', soon);
    side(40 + 68, 1, 'garage', soon);
    side(W - 40 - 68, 0, 'quests', soon);
    this.buildBtn = side(W - 40 - 68, 1, 'build', () => (this.mode === 'build' ? this.exitBuild() : this.enterBuild()));
    side(W - 40 - 68, 2, 'gear', () => openAuthDialog(Account.user ? 'account' : 'login'));

    // Низ: пёс машет, большая зелёная кнопка уровня, версия.
    this.dogY = rowY + 110;
    this.dog = this.addHelper(180, this.dogY, 330);
    const level = (n: number) => t('level_title', { n });
    const play = addButton(this, 660, rowY - 30, level(save.level), () => this.startLevel(), { kind: 'green', w: 600, h: 170, size: TYPE.title + 8 }).setDepth(HUD);
    const version = this.add.text(660, rowY + 95, versionLabel(), { fontFamily: FONT, fontSize: `${TYPE.caption}px`, color: C.text }).setOrigin(0.5).setAlpha(0.75).setDepth(HUD);
    this.playBtn = play;
    this.playUi = [play, version];

    // Инструменты стройки (скрыты): повернуть, на склад, отменить, готово.
    this.buildUi = this.add.container(0, 0).setAlpha(0).setVisible(false).setDepth(HUD);
    const tool = (x: number, icon: IconName) => {
      const b = addRoundButton(this, x, rowY - 20, icon, soon, 78);
      b.setEnabled(false);
      this.buildUi.add(b);
      return b;
    };
    this.tools = [tool(W / 2 - 330, 'turn'), tool(W / 2 - 140, 'store'), tool(W / 2 + 50, 'undo')];
    this.buildUi.add(addRoundButton(this, W / 2 + 270, rowY - 20, 'check', () => this.exitBuild(), 96, 'green'));

    this.input.keyboard?.on('keydown-ENTER', () => this.mode === 'play' && this.startLevel());
    this.input.keyboard?.on('keydown-ESC', () => this.mode === 'build' && popBack());

    // Сохранение поменялось снаружи (слияние с облаком после входа) — обновить числа.
    const offSave = SaveService.subscribe((d) => {
      coins.setValue(d.coins);
      harvest.setValue(d.harvest);
      play.setLabel(level(d.level));
    });
    this.events.once('shutdown', () => {
      offSave();
      this.offBack?.();
      this.offBack = null;
    });
  }

  private startLevel() {
    this.scene.start('Level', { level: SaveService.load().level });
  }

  // ── Мир фермы ─────────────────────────────────────────────────────────────────────────────────────────────

  private isOpen(x: number, y: number) {
    return x >= 0 && y >= 0 && x < MAP_COLS && y < MAP_ROWS && this.plots[plotOf(x, y)];
  }

  /** Экранная точка клетки. */
  private at(x: number, y: number) {
    return { x: this.ox + x * CELL, y: this.oy + y * CELL };
  }

  private drawWorld(view: ViewRect) {
    // Земля: лесная подстилка везде, светлая трава на открытых участках.
    const ground = this.add.graphics().setDepth(-10);
    ground.fillStyle(0x2f6a2c, 1).fillRect(view.x, view.y, view.w, view.h);
    for (let y = 0; y < MAP_ROWS; y++) {
      for (let x = 0; x < MAP_COLS; x++) {
        if (!this.isOpen(x, y)) continue;
        const p = this.at(x, y);
        ground.fillStyle(C.grass, 1).fillRect(p.x - 1, p.y - 1, CELL + 2, CELL + 2);
      }
    }
    const rand = rng(21);
    for (let i = 0; i < 260; i++) {
      const cx = rand() * MAP_COLS;
      const cy = rand() * MAP_ROWS;
      if (!this.isOpen(Math.floor(cx), Math.floor(cy))) continue;
      const p = this.at(cx, cy);
      const k = rand();
      if (k < 0.25) ground.fillStyle(C.grassLight, 0.5).fillEllipse(p.x, p.y, 90 + rand() * 120, 40 + rand() * 50);
      else if (k < 0.8) drawTuft(ground, p.x, p.y, 16 + rand() * 10, rand() < 0.5 ? C.grassDark : C.grassLine);
      else drawFlower(ground, p.x, p.y, 10 + rand() * 5, [0xffffff, 0xffffff, 0xff8fb1, 0xffd23f][Math.floor(rand() * 4)]);
    }

    // Дорожка от крыльца вниз, в лес.
    const path = this.add.graphics().setDepth(-8);
    const P = (x: number, y: number) => {
      const p = this.at(x, y);
      return new Phaser.Math.Vector2(p.x, p.y);
    };
    drawPath(path, [P(3, 5.95), P(3.35, 6.9), P(2.7, 7.9), P(3.3, 9.4)], CELL * 0.38);

    // Сетка стройки (видна только в режиме стройки) и выделение постройки.
    this.grid = this.add.graphics().setDepth(-6).setAlpha(0);
    this.drawGrid(this.grid);
    this.selection = this.add.graphics().setDepth(-5);
    this.frame = this.add.graphics().setDepth(HUD - 1);

    this.drawForest(view);
    for (const b of this.items) this.drawItem(b);
    const sp = this.at(5.55, 8.9);
    drawSign(this.add.graphics().setDepth(sp.y), sp.x, sp.y, CELL * 0.8);

    // Тап по карте: в стройке — выбрать постройку, иначе — постройка подпрыгивает.
    const zone = this.add.zone(view.x, view.y, view.w, view.h).setOrigin(0).setDepth(-20).setInteractive();
    zone.on('pointerup', (p: Phaser.Input.Pointer) => this.tapMap(p.worldX, p.worldY));
  }

  /** Деревья на всех закрытых клетках в пределах экрана (и за краем карты) — по рядам, чтобы нижние перекрывали верхние. */
  private drawForest(view: ViewRect) {
    const x0 = Math.floor((view.x - this.ox) / CELL) - 1;
    const x1 = Math.ceil((view.x + view.w - this.ox) / CELL) + 1;
    const y0 = Math.floor((view.y - this.oy) / CELL) - 1;
    const y1 = Math.ceil((view.y + view.h - this.oy) / CELL) + 2;
    for (let y = y0; y <= y1; y++) {
      const row = this.add.graphics().setDepth(this.oy + (y + 1) * CELL);
      for (let x = x0; x <= x1; x++) {
        if (this.isOpen(x, y)) continue;
        const rand = rng((x + 50) * 977 + (y + 50) * 131);
        for (let k = 0; k < 2; k++) {
          const p = this.at(x + 0.2 + rand() * 0.6, y + 0.55 + k * 0.4 + rand() * 0.1);
          const [light, dark] = FOREST[Math.floor(rand() * FOREST.length)];
          drawForestTree(row, p.x, p.y, CELL * (0.4 + rand() * 0.12), light, dark);
        }
      }
    }
  }

  /** Постройка: картинка листа farm_start или рисунок кодом; стоит на нижнем краю своих клеток. */
  private drawItem(b: Placed) {
    const s = b.size * CELL;
    const p = this.at(b.x + b.size / 2, b.y + b.size);
    const name = ART.building(BUILDING_ART[b.type]);
    let obj: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
    if (hasArt(this, name)) {
      const img = this.add.image(p.x, p.y, artKey(name)).setOrigin(0.5, 0.95);
      obj = img.setScale((s * 1.02) / img.width);
    } else {
      const g = this.add.graphics({ x: p.x, y: p.y });
      const draw = { house: drawHouse, barn: drawBarn, tree: drawAppleTree, flowers: drawFlowerbed }[b.type];
      draw(g, -s / 2, -s, s);
      obj = g;
      if (b.type === 'house') this.smoke(houseChimney(p.x - s / 2, p.y - s, s));
    }
    obj.setDepth(p.y);
    this.sprites.set(b, obj);
  }

  /** Дымок из трубы: облачка поднимаются и тают. */
  private smoke(from: { x: number; y: number }) {
    this.time.addEvent({
      delay: 650,
      loop: true,
      callback: () => {
        const puff = this.add.circle(from.x, from.y, 16, 0xffffff, 0.75).setDepth(from.y + 1);
        this.tweens.add({ targets: puff, x: from.x + 20 + Math.random() * 20, y: from.y - 140, scale: 2.2, alpha: 0, duration: 2400, ease: 'Sine.Out', onComplete: () => puff.destroy() });
      },
    });
  }

  /** Сетка стройки: клетки открытой земли, границы участков — толще. Заметнее, чем на кадре, чтобы клетки читались. */
  private drawGrid(g: Phaser.GameObjects.Graphics) {
    g.lineStyle(4, 0xffffff, 0.55);
    for (let y = 0; y < MAP_ROWS; y++) {
      for (let x = 0; x < MAP_COLS; x++) {
        if (!this.isOpen(x, y)) continue;
        const p = this.at(x, y);
        g.strokeRect(p.x + 2, p.y + 2, CELL - 4, CELL - 4);
      }
    }
    g.lineStyle(7, 0xffffff, 0.8);
    for (let p = 0; p < PLOT_COLS * PLOT_ROWS; p++) {
      if (!this.plots[p]) continue;
      const a = this.at((p % PLOT_COLS) * PLOT_CELLS, Math.floor(p / PLOT_COLS) * PLOT_CELLS);
      g.strokeRoundedRect(a.x + 3, a.y + 3, PLOT_CELLS * CELL - 6, PLOT_CELLS * CELL - 6, 12);
    }
  }

  /** Постройка под точкой: её клетки и крыша над ними (до половины высоты сверху). */
  private itemAt(wx: number, wy: number): Placed | null {
    const cx = (wx - this.ox) / CELL;
    const cy = (wy - this.oy) / CELL;
    const hits = this.items.filter((b) => cx >= b.x && cx < b.x + b.size && cy >= b.y - b.size * 0.5 && cy < b.y + b.size);
    return hits.sort((a, b) => b.y + b.size - (a.y + a.size))[0] ?? null;
  }

  private tapMap(wx: number, wy: number) {
    const b = this.itemAt(wx, wy);
    if (this.mode === 'build') return this.select(b);
    if (b) this.bounce(b);
  }

  private bounce(b: Placed) {
    const o = this.sprites.get(b);
    if (!o || this.tweens.isTweening(o)) return;
    this.tweens.add({ targets: o, scaleY: o.scaleY * 0.9, scaleX: o.scaleX * 1.05, duration: 90, yoyo: true, ease: 'Sine.Out' });
  }

  // ── Режим стройки ─────────────────────────────────────────────────────────────────────────────────────────

  private enterBuild() {
    if (this.mode === 'build') return;
    this.mode = 'build';
    this.buildBtn.setScale(1.12);
    this.tweens.add({ targets: this.grid, alpha: 1, duration: 220 });
    this.tweens.add({ targets: this.dog, y: this.dogY + 420, alpha: 0, duration: 260, ease: 'Back.In', onComplete: () => this.dog.setVisible(false) });
    for (const o of this.playUi) this.tweens.add({ targets: o, alpha: 0, duration: 160 });
    this.playBtn.disableInteractive();
    this.buildUi.setVisible(true);
    this.tweens.add({ targets: this.buildUi, alpha: 1, duration: 200, delay: 120 });
    this.offBack = pushBack(() => this.exitBuild());
  }

  private exitBuild() {
    if (this.mode !== 'build') return;
    this.mode = 'play';
    this.select(null);
    this.offBack?.();
    this.offBack = null;
    this.buildBtn.setScale(1);
    this.tweens.add({ targets: this.grid, alpha: 0, duration: 200 });
    this.tweens.add({ targets: this.buildUi, alpha: 0, duration: 140, onComplete: () => this.buildUi.setVisible(false) });
    this.dog.setVisible(true);
    this.tweens.add({ targets: this.dog, y: this.dogY, alpha: 1, duration: 320, ease: 'Back.Out' });
    this.playUi.forEach((o, i) => this.tweens.add({ targets: o, alpha: i === 0 ? 1 : 0.75, duration: 200 }));
    this.playBtn.setInteractive({ useHandCursor: true });
  }

  /**
   * Выделить постройку: зелёные клетки под ней, белая рамка поверх, сама постройка приподнята, как взятая в руку.
   * Инструменты активны, пока есть выделение.
   */
  private select(b: Placed | null) {
    const lift = 16;
    const prev = this.selected ? this.sprites.get(this.selected) : null;
    if (prev) {
      this.tweens.killTweensOf(prev);
      prev.setY(this.at(0, this.selected!.y + this.selected!.size).y).setScale(prev.getData('scale') ?? prev.scale);
    }
    this.selected = b;
    const g = this.selection.clear();
    const f = this.frame.clear();
    for (const tool of this.tools) tool.setEnabled(!!b);
    if (!b) return;
    const p = this.at(b.x, b.y);
    const s = b.size * CELL;
    g.fillStyle(0x6fe05a, 0.55).fillRect(p.x, p.y, s, s);
    f.lineStyle(8, OUTLINE, 0.5).strokeRoundedRect(p.x + 2, p.y + 6, s - 4, s - 4, 14);
    f.lineStyle(7, 0xffffff, 1).strokeRoundedRect(p.x + 2, p.y + 2, s - 4, s - 4, 14);
    const o = this.sprites.get(b);
    if (o) {
      o.setData('scale', o.getData('scale') ?? o.scale);
      this.tweens.add({ targets: o, y: o.y - lift, duration: 140, ease: 'Back.Out' });
    }
  }

  /** Пёс: картинка dog/wave или рисунок кодом; машет лапой. */
  private addHelper(x: number, y: number, h: number) {
    const dog = addDog(this, x, y, h).setDepth(HUD);
    if (hasArt(this, ART.dog('wave'))) {
      dog.removeAll(true);
      const img = this.add.image(0, 0, artKey(ART.dog('wave'))).setOrigin(0.5, 1);
      dog.add(img.setScale(h / img.height));
      return dog;
    }
    this.tweens.add({ targets: dog.paw, rotation: -0.25, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    return dog;
  }
}
