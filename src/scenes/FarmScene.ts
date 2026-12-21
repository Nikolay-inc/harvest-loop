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
import { cozyOf, MAP_COLS, MAP_ROWS, openCenter, openPlots, plotOf, START_FARM, type Placed } from '../data/farmStart';
import { t } from '../i18n';
import { SaveService } from '../state/save';
import { ART, artKey, hasArt, type IconName } from '../ui/art';
import { openAuthDialog } from '../ui/AuthDialog';
import { addDog, drawAppleTree, drawBarn, drawFlowerbed, drawForestTree, drawHouse, drawPath, drawSign, houseChimney } from '../ui/farmArt';
import { bounce as jump } from '../ui/juice';
import { drawBed, drawCrop } from '../ui/levelArt';
import { motionOn } from '../ui/motion';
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

/** Картинки предметов фермы: постройки — лист farm_start, декор — farm_land, грядки — beds + crops. */
const ITEM_ART: Record<Exclude<Placed['type'], 'bed'>, string> = {
  house: ART.building('house_1'),
  barn: ART.building('barn_1'),
  tree: ART.building('tree_apple'),
  flowers: ART.building('flowerbed'),
  bush: ART.map('bush'),
  rock: ART.map('rock'),
  sign: ART.map('sign_wood'),
};

/** Ширина картинки предмета в клетках его стороны (на сколько шире клеток он нарисован) и точка опоры снизу. */
const ITEM_FIT: Record<Exclude<Placed['type'], 'bed'>, { w: number; base: number }> = {
  house: { w: 1.02, base: 0.95 },
  barn: { w: 1.02, base: 0.95 },
  tree: { w: 1.1, base: 0.95 },
  flowers: { w: 1.0, base: 0.9 },
  bush: { w: 0.95, base: 0.92 },
  rock: { w: 0.7, base: 0.85 },
  sign: { w: 0.55, base: 0.95 },
};

type ItemSprite = Phaser.GameObjects.Image | Phaser.GameObjects.Graphics | Phaser.GameObjects.Container;

type Faded = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.AlphaSingle;

/** Слой интерфейса: мир фермы сортируется по высоте на экране (глубина = y), интерфейс всегда над ним. */
const HUD = 10000;

export class FarmScene extends Phaser.Scene {
  private ox = 0;
  private oy = 0;
  private plots: boolean[] = [];
  private items: Placed[] = [];
  private sprites = new Map<Placed, ItemSprite>();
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
  private dog!: Phaser.GameObjects.Container;
  private dogPose: Phaser.GameObjects.Image | null = null;
  private idle: Phaser.Time.TimerEvent | null = null;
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
    // Земля: одна сплошная поляна (tiles/tex_grass) без рамок участков; лес закрытых участков стоит поверх неё.
    const art = hasArt(this, ART.tex('grass'));
    const ground = this.add.graphics().setDepth(-9);
    if (art) {
      this.add.tileSprite(view.x + view.w / 2, view.y + view.h / 2, view.w, view.h, artKey(ART.tex('grass'))).setDepth(-10);
    } else {
      ground.fillStyle(0x2f6a2c, 1).fillRect(view.x, view.y, view.w, view.h);
      for (let y = 0; y < MAP_ROWS; y++) {
        for (let x = 0; x < MAP_COLS; x++) {
          if (!this.isOpen(x, y)) continue;
          const p = this.at(x, y);
          ground.fillStyle(C.grass, 1).fillRect(p.x - 1, p.y - 1, CELL + 2, CELL + 2);
        }
      }
    }
    // Живая трава: мягкие пятна света и тени, пучки и цветы на открытой земле.
    const rand = rng(21);
    for (let i = 0; i < 260; i++) {
      const cx = rand() * MAP_COLS;
      const cy = rand() * MAP_ROWS;
      if (!this.isOpen(Math.floor(cx), Math.floor(cy))) continue;
      const p = this.at(cx, cy);
      const k = rand();
      if (k < 0.25) ground.fillStyle(C.grassLight, art ? 0.22 : 0.5).fillEllipse(p.x, p.y, 90 + rand() * 120, 40 + rand() * 50);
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
    this.clouds(view);

    // Тап по карте: в стройке — выбрать постройку, иначе — постройка подпрыгивает.
    const zone = this.add.zone(view.x, view.y, view.w, view.h).setOrigin(0).setDepth(-20).setInteractive();
    zone.on('pointerup', (p: Phaser.Input.Pointer) => this.tapMap(p.worldX, p.worldY));
  }

