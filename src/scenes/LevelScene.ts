// Уровень (этап 2.2): экран по ключевому кадру docs/art-ref/key_level.png на настоящей механике src/core/level.ts.
// Шапка (круглая «назад», плашка с номером, собранный урожай), строка «ходы · навес n/SL · дорога n/RC», поле в рамке,
// кольцевая дорога, навес, двор с поездами, бустеры внизу. Логика считает в единицах прототипа, экран переводит их
// через src/ui/levelTrack.ts; сцена только слушает события логики и двигает картинки.
// Уровни — готовые JSON (src/data/levels.ts). Механики этапов (сорняки, брезент, тыквы, шлагбаум…) — этап 4.
// В разработке (npm run dev) внизу справа кнопка «DEV: win» — сразу победа; в сборку она не попадает.

import Phaser from 'phaser';
import { track } from '../analytics';
import { COMBINE_PITCH, setMusic, sfx } from '../audio/sfx';
import { DAILY_HARVEST, dailyIndex, winDaily } from '../data/daily';
import { DAILY, fromJson, levelData, levelReady, loadLevels } from '../data/levels';
import { BOOSTER_ICON, BOOSTER_PRICE, boostersFor, buyBooster, buyBoosterGems, continueMoves, continuePrice, payContinue, useBooster, type BoosterKind } from '../data/boosters';
import { Ads } from '../monetization/ads';
import { Moment } from '../monetization/offers';
import { GEO, LevelGame, mechanicsOf, PUMPKIN, PUMPKIN_PARTS, starSteps, TR, WEED, type LevelData, type LevelEvent, type Mechanic, type Train, type Why } from '../core/level';
import type { Load } from '../level/trains';
import { GEM, GEMS } from '../data/gems';
import { addPoints, PASS } from '../data/pass';
import { fmt, t } from '../i18n';
import { popBack } from '../backNav';
import { APP_BACK } from '../lifecycle';
import { questEvent } from '../data/quests';
import { levelReward } from '../data/rewards';
import { isCrop, type Good } from '../data/goods';
import { barnRoom, levelGoods, type Bag } from '../farm/chain';
import { barnBonus } from '../farm/farm';
import { SaveService, type SaveData, type Stars } from '../state/save';
import { ART, artKey, CROPS, hasArt, type Crop, type IconName } from '../ui/art';
import { button, fitText, openWindow, pair } from '../ui/farmWindows';
import { waitIn } from '../ui/waitIn';
import { addRewardRow, gainsOfBag } from '../ui/rewardRow';
import { bounce, countTo, flyTo, pop, pulse, shake } from '../ui/juice';
import {
  addBadge,
  addButton,
  addCounter,
  addGrass,
  addIcon,
  addNote,
  addPlaque,
  addRoundButton,
  addStar,
  addToast,
  addWindow,
  labelStyle,
  type Counter,
  type RoundButton,
  setDot,
} from '../ui/kit';
import { farmCalls } from '../farm/alerts';
import { addCropIcon, addField, addGate, addRoad, addShed, addTrain, addTurnArrow, addUnit, addYard, CROP_COLOR, DIR_ROT, setTractorModel, type FieldItem, type FieldObject, type FieldView, type TrainUnit } from '../ui/levelArt';
import { levelLayout, type LevelLayout } from '../ui/levelLayout';
import { makeTrack, yardPoint, type Track } from '../ui/levelTrack';
import { around, box, Coach, coachOn, tutDone, type CoachStep, type Rect } from '../ui/coach';
import { motionOn } from '../ui/motion';
import { confetti, dust, splash, sparkles } from '../ui/particles';
import { H, W } from '../ui/theme';
import { TYPE } from '../ui/typo';
import { currentView, edgeRows, stretchLayout, type ViewRect } from '../ui/viewport';
import { afterWin } from '../farm/newbie';

const DIR_NAME = ['up', 'right', 'down', 'left'] as const;


/** Глубины слоёв. */
const Z = { road: 0, field: 1, shed: 2, yard: 3, parked: 4, moving: 6, flying: 8, hud: 10, hint: 15 } as const;

interface Moving {
  units: TrainUnit[];
  mode: 'yard' | 'ring';
}

/** Уехавший поезд: ещё полсекунды катится по дороге и тает. */
interface Ghost {
  id: number;
  units: TrainUnit[];
  s: number;
  t: number;
}

type Pos = { x: number; y: number };

type HintStep = '' | 'tow' | 'turn';

/** «Отменить ход» и «Начать заново» — со 2-го уровня: на первом игрок только учится выпускать поезда. */
const UNDO_FROM = 2;
/** Урок про них: на 2–4-м уровнях пёс рассказывает про навес, ходы, звёзды и буксир. */
const UNDO_LESSON = 5;

/** Событие игры «на уровне впервые встретилась механика» ({ mechanic, level }) — для обучения (этап 7). */
export const MECHANIC_INTRO = 'mechanicIntro';

export class LevelScene extends Phaser.Scene {
  private level = 1;
  /** День уровня дня; '' — обычный уровень. */
  private daily = '';
  private G!: LevelGame;
  private lv!: LevelData;
  private L!: LevelLayout;
  private track!: Track;
  private field!: FieldView;
  private yardViews = new Map<number, Phaser.GameObjects.Container>();
  private moving = new Map<number, Moving>();
  private ghosts: Ghost[] = [];
  /** Что уже долетело в прицепы поезда (груз рисуется по нему, а не по логике). */
  private shownFill = new Map<number, Load[]>();
  /** Сколько урожая (грядок) собрал поезд: сорняки не в счёт, тыква — 4. */
  private haul = new Map<number, Map<FieldItem, number>>();
  private gateArt: Phaser.GameObjects.Container | null = null;
  private shedArt: Phaser.GameObjects.GameObject | null = null;
  private shedLayer: Phaser.GameObjects.GameObject[] = [];
  private shedZones: Phaser.GameObjects.Zone[] = [];
  /** Звенья поездов под навесом (0 — трактор): сюда долетают грядки, если поезд встал под навес на лету. */
  private shedUnits = new Map<number, TrainUnit[]>();
  private shedDirty = true;
  private harvest!: Counter;
  private delivered = 0;
  /** Полных прицепов уехало по культурам — столько единиц ляжет в амбар. */
  private full: Bag = {};
  /** Урожай на счётчике перед последним выездом — «Отменить ход» возвращает и его (поле и поезда хранит сама логика). */
  private before: { haul: Map<number, Map<FieldItem, number>>; loads: Map<number, Load[]>; full: Bag; sent: number } | null = null;
  /** Что поезда собрали на самом деле (shownFill отстаёт на время полёта грядки) и сколько урожая уже увезли. */
  private loads = new Map<number, Load[]>();
  private sent = 0;
  /** Летящие грядки и урожай: при отмене хода они исчезают. */
  private flying = new Set<Phaser.GameObjects.GameObject>();
  private tools: { undo: RoundButton; restart: RoundButton } | null = null;
  /** Открыт вопрос «Начать заново?» — уровень стоит. */
  private asking = false;
  /** В этой попытке тратили бустер — «Заново» предупреждает, что он не вернётся. */
  private boosted = false;
  private hud!: { moves: Phaser.GameObjects.Text; shed: Phaser.GameObjects.Text; road: Phaser.GameObjects.Text; last: string };
  /** Звёзды под счётчиком ходов: сколько дадут, если больше ходов не тратить. Без лимита ходов их нет. */
  private starRow: Phaser.GameObjects.Container[] = [];
  private starsNow = 3;
  private over = false;
  private hint: Phaser.GameObjects.Container | null = null;
  /** Обучение этого уровня; пока шаг на экране — логика стоит. */
  private coach: Coach | null = null;
  /** Следующие уроки уровня по порядку. */
  private lessons: (() => Coach)[] = [];
  /** Первый вход: уровни идут подряд, без кнопок на ферму. */
  private newbie = false;
  /** Для обучения: тапы по закрытым поездам и вытащенные буксиром. */
  private blockedTaps = 0;
  private towed = 0;
  /** Продолжений за монеты и ролики в этой попытке: каждое следующее дороже. */
  private bought = 0;
  private shedSent = 0;
  private hintStep: HintStep = '';
  /** Бустер ждёт выбора поезда («Буксир», «Разворот»). */
  private picking: BoosterKind | null = null;
  private boosterUi = new Map<BoosterKind, { btn: RoundButton; badge: Phaser.GameObjects.Container | null; x: number; y: number; pulse: Phaser.Tweens.Tween | null }>();

  /** «Загрузка» — пока не пришла пачка уровней. */
  private waiting: Phaser.GameObjects.Text | null = null;

  constructor() {
    super('Level');
  }

  /** Данные для «Заново» и поворота экрана. */
  private again() {
    return this.daily ? { daily: this.daily } : { level: this.level };
  }

