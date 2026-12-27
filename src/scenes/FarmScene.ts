// Ферма — главный экран (план: тропы уровней нет; этап 5). Карта (src/ui/farmWorld.ts) прокручивается пальцем и
// зумится щипком 0,7–1,4; интерфейс — поверх неё по ключевым кадрам docs/art-ref/key_farm.png и key_farm_edit.png.
// Два режима (план, «Два режима фермы»):
//  - просмотр: тап по постройке — собрать или открыть панель, по грядке — посадить или собрать, по табличке — открыть
//    участок; долгое нажатие на предмет сразу берёт его и включает стройку;
//  - (этап 6) под шапкой — уровень фермера и звёзды с сундуком, слева гараж, справа задания дня;
//  - стройка (молоток или покупка): сетка на открытой земле, любой предмет тащится пальцем (клетки зелёные или
//    красные, у края карта едет сама), «повернуть / на склад / отменить / готово»; покупка — призрак с кнопками
//    «Отмена» и «Поставить». Пёс прячется.
// Правила — src/farm/farm.ts над сохранением, время — src/farm/clock.ts, окна — src/ui/farmWindows.ts.

import Phaser from 'phaser';
import { track } from '../analytics';
import { setMusic, sfx } from '../audio/sfx';
import { openWindows, popBack, pushBack } from '../backNav';
import { BOOSTER_ICON } from '../data/boosters';
import { CHEST, chestStars, chestsReady, claimFarmer, openStarChest, tractorsOf, type Reward } from '../data/chests';
import { addGems, GEM } from '../data/gems';
import { claimable, PASS, passDue, passLeft, passOn, syncPass, tierOf } from '../data/pass';
import { COZY_STEPS, currency, def, MAX_LEVEL, type ItemType } from '../data/buildings';
import { GOODS, ORDERS, recipesOf, type Good } from '../data/goods';
import { cropsNear, loadLevels } from '../data/levels';
import { dayKey, questEvent, questsReady, rollQuests } from '../data/quests';
import { buyTractor, claimStarTractors, pickTractor, type TractorId } from '../data/tractors';
import { clockSure, farmNow } from '../farm/clock';
import * as B from '../farm/build';
import * as Ch from '../farm/chain';
import { STAGES } from '../core/market';
import * as A from '../farm/alerts';
import * as F from '../farm/farm';
import * as O from '../farm/orders';
import { plotCell, plotOf, plotOffer, ROAD_Y } from '../farm/map';
import { t } from '../i18n';
import { SaveService, type Building, type SaveData } from '../state/save';
import { ART, artKey, hasArt, type IconName } from '../ui/art';
import { openSettings } from '../ui/settingsWindow';
import { addDog } from '../ui/farmArt';
import { openChest, type Loot } from '../ui/chestScene';
import { itemName, openBarn, openStall, openCraft, openGemInfo, openItem, openOrders, openRush, openPlotWindow, openShop, openSite, type ItemHooks, type ShopTab } from '../ui/farmWindows';
import { addGood, type GoodPic } from '../ui/goodArt';
import { around, Coach, coachOn, tutDone, type CoachStep, type Rect } from '../ui/coach';
import { addHeldTool, addSeedBubble, addSickleBubble, dropSeeds, type Tool, type ToolBubble } from '../ui/bedTool';
import { FarmWorld } from '../ui/farmWorld';
import { CELL, itemLook } from '../ui/itemArt';
import { OUTLINE } from '../ui/icons';
import { bounce as jump, flyTo, pulse } from '../ui/juice';
import { addBadge, addButton, addCounter, addIcon, addNote, addPlaque, addProgressBar, addRoundButton, addToast, labelStyle, setDot, type Button, type Counter, type ProgressBar, type RoundButton } from '../ui/kit';
import { motionOn } from '../ui/motion';
import { claimLogin, dailyOpen, loginReady } from '../data/daily';
import { enterMarket, hasMarket, marketBed, marketEvent, marketOpen } from '../data/market';
import { startAds } from '../monetization/admob';
import { Ads } from '../monetization/ads';
import { askNotify, canNotify } from '../notify';
import { openDaily, openLogin, openMarket, openNotifyAsk } from '../ui/dailyWindows';
import { Store } from '../monetization/iap';
import { canOffer, Moment, offerDue, offerKeyOf, offerLeft, offerOn, segmentOf, startOffer, syncOffer, visit, type OfferKey } from '../monetization/offers';
import { AD_RULES, noAdsOfferDue, onSale, STARTER_TRACTOR, startStarter } from '../monetization/rules';
import { confetti, dust, sparkles } from '../ui/particles';
import { openPass } from '../ui/passWindow';
import { openLevels } from '../ui/levelsWindow';
import { openOffer } from '../ui/offerWindow';
import { openNoAds, openStarter, openStore, type StoreHooks } from '../ui/storeWindow';
import { timeText } from '../farm/time';
import { addTimer } from '../ui/timer';
import { openFarmer, openGarage, openQuests, openReward, openStars, tractorName } from '../ui/progressWindows';
import { FONT, W } from '../ui/theme';
import { addGainPic } from '../ui/rewardRow';
import type { ScrollList } from '../ui/scrollList';
import { TYPE } from '../ui/typo';
import { currentView, edgeRows, stretchLayout, type ViewRect } from '../ui/viewport';
import { farmerUnlocks, unlocksBetween, type Unlock } from '../farm/unlocks';
import { addFarmerNews, openUnlocks } from '../ui/unlockWindow';
import { introDone, tourDue, moneyTime, moveDone, type News } from '../farm/newbie';

type Faded = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.AlphaSingle;

/** Слой интерфейса над картой. */
const HUD = 10000;
/** Подсказка на закрытой земле: сколько видна и сколько гаснет, мс. */
const TIP_SHOW = 800;
const TIP_FADE = 200;
/** Приглашение пса на уровень, секунды: когда выглянет, сколько ждёт, когда придёт снова. */
const INVITE = { after: 60, stay: 9, again: 180 };
/** Палец сдвинулся дальше — это прокрутка, а не тап. */
const SLOP = 14;
/** Панели на ферме: ширина колонки боковых кнопок и низ полосы под шапкой (от верхнего ряда счётчиков). */
const SIDE = 40 + 2 * 68;
const RANK_LOW = 160;
/** Пёс над нижним краем экрана вместе с облачком. */
const DOG_UP = 376;
const LONG_PRESS = 380;
/** После стольких попыток подряд без толку урок перетаскивания отпускает игрока. */
const LESSON_TRIES = 4;
/** Полоса у края экрана, где карта едет сама, и её скорость (px/с). */
const EDGE = 110;
const EDGE_SPEED = 620;

/** Где карта стояла в прошлый раз: вернулись с уровня — на то же место. */
let lastCam: { x: number; y: number; scale: number } | null = null;

type Undo = { kind: 'move'; id: string; x: number; y: number } | { kind: 'flip'; id: string } | { kind: 'store'; type: string; lv: number; x: number; y: number; flip: boolean };

/** Призрак покупки или предмета со склада, пока его не поставили. */
interface Ghost {
  type: ItemType;
  /** Номер на складе; undefined — покупка. */
  stock?: number;
  x: number;
  y: number;
  /** Где появился. */
  from: { x: number; y: number };
  img: Phaser.GameObjects.Image;
}

interface Gesture {
  kind: 'pan' | 'item' | 'ghost' | 'pinch' | 'tool';
  id: number;
  x: number;
  y: number;
  lastX: number;
  lastY: number;
  moved: boolean;
  /** Предмет под пальцем и сдвиг пальца от его угла, клетки. */
  item?: string;
  gx: number;
  gy: number;
  dist: number;
  scale: number;
  /**
   * Инструмент в руке: культура или серп. bed — грядка, с которой жест начинается; seen — где был палец, пока до неё
   * не дошёл; at — где был в прошлый раз, когда уже работает (нет at — ещё ничего не сажает). Клетки карты.
   */
  tool?: Tool;
  held?: Phaser.GameObjects.Container;
  bed?: string;
  seen?: { x: number; y: number };
  at?: { x: number; y: number };
  /** Перетаскивание в уроке: шаг и клетка, откуда взяли. */
  lesson?: CoachStep;
  fromX?: number;
  fromY?: number;
}