  /** Лес на закрытых клетках в пределах экрана (и за краем карты): картинки map/forest_plot, иначе деревья кодом. */
  private drawForest(view: ViewRect) {
    if (hasArt(this, ART.map('forest_plot'))) return this.drawForestArt(view);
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

  /**
   * Лес картинками: купы map/forest_plot на сетке со сдвигом через ряд и случайным смещением, внахлёст. Центр купы —
   * только на закрытой земле и не ближе клетки к открытой, чтобы край леса лишь чуть заходил на поляну.
   */
  private drawForestArt(view: ViewRect) {
    const key = artKey(ART.map('forest_plot'));
    const step = 1.5;
    const size = 2.4 * CELL;
    const cx0 = (view.x - this.ox) / CELL - 2;
    const cx1 = (view.x + view.w - this.ox) / CELL + 2;
    const cy0 = (view.y - this.oy) / CELL - 2;
    const cy1 = (view.y + view.h - this.oy) / CELL + 3;
    const nearOpen = (x: number, y: number) => {
      for (let yy = Math.floor(y - 1); yy <= Math.floor(y + 1); yy++) {
        for (let xx = Math.floor(x - 1); xx <= Math.floor(x + 1); xx++) {
          if (!this.isOpen(xx, yy)) continue;
          const dx = Math.max(xx - x, 0, x - (xx + 1));
          const dy = Math.max(yy - y, 0, y - (yy + 1));
          if (Math.max(dx, dy) < 1) return true;
        }
      }
      return false;
    };
    let row = 0;
    for (let y = cy0; y <= cy1; y += step * 0.8, row++) {
      for (let x = cx0 + (row % 2) * step * 0.5; x <= cx1; x += step) {
        const rand = rng(Math.round((x + 40) * 97 + (y + 40) * 7919));
        const px = x + (rand() - 0.5) * 0.5;
        const py = y + (rand() - 0.5) * 0.4;
        if (this.isOpen(Math.floor(px), Math.floor(py)) || nearOpen(px, py)) continue;
        const p = this.at(px, py);
        const img = this.add.image(p.x, p.y, key);
        img.setScale((size * (0.9 + rand() * 0.2)) / img.width).setFlipX(rand() < 0.5);
        img.setDepth(p.y + img.displayHeight * 0.4);
      }
    }
  }

  /** Предмет фермы: картинка с листа или рисунок кодом; стоит на нижнем краю своих клеток, глубина — по низу. */
  private drawItem(b: Placed) {
    const s = b.size * CELL;
    const p = this.at(b.x + b.size / 2, b.y + b.size);
    let obj: ItemSprite;
    if (b.type === 'bed') obj = this.drawBedItem(b, p.x, p.y - s / 2);
    else if (hasArt(this, ITEM_ART[b.type])) {
      const fit = ITEM_FIT[b.type];
      const img = this.add.image(p.x, p.y, artKey(ITEM_ART[b.type])).setOrigin(0.5, fit.base);
      obj = img.setScale((s * fit.w) / img.width);
      if (b.type === 'house') this.smoke({ x: p.x - img.displayWidth * 0.22, y: p.y - img.displayHeight * 0.82 });
      if (b.type === 'tree') this.sway(img);
    } else {
      const g = this.add.graphics({ x: p.x, y: p.y });
      if (b.type === 'bush') drawForestTree(g, 0, 0, CELL * 0.36, FOREST[1][0], FOREST[1][1]);
      else if (b.type === 'rock') {
        g.fillStyle(0x000000, 0.18).fillEllipse(0, -6, CELL * 0.6, CELL * 0.22);
        g.fillStyle(OUTLINE, 1).fillEllipse(0, -CELL * 0.16, CELL * 0.56, CELL * 0.36);
        g.fillStyle(0xa7a39b, 1).fillEllipse(0, -CELL * 0.17, CELL * 0.5, CELL * 0.3);
        g.fillStyle(0xd3cfc6, 1).fillEllipse(-CELL * 0.06, -CELL * 0.22, CELL * 0.26, CELL * 0.12);
      } else if (b.type === 'sign') drawSign(g, 0, 0, CELL * 0.8);
      else {
        const draw = { house: drawHouse, barn: drawBarn, tree: drawAppleTree, flowers: drawFlowerbed }[b.type];
        draw(g, -s / 2, -s, s);
        if (b.type === 'house') this.smoke(houseChimney(p.x - s / 2, p.y - s, s));
      }
      obj = g;
    }
    obj.setDepth(p.y);
    this.sprites.set(b, obj);
  }

  /** Грядка фермы: земля tiles/bed_* и культура поверх (или кодом). x, y — центр клетки. */
  private drawBedItem(b: Placed, x: number, y: number): Phaser.GameObjects.Container {
    const c = this.add.container(x, y);
    const alt = (b.x + b.y) % 2 === 1;
    if (hasArt(this, ART.bed(false, alt))) c.add(this.add.image(0, 0, artKey(ART.bed(false, alt))).setDisplaySize(CELL * 0.94, CELL * 0.94));
    else {
      const g = this.add.graphics();
      drawBed(g, -CELL * 0.47, -CELL * 0.47, CELL * 0.94, alt, b.x * 31 + b.y * 7 + 1);
      c.add(g);
    }
    if (b.crop) {
      if (hasArt(this, ART.crop(b.crop))) {
        const img = this.add.image(0, -CELL * 0.06, artKey(ART.crop(b.crop)));
        c.add(img.setScale((CELL * 0.74) / Math.max(img.width, img.height)));
      } else {
        const g = this.add.graphics();
        drawCrop(g, b.crop, 0, -CELL * 0.04, CELL * 0.74);
        c.add(g);
      }
    }
    return c;
  }

  /** Крона чуть качается на ветру (опора — низ ствола). */
  private sway(img: Phaser.GameObjects.Image) {
    if (!motionOn()) return;
    this.tweens.add({ targets: img, angle: { from: -1.4, to: 1.4 }, duration: 1800 + Math.random() * 900, yoyo: true, repeat: -1, ease: 'Sine.InOut', delay: Math.random() * 800 });
  }

  /** Тени облаков: большие мягкие пятна медленно плывут над фермой (под интерфейсом). */
  private clouds(view: ViewRect) {
    if (!motionOn()) return;
    if (!this.textures.exists('fx:cloud')) {
      const t = this.textures.createCanvas('fx:cloud', 256, 256)!;
      const ctx = t.getContext();
      const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 128);
      grad.addColorStop(0, 'rgba(20,40,10,1)');
      grad.addColorStop(1, 'rgba(20,40,10,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 256, 256);
      t.refresh();
    }
    const rand = rng(5);
    for (let i = 0; i < 3; i++) {
      const y = view.y + view.h * (0.2 + i * 0.3) + rand() * 120;
      const cloud = this.add.container(view.x - 600 + rand() * (view.w + 600), y).setDepth(HUD - 2).setAlpha(0.13);
      for (let k = 0; k < 3; k++) cloud.add(this.add.image((k - 1) * 170, (rand() - 0.5) * 80, 'fx:cloud').setScale(2.2 + rand(), 1.3 + rand() * 0.5));
      const fly = () => {
        const left = view.x - 700;
        const dur = ((view.x + view.w + 700 - cloud.x) / (view.w + 1400)) * 70000;
        this.tweens.add({ targets: cloud, x: view.x + view.w + 700, duration: dur, onComplete: () => {
          cloud.x = left;
          fly();
        } });
      };
      fly();
    }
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

  /**
   * Сетка стройки на всей открытой земле: светлые линии клеток с тёмной тенью — чуть контрастнее, чем на кадре
   * key_farm_edit, чтобы клетки читались на солнечной траве. Границ участков нет (план: «Два режима фермы»).
   */
  private drawGrid(g: Phaser.GameObjects.Graphics) {
    g.fillStyle(0xffffff, 0.08);
    for (let y = 0; y < MAP_ROWS; y++) {
      for (let x = 0; x < MAP_COLS; x++) {
        if (!this.isOpen(x, y)) continue;
        const p = this.at(x, y);
        if ((x + y) % 2 === 0) g.fillRect(p.x, p.y, CELL, CELL);
        g.lineStyle(6, 0x1e3a12, 0.16).strokeRect(p.x + 3, p.y + 5, CELL - 6, CELL - 6);
        g.lineStyle(4, 0xffffff, 0.6).strokeRect(p.x + 3, p.y + 3, CELL - 6, CELL - 6);
      }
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
      prev.setY(prev.getData('y0') ?? prev.y).setScale(prev.getData('scale') ?? prev.scale);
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
      o.setData('scale', o.getData('scale') ?? o.scale).setData('y0', o.getData('y0') ?? o.y);
      this.tweens.add({ targets: o, y: o.y - lift, duration: 140, ease: 'Back.Out' });
    }
  }

  /**
   * Пёс: картинки dog/<эмоция> (машет, радуется, спит…) или рисунок кодом с машущей лапой. Тап — радуется и
   * подпрыгивает; долго ничего не происходит — засыпает; любое касание будит.
   */
  private addHelper(x: number, y: number, h: number) {
    const dog = addDog(this, x, y, h).setDepth(HUD);
    if (!hasArt(this, ART.dog('wave'))) {
      if (motionOn()) this.tweens.add({ targets: dog.paw, rotation: -0.25, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      return dog;
    }
    dog.removeAll(true);
    const img = this.add.image(0, 0, artKey(ART.dog('wave'))).setOrigin(0.5, 1);
    dog.add(img.setScale(h / img.height));
    this.dogPose = img;
    img.setInteractive({ useHandCursor: true }).on('pointerup', () => {
      this.pose('happy');
      jump(this, img, 0.12);
      this.time.delayedCall(1400, () => this.pose('wave'));
    });
    this.input.on('pointerdown', () => this.wake());
    this.wake();
    return dog;
  }

  private pose(p: 'wave' | 'point' | 'happy' | 'sad' | 'think' | 'sleep') {
    const img = this.dogPose;
    if (!img || !hasArt(this, ART.dog(p))) return;
    const h = img.displayHeight;
    img.setTexture(artKey(ART.dog(p)));
    img.setScale(h / img.height);
  }

  /** Касание — пёс просыпается; через 30 с без касаний — засыпает. */
  private wake() {
    if (this.dogPose?.texture.key === artKey(ART.dog('sleep'))) this.pose('wave');
    this.idle?.remove();
    this.idle = this.time.delayedCall(30000, () => this.pose('sleep'));
  }
}