  init(data: { level?: number; daily?: string }) {
    this.daily = data.daily ?? '';
    this.level = Math.max(1, Math.floor(data.level ?? SaveService.load().level));
    this.yardViews = new Map();
    this.moving = new Map();
    this.ghosts = [];
    this.shownFill = new Map();
    this.haul = new Map();
    this.gateArt = null;
    this.shedArt = null;
    this.shedLayer = [];
    this.shedZones = [];
    this.shedUnits = new Map();
    this.shedDirty = true;
    this.delivered = 0;
    this.full = {};
    this.before = null;
    this.loads = new Map();
    this.sent = 0;
    this.flying = new Set();
    this.tools = null;
    this.asking = this.boosted = false;
    this.over = false;
    this.hint = null;
    this.coach = null;
    this.lessons = [];
    this.blockedTaps = this.towed = this.shedSent = this.bought = 0;
    this.hintStep = '';
    this.picking = null;
    this.boosterUi = new Map();
  }

  /** Уровень из пачки, которой ещё нет, ждём здесь; не дождались — его соберёт генератор. Следующая пачка грузится заранее. */
  preload() {
    this.waiting = null;
    if (this.daily) return;
    const pack = loadLevels(this.level);
    if (levelReady(this.level)) return void pack.catch(() => undefined);
    this.waiting = this.add.text(W / 2, H / 2, t('loading'), labelStyle(TYPE.title)).setOrigin(0.5);
    waitIn(this, pack);
  }

  create() {
    this.waiting?.destroy();
    this.lv = this.daily ? fromJson(DAILY[dailyIndex(this.daily)]) : levelData(this.level);
    this.G = new LevelGame(this.lv);
    this.G.undoable = true;
    setTractorModel(SaveService.load().tractorSkin);
    const bounds = stretchLayout(this, 320, { restartData: () => this.again() });
    const { topY, rowY } = edgeRows(bounds);
    this.background(currentView(this));

    // Шапка: «назад» значком, номер уровня на плашке, собранный урожай.
    // Новичку на первых уровнях уходить некуда: фермы он ещё не видел.
    this.newbie = coachOn() && !this.daily && afterWin(SaveService.load(), this.level) !== 'both';
    if (!this.newbie) addRoundButton(this, 40 + 62, topY, 'back', () => this.toFarm(), 62).setDepth(Z.hud);
    const title = this.add.text(W / 2, topY - 5, this.daily ? t('daily_title') : t('level_title', { n: this.level }), labelStyle(TYPE.title)).setOrigin(0.5).setDepth(Z.hud + 1);
    const room = W - 2 * 300;
    if (title.width > room - 60) title.setScale((room - 60) / title.width);
    addPlaque(this, W / 2, topY, Math.min(room, Math.max(400, title.displayWidth + 80)), 104).setDepth(Z.hud);
    this.harvest = addCounter(this, W - 40 - 250, topY, 'harvest', 0, 250, 96);
    this.harvest.setDepth(Z.hud);

    // Строка состояния: ходы, навес и дорога.
    const hudY = topY + 118;
    this.hud = {
      moves: this.pill(W / 2 - 330, hudY, 260, 'moves'),
      shed: this.pill(W / 2, hudY, 320, null),
      road: this.pill(W / 2 + 330, hudY, 260, null),
      last: '',
    };
    this.addStarRow(W / 2 - 330, hudY);

    // Поле, дорога, навес и двор — одним масштабом между строкой состояния и бустерами.
    const L = (this.L = levelLayout(hudY + 64, rowY - 100, this.lv.N, this.G.yc, this.lv.rows));
    this.track = makeTrack(L);
    setDepth(addRoad(this, L), Z.road);
    this.drawField();
    setDepth(addYard(this, L), Z.yard);
    for (const [x, y, d] of this.lv.turns ?? []) addTurnArrow(this, L, x, y, d).setDepth(Z.yard + 0.1);
    if (this.lv.gate) this.gateArt = addGate(this, L, this.lv.gate.cells).setDepth(Z.yard + 0.2);
    for (const tr of this.G.yard.values()) this.addYardTrain(tr);
    const yardZone = this.add.zone(L.yard.x, L.yard.y, L.yard.cols * L.yard.cell, L.yard.rows * L.yard.cell).setOrigin(0).setInteractive();
    yardZone.on('pointerup', (p: Phaser.Input.Pointer) => this.tapYard(p.worldX, p.worldY));

    // Бустеры: круглые деревянные кнопки с запасом на кружке («+» — купить за монеты).
    const kinds = boostersFor(this.level);
    kinds.forEach((k, i) => {
      const x = W / 2 + (i - (kinds.length - 1) / 2) * 220;
      const btn = addRoundButton(this, x, rowY + 5, BOOSTER_ICON[k], () => this.tapBooster(k), 74);
      btn.setDepth(Z.hud);
      this.boosterUi.set(k, { btn, badge: null, x, y: rowY + 5, pulse: null });
      this.syncBadge(k);
    });

    // По углам — отменить последний выезд и начать уровень заново.
    if (this.level >= UNDO_FROM || this.daily) {
      this.tools = {
        undo: addRoundButton(this, 40 + 62, rowY + 5, 'undo', () => this.undoMove(), 62).setDepth(Z.hud).setName('undo') as RoundButton,
        restart: addRoundButton(this, W - 40 - 62, rowY + 5, 'restart', () => this.askRestart(), 62).setDepth(Z.hud).setName('restart') as RoundButton,
      };
    }

    // Боту и снимкам (npm run e2e) кнопка не нужна.
    if (import.meta.env.DEV && !navigator.webdriver) addButton(this, W - 40 - 120, rowY - 120, 'DEV: win', () => this.showWin(), { kind: 'orange', w: 240, h: 96, size: TYPE.caption }).setDepth(Z.hud);

    this.G.on((e) => {
      if (e.type === 'launch') this.onLaunch(e.train, e.from);
      else if (e.type === 'collect') this.onCollect(e);
      else if (e.type === 'hay') this.onHay(e.x, e.y);
      else if (e.type === 'weed') this.onWeed(e.x, e.y);
      else if (e.type === 'gate') this.onGate();
      else if (e.type === 'reveal') this.onReveal(e.train);
      else if (e.type === 'leave') this.onLeave(e.train);
      else if (e.type === 'park') {
        this.shedDirty = true;
        sfx('park');
      }
      else if (e.type === 'shedLeave') this.onShedLeave(e.train);
      else if (e.type === 'pause') this.time.delayedCall(500, () => this.showFail(e.why));
      else if (e.type === 'win') this.time.delayedCall(900, () => this.showWin());
    });
    this.syncShed();
    this.syncHud();
    this.startCoach();

    // «Назад» на Android и Escape — закрыть окно, если открыто, иначе на ферму.
    const back = () => !this.newbie && this.toFarm();
    this.game.events.on(APP_BACK, back);
    this.input.keyboard?.on('keydown-ESC', () => popBack() || back());
    this.events.once('shutdown', () => this.game.events.off(APP_BACK, back));
    setMusic('level');
    track(this.daily ? 'daily_start' : 'level_start', { level: this.level });
  }

  update(_time: number, delta: number) {
    const dt = Math.min(delta / 1000, 0.1);
    if (!this.over) this.coach?.update();
    if (!this.over && !this.asking && !this.coach?.active) {
      for (let left = dt; left > 1e-6; left -= 1 / 30) this.G.update(Math.min(left, 1 / 30));
    }
    this.syncMoving();
    this.syncGhosts(dt);
    if (this.shedDirty) this.syncShed();
    this.syncHud();
    const undo = !this.over && !!this.before && this.G.canUndo();
    if (this.tools && undo === !!this.tools.undo.getData('disabled')) this.tools.undo.setEnabled(undo);
    const moved = !this.over && this.G.status === 'play' && this.G.used > 0;
    if (this.tools && moved === !!this.tools.restart.getData('disabled')) this.tools.restart.setEnabled(moved);
  }

  // ---------- отмена хода и «Начать заново» ----------

  /** Поле по логике: грядки, сорняки, стога и начатые тыквы. */
  private drawField() {
    const { G, lv } = this;
    const grid = G.g.map((row, y) => row.map((c, x): FieldItem | null => {
      if (c === null) return null;
      if (c === WEED) return 'weed';
      if (c === PUMPKIN) return lv.big!.some(([bx, by]) => bx === x && by === y) ? 'pumpkin' : null;
      return CROPS[lv.cols[c]];
    }));
    this.field = addField(this, this.L, grid, [...G.hay].map((k): [number, number] => [k % lv.N, Math.floor(k / lv.N)]));
    this.field.box.setDepth(Z.field);
    G.parts.forEach((n, i) => n > 0 && n < PUMPKIN_PARTS && this.cut(...lv.big![i], n));
  }