export class FarmScene extends Phaser.Scene {
  private view!: ViewRect;
  private world!: FarmWorld;
  private mode: 'play' | 'build' = 'play';
  private gesture: Gesture | null = null;
  private press: Phaser.Time.TimerEvent | null = null;
  private vx = 0;
  private vy = 0;
  private selected: string | null = null;
  private ghost: Ghost | null = null;
  /** Пузырь с культурами или серпом у грядки. */
  private bubble: ToolBubble | null = null;
  /** Стройка включилась покупкой или переносом — закончится сама. */
  private brief = false;
  private undo: Undo[] = [];
  private counters!: { harvest: Counter; coins: Counter; gems: Counter; cozy: Counter };
  private flying = 0;
  /** Монеты из сундука, который ещё на экране: в счётчик попадут по «Забрать». */
  private held = 0;
  /** То же с клевером. */
  private heldGems = 0;
  /** Под шапкой: уровень фермера и звёзды. */
  private rank!: { left: Phaser.GameObjects.Container; level: Phaser.GameObjects.Text; bar: ProgressBar; stars: Phaser.GameObjects.Text; chest: Phaser.GameObjects.Container; pulse: Phaser.Tweens.Tween | null };
  private questBtn!: RoundButton;
  private badges: Phaser.GameObjects.Container[] = [];
  /** Награды показываются по одной. */
  private rewards: (() => { once(e: string, fn: () => void): unknown } | null)[] = [];
  private rewarding = false;
  /** Карточка «Новое на ферме» уже в очереди. */
  private unlocking = false;
  private shopBtn!: RoundButton;
  private garageBtn!: RoundButton;
  private gearBtn!: RoundButton;
  /** «Ярмарка» — пока идёт сезон. */
  private passBtn: RoundButton | null = null;
  private passClock: Phaser.GameObjects.Text | null = null;
  private coach: Coach | null = null;
  /** Неудачные попытки в уроке перетаскивания. */
  private tries = 0;
  private gift: RoundButton | null = null;
  private extra = new Map<string, RoundButton>();
  /** Спросить о напоминаниях, когда закроется награда. */
  private askNotes = false;
  /** Сколько обучений ещё можно показать за этот заход — чтобы не читать лекцию. */
  private lessons = 2;
  /** Первый заход новичка: до конца урока «Знакомство с фермой» и до ухода с неё — ни окон, ни временных кнопок. */
  private quiet = false;
  /** Идёт облёт карты; где на экране стоит дом в обычном виде. */
  private touring = false;
  private homeY = 0;
  /** Новое, что впервые показано в этот заход: больше одного за раз не бывает. */
  private fresh = '';
  /** Награды за вход показаны — можно учить. */
  private settled = false;
  /** Для обучения: что собрали за этот заход. */
  private got = { coop: 0, bed: 0, sold: 0, order: 0, plant: 0, move: 0 };
  /** Грузовик заказа уже едет: следующий заказ — без него. */
  private truckBusy = false;
  private playUi: Faded[] = [];
  private playBtn!: Button;
  private levelsBtn!: RoundButton;
  private buildUi!: Phaser.GameObjects.Container;
  private placeUi!: Phaser.GameObjects.Container;
  private placeBtn!: Button;
  private doneBtn!: RoundButton;
  private tools!: { turn: RoundButton; store: RoundButton; undo: RoundButton };
  private buildBtn!: RoundButton;
  private dog!: Phaser.GameObjects.Container;
  private dogY = 0;
  /** Пёс выглянул; через сколько секунд уйдёт или придёт. */
  private dogOut = false;
  private dogWait = 0;
  private call: Phaser.Tweens.Tween | null = null;
  private offBack: (() => void) | null = null;
  private toast: Phaser.GameObjects.Container | null = null;
  /** Подсказка на закрытой земле: точка карты, над которой она стоит, и половина ширины с отступом. */
  private tipAt: { c: Phaser.GameObjects.Container; at: { x: number; y: number }; w: number } | null = null;
  private toastY = 0;
  private rowY = 0;
  private roadHint: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('Farm');
  }

  private get save(): SaveData {
    return SaveService.load();
  }

  create(data: { gain?: number; goods?: Ch.Bag; barn?: boolean } = {}) {
    // Уровни игрока и, если близко, следующая пачка — пока он на ферме (уровень мог прийти и из облака).
    void loadLevels(SaveService.load().level).catch(() => undefined);
    setMusic('farm');
    this.mode = 'play';
    this.gesture = this.ghost = this.selected = this.toast = this.tipAt = null;
    this.undo = [];
    this.flying = this.held = this.heldGems = this.vx = this.vy = 0;
    this.brief = this.rewarding = this.unlocking = false;
    this.rewards = [];
    this.badges = [];
    this.coach = this.gift = this.roadHint = this.passBtn = this.passClock = null;
    this.extra = new Map();
    this.askNotes = false;
    this.lessons = 2;
    this.got = { coop: 0, bed: 0, sold: 0, order: 0, plant: 0, move: 0 };
    this.quiet = coachOn() && !introDone(this.save);
    // Урок про перестановку — тоже новое этого захода.
    this.fresh = coachOn() && !moveDone(this.save) ? 'move' : '';
    this.bubble = null;
    this.truckBusy = false;
    if (this.quiet) SaveService.update((d) => void F.coopMoney(d));
    this.newDay();
    this.freshOrders();
    const bounds = stretchLayout(this);
    const { topY, rowY } = edgeRows(bounds);
    this.view = currentView(this);
    this.rowY = rowY;
    this.toastY = rowY - 220;
    this.homeY = (topY + 150 + rowY - 20) / 2;
    this.touring = this.dogOut = false;
    if (F.clockBroken(this.save, farmNow())) SaveService.update((d) => void F.healClock(d, farmNow()));

    this.world = new FarmWorld(this, this.view);
    this.world.setLand(this.save);
    this.world.sync(this.save, farmNow());
    this.signs();
    this.world.setUpgrade(A.nextUpgrade(this.save));
    this.world.setFrame(() => this.frame(topY));
    if (lastCam) this.world.moveTo(lastCam.x, lastCam.y, lastCam.scale);
    else this.world.home(W / 2, this.homeY);
    this.listen();

    // Шапка: урожай, монеты, клевер, уют.
    this.counters = {
      harvest: addCounter(this, 24, topY, 'harvest', this.save.harvest, 238, 96, 16).setDepth(HUD),
      coins: addCounter(this, 274, topY, 'coin', this.save.coins, 282, 96, 16).setDepth(HUD),
      gems: this.gemCounter(topY),
      cozy: addCounter(this, 860, topY, 'cozy', F.cozy(this.save), 196, 96, 16).setDepth(HUD),
    };
    this.counters.cozy.setInteractive({ useHandCursor: true }).on('pointerup', () => {
      const next = COZY_STEPS[this.save.cozyClaimed];
      this.say(next ? t('cozy_next', { n: next[0], coins: next[1] }) : t('cozy_done'));
    });

    // Боковые кнопки значками.
    const side = (x: number, row: number, icon: IconName, onClick: () => void) => addRoundButton(this, x, topY + 175 + row * 160, icon, onClick, 68).setDepth(HUD) as RoundButton;
    this.shopBtn = side(40 + 68, 0, 'shop', () => this.shop());
    this.garageBtn = side(40 + 68, 1, 'garage', () => this.garage());
    this.questBtn = side(W - 40 - 68, 0, 'quests', () => this.quests());
    this.gearBtn = side(W - 40 - 68, 2, 'gear', () => openSettings(this)).setName('gear') as RoundButton;
    this.buildBtn = side(W - 40 - 68, 1, 'build', () => (this.mode === 'build' ? this.exitBuild() : this.enterBuild()));

    this.addRank(topY + 112);
    this.syncRank();

    // Низ: зелёная кнопка уровня по центру; пёс спрятан за краем экрана (invite).
    this.playBtn = addButton(this, W / 2, rowY + 45, t('level_title', { n: this.save.level }), () => this.startLevel(), { kind: 'green', w: 460, h: 132, size: TYPE.title - 4 }).setDepth(HUD) as Button;
    // Слева — все уровни: вернуться к пройденному за звёздами.
    this.levelsBtn = addRoundButton(this, 0, rowY + 45, 'levels', () => this.levels(), 68).setDepth(HUD).setName('levels_btn').setVisible(this.save.level > 1) as RoundButton;
    this.placePlay();
    this.playUi = [this.playBtn, this.levelsBtn as unknown as Faded];
    this.dogY = this.view.y + this.view.h + 4;
    this.addHelper(W - 170, 340);
    this.makeBuildUi();
    this.world.setCover(() => this.covered());

    // Разработка, ?traffic: сразу пустить грузовик или пса.
    if (import.meta.env.DEV && new URLSearchParams(location.search).has('traffic'))
      (['truck', 'dog'] as const).forEach((who, i) => addButton(this, W / 2, topY + 200 + i * 110, `DEV: ${who}`, () => this.world.showTraffic(who), { kind: 'orange', w: 240, h: 96, size: TYPE.body }).setDepth(HUD));

    this.input.keyboard?.on('keydown-ENTER', () => this.mode === 'play' && this.startLevel());
    this.input.keyboard?.on('keydown-ESC', () => popBack());

    // Часы фермы: ростки растут, над готовым появляются пузыри.
    this.time.addEvent({ delay: 1000, loop: true, callback: () => (this.built(), this.world.sync(this.save, farmNow(), this.heldId()), this.newDay(), this.freshOrders(), this.offerTick(), this.syncExtra(), this.season(), this.notes(), this.invite(), this.settled && !this.login() && this.shopTick(), this.settled && this.calm() && this.unlocks()) });
    this.settled = false;
    this.syncPassButton();
    this.time.delayedCall(450, () => {
      this.season();
      this.built();
      this.progress();
      this.unlocks();
      this.settled = true;
      if (data.gain) this.toBarn(data.gain, data.goods);
      // С победы на полный амбар — сразу в него.
      if (data.barn && this.calm()) this.barn('barn');
      this.offers();
    });
    // Сохранение поменялось (действие здесь или слияние с облаком после входа).
    const off = SaveService.subscribe(() => this.refresh());
    // Магазин ответил уже на ферме.
    const offStore = Store.onChange(() => this.syncStarter());
    this.events.once('shutdown', () => {
      off();
      offStore();
      this.offBack?.();
      this.offBack = null;
      lastCam = { x: this.world.root.x, y: this.world.root.y, scale: this.world.scale };
    });
  }

  /**
   * Новое на ферме (окно или временная кнопка) уже можно показать: в первый заход — ничего, потом по одному за заход.
   * Знакомое показывается всегда.
   */
  private meet(k: News): boolean {
    if (!coachOn() || this.save.flags[`met_${k}`]) return !this.quiet;
    if (this.quiet || this.fresh) return false;
    this.fresh = k;
    SaveService.update((d) => void (d.flags[`met_${k}`] = true));
    return true;
  }
  private moneyOn() {
    return !coachOn() || moneyTime(this.save);
  }

  /** Клевер — кнопка: лавка, а без неё — откуда его брать. */
  private gemCounter(y: number) {
    const w = 280;
    const c = addCounter(this, 568, y, GEM.icon, this.save.gems, w, 96, 66).setDepth(HUD);
    c.add(addBadge(this, w / 2 - 36, -2, '+', 27)).setInteractive({ useHandCursor: true }).setName('gems').on('pointerup', () => this.moreGems());
    return c;
  }
  private moreGems() {
    // Ни покупок, ни роликов, ни ярмарки (сайт, первые уровни) — рассказать, что это такое.
    if (Store.available() || (AD_RULES.places.gems > 0 && Ads.offered('gems')) || passOn(this.save)) this.openStore();
    else openGemInfo(this);
  }

  // ── «Ярмарка» (задание 6) ─────────────────────────────────────────────────────────────────────────────────────

  /** Сезон и неделя — по времени; невзятое с прошлой ярмарки приходит само. */
  private season() {
    if (this.quiet) return;
    const now = farmNow();
    if (passDue(this.save, now, clockSure())) {
      const was = this.save.pass.season;
      let left: Reward | null = null;
      SaveService.update((d) => void (left = syncPass(d, now, { sure: clockSure(), crops: cropsNear(d.level) })));
      if (was && was !== this.save.pass.season) Moment.set('season');
      if (left) this.reward(t('pass_over'), left, { note: t('pass_over_note') });
    }
    this.syncPassButton();
    // За три дня до конца — напомнить один раз за сезон; отсчёт под кнопкой останется.
    const flag = `pass_end_${this.save.pass.season}`;
    if (this.passClock && !this.save.flags[flag] && this.settled && !this.coach && this.calm()) {
      SaveService.update((d) => void (d.flags[flag] = true));
      // Напоминание одно за сезон — держим дольше обычной подсказки, чтобы успели прочитать.
      this.say(t('pass_ending'), 4500);
      jump(this, this.passBtn!, 0.25);
    }
  }

  private syncPassButton() {
    if (!passOn(this.save) || !this.meet('pass')) {
      this.passBtn?.destroy();
      this.passBtn = this.passClock = null;
      return;
    }
    this.passBtn ??= addRoundButton(this, this.gearBtn.x, this.gearBtn.y + 160, 'pass_icon', () => this.openFair(), 68, 'green').setDepth(HUD).setName('pass_btn') as RoundButton;
    const soon = passLeft(this.save, farmNow()) < PASS.remindDays * 24 * 3600_000;
    if (soon && !this.passClock) this.passBtn.add((this.passClock = addTimer(this, 0, 78, () => passLeft(this.save, farmNow()), { size: TYPE.caption, light: true })));
    if (!soon && this.passClock) {
      this.passClock.destroy();
      this.passClock = null;
    }
    setDot(this, this.passBtn, claimable(this.save).length > 0);
  }

  private openFair() {
    if (!passOn(this.save)) return;
    track('pass_open', { season: this.save.pass.season, tier: tierOf(this.save) });
    openPass(this, {
      got: (r, chest) => this.reward(t('pass_title'), r, chest ? { chest: true, gold: chest === 'gold' } : {}),
      gotAll: ({ chests, rest }) => {
        for (const c of chests) this.reward(t('pass_title'), c.reward, { chest: true, gold: c.kind === 'gold' });
        if (rest) this.reward(t(chests.length ? 'pass_all_rest' : 'pass_title'), rest, { name: 'fair_rest' });
      },
      more: () => this.moreGems(),
    });
  }

  private startLevel(level = this.save.level) {
    // Последний шаг знакомства — «возвращайся на уровни».
    if (this.coach?.name === 'farm_intro' && this.coach.step?.id === 'play') this.coach.finish();
    this.scene.start('Level', { level });
  }

  // ── Прокачка (этап 6) ─────────────────────────────────────────────────────────────────────────────────────

  /** Полоса под шапкой: слева уровень фермера с опытом, справа звёзды и сундук. */
  private addRank(y: number) {
    const w = 336;
    const left = this.add.container(W / 2 - w / 2 - 8, y).setDepth(HUD);
    const bar = addProgressBar(this, 26, 0, w - 60, 46, 0);
    const level = this.add.text(-w / 2 + 40, -3, '', labelStyle(TYPE.body)).setOrigin(0.5);
    const disc = this.add.graphics();
    disc.fillStyle(0x4a2e1b, 1).fillCircle(-w / 2 + 40, 0, 40).fillStyle(0x3d9a26, 1).fillCircle(-w / 2 + 40, 0, 35).fillStyle(0x6fd13a, 1).fillCircle(-w / 2 + 40, -3, 31);
    // Шляпа набекрень на кружке уровня: опыт — это «фермер», а не просто число.
    left.add([bar, disc, level, addIcon(this, -w / 2 + 12, -30, 'xp', 64).setAngle(-14)]).setSize(w, 86).setInteractive({ useHandCursor: true }).on('pointerup', () => void openFarmer(this, this.save));
    const right = this.add.container(W / 2 + w / 2 + 8, y).setDepth(HUD);
    const stars = this.add.text(-w / 2 + 92, -3, '', labelStyle(TYPE.body)).setOrigin(0, 0.5);
    const chest = this.add.container(w / 2 - 50, -4, [addIcon(this, 0, 0, 'chest', 88)]);
    right.add([addPlaque(this, 0, 0, w, 74), addIcon(this, -w / 2 + 50, -3, 'star', 74), stars, chest]);
    right.setSize(w, 86).setInteractive({ useHandCursor: true }).on('pointerup', () => this.stars());
    this.rank = { left, level, bar, stars, chest, pulse: null };
  }

  private syncRank() {
    const d = this.save;
    const lv = F.farmerLevel(d.farmerXp);
    const [from, to] = [F.xpFor(lv), F.xpFor(lv + 1)];
    this.rank.level.setText(String(lv));
    this.rank.bar.setProgress(lv >= F.FARMER_MAX ? 1 : (d.farmerXp - from) / (to - from));
    const total = chestStars(d);
    const ready = chestsReady(d);
    this.rank.stars.setText(ready ? String(total) : `${total % CHEST.stars}/${CHEST.stars}`);
    this.badges.forEach((b) => b.destroy());
    this.badges = [];
    if (ready) this.badges.push(addBadge(this, 44, -30, String(ready), 24));
    this.rank.chest.add(this.badges);
    if (ready && !this.rank.pulse) this.rank.pulse = pulse(this, this.rank.chest, 0.1);
    if (!ready && this.rank.pulse) {
      this.rank.pulse.stop();
      this.rank.pulse = null;
      this.rank.chest.setScale(1);
    }
    const n = questsReady(d);
    if (n) {
      const b = addBadge(this, 48, -48, String(n), 28);
      this.questBtn.add(b);
      this.badges.push(b);
    }
  }

  // ── Покупки (этап 9) ──────────────────────────────────────────────────────────────────────────────────────────

  private starterOn() {
    return Store.sells('starter') && onSale(this.save, 'starter', farmNow());
  }

  private readonly storeHooks: StoreHooks = {
    bought: (key, r) => {
      if (!this.sys.isActive()) return;
      sfx('win');
      confetti(this, this.view.x + this.view.w / 2, this.view.y, this.view.w);
      if (r.coins || r.gems || r.tractor) this.reward(t('buy_done'), r);
      else this.say(t('buy_done'));
      if (key === 'starter' || key === 'noads') this.syncStarter();
    },
    say: (s) => this.sys.isActive() && this.say(s),
  };

  private openStore() {
    track('store_open');
    openStore(this, farmNow(), {
      ...this.storeHooks,
      // Магазин открыт из самой «Ярмарки» — она под ним.
      fair: () => void (this.named('pass') ?? this.openFair()),
    });
  }

  private starter() {
    if (this.starterOn()) openStarter(this, this.storeHooks);
  }

  /** Временные кнопки слева под магазином и гаражом: набор с таймером, уровень дня, «Рынок». */
  private syncExtra() {
    this.syncStarter();
    const now = farmNow();
    const day = dayKey(now);
    const market = marketOpen(this.save, now);
    const offer = offerOn(this.save, now);
    const want: [string, IconName, boolean, () => void, (() => number)?][] = [
      ['offer_btn', offer ?? 'gift', !!offer && !this.quiet, () => (track('offer_open', { key: this.save.offer.key, segment: this.save.offer.segment }), this.offer()), () => offerLeft(this.save, farmNow())],
      ['daily', 'calendar', dailyOpen(this.save, day) && this.meet('daily'), () => openDaily(this, () => this.scene.start('Level', { daily: day }))],
      ['market', 'crate', market && this.meet('market'), () => this.market(), () => marketEvent(now).end - farmNow()],
    ];
    // Под кнопкой с таймером — место для него, чтобы точка следующей кнопки не легла на цифры.
    const [step, clock] = [160, 38];
    let y = this.shopBtn.y + 2 * step + (this.gift ? step + clock : 0);
    for (const [name, icon, on, run, left] of want) {
      let b = this.extra.get(name);
      if (!on) {
        b?.destroy();
        this.extra.delete(name);
        continue;
      }
      if (!b) {
        b = addRoundButton(this, 40 + 68, 0, icon, run, 68).setDepth(HUD).setName(name) as RoundButton;
        if (left) b.add(addTimer(this, 0, 78, left, { size: TYPE.caption, light: true }));
        if (this.mode === 'build') b.setVisible(false);
        this.extra.set(name, b);
      }
      b.setY(y);
      y += step + (left ? clock : 0);
    }
    this.syncDots();
  }

  private notes() {
    if (!this.askNotes || !this.calm()) return;
    this.askNotes = false;
    openNotifyAsk(this, () => void askNotify());
  }

  private market() {
    const now = farmNow();
    SaveService.update((d) => enterMarket(d, now));
    openMarket(this, this.save, () => marketEvent(now).end - farmNow(), () => this.scene.start('Market', {}));
  }

  /** Награда за вход — один раз в день, когда игрок уже освоился. */
  private login(): boolean {
    const day = dayKey(farmNow());
    if (this.save.level < 4 || !loginReady(this.save, day) || this.coach || !this.calm() || !this.meet('login')) return false;
    // Первый раз — рука на «Забрать».
    if (coachOn() && !this.coach && !tutDone('login')) {
      const take = () => this.named('login_take');
      this.coach = new Coach(this, 'login', [{ id: 'login', text: t('coach_login'), when: () => !!take(), hole: () => around(take()) }], () => !take(), () => (this.coach = null));
    }
    openLogin(this, this.save, day, () => {
      let got: ReturnType<typeof claimLogin> = null;
      SaveService.update((d) => void (got = claimLogin(d, day)));
      const r = got as ReturnType<typeof claimLogin>;
      if (!r) return;
      sfx('coin');
      track('login_reward', { day: r.n });
      this.reward(t('login_day', { n: r.n }), r.reward);
      if (r.n >= 2 && canNotify() && !this.save.flags.notify_asked) {
        SaveService.update((d) => void (d.flags.notify_asked = true));
        this.askNotes = true;
      }
    });
    return true;
  }

  /** Кнопка набора с таймером под магазином и гаражом — пока набор продаётся. */
  private syncStarter() {
    const on = this.starterOn();
    if (!on) {
      this.gift?.destroy();
      this.gift = null;
      return;
    }
    if (this.gift) return;
    const b = addRoundButton(this, 40 + 68, this.shopBtn.y + 320, 'gift', () => this.starter(), 68).setDepth(HUD).setName('gift');
    b.add(addTimer(this, 0, 78, () => this.save.shop.starterUntil - farmNow(), { size: TYPE.caption, light: true }));
    this.gift = b as RoundButton;
    this.playUi.push(b as unknown as Faded);
  }

  /** Вход на ферму: запустить набор, показать его один раз; иначе — мягкое предложение «Без рекламы». */
  private offers() {
    // Первый заход за день: заодно отмечаются дни в игре, по ним считаются перерыв и первые дни новичка.
    let day: ReturnType<typeof visit> = null;
    if (this.save.offer.lastDay !== dayKey(farmNow())) SaveService.update((d) => void (day = visit(d, farmNow())));
    const first = day as ReturnType<typeof visit>;
    if (first) Moment.set('day', first.back);
    this.offerTick();
    // Новое — по одному за заход, и подарок за вход важнее кнопок.
    const gift = this.login();
    this.syncExtra();
    if (gift || !Store.available() || !this.moneyOn()) return;
    const now = farmNow();
    let started = false;
    const starter = startStarter(JSON.parse(JSON.stringify(this.save)) as SaveData, now) && this.meet('starter');
    if (starter) SaveService.update((d) => void (started = startStarter(d, now)));
    this.syncExtra();
    if (started && this.calm()) return void (track('starter_show'), this.starter());
    if (!Store.sells('noads') || !noAdsOfferDue(this.save, now) || !this.calm() || !this.meet('noads')) return;
    SaveService.update((d) => void (d.shop.offerAt = now));
    track('noads_offer');
    openNoAds(this, this.storeHooks);
  }

  /**
   * Экран свободен: показать покупку, которую подтвердили позже, и запустить рекламу — с формы согласия, поэтому только
   * когда уроки первых уровней позади.
   */
  private shopTick() {
    if (this.coach || !this.calm()) return;
    const late = Store.nextArrived();
    if (late) return this.storeHooks.bought(late.key, late.reward);
    if (this.save.level >= AD_RULES.consentLevel && this.moneyOn()) void startAds();
    this.offerShow();
  }

  // ── Персональные предложения (задание 7) ──────────────────────────────────────────────────────────────────────

  /** Каждую секунду: время вышло или часы перевели назад — предложение снимается вместе с окном. */
  private offerTick() {
    const now = farmNow();
    if (!offerDue(this.save, now, clockSure())) return;
    let over: ReturnType<typeof syncOffer> = null;
    SaveService.update((d) => void (over = syncOffer(d, now, clockSure())));
    const was = over as ReturnType<typeof syncOffer>;
    if (!was) return;
    track('offer_expire', was);
    (this.named('offer') as Window | null)?.close();
  }

  /** Экран свободен и повод есть — новое предложение, если правила разрешают. Дальше окно открывает только кнопка. */
  private offerShow() {
    const { why, back, bad } = Moment;
    if (!why || !Store.available() || !this.moneyOn()) return;
    Moment.clear();
    const now = farmNow();
    const sells = (k: OfferKey) => Store.sells(k);
    if (bad || !canOffer(this.save, now, offerKeyOf(segmentOf(this.save, back)), sells) || !this.meet('offer')) return;
    let key: OfferKey | null = null;
    SaveService.update((d) => void (key = startOffer(d, now, sells, back)));
    if (!key) return;
    this.syncExtra();
    track('offer_show', { key, segment: this.save.offer.segment, trigger: why });
    this.offer();
  }

  private offer() {
    const key = offerOn(this.save, farmNow());
    if (!key) return;
    const segment = this.save.offer.segment;
    openOffer(this, key, {
      ...this.storeHooks,
      paid: () => (track('offer_buy', { key, segment }), this.syncExtra()),
      dismissed: () => track('offer_dismiss', { key, segment }),
    });
  }

  /** Наступил новый день — новые задания. */
  private newDay() {
    const d = this.save;
    const now = farmNow();
    if (d.quests.day === dayKey(now) && d.quests.list.length) return;
    SaveService.update((d) => void rollQuests(d, now, cropsNear(d.level)));
  }

  /** Пришло время — на доске новые заказы. */
  private freshOrders() {
    if (O.ordersDue(this.save, farmNow())) SaveService.update((d) => void O.syncOrders(d, farmNow()));
  }

  /** Новый уровень фермера и модели за звёзды — окна по очереди. */
  private progress() {
    // В первый заход уровень фермера показывает урок.
    if (this.quiet) return;
    const before = this.save.farmerSeen;
    const lv = F.farmerLevel(this.save.farmerXp);
    if (lv > before) {
      let got: ReturnType<typeof claimFarmer> = null;
      SaveService.update((d) => void (got = claimFarmer(d)));
      const r = got as ReturnType<typeof claimFarmer>;
      if (r) this.reward(t('farmer_up', { n: r.level }), r.reward, { chest: true, above: () => this.farmerNews(before, r.level) });
      track('farmer_level', { level: lv });
      Moment.set('farmer');
    }
    let models: TractorId[] = [];
    if (claimStarTractors(JSON.parse(JSON.stringify(this.save)) as SaveData).length) SaveService.update((d) => void (models = claimStarTractors(d)));
    for (const id of models) {
      this.reward(t('tractor_new'), { coins: 0, boosters: [], tractor: id });
    }
  }

  // ── Что открылось (задача 18) ──

  /** Открытия, о которых ещё не говорили; забрал — больше не покажем ни здесь, ни на другом устройстве. */
  private takeUnlocks(): Unlock[] {
    // Пока идут первые уроки, копим.
    if (coachOn() && !(introDone(this.save) && moveDone(this.save))) return [];
    const { unlocksSeenLevel: from, level } = this.save;
    if (from < level) SaveService.update((d) => void (d.unlocksSeenLevel = Math.max(d.unlocksSeenLevel, d.level)));
    return unlocksBetween(from, level);
  }

  private unlockShown(source: 'farmer' | 'level', list: readonly Unlock[]) {
    // У Firebase значение — до 100 знаков.
    if (list.length) track('unlock_shown', { source, count: list.length, ids: list.map((u) => u.id).join(',').slice(0, 100) });
  }

  /** Плашка в окне нового уровня фермера. Показанное здесь карточка уже не повторит. */
  private farmerNews(from: number, to: number) {
    const beds = farmerUnlocks(from, to);
    const fresh = this.takeUnlocks();
    this.unlockShown('farmer', [...beds, ...fresh]);
    return addFarmerNews(this, beds, fresh, this.save.level);
  }

  /** Карточка «Новое на ферме» — последней в очереди окон; закончился первый урок — сразу после него. */
  private unlocks() {
    const d = this.save;
    if (this.unlocking || this.quiet || this.coach || (coachOn() && !(introDone(d) && moveDone(d))) || !unlocksBetween(d.unlocksSeenLevel, d.level).length) return;
    this.unlocking = true;
    this.rewards.push(() => {
      this.unlocking = false;
      const list = this.takeUnlocks();
      if (!list.length) return null;
      this.unlockShown('level', list);
      return openUnlocks(this, list, (type) => {
        track('unlock_to_shop', { id: type });
        this.shop(undefined, type);
      });
    });
    this.nextReward();
  }

  private reward(title: string, r: Reward, opts: { chest?: boolean; gold?: boolean; note?: string; name?: string; above?: () => ReturnType<typeof addFarmerNews> } = {}) {
    for (const id of tractorsOf(r)) track('tractor_unlock', { id, via: 'reward' });
    if (opts.chest) {
      this.held += r.coins;
      this.heldGems += r.gems ?? 0;
      this.refresh();
      this.rewards.push(() => openChest(this, title, r, { gold: opts.gold, above: opts.above?.(), onTake: (loot) => this.takeLoot(loot, r) }));
    } else this.rewards.push(() => {
        const win = openReward(this, title, r, opts);
        win.setName(opts.name ?? 'reward');
        return win;
      });
    this.nextReward();
  }

  /** «Забрать»: монеты и клевер — в счётчики, бустеры — к кнопке уровня, предмет — в магазин (склад), трактор — в гараж. */
  private takeLoot(loot: Loot[], r: Reward) {
    this.held -= r.coins;
    this.heldGems -= r.gems ?? 0;
    for (const [i, q] of loot.entries()) {
      if (q.gain.icon === 'coin') {
        this.flyCoins(q, r.coins, 20002);
        continue;
      }
      const counter = q.gain.icon === GEM.icon ? this.counters.gems : null;
      const to = counter ?? (q.gain.item ? this.shopBtn : q.gain.tractor ? this.garageBtn : this.playBtn);
      const pic = this.add.container(q.x, q.y, [addGainPic(this, q.gain, q.size)]).setDepth(20002);
      flyTo(this, pic, counter?.iconPoint() ?? { x: to.x, y: to.y }, () => {
        sfx(counter ? 'coin' : 'pop');
        jump(this, to, 0.12);
        this.refresh();
      }, i * 90);
    }
  }

  private nextReward(): void {
    // Окно не выскакивает под пальцем: награда подождёт конца жеста.
    if (this.rewarding || this.gesture?.tool) return;
    const make = this.rewards.shift();
    if (!make) return;
    const win = make();
    // Говорить уже не о чем — следующее окно.
    if (!win) return this.nextReward();
    this.rewarding = true;
    win.once('destroy', () => {
      this.rewarding = false;
      if (this.scene.isActive()) this.time.delayedCall(120, () => this.nextReward());
    });
  }

  private stars() {
    openStars(this, this.save, {
      levels: () => this.levels(),
      pass: passOn(this.save) ? () => this.openFair() : undefined,
      chest: () => {
        let got: Reward | null = null;
        SaveService.update((d) => void (got = openStarChest(d)));
        if (!got) return;
        track('chest_open', { via: 'stars', n: this.save.chests });
        this.reward(t('chest_title'), got, { chest: true });
      },
    });
  }

  /** Все уровни: пройденный — ещё раз, ради звёзд. */
  private levels() {
    openLevels(this, this.save, (n) => (track('level_pick', { level: n, stars: this.save.stars[n] ?? 0 }), this.startLevel(n)));
  }

  private quests() {
    const now = new Date(farmNow());
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
    openQuests(this, () => end - farmNow(), (r, chest) => {
      track(chest ? 'chest_open' : 'quest_done', { via: 'quests', coins: r.coins });
      if (chest) this.reward(t('chest_title'), r, { chest: true });
    });
  }

  private garage() {
    openGarage(this, {
      pick: (id) => {
        SaveService.update((d) => void pickTractor(d, id));
        track('tractor_pick', { id });
      },
      buy: (id) => {
        let ok = false;
        SaveService.update((d) => void (ok = buyTractor(d, id)));
        if (!ok) return;
        sfx('buy');
        confetti(this, this.view.x + this.view.w / 2, this.view.y, this.view.w);
        track('tractor_unlock', { id, via: 'coins' });
        this.say(t('tractor_picked', { name: tractorName(id) }));
      },
      how: (s) => this.say(s),
      special: (id) => (id === STARTER_TRACTOR ? this.starterOn() : hasMarket(this.save)),
      shop: () => this.starter(),
    });
  }

  /** Подсказка над участком: почему здесь пока нельзя. Привязана к точке карты — едет вместе с землёй. */
  private tip(x: number, y: number, text: string) {
    this.toast?.destroy();
    const c = addNote(this, x, y, text).setDepth(20000).setAlpha(0).setName('tip');
    const fit = Math.min(1, (W - 80) / c.width);
    c.setScale(0.9 * fit);
    this.tweens.chain({
      targets: c,
      tweens: [
        { alpha: 1, scale: fit, duration: 160, ease: 'Back.Out' },
        { alpha: 0, delay: TIP_SHOW - 160, duration: TIP_FADE, onComplete: () => c.destroy() },
      ],
    });
    sfx('pop');
    this.toast = c;
    this.tipAt = { c, at: this.world.toWorld(x, y), w: (c.width * fit) / 2 + 20 };
    this.placeTip();
    c.once('destroy', () => {
      if (this.toast === c) this.toast = null;
      if (this.tipAt?.c === c) this.tipAt = null;
    });
  }

  /** Поставить подсказку над её точкой: пока точка на экране — не под шапкой и не за краем, ушла — уходит вместе с ней. */
  private placeTip() {
    if (!this.tipAt) return;
    const { c, at, w } = this.tipAt;
    const v = this.view;
    const p = this.world.toScreen(at.x, at.y);
    const [x, y] = [Phaser.Math.Clamp(p.x, v.x, v.x + v.w), Phaser.Math.Clamp(p.y, v.y, v.y + v.h)];
    c.setPosition(Phaser.Math.Clamp(x, v.x + w, v.x + v.w - w) + p.x - x, Math.max(v.y + 330, y - c.height) + p.y - y);
  }

  /** Подсказка внизу. Функция — подпись с таймером: идёт, пока видна. */
  private say(text: string | (() => string), hold = 1700) {
    this.toast?.destroy();
    const live = typeof text === 'string' ? null : text;
    const toast = addToast(this, W / 2, this.toastY, live?.() ?? (text as string), hold);
    if (live) {
      const label = toast.getAll().find((o) => o.type === 'Text') as Phaser.GameObjects.Text;
      const ev = this.time.addEvent({ delay: 200, loop: true, callback: () => void label.setText(live()) });
      toast.once('destroy', () => ev.remove());
    }
    this.toast = toast;
    toast.once('destroy', () => this.toast === toast && (this.toast = null));
    // Длинная подпись не шире экрана (масштаб самой подписи занят появлением).
    const k = (W - 60) / toast.width;
    if (k < 1) for (const o of toast.list) (o as Phaser.GameObjects.Container).setScale(k);
  }

  /** Всё на экране — по сохранению. Числа, к которым летят монеты, обновит полёт. */
  private refresh() {
    const d = this.save;
    if (!this.flying) {
      this.counters.coins.setValue(d.coins - this.held);
      this.counters.harvest.setValue(d.harvest);
    }
    this.counters.gems.setValue(d.gems - this.heldGems);
    this.counters.cozy.setValue(F.cozy(d));
    this.syncRank();
    this.playBtn.setLabel(t('level_title', { n: d.level }));
    this.placePlay();
    this.world.setLand(d);
    this.world.sync(d, farmNow(), this.heldId());
    this.signs();
    this.world.setUpgrade(A.nextUpgrade(d));
    this.world.setQuiet(this.mode === 'build');
    this.syncRoad();
    this.syncDots();
  }

  /** Точки «доступно» на кнопках. У сундука и заданий — кружок с числом (syncRank). */
  private syncDots() {
    const d = this.save;
    setDot(this, this.shopBtn, A.shopCalls(d));
    setDot(this, this.garageBtn, A.newTractors(d).length > 0);
    // «Уровень дня» виден, только пока не пройден; у «Рынка» остались этапы.
    const [daily, market] = [this.extra.get('daily'), this.extra.get('market')];
    if (daily) setDot(this, daily, true);
    if (this.passBtn) setDot(this, this.passBtn, claimable(d).length > 0);
    if (market) setDot(this, market, d.market.event !== marketEvent(farmNow()).id || d.market.stage < STAGES);
  }

  /** Стройка: над производством без подъезда — значок, у «Готово» — сколько таких и чем поможет дорожка. */
  private syncRoad() {
    const list = this.mode === 'build' ? F.roadless(this.save) : [];
    this.world.setRoadless(list);
    const show = list.length > 0 && !this.ghost && this.coach?.name !== 'move';
    if (this.roadHint?.getData('n') === (show ? list.length : 0)) return;
    this.roadHint?.destroy();
    this.roadHint = null;
    if (!show) return;
    const note = addNote(this, W / 2, this.rowY - 178, t('road_hint', { n: list.length })).setDepth(HUD).setData('n', list.length);
    if (note.width > W - 60) note.setScale((W - 60) / note.width);
    this.roadHint = note;
  }

  /** Карта уровней — слева от кнопки, с зазором от её края: кнопка растёт под подпись. Тесно — вся пара сдвигается вправо. */
  private placePlay() {
    const [r, gap, edge] = [68, 40, 24];
    const half = this.playBtn.width / 2;
    this.playBtn.x = Math.max(W / 2, edge + 2 * r + gap + half);
    this.levelsBtn.x = this.playBtn.x - half - gap - r;
  }

  /**
   * Место для карты между шапкой, колонками кнопок и низом: до упора прокрученная карта целиком внутри (farm/edges.ts).
   * Низ зависит от того, что там сейчас: «Играть», пёс или инструменты стройки с подсказкой про дорогу.
   */
  private frame(topY: number) {
    const v = this.view;
    const low = this.mode === 'build' ? (this.roadHint ? 225 : 116) : 30;
    // На широком экране слева и справа от колонок есть место для целой постройки — там кнопки ничего не закрывают.
    const side = -v.x > 3 * CELL ? 0 : 1;
    return { x0: side ? SIDE : v.x, y0: topY + RANK_LOW, x1: side ? W - SIDE : v.x + v.w, y1: Math.min(this.rowY - low, this.dogOut ? this.dogY - DOG_UP : Infinity) };
  }

  /** Что закрывает карту: шапка, боковые кнопки, «Играть» и пёс. */
  private covered(): Rect[] {
    const round = [this.shopBtn, this.garageBtn, this.questBtn, this.buildBtn, this.gearBtn, this.gift, this.passBtn, this.levelsBtn, ...this.extra.values()].filter((b): b is RoundButton => !!b && b.visible);
    const v = this.view;
    return [
      { x: v.x, y: v.y, w: v.w, h: this.rank.left.y - 112 + RANK_LOW - v.y },
      ...round.map((b) => around(b)!),
      around(this.playBtn)!,
      ...(this.dogOut ? [{ x: this.dog.x - 150, y: this.dogY - DOG_UP, w: 300, h: DOG_UP }] : []),
    ];
  }

  private signs() {
    const d = this.save;
    this.world.setSigns(
      d,
      (p) => {
        const o = plotOffer(d.plots, p);
        return { icon: 'coin', text: String(o.price), dim: d.coins < o.price, dot: A.plotCalls(d, p) };
      },
    );
  }

  // ── Жесты ─────────────────────────────────────────────────────────────────────────────────────────────────

  private listen() {
    if (!this.input.manager.pointers[2]) this.input.addPointer(1);
    const v = this.view;
    const zone = this.add.zone(v.x, v.y, v.w, v.h).setOrigin(0).setDepth(-60).setInteractive();
    zone.on('pointerdown', (p: Phaser.Input.Pointer) => this.down(p));
    const move = (p: Phaser.Input.Pointer) => this.moved(p);
    const up = (p: Phaser.Input.Pointer) => {
      const step = this.gesture?.lesson ?? this.coach?.step;
      this.up(p);
      if (step?.item) this.tried(step);
    };
    const wheel = (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      if (this.children.list.some((o) => (o as unknown as { depth: number }).depth >= 20000)) return; // открыто окно
      this.world.zoomAt(p.worldX, p.worldY, this.world.scale * (dy > 0 ? 0.92 : 1.08));
    };
    this.input.on('pointermove', move).on('pointerup', up).on('pointerupoutside', up).on('wheel', wheel);
  }

  private pinching() {
    const [, a, b] = this.input.manager.pointers;
    return a?.isDown && b?.isDown ? ([a, b] as const) : null;
  }

  private down(p: Phaser.Input.Pointer) {
    if (this.gesture?.tool) return;
    this.vx = this.vy = 0;
    this.press?.remove();
    const two = this.pinching();
    if (two) {
      this.drop(true);
      const [a, b] = two;
      this.gesture = { kind: 'pinch', id: -1, x: 0, y: 0, lastX: (a.worldX + b.worldX) / 2, lastY: (a.worldY + b.worldY) / 2, moved: true, gx: 0, gy: 0, dist: Math.max(1, Math.hypot(a.worldX - b.worldX, a.worldY - b.worldY)), scale: this.world.scale };
      return;
    }
    if (this.gesture) return;
    const c = this.world.toCell(p.worldX, p.worldY);
    const g: Gesture = { kind: 'pan', id: p.id, x: p.worldX, y: p.worldY, lastX: p.worldX, lastY: p.worldY, moved: false, gx: 0, gy: 0, dist: 0, scale: 1 };
    // Урок перетаскивания: предмет берётся за любое место подсвеченной рамки (остальное закрыто затемнением).
    const lesson = this.coach?.step?.item ? this.coach.step : null;
    const it = lesson?.item?.();
    if (lesson && it) {
      const s = it.size;
      const on = c.x >= it.x && c.x <= it.x + s && c.y >= it.y - s * 0.4 && c.y <= it.y + s;
      Object.assign(g, { kind: this.ghost ? 'ghost' : 'item', item: it.id, lesson, gx: on ? c.x - it.x : s / 2, gy: on ? c.y - it.y : s * 0.6, fromX: it.x, fromY: it.y });
    } else if (this.ghost) {
      const s = def(this.ghost.type).size;
      if (c.x >= this.ghost.x - 0.3 && c.x <= this.ghost.x + s + 0.3 && c.y >= this.ghost.y - s * 0.6 && c.y <= this.ghost.y + s + 0.3) Object.assign(g, { kind: 'ghost', gx: c.x - this.ghost.x, gy: c.y - this.ghost.y });
    } else {
      const b = this.itemUnder(p.worldX, p.worldY);
      if (b) {
        Object.assign(g, { item: b.id, gx: c.x - b.x, gy: c.y - b.y });
        if (this.mode === 'build') g.kind = 'item';
        else
          this.press = this.time.delayedCall(LONG_PRESS, () => {
            if (this.gesture !== g || g.moved || !p.isDown) return;
            // Долгое нажатие: предмет сразу в руке, стройка включается.
            this.enterBuild(true);
            this.select(b.id);
            g.kind = 'item';
            g.moved = true;
            this.drag(p);
          });
      }
    }
    this.gesture = g;
  }

  private moved(p: Phaser.Input.Pointer) {
    const g = this.gesture;
    if (!g) return;
    if (g.kind === 'pinch') {
      const two = this.pinching();
      if (!two) return;
      const [a, b] = two;
      const [mx, my] = [(a.worldX + b.worldX) / 2, (a.worldY + b.worldY) / 2];
      this.world.pan(mx - g.lastX, my - g.lastY);
      this.world.zoomAt(mx, my, (g.scale * Math.hypot(a.worldX - b.worldX, a.worldY - b.worldY)) / g.dist);
      [g.lastX, g.lastY] = [mx, my];
      return;
    }
    if (p.id !== g.id) return;
    if (!g.moved && Math.hypot(p.worldX - g.x, p.worldY - g.y) < SLOP) return;
    if (!g.moved && g.kind === 'item') this.select(g.item!);
    if (g.tool && !g.moved) this.liftTool(g);
    g.moved = true;
    if (g.tool) this.work(g, p.worldX, p.worldY);
    else if (g.kind === 'pan') {
      this.vx = p.worldX - g.lastX;
      this.vy = p.worldY - g.lastY;
      this.world.pan(this.vx, this.vy);
    } else this.drag(p);
    [g.lastX, g.lastY] = [p.worldX, p.worldY];
  }

  private up(p: Phaser.Input.Pointer) {
    const g = this.gesture;
    if (!g) return;
    if (g.kind === 'pinch') {
      if (!this.pinching()) this.gesture = null;
      return;
    }
    if (p.id !== g.id) return;
    if (g.tool) return this.endTool(g);
    this.press?.remove();
    if (g.kind === 'item' && g.moved) this.drop();
    this.gesture = null;
    if (!g.moved) this.tap(g.x, g.y);
  }

  /** Клетка, куда встанет предмет в руке. */
  private target(p: { worldX: number; worldY: number }, g: Gesture) {
    const c = this.world.toCell(p.worldX, p.worldY);
    const [fx, fy] = [c.x - g.gx, c.y - g.gy];
    return { fx, fy, x: Math.round(fx), y: Math.round(fy), ...(g.lesson && this.landing(g, fx, fy)) };
  }

  /**
   * Урок: куда бы ни потянул игрок, предмет встаёт на ближайшее к пальцу свободное место, кроме прежнего. В тесном
   * стартовом дворе таких мест всего два, и промах на полклетки возвращал бы его назад снова и снова.
   */
  private landing(g: Gesture, fx: number, fy: number): { x: number; y: number } {
    const [x0, y0] = [g.fromX!, g.fromY!];
    const held = this.save.buildings.find((b) => b.id === g.item);
    const type = g.kind === 'ghost' ? this.ghost?.type : held && F.typeOf(held);
    let best = { x: x0, y: y0, r: Infinity };
    // Палец дрогнул — это ещё не перетаскивание.
    if (type && Math.hypot(fx - x0, fy - y0) >= 0.25)
      for (let x = x0 - 6; x <= x0 + 6; x++)
        for (let y = y0 - 6; y <= y0 + 6; y++) {
          const r = Math.hypot(x - fx, y - fy);
          if ((x !== x0 || y !== y0) && r < best.r && F.fits(this.save, type, x, y, g.item)) best = { x, y, r };
        }
    return { x: best.x, y: best.y };
  }

  /** Попытка в уроке перетаскивания: несколько неудачных подряд — урок отпускает игрока, а не держит его. */
  private tried(step: CoachStep) {
    if (!this.coach || !step.when()) return void (this.tries = 0);
    if (++this.tries < LESSON_TRIES) return;
    this.tries = 0;
    if (step.id === 'move') this.coach.finish();
    else this.coach.mark(step.id);
  }

  private drag(p: { worldX: number; worldY: number }) {
    const g = this.gesture;
    if (!g) return;
    const q = this.target(p, g);
    if (g.kind === 'ghost' && this.ghost) {
      if (q.x !== this.ghost.x || q.y !== this.ghost.y) this.setGhost(q.x, q.y);
      return;
    }
    const b = this.save.buildings.find((o) => o.id === g.item);
    if (!b) return;
    this.world.place(b.id, b, q.fx, q.fy, 26);
    this.showCells(F.typeOf(b), q.x, q.y, b.id);
  }

  /** Отпустили предмет: подходит — встаёт, нет — возвращается. */
  private drop(cancel = false) {
    const g = this.gesture;
    if (!g || g.kind !== 'item' || !g.moved) return;
    const b = this.save.buildings.find((o) => o.id === g.item);
    this.gesture = null;
    if (!b) return;
    const q = this.target({ worldX: g.lastX, worldY: g.lastY }, g);
    const from = { x: b.x, y: b.y };
    const same = q.x === b.x && q.y === b.y;
    if (!cancel && !same && F.fits(this.save, F.typeOf(b), q.x, q.y, b.id)) {
      this.undo.push({ kind: 'move', id: b.id, ...from });
      SaveService.update((d) => void F.move(d, b.id, q.x, q.y));
      this.puff(b.id);
      this.got.move++;
    } else {
      if (!cancel && !same) {
        sfx('error');
        this.say(t('no_room'));
      }
      this.world.place(b.id, b, b.x, b.y);
    }
    this.select(b.id);
  }

  update(_t: number, dt: number) {
    this.teach();
    this.syncBubble();
    const g = this.gesture;
    if (!g && (Math.abs(this.vx) > 0.5 || Math.abs(this.vy) > 0.5)) {
      // Прокрутка по инерции.
      this.world.pan(this.vx, this.vy);
      const k = Math.pow(0.92, dt / 16.7);
      this.vx *= k;
      this.vy *= k;
    }
    if (g && g.moved && (g.kind === 'item' || g.kind === 'ghost' || g.at)) {
      const v = this.view;
      const step = (EDGE_SPEED * dt) / 1000;
      const dx = g.lastX < v.x + EDGE ? step : g.lastX > v.x + v.w - EDGE ? -step : 0;
      const dy = g.lastY < v.y + EDGE * 2 ? step : g.lastY > this.rowY - 120 ? -step : 0;
      if (dx || dy) {
        this.world.pan(dx, dy);
        if (g.tool) this.work(g, g.lastX, g.lastY);
        else this.drag({ worldX: g.lastX, worldY: g.lastY });
      }
    }
    // Последней: карта в этом кадре уже встала на место.
    this.placeTip();
  }

  private heldId() {
    return this.gesture?.kind === 'item' && this.gesture.moved ? this.gesture.item : undefined;
  }

  /** Предмет под точкой экрана: готовое под пальцем, потом пузыри, клетки и крыши над ними; ближний — первым. */
  private itemUnder(x: number, y: number): Building | null {
    const d = this.save;
    const c = this.world.toCell(x, y);
    const flat = (b: Building) => ['bed', 'path'].includes(def(F.typeOf(b)).kind);
    const hits = d.buildings.filter((b) => {
      const s = F.sizeOf(b);
      return c.x >= b.x && c.x < b.x + s && c.y >= b.y - (flat(b) ? 0 : s * 0.4) && c.y < b.y + s;
    });
    // Пузырь — поверх всего: тап по нему — тап по его постройке, даже если он висит над чужими клетками.
    const bubble = (bed: boolean, reach: (r: number) => number) => {
      let best: { b: Building; far: number } | null = null;
      for (const b of this.mode === 'play' ? d.buildings : []) {
        const q = (b.type === 'bed') === bed && this.world.bubblePoint(b.id);
        const far = q ? Math.hypot(q.x - x, q.y - y) : Infinity;
        if (q && far < reach(q.r) && far < (best?.far ?? Infinity)) best = { b, far };
      }
      return best?.b;
    };
    const exact = bubble(false, (r) => r);
    if (exact) return exact;
    // Клетка под пальцем важнее крыши соседа.
    const own = hits.find((b) => c.y >= b.y);
    if (!(own && this.world.bubblePoint(own.id))) {
      // Чуть мимо пузыря — тоже он. Пузырь грядки висит над соседней: та важнее, если под пальцем и сама грядка.
      const near = bubble(false, (r) => Math.max(r, 62 * this.world.scale)) ?? (own?.type === 'bed' ? undefined : bubble(true, (r) => r));
      if (near) return near;
    }
    return own ?? hits.sort((a, b) => b.y + F.sizeOf(b) - a.y - F.sizeOf(a))[0] ?? null;
  }

  private tap(x: number, y: number) {
    const c = this.world.toCell(x, y);
    if (this.ghost) {
      const s = def(this.ghost.type).size;
      return this.setGhost(Math.round(c.x - s / 2), Math.round(c.y - s / 2));
    }
    this.closeBubble();
    const b = this.itemUnder(x, y);
    if (this.mode === 'build') return this.select(b?.id === this.selected ? null : b?.id ?? null);
    if (b) return this.tapItem(b);
    // Закрытая земля: участок рядом с открытыми.
    const d = this.save;
    const p = plotOf(Math.floor(c.x), Math.floor(c.y));
    if (p < 0 || d.plots[p]) return;
    const { level } = plotOffer(d.plots, p);
    if (d.level < level) return this.tip(x, y, t('from_level', { n: level }));
    if (F.plotWhyNot(d, p) === 'neighbour') return this.tip(x, y, t('plot_neighbour'));
    if (!F.plotWhyNot(d, p)) A.lookAt([A.SEEN.plot(d)]);
    openPlotWindow(this, d, p, () => this.openPlot(p));
  }

  // ── Просмотр: сбор, грядки, панель ────────────────────────────────────────────────────────────────────────

  private tapItem(b: Building) {
    const now = farmNow();
    // Спелая грядка — серп (амбар полон — сразу амбар), остальное собирается тапом.
    if (F.ready(b, now)) return b.type === 'bed' && !Ch.barnBlocks(this.save, b, now) ? this.openBubble(b) : void this.collect(b.id);
    const type = F.typeOf(b);
    const root = this.world.sprite(b.id);
    if (type === 'bed') {
      if (b.crop) {
        if (root) jump(this, root, 0.08);
        return this.say(() => t('grows_in', { time: timeText(F.waitLeft(b, farmNow())) }));
      }
      return this.openBubble(b);
    }
    if (['deco', 'path', 'fence'].includes(def(type).kind)) {
      if (root) jump(this, root, 0.1);
      return;
    }
    if (B.isSite(b)) return void openSite(this, b.id, { ...this.buildHooks(b.id), collect() {}, upgrade() {}, store() {}, rush() {}, road() {}, move: () => this.carry(b.id) });
    if (type === 'barn') this.lookUpgrade(b);
    if (type === 'barn' || type === 'stall') return void this.barn(type);
    if (type === 'orders') {
      if (O.ordersOpen(this.save)) return void this.orders(b);
      if (root) jump(this, root, 0.1);
      return this.say(t('orders_level', { n: ORDERS.from }));
    }
    if (Ch.canFeed(this.save, b)) return this.feed(b.id);
    this.lookUpgrade(b);
    const hooks: ItemHooks = {
      ...this.buildHooks(b.id),
      collect: () => this.collect(b.id),
      upgrade: () => this.upgrade(b.id),
      move: () => this.carry(b.id),
      store: () => this.store(b.id),
      road: () => this.layPath(b),
      hurry: Ads.rewardedReady('speed_up') ? () => this.hurry(b.id) : undefined,
      rush: () => this.rush(b.id),
    };
    if (def(type).kind === 'craft') openCraft(this, b.id, { ...hooks, craft: (g) => this.craft(b.id, g) });
    else openItem(this, this.save, b, now, hooks);
  }

  // ── Стройка по времени ────────────────────────────────────────────────────────────────────────────────────

  private buildHooks(id: string): Pick<ItemHooks, 'hurryBuild' | 'rushBuild'> {
    return {
      hurryBuild: Ads.rewardedReady('speed_up') ? () => this.hurryBuild(id) : undefined,
      rushBuild: () => this.rushBuild(id),
    };
  }

  /** Достроенное — в строй, с конфетти. Зовётся раз в секунду и после ускорения. */
  private built() {
    const now = farmNow();
    if (!B.buildsDue(this.save, now)) return;
    let list: ReturnType<typeof B.finishBuilds> = [];
    SaveService.update((d) => void (list = B.finishBuilds(d, now)));
    for (const { b, up } of list) {
      this.puff(b.id, true);
      const root = this.world.sprite(b.id);
      if (root) confetti(this, ...((p) => [p.x, p.y - 60, 220] as const)(this.world.toScreen(root.x, root.y - CELL * F.sizeOf(b))));
      track('building_done', { type: b.type, level: b.lv });
      this.say(t(up ? 'upgraded' : 'built', { name: itemName(F.typeOf(b)) }));
    }
    sfx('upgrade');
    this.cozyCheck();
    this.progress();
  }

  /** Ролик: стройка короче на час. */
  private hurryBuild(id: string) {
    void Ads.showRewarded('speed_up').then((ok) => {
      if (!ok || !this.sys.isActive()) return;
      SaveService.update((d) => void B.hurryBuild(d, id, farmNow()));
      sfx('full');
      this.built();
    });
  }

  private rushBuild(id: string) {
    const b = this.save.buildings.find((o) => o.id === id);
    if (!b?.build) return;
    openRush(this, b, {
      more: () => this.moreGems(),
      yes: () => {
        let paid = 0;
        SaveService.update((d) => void (paid = B.rushBuild(d, id, farmNow())));
        if (paid) this.built();
      },
    }, () => B.buildLeft(b, farmNow()));
  }

  /** Открыли окно с улучшением, на которое хватает: точка на карте уходит к следующему. */
  private lookUpgrade(b: Building) {
    const price = F.upgradePrice(b);
    if (price !== null && (b.type !== 'barn' || b.lv < MAX_LEVEL) && price <= this.save.coins && !F.upgradeLock(this.save, b)) A.lookAt([A.SEEN.upgrade(b)]);
  }

  // ── Грядки: посадка и сбор жестом ─────────────────────────────────────────────────────────────────────────

  /** Пустая грядка — культуры, спелая — серп. */
  private openBubble(b: Building) {
    this.closeBubble();
    this.cellsRect(b.x, b.y, 1, 0);
    sfx('pop');
    this.bubble = b.crop
      ? addSickleBubble(this, HUD + 20, (p) => this.takeTool(p, { kind: 'sickle' }))
      : addSeedBubble(this, this.save, HUD + 20, (p, crop) => this.takeTool(p, { kind: 'seed', crop }), (n) => (sfx('error'), this.say(t('need_level', { n }))));
    this.bubble.bed = b.id;
    this.syncBubble();
  }
  private closeBubble() {
    this.bubble?.destroy();
    this.bubble = null;
  }
  /** Пузырь держится своей грядки; грядка ушла с экрана, открылось окно или стройка — закрывается. */
  private syncBubble() {
    const q = this.bubble;
    if (!q) return;
    const b = this.save.buildings.find((o) => o.id === q.bed);
    if (!b || this.mode !== 'play' || openWindows()) return this.closeBubble();
    const v = this.view;
    const [a, z] = [this.world.toScreen(b.x * CELL, b.y * CELL), this.world.toScreen((b.x + 1) * CELL, (b.y + 1) * CELL)];
    if (z.x < v.x || a.x > v.x + v.w || z.y < v.y + 200 || a.y > v.y + v.h) return this.closeBubble();
    q.put((a.x + z.x) / 2, a.y, z.y, { x: v.x, y: v.y + 200, w: v.w, h: v.h - 200 });
  }

  /** Палец лёг на культуру или серп: дальше — тап (одна грядка) или жест по грядкам. */
  private takeTool(p: Phaser.Input.Pointer, tool: Tool) {
    if (this.gesture) return;
    this.vx = this.vy = 0;
    this.gesture = { kind: 'tool', tool, bed: this.bubble?.bed, seen: this.world.toCell(p.worldX, p.worldY), id: p.id, x: p.worldX, y: p.worldY, lastX: p.worldX, lastY: p.worldY, moved: false, gx: 0, gy: 0, dist: 0, scale: 1 };
    if (tool.kind === 'seed' && this.save.settings.lastCrop !== tool.crop) SaveService.update((d) => void (d.settings.lastCrop = tool.crop));
    sfx('tap');
  }
  private liftTool(g: Gesture) {
    this.bubble?.setVisible(false);
    this.world.aim(this.save.buildings.find((b) => b.id === g.bed) ?? null);
    g.held = addHeldTool(this, g.tool!, HUD + 21);
  }
  /**
   * Инструмент проехал до точки экрана: сажает или жнёт всё, что под пальцем. Начинает со своей грядки: пузырь висит
   * над соседними, и по дороге к ней палец их не трогает.
   */
  private work(g: Gesture, x: number, y: number) {
    g.held?.setPosition(x, y);
    const to = this.world.toCell(x, y);
    if (!g.at) {
      const bed = this.save.buildings.find((b) => b.id === g.bed);
      const start = bed && F.armPoint(bed, g.seen ?? to, to);
      g.seen = to;
      if (!start) return;
      g.at = start;
      this.world.aim(null);
    }
    const from = g.at;
    g.at = to;
    for (const b of F.bedsAlong(this.save, from, to)) if (!this.useTool(g.tool!, b, { x, y: y - 60 }, true)) return this.endTool(g);
  }
  /** Одна грядка. false — амбар полон, дальше нельзя. */
  private useTool(tool: Tool, b: Building, from: { x: number; y: number }, swipe: boolean): boolean {
    if (tool.kind === 'sickle') return !F.ready(b, farmNow()) || this.collect(b.id, true) !== 'full';
    let ok = false;
    SaveService.update((d) => {
      ok = F.plant(d, b.id, tool.crop, farmNow());
      if (ok) questEvent(d, 'plant');
    });
    if (!ok) return true;
    this.got.plant++;
    sfx('plant');
    track('farm_plant', { crop: tool.crop, swipe });
    const root = this.world.sprite(b.id);
    if (root) {
      dropSeeds(this, from, this.world.toScreen(root.x, root.y - CELL / 2), HUD - 4);
      jump(this, root, 0.12);
    }
    return true;
  }
  /** Палец отпустили. Без движения — одна грядка, и пузырь перескакивает к ближайшей такой же; не дошёл — пузырь снова здесь. */
  private endTool(g: Gesture) {
    const q = this.bubble;
    const b = q && this.save.buildings.find((o) => o.id === q.bed);
    g.held?.destroy();
    this.world.aim(null);
    this.gesture = null;
    if (g.moved && !g.at) q?.setVisible(true);
    else if (!g.moved && b && q) {
      const go = this.useTool(g.tool!, b, q.grip(), false);
      const next = go && F.nearestBed(this.save, b, (o) => (q.tool === 'seed' ? !o.crop : F.ready(o, farmNow())));
      if (next) this.openBubble(next);
      else this.closeBubble();
    } else this.closeBubble();
    this.nextReward();
  }

  /** Из окна: предмет сразу выбран в стройке. */
  private carry(id: string) {
    this.enterBuild(true);
    this.select(id);
  }

  // ── Цепочки: корм, рецепты, амбар, заказы (задание 2) ─────────────────────────────────────────────────────

  private barn(at: 'barn' | 'stall') {
    const find = (type: string) => this.save.buildings.find((b) => b.type === type);
    const move = () => this.carry(find(at)!.id);
    if (at === 'barn')
      return void openBarn(this, {
        ...this.buildHooks(find('barn')?.id ?? ''),
        // Окно открыто, новые места видны в нём: тост закрыл бы цену.
        upgrade: () => ((b) => b && this.upgrade(b.id, true))(find('barn')),
        move,
        stall: find('stall') && (() => this.barn('stall')),
      });
    openStall(this, {
      move,
      sell: (g, n) => {
        let coins = 0;
        const day = dayKey(farmNow());
        const daily = Ch.dailyGood(this.save, day) === g;
        SaveService.update((d) => {
          coins = Ch.sell(d, g, n, day);
          questEvent(d, 'farmcoins', coins);
        });
        if (!coins) return;
        this.got.sold++;
        sfx('coin');
        track('goods_sell', { good: g, n, coins, daily });
      },
    });
  }

  /** Тап по голодным животным — покормить всех: корм летит из амбара. */
  private feed(id: string) {
    const was = { ...this.save.barn };
    let n = 0;
    // Урок: клевер в подарок, чтобы попробовать ускорение, — один раз.
    const gift = this.coach?.name === 'farm_intro' && !this.save.flags.lesson_gem;
    SaveService.update((d) => {
      n = Ch.feed(d, id, farmNow());
      if (!n || !gift) return;
      d.flags.lesson_gem = true;
      addGems(d, 1, 'lesson');
    });
    const root = this.world.sprite(id);
    if (!n || !root) return;
    const spent: Ch.Bag = {};
    for (const [g, k] of Object.entries(was)) if (k! > Ch.have(this.save, g as Good)) spent[g as Good] = k! - Ch.have(this.save, g as Good);
    this.flyGoods(this.barnPoint(), this.world.toScreen(root.x, root.y - CELL * 0.5), spent, () => root.active && jump(this, root, 0.1));
    sfx('place');
    track('farm_feed', { type: this.save.buildings.find((b) => b.id === id)!.type, n });
  }

  private craft(id: string, g: Good) {
    let ok = false;
    SaveService.update((d) => void (ok = Ch.craft(d, id, g, farmNow())));
    if (!ok) return void sfx('error');
    sfx('place');
    track('farm_craft', { good: g });
  }

  private orders(board: Building) {
    openOrders(this, {
      drop: (i) => {
        SaveService.update((d) => void O.dropOrder(d, i, farmNow()));
        sfx('pop');
        track('order_drop', {});
      },
      fill: (i) => this.fillOrder(board, i),
      move: () => this.carry(board.id),
    });
  }

  /** Заказ выполнен: подъезжает грузовик, ящики — в кузов, монеты — в счётчик. */
  private fillOrder(board: Building, i: number) {
    let done: ReturnType<typeof O.fillOrder> = null;
    this.flying++;
    SaveService.update((d) => {
      done = O.fillOrder(d, i, farmNow());
      if (!done) return;
      questEvent(d, 'orders');
      questEvent(d, 'farmcoins', done.coins);
    });
    const o = done as ReturnType<typeof O.fillOrder>;
    if (!o) return void this.flying--;
    this.got.order++;
    sfx('win');
    track('order_fill', { coins: o.coins, kinds: o.want.length });
    this.say(t('order_done'));
    const from = () => this.world.toScreen((board.x + 0.5) * CELL, (board.y + 0.4) * CELL);
    const pay = () => {
      this.flying--;
      this.flyCoins(from(), o.coins);
    };
    if (this.truckBusy || !motionOn()) pay();
    else {
      this.truckBusy = true;
      this.world.drive(board, (at, go) => {
        const n = Math.min(4, 1 + o.want.length);
        for (let k = 0; k < n; k++) {
          const box = addGood(this, from().x, from().y, 'crate', 74).setDepth(HUD - 5);
          flyTo(this, box, this.world.toScreen(at.x, at.y), () => {
            sfx('place');
            if (k < n - 1) return;
            pay();
            go();
            this.truckBusy = false;
          }, k * 160, 480);
        }
      });
    }
    this.cozyCheck();
    this.progress();
  }

  private barnPoint() {
    const root = ((b) => b && this.world.sprite(b.id))(this.save.buildings.find((b) => b.type === 'barn'));
    return root ? this.world.toScreen(root.x, root.y - CELL * 0.8) : { x: W / 2, y: this.toastY };
  }

  /** Товары летят (в амбар, из амбара): до четырёх значков каждого. */
  private flyGoods(from: { x: number; y: number }, to: { x: number; y: number }, bag: Ch.Bag, then?: () => void) {
    const list = Object.entries(bag).flatMap(([g, n]) => Array.from({ length: Math.min(4, n ?? 0) }, () => g as GoodPic));
    list.forEach((g, i) => {
      const o = addGood(this, from.x + ((i * 37) % 60) - 30, from.y + ((i * 23) % 40) - 20, g, 72).setDepth(HUD - 5);
      flyTo(this, o, to, () => i === list.length - 1 && then?.(), i * 70);
    });
  }

  /** Ролик: текущий цикл постройки готов сразу. */
  private hurry(id: string) {
    void Ads.showRewarded('speed_up').then((ok) => {
      if (!ok || !this.sys.isActive()) return;
      SaveService.update((d) => void F.hurry(d, id, farmNow()));
      this.puff(id, true);
      sfx('full');
    });
  }

  /** Не ждать за клевер — после подтверждения. */
  private rush(id: string) {
    const b = this.save.buildings.find((o) => o.id === id);
    if (!b) return;
    openRush(this, b, {
      more: () => this.moreGems(),
      yes: () => {
        let paid = 0;
        SaveService.update((d) => void (paid = F.rush(d, id, farmNow())));
        if (!paid) return;
        this.puff(id, true);
        sfx('full');
      },
    });
  }

  /** Собрать готовое. sickle — серпом: амбар полон — только сказать, окно не открывать. */
  private collect(id: string, sickle = false): 'ok' | 'full' | null {
    const from = this.world.bubblePoint(id) ?? { x: W / 2, y: this.toastY };
    let r: ReturnType<typeof F.collect> = null;
    let helped = false;
    SaveService.update((d) => {
      r = F.collect(d, id, farmNow());
      if (!r || r === 'full' || !r.crop) return;
      questEvent(d, 'bed');
      questEvent(d, `crop_${r.crop}`);
      helped = marketBed(d, farmNow());
    });
    const got = r as ReturnType<typeof F.collect>;
    if (!got) return null;
    if (got === 'full') {
      // Класть некуда: сразу амбар — продать лишнее или улучшить.
      sfx('error');
      this.say(t('barn_full'));
      if (!sickle) this.barn('barn');
      return 'full';
    }
    if (helped) this.say(t('market_help_got'));
    if (got.crop) this.got.bed++;
    else if (id === this.coop()?.id) {
      this.got.coop++;
      if (this.coach?.name === 'farm_intro') this.coach.mark('collect');
    }
    const root = this.world.sprite(id);
    if (root) jump(this, root, 0.1);
    sfx(got.crop ? 'harvest' : 'coin');
    track('farm_collect', { good: Object.keys(got.goods ?? {})[0] ?? '', booster: got.booster ?? '', crop: got.crop ?? '' });
    if (got.booster) {
      const icon = addIcon(this, from.x, from.y, BOOSTER_ICON[got.booster], 120).setDepth(HUD + 5);
      this.tweens.add({ targets: icon, y: from.y - 150, alpha: { from: 1, to: 0 }, duration: 1100, ease: 'Sine.Out', onComplete: () => icon.destroy() });
      sparkles(this, from.x, from.y, HUD + 6);
      this.say(t('got_booster'));
    }
    if (got.goods) {
      const barn = this.save.buildings.find((b) => b.type === 'barn');
      this.flyGoods(from, this.barnPoint(), got.goods, () => ((o) => o?.active && jump(this, o, 0.08))(barn && this.world.sprite(barn.id)));
    }
    this.cozyCheck();
    this.progress();
    return 'ok';
  }

  /** Монеты летят в счётчик; число накручивается с первой. */
  private flyCoins(from: { x: number; y: number }, coins: number, depth = HUD + 5) {
    const n = Math.min(6, 2 + Math.floor(coins / 12));
    const to = this.counters.coins.iconPoint();
    const label = this.add.text(from.x, from.y - 40, `+${coins}`, { fontFamily: FONT, fontStyle: '900', fontSize: `${TYPE.number}px`, color: '#fff6c8', stroke: '#4a2e1b', strokeThickness: 10 }).setOrigin(0.5).setDepth(depth + 1);
    this.tweens.add({ targets: label, y: from.y - 130, alpha: { from: 1, to: 0 }, duration: 1000, ease: 'Sine.Out', onComplete: () => label.destroy() });
    this.flying += n;
    for (let i = 0; i < n; i++) {
      const icon = addIcon(this, from.x + (i - n / 2) * 18, from.y + ((i * 37) % 30) - 15, 'coin', 70).setDepth(depth);
      flyTo(this, icon, to, () => {
        this.flying--;
        if (i === 0) this.counters.coins.setValue(this.save.coins - this.held, true);
        if (!this.flying) this.refresh();
      }, i * 60);
    }
  }

  private upgrade(id: string, quiet = false) {
    const b = this.save.buildings.find((o) => o.id === id);
    if (b && F.ready(b, farmNow())) this.collect(id);
    let ok = false;
    SaveService.update((d) => {
      ok = F.upgrade(d, id, farmNow());
      if (ok) questEvent(d, 'upgrade');
    });
    if (!ok || !b) return;
    this.puff(id, true);
    sfx('upgrade');
    track('building_upgrade', { type: b.type, level: b.lv });
    const now = this.save.buildings.find((o) => o.id === id);
    if (!quiet && !now?.build) this.say(t('upgraded', { name: itemName(F.typeOf(b)) }));
    this.cozyCheck();
    this.progress();
  }

  /** Порог уюта пройден — монеты летят от сердца в счётчик. */
  private cozyCheck() {
    if (this.save.cozyClaimed >= COZY_STEPS.length || F.cozy(this.save) < COZY_STEPS[this.save.cozyClaimed][0]) return;
    let got: ReturnType<typeof F.claimCozy> = null;
    this.flying++;
    SaveService.update((d) => void (got = F.claimCozy(d)));
    this.flying--;
    const r = got as ReturnType<typeof F.claimCozy>;
    if (!r) return;
    this.time.delayedCall(500, () => {
      this.flyCoins(this.counters.cozy.iconPoint(), r.coins);
      sparkles(this, this.counters.cozy.iconPoint().x, this.counters.cozy.iconPoint().y, HUD + 6);
      this.say(t('cozy_reward', { n: r.step, coins: r.coins }));
    });
    track('cozy_step', { step: r.step });
  }

  /** Пыль у предмета (поставили) или искры (улучшили). */
  private puff(id: string, gold = false) {
    const root = this.world.sprite(id);
    if (!root) return;
    const p = this.world.toScreen(root.x, root.y - (gold ? CELL : 20));
    (gold ? sparkles : dust)(this, p.x, p.y, HUD - 10);
    jump(this, root, 0.12);
    if (!gold) sfx('place');
  }

  private openPlot(p: number) {
    let ok = false;
    SaveService.update((d) => void (ok = F.openPlot(d, p)));
    if (!ok) return;
    const c = plotCell(p);
    const s = this.world.toScreen((c.x + 1.5) * CELL, (c.y + 1.5) * CELL);
    sparkles(this, s.x, s.y, HUD - 10);
    sfx('win');
    track('plot_unlock', { plot: p });
    this.say(t('plot_opened'));
  }

  // ── Магазин и расстановка ─────────────────────────────────────────────────────────────────────────────────

  private shop(tab?: ShopTab, focus?: ItemType) {
    openShop(this, this.save, { buy: (type) => this.startGhost(type), unstore: (i) => this.startGhost(F.typeOf(this.save.inventory[i]), i) }, tab, focus);
    // Урок ведёт к курятнику — он должен быть виден.
    if (this.coach?.name === 'farm_intro') (this.named('list') as ScrollList | null)?.reveal('coop');
  }

  /** Из окна постройки без подъезда: дорожка в руке у её нижнего края, ближе к главной дороге. */
  private layPath(b: Building) {
    if (F.whyNot(this.save, 'path')) return this.say(t('road_hint', { n: F.roadless(this.save).length }));
    this.world.centerOn(b.x + 1, b.y + 1, W / 2, (this.view.y + this.rowY) / 2);
    this.startGhost('path', undefined, { x: b.x + 1, y: b.y + (b.y < ROAD_Y ? F.sizeOf(b) + 0.5 : -0.5) });
  }

  private startGhost(type: ItemType, stock?: number, near?: { x: number; y: number }) {
    if (this.mode !== 'build') this.enterBuild(true);
    this.select(null);
    const mid = this.world.toCell(W / 2, (this.view.y + this.rowY) / 2);
    const c = near ?? mid;
    const at = F.findSpot(this.save, type, c.x, c.y);
    if (!at) {
      this.say(t('no_space'));
      if (this.brief) this.exitBuild();
      return;
    }
    const look = itemLook(this, type);
    const img = this.add.image(0, 0, look.key).setOrigin(look.originX, look.originY).setScale(look.scale).setAlpha(0.88);
    this.world.root.add(img);
    this.ghost = { type, stock, x: at.x, y: at.y, from: at, img };
    if (motionOn()) this.tweens.add({ targets: img, alpha: 0.65, duration: 480, yoyo: true, repeat: -1 });
    this.setGhost(at.x, at.y);
    this.buildUi.setVisible(false);
    this.placeUi.setVisible(true);
    this.syncRoad();
    // Место за краем экрана — подвинуть карту к нему.
    const s = this.world.toScreen((at.x + def(type).size / 2) * CELL, (at.y + def(type).size / 2) * CELL);
    if (s.x < this.view.x + 120 || s.x > this.view.x + this.view.w - 120 || s.y < this.view.y + 300 || s.y > this.rowY - 180) this.world.centerOn(at.x + def(type).size / 2, at.y + def(type).size / 2, W / 2, (this.view.y + this.rowY) / 2);
  }

  private setGhost(x: number, y: number) {
    const g = this.ghost;
    if (!g) return;
    const n = def(g.type).size;
    [g.x, g.y] = [x, y];
    g.img.setPosition((x + n / 2) * CELL, (y + n) * CELL).setDepth(8900);
    this.world.root.sort('depth');
    this.placeBtn.setEnabled(this.showCells(g.type, x, y));
  }

  /** Подсветить клетки под предметом (в руке или призраком покупки); true — всё свободно. */
  private showCells(type: ItemType, x: number, y: number, except?: string): boolean {
    const n = def(type).size;
    const list = Array.from({ length: n * n }, (_, i) => ({ x: x + (i % n), y: y + Math.floor(i / n), ok: F.cellFree(this.save, x + (i % n), y + Math.floor(i / n), except) }));
    this.world.showCells(list, except ? this.world.spriteOf(except) : this.ghost?.img);
    return list.every((c) => c.ok);
  }

  private endGhost() {
    if (!this.ghost) return;
    this.tweens.killTweensOf(this.ghost.img);
    this.ghost.img.destroy();
    this.ghost = null;
    this.world.showCells([]);
    this.placeUi.setVisible(false);
    this.buildUi.setVisible(true);
    this.syncTools();
    this.syncRoad();
    if (this.brief) this.exitBuild();
  }

  private placeGhost() {
    const g = this.ghost;
    if (!g) return;
    let b: Building | null = null;
    SaveService.update((d) => {
      b = g.stock === undefined ? F.buy(d, g.type, g.x, g.y, farmNow()) : F.unstore(d, g.stock, g.x, g.y, farmNow());
      if (b && g.stock === undefined && def(g.type).kind === 'deco') questEvent(d, 'deco');
    });
    const put = b as Building | null;
    if (!put) return void sfx('error');
    this.puff(put.id);
    if (g.stock === undefined) {
      sfx('buy');
      track('building_buy', { type: g.type, level: this.save.level });
      if (currency(g.type) === 'harvest') sparkles(this, W / 2, this.view.y + this.view.h / 2, HUD - 9);
    }
    // Дорожки, заборы и грядки ставят рядами: следующая — сразу рядом.
    const again = g.stock === undefined && ['path', 'fence', 'bed'].includes(def(g.type).kind) && !F.whyNot(this.save, g.type);
    const brief = this.brief;
    this.brief = false;
    this.endGhost();
    this.brief = brief;
    if (again) this.startGhost(g.type, undefined, { x: g.x + 0.5, y: g.y + 0.6 });
    else if (brief) this.exitBuild();
    this.cozyCheck();
    if (!again) this.progress();
  }

  // ── Режим стройки ─────────────────────────────────────────────────────────────────────────────────────────

  private makeBuildUi() {
    const y = this.rowY - 20;
    this.buildUi = this.add.container(0, 0).setVisible(false).setDepth(HUD);
    const tool = (x: number, icon: IconName, onClick: () => void) => {
      const b = addRoundButton(this, x, y, icon, onClick, 78);
      b.setEnabled(false);
      this.buildUi.add(b);
      return b;
    };
    this.tools = {
      turn: tool(W / 2 - 330, 'turn', () => this.flip()),
      store: tool(W / 2 - 140, 'store', () => this.selected && this.store(this.selected)),
      undo: tool(W / 2 + 50, 'undo', () => this.undoLast()),
    };
    this.doneBtn = addRoundButton(this, W / 2 + 270, y, 'check', () => this.exitBuild(), 96, 'green') as RoundButton;
    this.buildUi.add(this.doneBtn);
    this.placeUi = this.add.container(0, 0).setVisible(false).setDepth(HUD);
    this.placeBtn = addButton(this, W / 2 + 230, y, t('place'), () => this.placeGhost(), { kind: 'green', w: 440, h: 150, size: TYPE.number });
    this.placeUi.add([addButton(this, W / 2 - 250, y, t('cancel'), () => this.endGhost(), { kind: 'cream', w: 400, h: 150, size: TYPE.number }), this.placeBtn]);
  }

  private enterBuild(brief = false) {
    if (this.mode === 'build') return;
    this.mode = 'build';
    this.brief = brief;
    this.undo = [];
    this.buildBtn.setScale(1.12);
    this.world.showGrid(true);
    this.world.setQuiet(true);
    this.dogAway();
    this.tweens.killTweensOf(this.playUi);
    for (const o of this.playUi) this.tweens.add({ targets: o, alpha: 0, duration: 160 });
    this.playBtn.disableInteractive();
    this.buildUi.setVisible(true);
    this.syncTools();
    this.syncRoad();
    this.offBack = pushBack(() => (this.ghost ? this.endGhost() : this.exitBuild()));
  }

  private exitBuild() {
    if (this.mode !== 'build') return;
    this.mode = 'play';
    this.brief = false;
    if (this.ghost) this.endGhost();
    this.select(null);
    this.offBack?.();
    this.offBack = null;
    this.buildBtn.setScale(1);
    this.world.showGrid(false);
    this.world.setQuiet(false);
    this.syncRoad();
    this.buildUi.setVisible(false);
    this.placeUi.setVisible(false);
    this.tweens.killTweensOf(this.playUi);
    for (const o of this.playUi) this.tweens.add({ targets: o, alpha: 1, duration: 200 });
    this.playBtn.setInteractive({ useHandCursor: true });
    SaveService.flush();
  }

  /** Выделить предмет: зелёные клетки под ним, сам приподнят, как взятый в руку. */
  private select(id: string | null) {
    const d = this.save;
    const prev = d.buildings.find((b) => b.id === this.selected);
    if (prev) this.world.place(prev.id, prev, prev.x, prev.y);
    this.selected = id;
    const b = d.buildings.find((q) => q.id === id);
    if (b) {
      this.world.place(b.id, b, b.x, b.y, 16);
      this.showCells(F.typeOf(b), b.x, b.y, b.id);
    } else if (!this.ghost) this.world.showCells([]);
    this.syncTools();
  }

  private syncTools() {
    const b = this.save.buildings.find((q) => q.id === this.selected);
    this.tools.turn.setEnabled(!!b && F.canFlip(F.typeOf(b)));
    this.tools.store.setEnabled(!!b && !b.build && !def(F.typeOf(b)).fixed);
    this.tools.undo.setEnabled(this.undo.length > 0);
  }

  private flip() {
    const id = this.selected;
    if (!id) return;
    SaveService.update((d) => void F.flip(d, id));
    this.undo.push({ kind: 'flip', id });
    this.select(id);
  }

  /** На склад; накопленное сначала собирается. */
  private store(id: string) {
    const b = this.save.buildings.find((q) => q.id === id);
    if (!b || b.build || def(F.typeOf(b)).fixed) return;
    if (F.ready(b, farmNow())) this.collect(id);
    const was: Undo = { kind: 'store', type: b.type, lv: b.lv, x: b.x, y: b.y, flip: !!b.flip };
    this.puff(id);
    if (this.selected === id) this.select(null);
    SaveService.update((d) => void F.store(d, id, farmNow()));
    this.undo.push(was);
    this.syncTools();
    this.say(t('stored_toast', { name: itemName(F.typeOf(b)) }));
  }

  private undoLast() {
    const u = this.undo.pop();
    if (!u) return;
    this.select(null);
    let id = '';
    SaveService.update((d) => {
      if (u.kind === 'move') {
        F.move(d, u.id, u.x, u.y);
        id = u.id;
      } else if (u.kind === 'flip') {
        F.flip(d, u.id);
        id = u.id;
      } else {
        const i = d.inventory.map((q) => `${q.type}:${q.lv}`).lastIndexOf(`${u.type}:${u.lv}`);
        const b = F.unstore(d, i, u.x, u.y, farmNow());
        if (b && u.flip) F.flip(d, b.id);
        // Прошлые шаги ссылались на старый номер предмета — у вернувшегося новый.
        id = b?.id ?? '';
      }
    });
    if (id) this.select(id);
    this.syncTools();
  }

  /** Урожай и товары за победу летят от кнопки «Играть» в амбар, амбар подпрыгивает. */
  private toBarn(gain: number, goods: Ch.Bag = {}) {
    const barn = this.save.buildings.find((b) => b.type === 'barn');
    const root = barn && this.world.sprite(barn.id);
    if (!root || !motionOn() || !this.calm()) return;
    const { x, y } = this.playBtn;
    const to = this.barnPoint();
    const crops = Object.entries(goods).flatMap(([g, n]) => Array.from({ length: Math.min(3, n ?? 0) }, () => g as Good));
    const list = [...Array.from({ length: Math.min(crops.length ? 4 : 8, Math.max(3, Math.round(gain / 6))) }, () => null), ...crops.slice(0, 8)];
    list.forEach((g, i) => {
      const icon = (g ? addGood(this, x, y, g, 74) : addIcon(this, x, y, 'harvest', 78)).setDepth(HUD + 5);
      flyTo(this, icon, to, () => {
        sfx('harvest');
        if (i < list.length - 1) return;
        jump(this, root, 0.12);
        dust(this, to.x, to.y + CELL * 0.6, HUD - 10);
      }, i * 90, 620);
    });
  }

  // ── Обучение (этап 7) ─────────────────────────────────────────────────────────────────────────────────────

  private coop() {
    return this.save.buildings.find((b) => b.type === 'coop');
  }

  /** Клетки предмета на экране вместе с крышей; ушёл за край — карта подъезжает к нему. */
  private cellsRect(x: number, y: number, n: number, roof = 0.35): Rect {
    const v = this.view;
    const at = () => {
      const [a, b] = [this.world.toScreen(x * CELL, (y - n * roof) * CELL), this.world.toScreen((x + n) * CELL, (y + n) * CELL)];
      return { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
    };
    const r = at();
    if (r.x > v.x + 170 && r.x + r.w < v.x + v.w - 170 && r.y > v.y + 280 && r.y + r.h < this.rowY - 140) return r;
    this.world.centerOn(x + n / 2, y + n / 2, W / 2, (v.y + this.rowY) / 2);
    return at();
  }

  private named(name: string) {
    let hit: Phaser.GameObjects.Container | null = null;
    const walk = (o: Phaser.GameObjects.GameObject) => {
      if (o.name === name) hit = o as Phaser.GameObjects.Container;
      else if ('list' in o) (o as Phaser.GameObjects.Container).list.forEach(walk);
    };
    for (const o of this.children.list) if ((o as unknown as { depth: number }).depth === 20000) walk(o);
    return hit as Phaser.GameObjects.Container | null;
  }

  /** Обучение фермы: выбрать следующее, если сейчас ничего не идёт. */
  private teach() {
    if (this.coach) return this.coach.update();
    if (!this.settled || this.lessons <= 0 || !coachOn() || !this.calm()) return;
    if (tourDue(this.save)) return this.tour();
    const next = this.lesson();
    if (!next) return;
    this.lessons--;
    this.coach = new Coach(this, next.name, next.steps, next.finished, () => (this.coach = null), next.name === 'farm_intro');
  }

  /** Первый приход на ферму после знакомства: карта отъезжает — видно, сколько впереди земли — и возвращается к дому. */
  private tour() {
    SaveService.update((d) => void (d.flags.farm_tour = true));
    if (!motionOn()) return;
    this.touring = true;
    this.vx = this.vy = 0;
    const v = this.view;
    // Плёнка поверх всего: тап в любом месте — сразу к дому.
    const cover = this.add.zone(v.x, v.y, v.w, v.h).setOrigin(0).setDepth(19_000).setName('tour').setInteractive();
    const skip = this.world.tour(W / 2, this.homeY, () => {
      this.touring = false;
      cover.destroy();
    });
    cover.on('pointerup', skip);
  }

  /** Экран свободен: нет окон, стройки, наград, жеста и облёта. */
  private calm() {
    return this.mode === 'play' && !this.touring && !openWindows() && !this.rewarding && !this.rewards.length && !this.gesture && !this.bubble;
  }

  /** Куда рука перетаскивает предмет: ближайшее свободное место в стороне от нынешнего, тесно — самое дальнее из соседних. */
  private spare(type: ItemType, x: number, y: number, except?: string) {
    const n = def(type).size;
    let best: { x: number; y: number; r: number } | null = null;
    for (let i = x - 6; i <= x + 6; i++)
      for (let j = y - 6; j <= y + 6; j++) {
        const r = Math.hypot(i - x, j - y);
        const better = !best || (r >= n ? best.r < n || r < best.r : best.r < n && r > best.r);
        if (r && better && F.fits(this.save, type, i, j, except)) best = { x: i, y: j, r };
      }
    return best;
  }

  /** Перетащить предмет: подсвечены он сам и свободное место, рука ведёт от одного к другому. */
  private dragStep(id: string, when: () => boolean, item: () => { type: ItemType; x: number; y: number; id?: string } | null): CoachStep {
    const plan = () => {
      const a = item();
      const n = a ? def(a.type).size : 1;
      const b = a && (this.spare(a.type, a.x, a.y, a.id) ?? a);
      return a && b && { a, b, n };
    };
    return {
      id,
      text: t(`coach_${id}` as Parameters<typeof t>[0]),
      item: () => ((a) => a && { x: a.x, y: a.y, id: a.id, size: def(a.type).size })(item()),
      // Сам режим стройки — одна запись в очереди «Назад», окно поверх него — вторая.
      when: () => when() && !this.gesture && openWindows() < 2,
      hole: () => {
        const q = plan();
        if (!q) return null;
        const [x, y] = [Math.min(q.a.x, q.b.x), Math.min(q.a.y, q.b.y)];
        const [w, h] = [Math.abs(q.a.x - q.b.x) + q.n, Math.abs(q.a.y - q.b.y) + q.n];
        // Подъехать к обоим местам, потом взять точную рамку.
        this.cellsRect(x, y, Math.max(w, h), 0);
        const [p, z] = [this.world.toScreen(x * CELL, (y - 0.3) * CELL), this.world.toScreen((x + w) * CELL, (y + h) * CELL)];
        return { x: p.x, y: p.y, w: z.x - p.x, h: z.y - p.y };
      },
      path: () => {
        const q = plan();
        return q ? [q.a, q.b].map((o) => this.world.toScreen((o.x + q.n / 2) * CELL, (o.y + q.n * 0.6) * CELL)) : [];
      },
    };
  }

  /**
   * Первый заход на ферму: что здесь к чему → магазин → курятник → перетащить и поставить → стройка → покормить →
   * ускорить → собрать → обратно на уровни. Закончится, только когда игрок уйдёт на уровень.
   */
  private intro(): { name: string; steps: CoachStep[]; finished: () => boolean } {
    const c = () => this.coach!;
    const calm = () => this.calm();
    const say = (id: string) => t(`coach_${id}` as Parameters<typeof t>[0]);
    const tell = (id: string, hole: () => Rect | null, when: () => boolean = calm, done?: () => void, text = say(id)): CoachStep => ({ id, text, tap: true, when, hole, done });
    const act = (id: string, when: () => boolean, hole: () => Rect | null, text = say(id)): CoachStep => ({ id, text, when, hole });
    const cost = F.priceOf(this.save, 'coop');
    const coopRect = () => ((b) => b && this.cellsRect(b.x, b.y, 2))(this.coop()) ?? null;
    const got = () => this.got.coop > 0 || c().did('collect');
    const ripe = () => ((b) => !!b && F.ready(b, farmNow()))(this.coop());
    const hungry = () => ((b) => !!b && Ch.canFeed(this.save, b) > 0)(this.coop());
    const eating = () => !!this.coop()?.jobs?.length && !ripe();
    const site = () => !!this.coop()?.build;
    const canBuy = () => !this.coop() && this.save.harvest >= cost;
    const ghost = () => (this.ghost?.type === 'coop' ? this.ghost : null);
    /** Призрак ещё там, где появился, или встал на занятое место. */
    const drag = () => ((g) => !!g && ((g.x === g.from.x && g.y === g.from.y && !!this.spare(g.type, g.x, g.y)) || !F.fits(this.save, g.type, g.x, g.y)))(ghost());
    const lv = Math.max(this.save.farmerSeen, F.farmerLevel(this.save.farmerXp));
    return {
      name: 'farm_intro',
      steps: [
        tell('farm', () => null),
        tell('harvest', () => around(this.counters.harvest)),
        tell('coins', () => around(this.counters.coins)),
        tell('rank', () => around(this.rank.left), calm, () => this.rankGift(), t('coach_rank', { n: lv })),
        tell('cozy', () => around(this.counters.cozy)),
        act('shop', () => canBuy() && calm(), () => around(this.shopBtn)),
        act('buy', () => canBuy() && !!this.named('buy_coop'), () => around(this.named('buy_coop'))),
        this.dragStep('drag', drag, ghost),
        act('place', () => ((g) => !!g && (c().did('drag') ? F.fits(this.save, g.type, g.x, g.y) : !drag()))(ghost()) && !this.gesture, () => around(this.placeBtn)),
        tell('site', coopRect, () => site() && calm()),
        act('feed', () => hungry() && !got() && calm(), coopRect),
        tell('wait', coopRect, () => eating() && !got() && calm()),
        // Клевер на ускорение — подарок (feed): окно постройки → «Готово сейчас» → подтвердить.
        act('rush', () => eating() && !got() && this.save.gems > 0 && calm(), coopRect),
        act('rush_go', () => !!this.named('gem_rush'), () => around(this.named('gem_rush'))),
        act('rush_yes', () => !!this.named('rush_yes'), () => around(this.named('rush_yes')), say('rush_go')),
        act('collect', () => ripe() && !got() && calm(), coopRect),
        act('play', () => calm() && (got() || (this.coop() ? !site() && !eating() && !ripe() && !hungry() : !canBuy())), () => around(this.playBtn)),
      ],
      finished: () => false,
    };
  }

  /** Уровень фермера, выросший до первого захода: награда без отдельного окна — монеты летят в счётчик. */
  private rankGift() {
    let got: ReturnType<typeof claimFarmer> = null;
    this.flying++;
    SaveService.update((d) => void (got = claimFarmer(d)));
    this.flying--;
    const r = got as ReturnType<typeof claimFarmer>;
    if (!r) return;
    track('farmer_level', { level: r.level });
    this.flyCoins({ x: this.rank.left.x, y: this.rank.left.y }, r.reward.coins);
  }

  /** Второй заход: молоток → перетащить настоящую постройку → галочка. Засчитан, когда постройка сдвинута. */
  private moveLesson(): { name: string; steps: CoachStep[]; finished: () => boolean } {
    const act = (id: string, when: () => boolean, hole: () => Rect | null): CoachStep => ({ id, text: t(`coach_${id}` as Parameters<typeof t>[0]), when, hole });
    const it = () => {
      const all = this.save.buildings;
      // Курятник, а если ему некуда — любая постройка или украшение, рядом с которым есть место.
      const b = [this.coop(), ...all.filter((q) => F.sizeOf(q) === 2), ...all.filter((q) => def(F.typeOf(q)).kind === 'deco')].find((q) => q && this.spare(F.typeOf(q), q.x, q.y, q.id));
      return b ? { type: F.typeOf(b), x: b.x, y: b.y, id: b.id } : null;
    };
    const build = () => this.mode === 'build' && !this.ghost;
    return {
      name: 'move',
      steps: [
        act('build', () => !this.got.move && this.calm(), () => around(this.buildBtn)),
        this.dragStep('move', () => build() && !this.got.move, it),
        act('move_done', () => build() && this.got.move > 0 && !this.gesture && openWindows() < 2, () => around(this.doneBtn)),
      ],
      // Двигать нечего и некуда — не держим.
      finished: () => (this.got.move > 0 ? this.mode === 'play' : !this.gesture && !it()),
    };
  }

  private lesson(): { name: string; steps: CoachStep[]; finished: () => boolean } | null {
    const d = this.save;
    const c = () => this.coach!;
    const calm = () => this.calm();
    const say = (id: string) => t(`coach_${id}` as Parameters<typeof t>[0]);
    const tell = (id: string, hole: () => Rect | null, when: () => boolean = calm): CoachStep => ({ id, text: say(id), tap: true, when, hole });
    const act = (id: string, when: () => boolean, hole: () => Rect | null): CoachStep => ({ id, text: say(id), when, hole });
    if (!introDone(d)) return this.intro();
    if (!moveDone(d)) return this.moveLesson();
    if (d.level >= 3 && !tutDone('quests')) return { name: 'quests', steps: [tell('quests', () => around(this.questBtn))], finished: () => c().did('quests') };
    if (d.level >= 4 && !tutDone('garage')) return { name: 'garage', steps: [tell('garage', () => around(this.garageBtn)), tell('boosters', () => around(this.shopBtn))], finished: () => c().did('boosters') };
    if (chestsReady(d) && !d.chests && !tutDone('chest'))
      return {
        name: 'chest',
        steps: [act('chest', () => calm() && chestsReady(this.save) > 0, () => around(this.rank.chest)), act('open', () => !!this.named('chest_open'), () => around(this.named('chest_open')))],
        finished: () => this.save.chests > 0,
      };
    // Грядки: сначала серп по спелым, потом посадка по пустым — тап, затем жест из пузыря.
    const beds = (ripe: boolean) => this.save.buildings.filter((b) => b.type === 'bed' && (ripe ? F.ready(b, farmNow()) : !b.crop));
    const swipe = (ripe: boolean, tap: string, drag: string, enough: () => boolean) => {
      const spot = (b: Building): Rect => {
        const [a, z] = [this.world.toScreen(b.x * CELL, b.y * CELL), this.world.toScreen((b.x + 1) * CELL, (b.y + 1) * CELL)];
        return { x: a.x, y: a.y, w: z.x - a.x, h: z.y - a.y };
      };
      // Рука ведёт сначала к своей грядке (жест начинается с неё), дальше — каждый раз к ближайшей.
      const near = () => {
        const own = this.save.buildings.find((b) => b.id === this.bubble?.bed);
        const left = own ? beds(ripe).filter((o) => o.id !== own.id && Math.abs(o.x - own.x) + Math.abs(o.y - own.y) < 4) : [];
        const way = own ? [own] : [];
        while (left.length) {
          const at = way[way.length - 1];
          left.sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y));
          way.push(left.shift()!);
        }
        return way;
      };
      const steps: CoachStep[] = [
        act(tap, () => calm() && beds(ripe).length > 0, () => ((b) => b && this.cellsRect(b.x, b.y, 1, 0))(beds(ripe)[0]) ?? null),
        {
          ...act(drag, () => !!this.bubble && !this.gesture && !openWindows(), () => {
            const all = [this.bubble!.rect(), ...near().map(spot)];
            const [x, y] = [Math.min(...all.map((r) => r.x)), Math.min(...all.map((r) => r.y))];
            return { x, y, w: Math.max(...all.map((r) => r.x + r.w)) - x, h: Math.max(...all.map((r) => r.y + r.h)) - y };
          }),
          path: () => (this.bubble ? [this.bubble.grip(), ...near().map(spot).map((r) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 }))] : []),
        },
      ];
      return { steps, finished: () => !this.gesture && !this.bubble && (enough() || !beds(ripe).length) };
    };
    if (d.level >= 3 && beds(true).length && Ch.barnRoom(d) >= 2 && !tutDone('sickle')) return { name: 'sickle', ...swipe(true, 'beds', 'sickle', () => this.got.bed > 0) };
    if (d.level >= 3 && beds(false).length && !tutDone('plant')) return { name: 'plant', ...swipe(false, 'plant', 'sow', () => this.got.plant > 0) };
    const at = (type: string) => d.buildings.find((b) => b.type === type);
    const rectOf = (type: string) => () => ((b) => b && this.cellsRect(b.x, b.y, F.sizeOf(b)))(this.save.buildings.find((b) => b.type === type)) ?? null;
    // Рука — на товар дня: он в лавке первый.
    const sale = () => [...[Ch.dailyGood(d, dayKey(farmNow()))].flatMap((g) => g ?? []), ...GOODS].map((g) => this.named(`sell_${g}`)).find((o) => o) ?? null;
    // Доска заказов открылась: первый заказ — из того, что уже есть (до лавки: там его могли бы продать).
    if (O.ordersReady(d) && !tutDone('orders'))
      return {
        name: 'orders',
        steps: [act('orders', () => calm() && O.ordersReady(this.save) > 0, rectOf('orders')), act('order_send', () => !!this.named('order_send'), () => around(this.named('order_send')))],
        finished: () => this.got.order > 0 || !O.ordersReady(this.save),
      };
    // Лавка: в амбаре что-то лежит — продать первое.
    if (d.level >= 3 && at('stall') && Ch.barnUsed(d) >= 4 && !tutDone('sell'))
      return { name: 'sell', steps: [act('stall', calm, rectOf('stall')), act('sell', () => !!sale(), () => around(sale()))], finished: () => this.got.sold > 0 || !Ch.barnUsed(this.save) };
    // Первая долгая стройка: почему ждём и чем ускорить.
    const site = () => this.save.buildings.find((b) => B.isSite(b) && b.type !== 'coop');
    if (site() && !tutDone('site')) return { name: 'site', steps: [tell('site_time', () => ((b) => b && this.cellsRect(b.x, b.y, F.sizeOf(b)))(site()) ?? null)], finished: () => c().did('site_time') || !site() };
    // Первая переработка: сырьё есть — показать рецепт.
    const maker = () => this.save.buildings.find((b) => def(F.typeOf(b)).kind === 'craft' && !b.jobs?.length && recipesOf(b.type).some((g) => !Ch.craftWhyNot(this.save, b, g)));
    if (maker() && !tutDone('craft')) {
      const first = () => GOODS.map((g) => this.named(`craft_${g}`)).find((o) => o?.input?.enabled) ?? null;
      return {
        name: 'craft',
        steps: [act('craft', () => calm() && !!maker(), () => ((b) => b && this.cellsRect(b.x, b.y, F.sizeOf(b)))(maker()) ?? null), act('recipe', () => !!first(), () => around(first()))],
        finished: () => !maker(),
      };
    }
    // Урок «title» — прежний, про звание фермы: кто его видел, про уют уже знает.
    if (F.cozy(d) >= 30 && !tutDone('cozy') && !tutDone('title') && !d.flags.step_farm_intro_cozy) return { name: 'cozy', steps: [tell('cozy', () => around(this.counters.cozy))], finished: () => c().did('cozy') };
    const plot = d.level >= 2 && !tutDone('plot') ? d.plots.findIndex((_, p) => F.plotWhyNot(d, p) === null) : -1;
    if (plot >= 0) {
      const q = plotCell(plot);
      return { name: 'plot', steps: [tell('plot', () => this.cellsRect(q.x, q.y, 3, 0))], finished: () => c().did('plot') };
    }
    if (d.level >= 7 && !tutDone('levels')) return { name: 'levels', steps: [tell('levels', () => around(this.levelsBtn))], finished: () => c().did('levels') };
    // Временные кнопки слева: рассказ, когда они есть.
    const timed = ([['daily', 'daily'], ['market', 'market_farm']] as const).find(([k, tut]) => this.extra.has(k) && !tutDone(tut));
    if (timed) {
      const [k, tut] = timed;
      return { name: tut, steps: [tell(tut, () => ((b) => (b ? around(b) : null))(this.extra.get(k)))], finished: () => c().did(tut) || !this.extra.has(k) };
    }
    // «Ярмарка»: кнопка → что на ступени → золотая дорожка → вкладка заданий → первое задание. Кто видел прежний урок
    // (tut_pass), получает только про задания.
    if (this.passBtn && !tutDone('pass_tasks')) {
      const fresh = !tutDone('pass');
      const gold = () => this.named('pass_gold');
      const task = () => this.named(`week_${this.save.pass.tasks[0]?.id}`);
      return {
        name: 'pass_tasks',
        steps: [
          act('pass', calm, () => (this.passBtn ? around(this.passBtn) : null)),
          tell('pass_row', () => around(this.named('pass_free_1')), () => fresh && !!this.named('pass_free_1')),
          tell('pass_gold', () => around(gold()), () => fresh && !!gold()),
          act('pass_tasks', () => !!this.named('pass_tab_tasks') && !task(), () => around(this.named('pass_tab_tasks'))),
          tell('pass_task', () => around(task()), () => !!task()),
        ],
        finished: () => c().did('pass_task') || !this.passBtn,
      };
    }
    // Дорожка ускоряет работу: показываем на первой постройке без подъезда (про молоток — урок move).
    const lone = () => F.roadless(this.save)[0];
    if (d.level >= 5 && lone() && !tutDone('build')) return { name: 'build', steps: [tell('road', () => ((b) => (b ? this.cellsRect(b.x, b.y, F.sizeOf(b)) : null))(lone()))], finished: () => c().did('road') || !lone() };
    return null;
  }

  // ── Пёс ───────────────────────────────────────────────────────────────────────────────────────────────────

  /** Пёс ждёт за нижним краем экрана: стоит он на самом краю, поэтому видно только то, что выглянуло. */
  private addHelper(x: number, h: number) {
    const dog = addDog(this, x, this.dogY + h + 60, h).setDepth(HUD + 1).setVisible(false);
    this.dogOut = false;
    this.dogWait = INVITE.after;
    const come = () => this.dogOut && this.startLevel();
    if (hasArt(this, ART.dog('point'))) {
      dog.removeAll(true);
      const img = this.add.image(0, 0, artKey(ART.dog('point'))).setOrigin(0.5, 1);
      dog.add(img.setScale(h / img.height));
      img.setInteractive({ useHandCursor: true }).on('pointerup', come);
    } else if (motionOn()) this.tweens.add({ targets: dog.paw, rotation: -0.25, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    // Облачко: хвостик — к псу.
    const say = addNote(this, 0, 0, t('dog_invite')).setName('dog_say');
    const tail = this.add.graphics();
    const [l, b] = [-say.width / 2 + 26, say.height / 2 - 14];
    tail.fillStyle(OUTLINE, 1).fillTriangle(l + 4, b - 26, l + 56, b + 8, l - 30, b + 34).fillStyle(0xfff1d6, 1).fillTriangle(l + 8, b - 28, l + 50, b + 2, l - 20, b + 26);
    say.add(tail);
    say.setPosition(h * 0.46 + say.width / 2, -h - 6);
    say.setInteractive({ useHandCursor: true }).on('pointerup', come);
    dog.add(say);
    // Пёс справа и смотрит на кнопку: отражён целиком, а подпись — ещё раз, чтобы читалась.
    dog.scaleX *= -1;
    say.scaleX *= -1;
    tail.scaleX = -1;
    this.dog = dog;
  }

  /** Раз в секунду: игрок давно на ферме и ничем не занят — пёс выглядывает и зовёт на уровень, потом уходит. */
  private invite() {
    const free = this.settled && this.calm() && !this.coach && !this.quiet;
    if (this.dogOut) {
      if (!free || --this.dogWait <= 0) this.dogAway();
      return;
    }
    if (!free || --this.dogWait > 0) return;
    this.dogOut = true;
    this.dogWait = INVITE.stay;
    const y = this.dogY;
    this.tweens.killTweensOf(this.dog);
    this.dog.setVisible(true);
    if (motionOn()) {
      this.tweens.add({ targets: this.dog, y, duration: 420, ease: 'Back.Out' });
      this.call = pulse(this, this.playBtn, 0.05);
    } else this.dog.setY(y);
  }

  private dogAway() {
    if (!this.dogOut) return;
    this.dogOut = false;
    this.dogWait = INVITE.again;
    this.call?.stop();
    this.call = null;
    this.playBtn.setScale(1);
    const hidden = this.dogY + 400;
    this.tweens.killTweensOf(this.dog);
    if (motionOn()) this.tweens.add({ targets: this.dog, y: hidden, duration: 260, ease: 'Back.In', onComplete: () => this.dog.setVisible(false) });
    else this.dog.setY(hidden).setVisible(false);
  }
}