  /** Последний выезд не считается: поезд, поле, навес и ход возвращаются. Бесплатно, на один шаг. */
  private undoMove() {
    const was = this.before;
    if (this.over || this.coach?.active || !was || !this.G.undo()) return;
    this.before = null;
    this.endPicking();
    sfx('place');
    track('level_undo', { level: this.level, moves_left: Number.isFinite(this.G.MV) ? this.G.movesLeft() : -1 });
    for (const o of this.flying) {
      this.tweens.killTweensOf(o);
      o.destroy();
    }
    this.flying.clear();
    for (const m of this.moving.values()) m.units.forEach((u) => u.destroy());
    this.moving.clear();
    for (const g of this.ghosts) g.units.forEach((u) => u.destroy());
    this.ghosts = [];
    this.haul = was.haul;
    this.loads = was.loads;
    this.shownFill = new Map([...was.loads].map(([id, l]) => [id, l.map((q) => ({ ...q }))]));
    this.full = was.full;
    this.sent = this.delivered = was.sent;
    this.harvest.setValue(this.delivered);
    this.field.box.destroy();
    this.drawField();
    const had = new Set(this.yardViews.keys());
    for (const v of this.yardViews.values()) v.destroy();
    this.yardViews.clear();
    for (const tr of this.G.yard.values()) this.addYardTrain(tr);
    // Вернувшийся поезд заметен: подпрыгивает на своём месте.
    for (const [id, v] of this.yardViews) if (!had.has(id)) {
      pop(this, v);
      dust(this, v.x, v.y);
    }
    if (!this.G.gateOpen && !this.gateArt) this.gateArt = addGate(this, this.L, this.lv.gate!.cells).setDepth(Z.yard + 0.2);
    this.shedDirty = true;
  }

  /** «Начать заново?» — случайный тап не должен стоить всего уровня. */
  private askRestart() {
    if (this.over || this.asking || this.coach?.active || this.G.status !== 'play') return;
    this.endPicking();
    this.asking = true;
    const win = openWindow(this, { w: 820, h: this.boosted ? 640 : 560, title: t('retry'), onClose: () => (this.asking = false) });
    const c = win.content;
    const y = this.boosted ? -40 : 0;
    c.add(this.add.text(0, y - 90, t('restart_q'), labelStyle(TYPE.body + 4, false)).setOrigin(0.5).setAlign('center').setWordWrapWidth(700));
    if (this.boosted) c.add(this.add.text(0, 50, t('restart_note'), labelStyle(TYPE.caption + 4, false)).setOrigin(0.5).setAlign('center').setWordWrapWidth(700));
    const low = this.boosted ? 190 : 110;
    c.add(button(this, -190, low, t('cancel'), () => win.close(), 340, 'cream', 124).setName('restart_no'));
    c.add(button(this, 190, low, t('retry'), () => {
      track('level_restart', { level: this.level, moves_used: this.G.used });
      this.scene.restart(this.again());
    }, 340, 'green', 124).setName('restart_yes'));
  }

  // ---------- двор ----------

  private addYardTrain(tr: Train) {
    const { x, y, cell } = this.L.yard;
    const view = addTrain(this, x, y, cell, {
      crop: this.crop(tr), trailers: tr.len - 1, dir: DIR_NAME[tr.d], x: tr.x, y: tr.y, fill: this.fills(tr),
      cars: tr.cars.map((c) => CROPS[this.lv.cols[c.c]]), comb: tr.comb, tarp: !tr.open, key: this.lv.gate?.key === tr.id,
    });
    view.setDepth(Z.parked);
    this.yardViews.set(tr.id, view);
  }

  private tapYard(wx: number, wy: number) {
    const { x, y, cell } = this.L.yard;
    const tr = this.G.occ[Math.floor((wy - y) / cell)]?.[Math.floor((wx - x) / cell)];
    if (!tr || this.over) return;
    const view = this.yardViews.get(tr.id);
    if (this.picking === 'turn') return this.turnTrain(tr);
    if (this.picking === 'tow') return this.towTrain(tr);
    if (this.G.movesLeft() <= 0) return this.refuse(t('no_moves'), view);
    if (!this.G.pathFree(tr)) {
      this.blockedTaps++;
      return this.refuse(null, view);
    }
    if (!this.G.room(tr)) return this.refuse(t('road_full'), view);
    this.G.launchTrain(tr);
  }

  /** Нельзя: поезд трясётся, при необходимости — подсказка. */
  private refuse(msg: string | null, view?: Phaser.GameObjects.Container) {
    sfx(view && !msg ? 'blocked' : 'error');
    if (view) shake(this, view, 12);
    if (msg) addToast(this, W / 2, this.L.shed.y + this.L.shed.h / 2, msg);
  }

  private onLaunch(tr: Train, from: 'yard' | 'shed') {
    this.before = {
      haul: new Map([...this.haul].map(([id, m]) => [id, new Map(m)])),
      loads: new Map([...this.loads].map(([id, l]) => [id, l.map((q) => ({ ...q }))])),
      full: { ...this.full },
      sent: this.sent,
    };
    sfx('launch', tr.comb ? COMBINE_PITCH : 1);
    if (from === 'shed') {
      this.shedSent++;
      this.shedDirty = true;
      return;
    }
    const view = this.yardViews.get(tr.id);
    if (!view) return;
    dust(this, view.x, view.y);
    view.destroy();
    this.yardViews.delete(tr.id);
  }

  /** Путь освободился — брезент слетает, видно, что за поезд. */
  private onReveal(tr: Train) {
    const old = this.yardViews.get(tr.id);
    if (!old) return;
    old.destroy();
    this.addYardTrain(tr);
    const v = this.yardViews.get(tr.id)!;
    sfx('reveal');
    dust(this, v.x, v.y);
    pop(this, v);
  }

  /** Поезд с ключом выехал — шлагбаум поднимается и тает. */
  private onGate() {
    const g = this.gateArt;
    this.gateArt = null;
    if (!g) return;
    sfx('gate');
    sparkles(this, g.x, g.y, Z.flying);
    if (!motionOn()) return g.destroy();
    this.tweens.add({ targets: g, rotation: g.rotation - 0.9, alpha: 0, duration: 450, ease: 'Quad.In', onComplete: () => g.destroy() });
  }

  /** Стог снят: разлетается, под ним — грядка. */
  private onHay(x: number, y: number) {
    const obj = this.field.hay[y]?.[x];
    if (!obj) return;
    this.field.hay[y][x] = null;
    sfx('harvest');
    splash(this, obj.x, obj.y, 0xe8b93a, Z.flying);
    if (!motionOn()) return obj.destroy();
    this.tweens.add({ targets: obj, scale: obj.scaleX * 1.4, alpha: 0, duration: 260, ease: 'Quad.Out', onComplete: () => obj.destroy() });
  }

  // ---------- поезда в пути ----------

  /** Звенья поезда (0 — трактор): во дворе — размером клетки двора, на дороге — по шагу звеньев. */
  private units(tr: Train, mode: Moving['mode']): TrainUnit[] {
    const have = this.moving.get(tr.id);
    if (have?.mode === mode) return have.units;
    have?.units.forEach((u) => u.destroy());
    // На дороге звенья идут с шагом SEG (как в прототипе). Между поездами по правилам въезда остаётся ≥ SEG + 6,
    // поэтому звено можно рисовать до 1,29 шага — соседние поезда не налезут друг на друга.
    const c = mode === 'yard' ? this.L.yard.cell : GEO.SEG * this.track.k * 1.25;
    const crop = this.crop(tr);
    const fill = this.fills(tr);
    const units = [addUnit(this, crop, tr.comb ? 'combine' : 'tractor', c).setDepth(Z.moving + 0.1)];
    for (let j = 1; j < tr.len; j++) units.push(addUnit(this, this.carCrop(tr, j - 1), 'trailer', c, fill[j - 1]).setDepth(Z.moving));
    this.moving.set(tr.id, { units, mode });
    return units;
  }

  private syncMoving() {
    const seen = new Set<number>();
    const { yard } = this.L;
    const right = yard.x + yard.cols * yard.cell;
    const bottom = yard.y + yard.rows * yard.cell;
    for (const l of this.G.leaving) {
      seen.add(l.t.id);
      const units = this.units(l.t, 'yard');
      units.forEach((u, j) => {
        const p = this.G.leavingAt(l, j);
        const { x, y } = yardPoint(this.L, p.x, p.y);
        // На стрелках звено поворачивает плавно: направление — между точками чуть позади и чуть впереди.
        const a = this.G.leavingAt(l, j, -0.35);
        const b = this.G.leavingAt(l, j, 0.35);
        u.setPosition(x, y).setRotation(l.fly ? DIR_ROT[l.t.d] : Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2);
        if (l.fly) {
          // Буксир: состав поднимается над двором и тает.
          const k = l.tt / GEO.TOW_TIME;
          u.setScale(1 + 0.3 * Math.sin(Math.PI * Math.min(1, k * 1.4))).setAlpha(1 - k);
          return;
        }
        // За краем двора состав тает (уезжает к дороге).
        const out = Math.max(yard.x - x, x - right, yard.y - y, y - bottom, 0);
        u.setAlpha(Math.max(0, 1 - out / yard.cell));
      });
    }
    for (const v of this.G.ring) {
      seen.add(v.id);
      this.units(v, 'ring').forEach((u, j) => {
        const p = this.track.unit(v.s - j * GEO.SEG);
        // Звено проявляется, когда въезжает на дорогу (позиция ≥ 0).
        u.setPosition(p.x, p.y).setRotation(p.rot).setAlpha(Phaser.Math.Clamp((v.s - j * GEO.SEG + GEO.SEG) / GEO.SEG, 0, 1));
      });
    }
    for (const [id, m] of this.moving) {
      if (seen.has(id)) continue;
      m.units.forEach((u) => u.destroy());
      this.moving.delete(id);
    }
  }

  private syncGhosts(dt: number) {
    for (const g of this.ghosts) {
      g.t += dt;
      g.s += GEO.SPD * dt;
      g.units.forEach((u, j) => {
        const p = this.track.unit(g.s - j * GEO.SEG);
        u.setPosition(p.x, p.y).setRotation(p.rot).setAlpha(Math.max(0, 1 - g.t / 0.6));
      });
      if (g.t >= 0.6) g.units.forEach((u) => u.destroy());
    }
    this.ghosts = this.ghosts.filter((g) => g.t < 0.6);
  }

  /** Звено поезда, где бы он ни был: на дороге, под навесом или уже уезжает. */
  private unitOf(id: number, j: number): TrainUnit | undefined {
    if (this.shedDirty && this.G.shed.some((t) => t.id === id)) this.syncShed();
    const u = this.moving.get(id)?.units[j] ?? this.shedUnits.get(id)?.[j] ?? this.ghosts.find((g) => g.id === id)?.units[j];
    return u?.active ? u : undefined;
  }

  /** Сорняк выдернут: летит в сторону от поля и тает, места в прицепе не занимает. */
  private onWeed(x: number, y: number) {
    const obj = this.lift(x, y);
    if (!obj) return;
    sfx('harvest');
    splash(this, obj.x, obj.y, 0x6fb03a, Z.flying);
    if (!motionOn()) return obj.destroy();
    const side = obj.x < W / 2 ? -1 : 1;
    const p = { t: 0 };
    const [x0, y0] = [obj.x, obj.y];
    this.tweens.add({
      targets: p,
      t: 1,
      duration: 520,
      onUpdate: () => obj.setPosition(x0 + side * 260 * p.t, y0 - 260 * p.t + 360 * p.t * p.t).setRotation(side * 7 * p.t).setAlpha(Math.min(1, 3 * (1 - p.t))),
      onComplete: () => obj.destroy(),
    });
  }

  /** Снять объект с поля, чтобы он летел поверх всего. */
  private lift(x: number, y: number): FieldObject | null {
    const obj = this.field.crops[y]?.[x];
    if (!obj) return null;
    this.field.crops[y][x] = null;
    this.field.box.remove(obj);
    this.add.existing(obj);
    return obj.setDepth(Z.flying);
  }

  /** От тыквы увезли часть: в прицеп летит долька. */
  private slice(x: number, y: number, rest: number): FieldObject | null {
    const big = this.cut(x, y, rest);
    if (!big) return null;
    bounce(this, big);
    return addCropIcon(this, 'pumpkin', big.x, big.y, this.L.field.cell * 0.9).setDepth(Z.flying);
  }

  /** Начатая тыква меньше, на ней — сколько долек осталось. */
  private cut(x: number, y: number, rest: number): FieldObject | null {
    const big = this.field.crops[y]?.[x];
    if (!big) return null;
    const s0 = (big.getData('scale') as number | undefined) ?? big.scaleX;
    big.setData('scale', s0).setScale(s0 * (0.6 + 0.4 * (rest / PUMPKIN_PARTS)));
    let label = big.getData('label') as Phaser.GameObjects.Text | undefined;
    if (!label) {
      label = this.add.text(big.x, big.y + 6, '', labelStyle(TYPE.body)).setOrigin(0.5);
      this.field.box.add(label);
      big.setData('label', label).once('destroy', () => label?.destroy());
    }
    label.setText(fmt(rest));
    return big;
  }

  private onCollect({ train: tr, x, y, car, what, n, rest }: Extract<LevelEvent, { type: 'collect' }>) {
    const kind: FieldItem = what === 'pumpkin' ? 'pumpkin' : this.carCrop(tr, car);
    // Урожай уровня — по клеткам: тыква занимает четыре, последняя её долька стоит двух.
    const haul = this.haul.get(tr.id) ?? new Map<FieldItem, number>();
    haul.set(kind, (haul.get(kind) ?? 0) + n + (what === 'pumpkin' && !rest ? 1 : 0));
    this.haul.set(tr.id, haul);
    let loads = this.loads.get(tr.id);
    if (!loads) this.loads.set(tr.id, (loads = tr.cars.map(() => ({ n: 0 }))));
    loads[car].n += n;
    if (what === 'pumpkin') loads[car].pumpkin = (loads[car].pumpkin ?? 0) + n;
    if (what === 'pumpkin' && !rest) (this.field.crops[y]?.[x]?.getData('label') as Phaser.GameObjects.Text | undefined)?.destroy();
    const obj = rest ? this.slice(x, y, rest) : this.lift(x, y);
    if (!obj) return;
    const trailer = 1 + car;
    const color = what === 'pumpkin' ? 0xff9a30 : CROP_COLOR[this.carCrop(tr, car)];
    sfx(tr.cars[car].n >= TR ? 'full' : 'harvest');
    // Цель — свой прицеп (он едет — догоняем на лету); прицепа уже нет — счётчик урожая.
    const target = (): Pos => {
      const u = this.unitOf(tr.id, trailer);
      return u ? { x: u.x, y: u.y } : this.harvest.iconPoint();
    };
    const land = () => {
      const load = this.fills(tr)[car];
      load.n += n;
      if (what === 'pumpkin') load.pumpkin = (load.pumpkin ?? 0) + n;
      this.unitOf(tr.id, trailer)?.setFill(load);
      const p = target();
      splash(this, p.x, p.y, color, Z.flying);
    };
    if (!motionOn()) {
      obj.destroy();
      land();
      return;
    }
    // Грядка подпрыгивает и летит в прицеп.
    this.flying.add(obj);
    const from = { x: obj.x, y: obj.y };
    const s0 = obj.scaleX;
    const k = { t: 0 };
    this.tweens.add({
      targets: obj,
      scale: s0 * 1.3,
      duration: 110,
      ease: 'Quad.Out',
      onComplete: () =>
        obj.active && void this.tweens.add({
          targets: k,
          t: 1,
          duration: 320,
          ease: 'Sine.In',
          onUpdate: () => {
            if (!obj.active) return;
            const p = target();
            const lift = 1 - Math.abs(2 * k.t - 1);
            obj.setPosition(from.x + (p.x - from.x) * k.t, from.y + (p.y - from.y) * k.t - lift * 40).setScale(s0 * (1.3 - 0.6 * k.t));
          },
          onComplete: () => {
            if (!this.flying.delete(obj)) return;
            obj.destroy();
            land();
          },
        }),
    });
  }

  private onLeave(tr: Train) {
    const m = this.moving.get(tr.id);
    const at = m?.units[0] ? { x: m.units[0].x, y: m.units[0].y } : this.track.at(tr.s);
    if (m) {
      this.ghosts.push({ id: tr.id, units: m.units, s: tr.s, t: 0 });
      this.moving.delete(tr.id);
    }
    this.deliver(tr, at);
  }

  private onShedLeave(tr: Train) {
    const zone = this.shedZones.find((z) => z.getData('id') === tr.id);
    this.deliver(tr, zone ? { x: zone.x, y: zone.y } : { x: W / 2, y: this.L.shed.y });
    this.shedDirty = true;
  }

  /** Урожай уехавшего поезда летит в счётчик: что собрал, то и летит (по значку на прицеп). */
  private deliver(tr: Train, at: Pos) {
    tr.cars.forEach((q, i) => {
      const g: Good = this.carCrop(tr, i);
      if (q.n >= TR && isCrop(g)) this.full[g] = (this.full[g] ?? 0) + 1;
    });
    const loads = [...(this.haul.get(tr.id) ?? [])].flatMap(([crop, n]) => Array.from({ length: Math.ceil(n / TR) }, (_, i) => ({ crop, add: Math.min(TR, n - TR * i) })));
    if (!loads.length) return;
    this.sent += loads.reduce((s, l) => s + l.add, 0);
    sparkles(this, at.x, at.y, Z.flying);
    for (const [i, { crop, add }] of loads.entries()) {
      const ico = addCropIcon(this, crop, at.x, at.y, 76).setDepth(Z.hud + 2);
      this.flying.add(ico);
      flyTo(
        this,
        ico,
        this.harvest.iconPoint(),
        () => {
          if (!this.flying.delete(ico)) return;
          this.delivered += add;
          this.harvest.setValue(this.delivered, true);
          sfx('coin');
        },
        250 + i * 90,
        560,
      );
    }
  }

  // ---------- навес ----------

  private syncShed() {
    this.shedDirty = false;
    (this.shedArt as Phaser.GameObjects.Container | null)?.destroy();
    this.shedLayer.forEach((o) => o.destroy());
    this.shedLayer = [];
    this.shedZones = [];
    this.shedUnits = new Map();
    const { shed } = this.L;
    const SL = this.G.SL;
    this.shedArt = setDepth(addShed(this, this.L, SL, this.G.shed.map((tr) => ({ len: tr.len, crop: this.crop(tr) }))), Z.shed);
    const bay = (shed.w - 16) / SL;
    const size = Math.min(bay * 1.04, shed.h * 0.72);
    const cy = shed.y + shed.h * 0.61;
    let b = 0;
    this.G.shed.forEach((tr, i) => {
      const fill = this.fills(tr);
      const x0 = shed.x + 8 + b * bay;
      // Нос вправо: трактор — в последнем отсеке поезда, прицепы левее.
      const units: TrainUnit[] = [];
      this.shedUnits.set(tr.id, units);
      for (let j = 0; j < tr.len; j++) {
        const u = j === 0 ? addUnit(this, this.crop(tr), tr.comb ? 'combine' : 'tractor', size) : addUnit(this, this.carCrop(tr, j - 1), 'trailer', size, fill[j - 1]);
        u.setPosition(x0 + (tr.len - 1 - j + 0.5) * bay, cy).setRotation(DIR_ROT[1]).setDepth(Z.parked + (j === 0 ? 0.1 : 0));
        this.shedLayer.push(u);
        units.push(u);
      }
      const zone = this.add.zone(x0 + (tr.len * bay) / 2, cy, tr.len * bay, shed.h).setInteractive().setData('id', tr.id);
      zone.on('pointerup', () => this.tapShed(i));
      this.shedLayer.push(zone);
      this.shedZones.push(zone);
      b += tr.len;
    });
  }

  private tapShed(i: number) {
    if (this.over) return;
    const tr = this.G.shed[i];
    if (!tr) return;
    if (this.G.movesLeft() <= 0) return this.refuse(t('no_moves'));
    if (!this.G.room(tr)) return this.refuse(t('road_full'));
    this.G.launchShed(i);
  }

  // ---------- бустеры ----------

  private syncBadge(k: BoosterKind) {
    const ui = this.boosterUi.get(k);
    if (!ui) return;
    const n = SaveService.load().boosters[k];
    ui.badge?.destroy();
    ui.badge = addBadge(this, ui.x + 54, ui.y - 50, n > 0 ? String(n) : '+').setDepth(Z.hud + 1);
  }

  private tapBooster(k: BoosterKind) {
    if (this.over) return;
    if (this.picking) {
      const same = this.picking === k;
      this.endPicking();
      if (same) return;
    }
    // Сначала — применим ли бустер сейчас, чтобы не продать то, чем нельзя воспользоваться.
    if (k === 'shed' && this.G.shedBoosted) return this.refuse(t('shed_already'));
    if (k !== 'shed' && !this.G.yard.size) return this.refuse(t('yard_empty'));
    if (SaveService.load().boosters[k] <= 0) return this.buyWindow(k);
    if (k === 'shed') {
      this.G.boostShed();
      sfx('upgrade');
      this.spend('shed');
      this.shedDirty = true;
      const { shed } = this.L;
      sparkles(this, shed.x + shed.w / 2, shed.y + shed.h / 2, Z.flying);
      return;
    }
    // «Буксир» и «Разворот» — сначала выбрать поезд на дворе.
    this.picking = k;
    const ui = this.boosterUi.get(k)!;
    ui.pulse = pulse(this, ui.btn, 0.12);
    this.setHint(k === 'tow' ? 'tow' : 'turn');
  }

  private endPicking() {
    const ui = this.picking && this.boosterUi.get(this.picking);
    if (ui) {
      ui.pulse?.stop();
      ui.pulse = null;
      ui.btn.setScale(1);
    }
    this.picking = null;
    if (this.hintStep === 'tow' || this.hintStep === 'turn') this.setHint('');
  }

  private spend(k: BoosterKind) {
    SaveService.update((d) => {
      if (!useBooster(d, k)) return;
      questEvent(d, 'booster');
      if (k !== 'turn') questEvent(d, k);
    });
    this.syncBadge(k);
    this.boosted = true;
    track('booster_use', { level: this.level, booster: k });
  }

  /** «Буксир»: кран вытаскивает поезд поверх остальных — это выезд, тратит ход. */
  private towTrain(tr: Train) {
    const view = this.yardViews.get(tr.id);
    if (this.G.movesLeft() <= 0) return this.refuse(t('no_moves'), view);
    if (!this.G.room(tr)) return this.refuse(t('road_full'), view);
    this.endPicking();
    this.G.launchTrain(tr, true);
    sfx('tow');
    this.towed++;
    this.spend('tow');
  }

  /** «Разворот»: поезд поворачивается на 90° по часовой вокруг трактора, если хватает места. */
  private turnTrain(tr: Train) {
    const view = this.yardViews.get(tr.id);
    if (!this.G.canTurn(tr)) return this.refuse(t('turn_blocked'), view);
    this.endPicking();
    this.G.turn(tr);
    view?.destroy();
    this.addYardTrain(tr);
    const v = this.yardViews.get(tr.id)!;
    pop(this, v);
    sfx('place');
    this.spend('turn');
  }

  /** Бустера нет — окно покупки за монеты. */
  private buyWindow(k: BoosterKind) {
    const price = BOOSTER_PRICE[k];
    const coins = SaveService.load().coins;
    const free = Ads.rewardedReady('free_booster');
    const win = openWindow(this, { w: 820, h: free ? 850 : 700, title: t(`booster_${k}`) });
    const c = this.add.container(0, free ? -75 : 0);
    win.content.add(c);
    c.add(addIcon(this, 0, -170, BOOSTER_ICON[k], 170));
    const note = this.add.text(0, -20, t(`booster_${k}_note`), labelStyle(TYPE.body, false)).setOrigin(0.5).setAlign('center').setWordWrapWidth(700);
    c.add(note);
    const gems = SaveService.load().gems;
    // Что есть — над кнопкой с той же валютой.
    pair(this, c, -200, 100, 'coin', fmt(coins), TYPE.body, 340);
    pair(this, c, 200, 100, GEM.icon, fmt(gems), TYPE.body, 340);
    // Раз в день бустер можно получить за ролик.
    if (free) {
      const b = button(this, 0, 355, '', () => {
        void Ads.showRewarded('free_booster').then((ok) => {
          if (!ok) return;
          SaveService.update((d) => void d.boosters[k]++);
          sfx('buy');
          this.syncBadge(k);
          win.close();
        });
      }, 560, 'orange').setName('ad_free');
      pair(this, b, 0, -4, 'video', t('ad_free'), TYPE.body + 4, 500, true);
      c.add(b);
    }
    const buyFor = (x: number, icon: IconName, cost: number, enough: boolean, pay: (d: SaveData) => boolean) => {
      const b = button(this, x, 210, '', () => {
        let ok = false;
        SaveService.update((d) => void (ok = pay(d)));
        if (!ok) return;
        sfx('buy');
        this.syncBadge(k);
        track('booster_buy', { level: this.level, booster: k, price: cost, currency: icon });
        win.close();
      }, 360, 'green', 124).setName(`buy_${icon}`);
      pair(this, b, 0, -4, icon, String(cost), TYPE.number, 320, true);
      b.setEnabled(enough);
      c.add(b);
    };
    buyFor(-200, 'coin', price, coins >= price, (d) => buyBooster(d, k));
    buyFor(200, GEM.icon, GEMS.booster[k], gems >= GEMS.booster[k], (d) => buyBoosterGems(d, k));
  }

  /** Строка «значок монеты + текст» по центру. */
  private coinLine(x: number, y: number, text: string): Phaser.GameObjects.Container {
    const label = this.add.text(0, -4, text, labelStyle(TYPE.body, false)).setOrigin(0, 0.5);
    const w = 70 + 14 + label.width;
    const c = this.add.container(x, y);
    c.add(addIcon(this, -w / 2 + 35, 0, 'coin', 70));
    label.setX(-w / 2 + 84);
    c.add(label);
    return c;
  }

  // ---------- шапка, подсказки ----------

  /** Плашка строки состояния: значок (или нет) и текст, который сжимается под ширину. */
  private pill(x: number, y: number, w: number, icon: IconName | null): Phaser.GameObjects.Text {
    const h = 76;
    addPlaque(this, x, y, w, h).setDepth(Z.hud);
    if (icon) addIcon(this, x - w / 2 + h * 0.5, y - 2, icon, h * 0.95).setDepth(Z.hud + 1);
    const text = this.add.text(icon ? x - w / 2 + h * 0.95 : x, y - 4, '', labelStyle(TYPE.caption)).setOrigin(icon ? 0 : 0.5, 0.5).setDepth(Z.hud + 1);
    text.setData('room', icon ? w - h * 1.2 : w - 40);
    return text;
  }

  private setPill(text: Phaser.GameObjects.Text, s: string) {
    if (text.text === s) return;
    text.setText(s).setScale(1);
    const room = text.getData('room') as number;
    if (text.width > room) text.setScale(room / text.width);
  }

  private addStarRow(x: number, y: number) {
    this.starRow = [];
    this.starsNow = 3;
    const to = starSteps(this.lv.best, this.lv.moves);
    if (!to) return;
    // Тап по счётчику — точные числа.
    this.add.zone(x, y + 10, 280, 136).setInteractive({ useHandCursor: true }).setDepth(Z.hud + 3).setName('moves_info').on('pointerup', () => {
      sfx('tap');
      const left = (used: number) => Math.max(0, this.lv.moves - used);
      addToast(this, W / 2, y + 130, this.G.continues ? t('stars_continue') : t('stars_rule', { a: left(to[0]), b: left(to[1]) }), 2600);
    });
    for (const k of [-1, 0, 1]) this.starRow.push(this.add.container(x + k * 50, y + 47, [addStar(this, 0, 0, 52, false), addStar(this, 0, 0, 52)]).setDepth(Z.hud + 2));
  }

  /** Лишний ход погасил звезду — она гаснет на глазах. */
  private syncStars() {
    const n = this.G.stars();
    if (!this.starRow.length || n === this.starsNow) return;
    for (let i = n; i < this.starsNow; i++) {
      const lit = this.starRow[i].list[1] as Phaser.GameObjects.Image;
      if (motionOn()) this.tweens.add({ targets: lit, y: 34, alpha: 0, angle: 50, duration: 520, ease: 'Sine.In' });
      else lit.setAlpha(0);
      pop(this, this.starRow[i], 0);
    }
    this.starsNow = n;
  }

  private syncHud() {
    this.syncStars();
    const G = this.G;
    const moves = Number.isFinite(G.MV) ? String(Math.max(0, G.movesLeft())) : '∞';
    const key = `${moves}|${G.shedUsed()}|${G.SL}|${G.roadLen()}`;
    if (key === this.hud.last) return;
    this.hud.last = key;
    this.setPill(this.hud.moves, moves);
    this.setPill(this.hud.shed, t('hud_shed', { n: G.shedUsed(), max: G.SL }));
    this.setPill(this.hud.road, t('hud_road', { n: G.roadLen(), max: G.RC }));
  }

  // ---------- обучение (этап 7) ----------

  /** Поезд целиком: клетки двора под ним. */
  private trainRect(tr: Train | null | undefined): Rect | null {
    if (!tr) return null;
    const { x, y, cell } = this.L.yard;
    const cells = this.G.occ.flatMap((row, cy) => row.flatMap((o, cx) => (o === tr ? [[cx, cy]] : [])));
    if (!cells.length) return null;
    const [xs, ys] = [cells.map((c) => c[0]), cells.map((c) => c[1])];
    const [x1, y1] = [Math.min(...xs), Math.min(...ys)];
    return { x: x + x1 * cell, y: y + y1 * cell, w: (Math.max(...xs) - x1 + 1) * cell, h: (Math.max(...ys) - y1 + 1) * cell };
  }

  /** Поезд, которому мешает другой: полезнее всего выпустить (больше открытых грядок). */
  private blockedTrain(ok: (q: Train) => boolean = () => true): Train | null {
    const list = [...this.G.yard.values()].filter((q) => q.open && !this.G.pathFree(q) && ok(q));
    const ex = this.G.exCount();
    const use = (q: Train) => Math.min(q.cap, this.G.seen(q, ex));
    return list.sort((a, b) => use(b) - use(a))[0] ?? null;
  }

  /** Сценарий уровня: 1 — выезд и сбор, 2 — навес, 3 — ходы, 4 — буксир, дальше — первая встреча с механикой. */
  private startCoach() {
    if (!coachOn() || this.daily) return;
    const save = SaveService.load();
    // Уровни 1–4 учат только при первом прохождении; навес — на первом уровне, где поезд под него встал.
    const first = save.level <= this.level;
    const say = (id: string) => t(`coach_${id}` as Parameters<typeof t>[0]);
    const G = this.G;
    const make = (name: string, steps: CoachStep[], finished: () => boolean) => this.lessons.push(() => new Coach(this, name, steps, finished, () => this.nextLesson()));
    if (this.level === 1 && first && !tutDone('l1')) {
      let stuck: Train | null = null;
      const riding = () => [...this.moving.values()][0]?.units ?? [];
      const got = () => [...this.haul.values()].reduce((s, m) => s + [...m.values()].reduce((a, n) => a + n, 0), 0);
      const c = () => this.coach!;
      // Закрытый поезд, которому мешает поезд со свободным путём: его можно сразу и выпустить.
      const opens = (q: Train) => ((o) => (o && G.pathFree(o) && G.room(o) ? o : null))(this.blockerOf(q));
      const tight = () => this.blockedTrain((q) => !!opens(q));
      const exit = () => (this.blockedTaps && stuck ? opens(stuck) : null);
      make('l1', [
        { id: 'tap', text: say('tap'), when: () => G.launched === 0, hole: () => this.trainRect(G.freeList()[0]) },
        { id: 'edge', text: say('edge'), tap: true, when: () => got() >= 1, hole: () => this.L.frame },
        { id: 'slots', text: say('slots'), tap: true, when: () => c().did('edge'), hole: () => around(...riding()) },
        { id: 'blocked', text: say('blocked'), when: () => c().did('slots') && !this.blockedTaps && !!(stuck = tight()), hole: () => this.trainRect(stuck) },
        { id: 'free', text: say('free'), when: () => !!exit(), hole: () => this.trainRect(exit()) },
      ], () => c().did('slots') && (this.blockedTaps ? !exit() : !tight()));
    }
    if (this.level === 3 && first && !tutDone('moves')) make('moves', [{ id: 'moves', text: say('moves'), tap: true, when: () => true, hole: () => box(W / 2 - 330, this.hud.moves.y, 270, 86) }], () => this.coach!.did('moves'));
    // Звёзды: на первом же уровне с лимитом ходов; кто прошёл его раньше — увидит на текущем.
    if (this.starRow.length && !tutDone('stars')) make('stars', [{ id: 'stars', text: say('stars'), tap: true, when: () => true, hole: () => box(W / 2 - 330, this.hud.moves.y + 18, 280, 136) }], () => this.coach!.did('stars'));
    if (this.level === 4 && first && !tutDone('tow')) {
      // Буксир для обучения — подарок, один раз.
      if (!save.flags.tow_gift) {
        SaveService.update((d) => {
          d.boosters.tow++;
          d.flags.tow_gift = true;
        });
        this.syncBadge('tow');
      }
      const btn = () => this.boosterUi.get('tow')!;
      make('tow', [
        { id: 'tow', text: say('tow'), when: () => !this.towed && this.picking !== 'tow' && !!this.blockedTrain(), hole: () => box(btn().x, btn().y, 170) },
        { id: 'tow_pick', text: say('tow_pick'), when: () => this.picking === 'tow', hole: () => this.trainRect(this.blockedTrain()) },
      ], () => this.towed > 0 || SaveService.load().boosters.tow < 1);
    }
    this.introMechanic();
    // Кнопки по углам: после первого выезда, когда отменять уже есть что.
    if (this.tools && this.level >= UNDO_LESSON && !tutDone('undo')) {
      const { undo, restart } = this.tools;
      const c = () => this.coach!;
      make('undo', [
        { id: 'undo', text: say('undo'), tap: true, when: () => G.canUndo(), hole: () => box(undo.x, undo.y, 150) },
        { id: 'restart', text: say('restart'), tap: true, when: () => c().did('undo'), hole: () => box(restart.x, restart.y, 150) },
      ], () => c().did('restart'));
    }
    // Последним: он ждёт первого поезда под навесом, остальные — с самого начала.
    if (this.level >= 2 && save.level <= 10 && !tutDone('shed')) {
      const c = () => this.coach!;
      make('shed', [
        // Сначала — что это за место, пока оно пустое.
        { id: 'shed_what', text: say('shed_what'), tap: true, when: () => this.level === 2 && G.launched === 0, hole: () => this.L.shed },
        { id: 'shed', text: say('shed'), when: () => !this.shedSent && G.shed.length > 0 && !this.shedDirty && G.movesLeft() > 0 && G.room(G.shed[0]), hole: () => around(this.shedZones[0]) },
        { id: 'long', text: say('long'), tap: true, when: () => this.shedSent > 0, hole: () => box(W / 2, this.hud.shed.y, 330, 86) },
        // Напоследок — чем это грозит.
        { id: 'shed_full', text: say('shed_full'), tap: true, when: () => c().did('long'), hole: () => this.L.shed },
      ], () => c().did('shed_full'));
    }
    this.nextLesson();
  }

  private nextLesson() {
    this.coach = this.lessons.shift()?.() ?? null;
  }

  /** Кто стоит на пути поезда (без поворотов двора — на 1-м уровне их нет). */
  private blockerOf(tr: Train): Train | null {
    const [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][tr.d];
    for (let k = 1; k < 10; k++) {
      const o = this.G.occ[tr.y + dy * k]?.[tr.x + dx * k];
      if (o && o !== tr) return o;
    }
    return null;
  }

  /** Механика встретилась впервые — короткая сцена на первом таком предмете (один раз за игру) и событие. */
  private introMechanic() {
    const flags = SaveService.load().flags;
    const m = mechanicsOf(this.lv).find((k) => !flags[`mech_${k}`]);
    if (!m) return;
    const id = `mech_${m}` as const;
    this.lessons.push(() => new Coach(this, id, [{ id, text: t(`hint_${id}`).replace('\n', ' '), tap: true, when: () => true, hole: () => this.mechanicAt(m) }], () => this.coach!.did(id), () => {
      SaveService.update((d) => void (d.flags[id] = true));
      this.nextLesson();
    }));
    this.game.events.emit(MECHANIC_INTRO, { mechanic: m, level: this.level });
  }

  /** Где на экране первый предмет механики. */
  private mechanicAt(m: Mechanic): Rect | null {
    const { field, yard } = this.L;
    const bed = (x: number, y: number, s = 1) => ({ x: field.x + x * field.cell, y: field.y + y * field.cell, w: s * field.cell, h: s * field.cell });
    const slot = (x: number, y: number) => ({ x: yard.x + x * yard.cell, y: yard.y + y * yard.cell, w: yard.cell, h: yard.cell });
    const { lv, G } = this;
    const train = (ok: (t: Train) => boolean) => this.trainRect([...G.yard.values()].find(ok));
    if (m === 'weed') {
      const y = lv.g.findIndex((r) => r.includes(WEED));
      return bed(lv.g[y].indexOf(WEED), y);
    }
    if (m === 'pumpkin') return bed(...lv.big![0], 2);
    if (m === 'hay') return bed(...lv.hay![0]);
    if (m === 'gate') return train((t) => t.id === lv.gate!.key);
    if (m === 'turns') return slot(lv.turns![0][0], lv.turns![0][1]);
    if (m === 'tarp') return train((t) => !t.open);
    if (m === 'multi') return train((t) => t.cars.some((c) => c.c !== t.c));
    return train((t) => !!t.comb);
  }

  /** Подсказка у навеса, пока бустер ждёт выбора поезда. */
  private setHint(step: HintStep) {
    this.hint?.destroy();
    this.hint = null;
    this.hintStep = step;
    // В обучении буксиру то же самое говорит пёс.
    if (!step || this.coach) return;
    const { shed } = this.L;
    const hint = addNote(this, W / 2, shed.y + shed.h / 2, t(`hint_${step}`)).setDepth(Z.hint);
    if (hint.width > W - 80) hint.setScale((W - 80) / hint.width);
    pop(this, hint);
    this.hint = hint;
  }

  // ---------- конец уровня ----------

  /** Победа двигает задания дня: культуры, урожай, звёзды, сбережённые ходы, поезда. */
  private questProgress(d: SaveData, harvest: number, left: number, stars: number) {
    for (const [i, crop] of CROPS.entries()) {
      const n = this.lv.g.flat().filter((c) => c !== null && c >= 0 && this.lv.cols[c] === i).length;
      questEvent(d, `crop_${crop}`, n);
    }
    questEvent(d, 'harvest', harvest);
    questEvent(d, 'win');
    if (stars === 3) questEvent(d, 'perfect');
    questEvent(d, 'spare', left);
    questEvent(d, 'train', this.G.used);
  }

  private showWin() {
    if (this.over) return;
    this.over = true;
    this.setHint('');
    const n = this.level;
    const G = this.G;
    const left = G.spareMoves();
    const stars = G.stars();
    const save = SaveService.load();
    // Уровень дня: награда текущего уровня, урожай двойной; второй раз сегодня — как повтор.
    const again = this.daily ? save.daily.level >= this.daily : n < save.level;
    const base = levelReward(n, G.total, left, barnBonus(save), again);
    const { coins, bonus } = base;
    const harvest = base.harvest * (this.daily ? DAILY_HARVEST : 1);
    let goods: Bag = {};
    const anyFull = Object.keys(this.full).length > 0;
    const points = save.pass.points;
    SaveService.update((d) => {
      goods = levelGoods(d, this.full, again);
      if (this.daily) winDaily(d, this.daily);
      else {
        d.stars[n] = Math.max(d.stars[n] ?? 0, stars) as Stars;
        d.level = Math.max(d.level, n + 1);
      }
      d.harvest += harvest;
      d.coins += coins;
      d.farmerXp += base.xp * (this.daily ? DAILY_HARVEST : 1);
      this.questProgress(d, harvest, left, stars);
      addPoints(d, again ? PASS.replay : PASS.win);
    });
    Moment.won(this.daily ? -1 : n, stars, !again, G.continues);
    const earned = SaveService.load().pass.points - points;
    track(this.daily ? 'daily_win' : 'level_win', { level: n, stars, moves_left: left, moves_used: G.used, continues: G.continues });
    sfx('win');
    const ad = Ads.rewardedReady('double_harvest');
    // Строка «в амбар» — только если были полные прицепы; амбар переполнен — ещё строка с кнопкой в него.
    const over = anyFull && barnRoom(SaveService.load()) === 0;
    const kinds = Object.keys(goods).length;
    // Первый вход: с первого уровня — сразу на второй, со второго — на ферму, и почему туда.
    const way = this.newbie ? afterWin(save, n) : 'both';
    const why2 = way === 'farm' ? 90 : 0;
    const extra = (anyFull ? (over ? 240 : 130) + (kinds > 3 ? 84 : 0) : 0) + why2;
    const c = addWindow(this, { w: 880, h: (ad ? 1060 : 900) + extra, title: t('win_title'), closable: false }).content;
    c.setY(c.y - (ad ? 80 : 0) - extra / 2);
    // Уходим с победы: иногда — межуровневая реклама (правила — monetization/rules.ts).
    let leaving = false;
    let gained = harvest;
    const leave = (go: () => void) => () => {
      if (leaving) return;
      leaving = true;
      void Ads.afterWin(n).then(go);
    };
    [-1, 0, 1].forEach((k, i) => {
      // Пустая звезда на месте сразу, заслуженная влетает сверху с искрами.
      const [x, y, size] = [k * 200, -230 + (k === 0 ? -30 : 0), k === 0 ? 210 : 170];
      c.add(addStar(this, x, y, size, false));
      if (i >= stars) return;
      const star = addStar(this, x, y, size);
      c.add(star);
      if (!motionOn()) return;
      const scale = star.scale;
      star.setScale(scale * 2.2).setAlpha(0).setAngle(-40);
      this.tweens.add({
        targets: star, scale, alpha: 1, angle: 0, delay: 350 + i * 260, duration: 340, ease: 'Back.Out',
        onComplete: () => {
          const m = star.getWorldTransformMatrix();
          sparkles(this, m.tx, m.ty, 20001);
          sfx('star');
        },
      });
    });
    // Почему столько: сколько ходов осталось (их же показывал счётчик) и сколько надо для трёх звёзд.
    const to = starSteps(this.lv.best, this.lv.moves);
    if (to || G.continues) {
      const why = G.continues || !to ? t('stars_continue') : stars === 3 ? t('stars_best', { n: G.movesLeft() }) : t('stars_more', { n: G.movesLeft(), best: this.lv.moves - to[0] });
      const line = this.add.text(0, -100, why, labelStyle(TYPE.caption + 4, false)).setOrigin(0.5).setName('win_stars');
      if (line.width > 780) line.setScale(780 / line.width);
      c.add(line);
    }
    const got = addRewardRow(this, 0, 20, [{ icon: 'harvest', text: `+${harvest}` }, { icon: 'coin', text: `+${coins}` }, ...(earned > 0 ? [{ icon: 'pass_point' as const, text: `+${earned}` }] : [])], { size: 140, max: 740, lines: 1 });
    c.add(got);
    got.slots.forEach((q, i) => pop(this, q.box, 250 + i * 130));
    if (bonus > 0) {
      const note = this.add.text(0, 148, t('win_bonus', { coins: bonus, n: left }), labelStyle(TYPE.body, false)).setOrigin(0.5);
      if (note.width > 760) note.setScale(760 / note.width);
      c.add(note);
    }
    if (anyFull) this.goodsRow(c, 262, goods, over ? leave(() => this.toFarm(0, {}, true)) : null);
    const low = (ad ? 490 : 330) + extra;
    if (ad) {
      const double = button(this, 0, 325 + extra, '', () => {
        double.setEnabled(false);
        void Ads.showRewarded('double_harvest').then((ok) => {
          if (!ok) return void double.setEnabled(true);
          SaveService.update((d) => void (d.harvest += harvest));
          gained = harvest * 2;
          double.setVisible(false);
          countTo(this, harvest, gained, (v) => got.setText(0, `+${v}`));
          sfx('full');
        });
      }, 560, 'orange', 124).setName('ad_double');
      pair(this, double, 0, -4, 'video', t('ad_double'), TYPE.body + 6, 500, true);
      c.add(double);
    }
    const only = this.daily > '' || way === 'farm';
    if (way === 'farm') c.add(fitText(this.add.text(0, low - 125, t('win_to_farm'), labelStyle(TYPE.body + 2, false)).setOrigin(0.5).setName('win_why'), 760));
    if (way !== 'next') {
      const farm = addButton(this, only ? 0 : -200, low, t(way === 'farm' ? 'go_farm' : 'to_farm'), leave(() => this.toFarm(gained, goods)), { kind: only ? 'green' : 'cream', w: only ? 420 : 340 }).setName('win_farm');
      // На ферме есть что построить или забрать.
      if (way === 'both') setDot(this, farm, farmCalls(SaveService.load()), farm.width / 2 - 18, -farm.height / 2 + 12);
      c.add(farm);
    }
    if (!only) c.add(addButton(this, way === 'next' ? 0 : 200, low, t('next'), leave(() => this.scene.restart({ level: n + 1 })), { kind: 'green', w: way === 'next' ? 420 : 340 }).setName('win_next'));
    const view = currentView(this);
    confetti(this, view.x + view.w / 2, view.y, view.w);
  }

  /** «В амбар:» и что в него легло. open — амбар переполнен: строкой ниже об этом и кнопка, которая его открывает. */
  private goodsRow(c: Phaser.GameObjects.Container, y: number, goods: Bag, open: (() => void) | null) {
    // Больше трёх культур — в две строки: в одной значки были бы слишком мелкими.
    const gains = gainsOfBag(goods);
    const tall = gains.length > 3 ? 84 : 0;
    const h = (open ? 220 : 112) + tall;
    const g = this.add.graphics();
    g.fillStyle(0xe8d4a8, 1).fillRoundedRect(-380, y - 56, 760, h, 26).fillStyle(0xfffdf6, 1).fillRoundedRect(-375, y - 51, 750, h - 12, 23);
    const head = fitText(this.add.text(-350, y - 3, t('to_barn'), labelStyle(TYPE.body, false)).setOrigin(0, 0.5), 250).setY(y - 3 + tall / 2);
    const left = -350 + head.displayWidth + 24;
    const room = 355 - left;
    c.add([g, head, addRewardRow(this, left + room / 2, y - 3 + tall / 2, gains, { size: 80, max: room, lines: tall ? 2 : 1 })]);
    if (!open) return;
    const low = y + 103 + tall;
    const note = fitText(this.add.text(-350, low, t('barn_over'), labelStyle(TYPE.body, false)).setOrigin(0, 0.5).setColor('#c8322f'), 360);
    c.add([note, button(this, 200, low, t('open_barn'), open, 320, 'orange', 84).setName('open_barn')]);
  }

  private showFail(why: Why) {
    if (this.over) return;
    this.over = true;
    this.endPicking();
    this.setHint('');
    Moment.lost();
    track(this.daily ? 'daily_fail' : 'level_fail', { level: this.level, reason: why });
    sfx('lose');
    const coins = SaveService.load().coins;
    if (why === 'stuck') {
      // Поездов не осталось, а грядки есть: продолжить нечем — только заново.
      const box = addWindow(this, { w: 880, h: 700, title: t('fail_stuck'), closable: false }).content;
      box.add(addIcon(this, 0, -150, 'harvest', 170));
      const text = this.add.text(0, 20, t('fail_stuck_note'), labelStyle(TYPE.body, false)).setOrigin(0.5).setAlign('center').setWordWrapWidth(740);
      box.add(text);
      if (!this.newbie) box.add(addButton(this, -200, 210, t('to_farm'), () => this.toFarm(), { kind: 'cream', w: 340 }));
      box.add(addButton(this, this.newbie ? 0 : 200, 210, t('retry'), () => this.scene.restart(this.again()), { kind: 'green', w: 340 }));
      return;
    }
    // «Навес +2» в запасе — первым делом он, без монет; бустер — раз за уровень.
    const stock = why === 'shed' && !this.G.shedBoosted ? SaveService.load().boosters.shed : 0;
    const extra = stock > 0 ? 130 : 0;
    const win = addWindow(this, { w: 880, h: 980 + extra, title: t(why === 'moves' ? 'fail_moves' : 'fail_shed'), closable: false });
    const c = win.content;
    // Всё ниже предложения сдвинуто на место бустера; сама раскладка считается от верха окна.
    const at = (y: number) => y - extra / 2;
    const low = (y: number) => y + extra / 2;
    const moves = continueMoves(this.level);
    const price = continuePrice(this.level, this.bought);
    c.add(addIcon(this, 0, at(-300), why === 'moves' ? 'moves' : 'shed_plus', 150));
    const note = this.add.text(0, at(-175), t(why === 'moves' ? 'fail_moves_note' : 'fail_shed_note'), labelStyle(TYPE.body, false)).setOrigin(0.5);
    if (note.width > 760) note.setScale(760 / note.width);
    c.add(note);
    // Продолжить: «+N ходов» или «Расширить навес» — за монеты или за ролик.
    const offer = this.add.text(0, at(-80), t(why === 'moves' ? 'continue_moves' : 'continue_shed', { n: moves }), labelStyle(TYPE.title)).setOrigin(0.5);
    c.add(offer);
    const resume = (via: 'coins' | 'ad' | 'booster') => {
      track('continue_used', { level: this.level, reason: why, via });
      win.close();
      this.G.cont(moves, via === 'booster');
      if (via !== 'booster') this.bought++;
      this.shedDirty = true;
      this.over = false;
    };
    if (stock > 0) {
      c.add(addButton(this, 0, at(40), t('use_booster', { n: stock }), () => {
        this.spend('shed');
        resume('booster');
      }, { kind: 'green', w: 740 }).setName('continue_booster'));
    }
    const ad = Ads.rewardedReady('continue');
    const pay = addButton(this, ad ? -200 : 0, low(40), t('buy_for', { n: price }), () => {
      let paid = false;
      SaveService.update((d) => void (paid = payContinue(d, price)));
      if (paid) resume('coins');
    }, { kind: 'orange', w: 340 });
    pay.setEnabled(coins >= price);
    c.add(pay.setName('continue_coins'));
    if (ad) {
      c.add(addButton(this, 200, low(40), t('watch_ad'), () => {
        void Ads.showRewarded('continue').then((ok) => ok && resume('ad'));
      }, { kind: 'green', w: 340 }));
    }
    c.add(this.coinLine(0, low(150), t('have_coins', { n: coins })));
    // До оплаты честно: продолжение оставит одну звезду.
    const one = this.add.text(0, low(228), t('stars_continue'), labelStyle(TYPE.caption + 2, false)).setOrigin(0.5).setName('fail_stars');
    if (one.width > 780) one.setScale(780 / one.width);
    c.add(one);
    if (!this.newbie) c.add(addButton(this, -200, low(320), t('to_farm'), () => this.toFarm(), { kind: 'cream', w: 340 }));
    c.add(addButton(this, this.newbie ? 0 : 200, low(320), t('retry'), () => this.scene.restart(this.again()), { kind: 'cream', w: 340 }));
  }

  // ---------- общее ----------

  private crop(tr: Train): Crop {
    return CROPS[this.lv.cols[tr.c]];
  }

  private carCrop(tr: Train, car: number): Crop {
    return CROPS[this.lv.cols[tr.cars[car].c]];
  }

  /** Груз прицепов поезда — то, что уже долетело. */
  private fills(tr: Train): Load[] {
    let f = this.shownFill.get(tr.id);
    if (!f) this.shownFill.set(tr.id, (f = tr.cars.map(() => ({ n: 0 }))));
    return f;
  }

  /** Фон: картинка ui/bg_level на весь экран, иначе солнечная поляна кодом. */
  private background(view: ViewRect) {
    if (!hasArt(this, ART.bgLevel)) {
      addGrass(this, view, { seed: 3 });
      return;
    }
    // Картинка — по ширине экрана; если экран выше её (1080×1920 и длиннее), сверху и снизу продолжается луг —
    // плитка травы, а края картинки растворяются в ней.
    const img = this.add.image(view.x + view.w / 2, view.y + view.h / 2, artKey(ART.bgLevel)).setDepth(-10);
    img.setScale(view.w / img.width);
    if (img.displayHeight >= view.h) return;
    setDepth(addGrass(this, view, { seed: 3 }), -11);
    img.setTexture(softEdges(this, artKey(ART.bgLevel)));
  }

  /** gain — урожай за победу: на ферме он на глазах летит в амбар. */
  private toFarm(gain = 0, goods: Bag = {}, barn = false) {
    this.scene.start('Farm', { gain, goods, barn });
  }
}

/** Глубина объекту, который рисовалка вернула как GameObject. */
function setDepth<T extends Phaser.GameObjects.GameObject>(o: T, depth: number): T {
  (o as unknown as Phaser.GameObjects.Components.Depth).setDepth(depth);
  return o;
}

/** Копия картинки, у которой верхняя и нижняя шестая часть плавно становятся прозрачными. */
function softEdges(scene: Phaser.Scene, key: string): string {
  const soft = `${key}:soft`;
  if (scene.textures.exists(soft)) return soft;
  const src = scene.textures.get(key).getSourceImage() as HTMLImageElement;
  const tex = scene.textures.createCanvas(soft, src.width, src.height)!;
  const ctx = tex.getContext();
  ctx.drawImage(src, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, src.height);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1 / 6, '#000');
  g.addColorStop(5 / 6, '#000');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, src.width, src.height);
  tex.refresh();
  return soft;
}
