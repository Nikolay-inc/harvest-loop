// Мир фермы (этап 5): всё, что двигается вместе с картой, — земля, дорога и река, дикая земля закрытых участков, лес по краю, предметы,
// пузыри готового, таблички участков. Лежит в одном контейнере: прокрутка и зум — его сдвиг и масштаб, интерфейс
// остаётся на месте. Правила (что где стоит) — src/farm/, здесь только рисование и перевод координат.

import Phaser from 'phaser';
import { BOOSTER_ICON } from '../data/boosters';
import { canUpgrade, def, isSeed, MAX_LEVEL, type ItemType } from '../data/buildings';
import { recipesOf } from '../data/goods';
import { buildDone, buildLeft, isSite } from '../farm/build';
import { timeText } from '../farm/time';
import { barnBlocks, canFeed, craftWhyNot, doneJobs, feedOrder, have, hungryFor, jobsOf, penOf } from '../farm/chain';
import { growTime, joinMask, ready, sizeOf, typeOf } from '../farm/farm';
import { ordersReady } from '../farm/orders';
import { BRIDGES, groupPlots, HOME, isOpen, MAP_COLS, MAP_ROWS, onEdge, plotCell, plotOffer, PLOT_CELLS, PLOT_COUNT, RIVER_Y, ROAD_Y } from '../farm/map';
import { wildOf } from '../farm/wild';
import type { Building, SaveData } from '../state/save';
import { ART, artBox, artKey, DOG_RUN, hasArt, TRUCK, TRUCK_ART, type IconName, type Animal } from './art';
import { BED_LOOK, BED_PLANTS, bedKey, PLANT } from './bedArt';
import { drawForestTree, houseChimney } from './farmArt';
import { addGood, drawPlant, type GoodPic } from './goodArt';
import { OUTLINE } from './icons';
import { CELL, itemLook, itemRise, MOUTH, mouthKey, siteLook, tileKey } from './itemArt';
import { addBadge, addDot, addIcon, drawFlower, drawTuft, labelStyle, rng } from './kit';
import { motionOn } from './motion';
import { C } from './theme';
import { driveable, Ride, RIDE, ROAD_ENDS, route, stopAt, type Dir } from '../farm/route';
import { dust } from './particles';
import { TYPE } from './typo';
import type { ViewRect } from './viewport';
import { addWild } from './wildArt';
import { BUBBLE, bubbleAt, contentBox, limits, type Box } from '../farm/edges';

/** Доворот грузовика, мс. */
const TURN_MS = 150;
/** Грузовик в клетках: длина сбоку, ширина спереди и сзади; body — какая доля картинки сверху — кузов (ниже — колёса). */
const TRUCK_SIZE = { long: 1.4, wide: 0.56, body: 0.62 } as const;
/** За сколько клеток до доски заказов появляется грузовик. */
const RUN_UP = 14;

export const ZOOM_MIN = 0.7;
export const ZOOM_MAX = 1.4;
/** Лес за краем карты, клетки: по бокам и сверху — картинками, дальше (видно только в облёте) — плиткой. */
const FAR = 9;
/** До скольких клеток за краем растёт лес картинками: столько видно за верхним рядом на самом мелком масштабе. */
const WOODS = 7;
/** Кусок карты, который показывается и прячется целиком, клетки. */
const CHUNK = 6;
/** Плашка стройки у нижнего края постройки: размер, на сколько поднята и на сколько всё же свисает. */
const SITE_PLATE = { w: 212, h: 62, lift: 6, down: 31 };
/** Улучшенная постройка чуть крупнее. */
const lookScale = (lv: number) => 1 + 0.04 * (Math.min(MAX_LEVEL, lv) - 1);
/** Просьба покормить — меньше готового. */
const bubbleR = (bed: boolean, n: number, ask?: boolean) => (bed ? BUBBLE.bed : ask || n === 1 ? BUBBLE.ask : BUBBLE.done);
/** Облёт карты, мс: отъезд, пауза, возврат. */
export const TOUR = { out: 1500, hold: 1000, back: 1200 } as const;

/** Пары цветов крон леса: светлая шапка и тёмная тень. */
const FOREST = [
  [0x5aac45, 0x347a32],
  [0x6cbd4e, 0x408d38],
  [0x4f9c40, 0x2c6a2e],
  [0x7cc756, 0x4a9a3e],
] as const;

/** Слои по глубине внутри контейнера; предметы и лес — по низу (y), то есть от −400 до 6000. */
const Z = { ground: -9000, shade: -8950, band: -8900, decal: -8800, path: -8000, grid: -7000, cells: -6900, top: 9000, cloud: 9500 } as const;

type Obj = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform & Phaser.GameObjects.Components.Depth & Phaser.GameObjects.Components.Visible;

interface Sprite {
  root: Phaser.GameObjects.Container;
  /** Вид собран для этого состояния — меняется, только когда изменилось оно. */
  sig: string;
  /** Растения грядки. */
  plants?: (Phaser.GameObjects.Image | Phaser.GameObjects.Graphics)[];
  /** Въезд с дорожки на главную дорогу. */
  mouth?: Phaser.GameObjects.Image;
  cropScale: number;
  /** Растение созрело и «дышит». */
  ripe?: boolean;
}

/** Часть карты: всё, что внутри, прячется и показывается разом. Рамка — в точках карты, с запасом на высоту картинок. */
interface Chunk {
  root: Phaser.GameObjects.Container;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Рисунок кодом, один раз запечённый в текстуру: Graphics считает свои круги и скругления заново каждый кадр, а
 * картинка — нет. Рисуется вдвое крупнее, чтобы не мылилась при приближении.
 */
function baked(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void): Phaser.GameObjects.Image {
  if (!scene.textures.exists(key)) {
    // Сдвиг — командой: место самого объекта generateTexture не учитывает.
    const g = scene.make.graphics({}, false).setScale(BAKE).translateCanvas(w / 2, h / 2);
    draw(g);
    g.generateTexture(key, w * BAKE, h * BAKE);
    g.destroy();
  }
  return scene.add.image(0, 0, key).setScale(1 / BAKE);
}
const BAKE = 2;

/** Красный оттенок предмета в руке: здесь он не встанет. */
function redden(o: Phaser.GameObjects.GameObject, on: boolean) {
  if (o instanceof Phaser.GameObjects.Container) for (const c of o.list) redden(c, on);
  else if (o instanceof Phaser.GameObjects.Image) on ? o.setTint(0xff9488) : o.clearTint();
}

export class FarmWorld {
  readonly root: Phaser.GameObjects.Container;
  private ground: Phaser.GameObjects.TileSprite | null = null;
  /** Лес, трава и дорога — кусками; дикие предметы — по закрытым участкам. */
  private chunks: Chunk[] = [];
  private wild = new Map<number, Chunk>();
  private shade: Phaser.GameObjects.Graphics;
  private decals: Chunk[] = [];
  private sprites = new Map<string, Sprite>();
  private sites = new Map<string, { root: Phaser.GameObjects.Container; bar: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text }>();
  private bubbles = new Map<string, Phaser.GameObjects.Container>();
  private noRoad = new Map<string, Phaser.GameObjects.Container>();
  private signs: Phaser.GameObjects.Container[] = [];
  private upDot: Phaser.GameObjects.Container | null = null;
  private grid: Phaser.GameObjects.Container;
  private cells: Phaser.GameObjects.Graphics;
  /** Клетки, которые мешают поставить предмет, — поверх всего. */
  private blocked: Phaser.GameObjects.Graphics;
  private reddened: Phaser.GameObjects.GameObject | null = null;
  /** Рамка вокруг грядки, с которой начинается жест. */
  private aimed: Phaser.GameObjects.Image | null = null;
  private quiet = false;
  private save: SaveData | null = null;
  private plotsSig = '';
  private signsSig = '';
  private view: ViewRect;
  scale = 1;

  constructor(private scene: Phaser.Scene, view: ViewRect) {
    this.view = view;
    if (hasArt(scene, ART.tex('grass'))) this.ground = scene.add.tileSprite(view.x + view.w / 2, view.y + view.h / 2, view.w, view.h, artKey(ART.tex('grass'))).setDepth(-100);
    else scene.add.rectangle(view.x + view.w / 2, view.y + view.h / 2, view.w, view.h, C.grass).setDepth(-100);
    this.root = scene.add.container(0, 0).setDepth(-50);
    this.shade = this.put(scene.add.graphics(), Z.shade);
    this.grid = this.put(scene.add.container(0, 0), Z.grid).setAlpha(0).setVisible(false);
    this.cells = this.put(scene.add.graphics(), Z.cells);
    this.blocked = this.put(scene.add.graphics(), Z.top - 20);
    this.road(ROAD_Y * CELL);
    this.river(RIVER_Y * CELL);
    for (const x of BRIDGES) this.bridge((x + 0.5) * CELL, RIVER_Y * CELL);
    this.woods();
    this.clouds();
    this.traffic();
  }

  private put<T extends Obj>(o: T, depth: number): T {
    this.root.add(o as unknown as Phaser.GameObjects.GameObject);
    o.setDepth(depth);
    return o;
  }

  // ── Камера ──────────────────────────────────────────────────────────────────────────────────────────────

  toWorld(x: number, y: number) {
    return { x: (x - this.root.x) / this.scale, y: (y - this.root.y) / this.scale };
  }
  toScreen(x: number, y: number) {
    return { x: this.root.x + x * this.scale, y: this.root.y + y * this.scale };
  }
  /** Клетка под точкой экрана (дробная). */
  toCell(x: number, y: number) {
    const w = this.toWorld(x, y);
    return { x: w.x / CELL, y: w.y / CELL };
  }

  /** Обычный вид: стартовая ферма ровно между колонками кнопок, под ней видны дорога и мост. */
  home(x: number, y: number) {
    this.scale = 0.86;
    this.centerOn(HOME.x, HOME.y, x, y);
  }

  /**
   * Облёт (один раз, новичку): карта плавно отъезжает вся, замирает и возвращается к дому. Вернёт «пропустить»:
   * возврат сразу. x, y — точка экрана, где потом стоит дом.
   */
  tour(x: number, y: number, done: () => void): () => void {
    const v = this.view;
    const from = { x: HOME.x, y: HOME.y, s: 0.86 };
    const all = { x: MAP_COLS / 2, y: MAP_ROWS / 2, s: v.w / ((MAP_COLS + 2.4) * CELL) };
    const backdrop = this.backdrop();
    const k = { v: 0 };
    const mid = { x: v.x + v.w / 2, y: v.y + v.h / 2 };
    const show = () => {
      const q = Phaser.Math.Easing.Sine.InOut(k.v);
      // Масштаб — по степеням: отъезд кажется равномерным.
      const s = from.s * (all.s / from.s) ** q;
      const c = { x: from.x + (all.x - from.x) * q, y: from.y + (all.y - from.y) * q };
      this.set(x + (mid.x - x) * q - c.x * CELL * s, y + (mid.y - y) * q - c.y * CELL * s, s);
    };
    this.setQuiet(true);
    let over = false;
    const end = () => {
      if (over) return;
      over = true;
      this.scene.tweens.killTweensOf(k);
      backdrop.forEach((o) => o.destroy());
      this.setQuiet(false);
      this.home(x, y);
      done();
    };
    this.scene.tweens.chain({
      targets: k,
      tweens: [
        { v: 1, duration: TOUR.out, ease: 'Linear', onUpdate: show },
        { v: 0, duration: TOUR.back, delay: TOUR.hold, ease: 'Linear', onUpdate: show },
      ],
      onComplete: end,
    });
    return end;
  }

  /** Сплошной лес выше и ниже карты: при обычном масштабе туда не заглянуть. */
  private backdrop(): Phaser.GameObjects.TileSprite[] {
    const s = this.scene;
    const key = 'fx:woods';
    const size = 512;
    if (!s.textures.exists(key)) {
      const art = hasArt(s, ART.map('forest_plot'));
      if (!art) this.treeTextures();
      const src = s.textures.get(art ? artKey(ART.map('forest_plot')) : 'fx:tree0').getSourceImage() as HTMLImageElement;
      const tex = s.textures.createCanvas(key, size, size)!;
      const ctx = tex.getContext();
      ctx.fillStyle = '#3f7a2c';
      ctx.fillRect(0, 0, size, size);
      const r = rng(23);
      const rows = Array.from({ length: 6 }, (_, row) => Array.from({ length: 4 }, (_, i) => ({ x: i * 128 + (row % 2) * 64 + (r() - 0.5) * 44, y: ((row + 1) * size) / 6 + (r() - 0.5) * 26, w: 200 + r() * 50 })));
      // Ряды — сверху вниз, начиная с прошлой плитки и кончая следующей: на стыке ближние деревья так же закрывают дальние.
      for (let k = -3; k < 10; k++)
        for (const t of rows[(k + 6) % 6])
          for (const dx of [-size, 0, size]) {
            const h = (t.w * src.height) / src.width;
            ctx.drawImage(src, t.x + dx - t.w / 2, t.y + Math.floor(k / 6) * size - h / 2, t.w, h);
          }
      tex.refresh();
    }
    const w = (MAP_COLS + FAR * 2 + 20) * CELL;
    const h = 60 * CELL;
    return [(0.4 - WOODS) * CELL - h / 2, (MAP_ROWS + WOODS - 0.4) * CELL + h / 2].map((y) => this.put(s.add.tileSprite((MAP_COLS * CELL) / 2, y, w, h, key).setTileScale(1.45), Z.band + 5));
  }

  /** Поставить карту: левый верх контейнера и масштаб — в пределах, где ничто не прячется под панелями. */
  moveTo(x: number, y: number, scale = this.scale, loose = false) {
    this.scale = Phaser.Math.Clamp(scale, ZOOM_MIN, ZOOM_MAX);
    const l = limits(this.frame(), this.content, this.scale);
    if (loose) {
      // Свободного места стало меньше (пёс ушёл, стройка кончилась), а карта уже за пределом: не дёргаем, только не дальше.
      [l.x0, l.x1] = [Math.min(l.x0, this.root.x), Math.max(l.x1, this.root.x)];
      [l.y0, l.y1] = [Math.min(l.y0, this.root.y), Math.max(l.y1, this.root.y)];
    }
    this.set(Phaser.Math.Clamp(x, l.x0, l.x1), Phaser.Math.Clamp(y, l.y0, l.y1), this.scale);
  }
  /** Свободное место экрана между панелями: до упора прокрученная карта целиком внутри него. */
  private frame: () => Box = () => ({ x0: this.view.x, y0: this.view.y, x1: this.view.x + this.view.w, y1: this.view.y + this.view.h });
  setFrame(frame: () => Box) {
    this.frame = frame;
  }
  /** Земля и всё, что из неё торчит: крыши, пузыри, плашки строек. */
  private content: Box = contentBox(MAP_COLS, MAP_ROWS, CELL, []);
  private rises = new Map<ItemType, number>();
  private measure(d: SaveData) {
    const rise = (t: ItemType) => {
      let up = this.rises.get(t);
      if (up === undefined) this.rises.set(t, (up = itemRise(this.scene, t)));
      return up;
    };
    this.content = contentBox(MAP_COLS, MAP_ROWS, CELL, d.buildings.map((b) => {
      const t = typeOf(b);
      const grows = canUpgrade(t);
      return { x: b.x, y: b.y, n: sizeOf(b), up: rise(t) * lookScale(b.lv), down: grows ? SITE_PLATE.down : 0, bubble: grows || ['bed', 'trade'].includes(def(t).kind), bed: t === 'bed' };
    }));
  }
  private set(x: number, y: number, scale: number) {
    const v = this.view;
    this.scale = scale;
    this.root.setPosition(x, y).setScale(scale);
    this.ground?.setTileScale(this.scale).setTilePosition((v.x - this.root.x) / this.scale, (v.y - this.root.y) / this.scale);
    this.cull();
  }
  pan(dx: number, dy: number) {
    this.moveTo(this.root.x + dx, this.root.y + dy, this.scale, true);
  }
  /** Зум вокруг точки экрана. */
  zoomAt(x: number, y: number, scale: number) {
    const w = this.toWorld(x, y);
    const k = Phaser.Math.Clamp(scale, ZOOM_MIN, ZOOM_MAX);
    this.moveTo(x - w.x * k, y - w.y * k, k);
  }
  /** Показать клетку в точке экрана. */
  centerOn(cx: number, cy: number, x: number, y: number) {
    this.moveTo(x - cx * CELL * this.scale, y - cy * CELL * this.scale);
  }

  /**
   * На экране — только видимое: земля, лес и дикие участки прячутся кусками, предметы и пузыри — по одному. Кусок
   * сравнивается своей рамкой, поэтому сотни деревьев за краем не стоят ничего.
   */
  private cull() {
    const a = this.toWorld(this.view.x, this.view.y);
    const b = this.toWorld(this.view.x + this.view.w, this.view.y + this.view.h);
    const chunk = (c: Chunk) => c.root.setVisible(c.x1 > a.x && c.x0 < b.x && c.y1 > a.y && c.y0 < b.y);
    this.chunks.forEach(chunk);
    this.decals.forEach(chunk);
    this.wild.forEach(chunk);
    const m = CELL * 3.2;
    this.sees = (o) => o.x > a.x - m && o.x < b.x + m && o.y > a.y - m && o.y < b.y + m;
    for (const s of this.sprites.values()) s.root.setVisible(this.sees(s.root));
    for (const c of this.bubbles.values()) c.setVisible(!this.quiet && this.sees(c));
    for (const c of this.sites.values()) c.root.setVisible(!this.quiet && this.sees(c.root));
    for (const c of this.noRoad.values()) c.setVisible(this.sees(c));
    for (const c of this.grid.list as Phaser.GameObjects.Image[]) c.setVisible(this.sees(c));
    this.cover();
  }
  /** Точка карты на экране или рядом с ним. */
  private sees: (o: { x: number; y: number }) => boolean = () => true;

  /** Кусок карты с рамкой в клетках; up — запас сверху и по бокам на картинки, которые выше своих клеток. */
  private chunk(x: number, y: number, w: number, h: number, depth: number, up = 1): Chunk {
    return { root: this.put(this.scene.add.container(0, 0), depth), x0: (x - up) * CELL, y0: (y - up) * CELL, x1: (x + w + up) * CELL, y1: (y + h + up) * CELL };
  }

  /** Кнопки интерфейса на экране: табличка под кнопкой прячется — иначе тап по ней попал бы в кнопку. */
  private under: () => { x: number; y: number; w: number; h: number }[] = () => [];
  setCover(rects: () => { x: number; y: number; w: number; h: number }[]) {
    this.under = rects;
    this.cover();
  }
  private cover() {
    if (!this.signs.length) return;
    const list = this.quiet ? [] : this.under();
    for (const s of this.signs) {
      const p = this.toScreen(s.x, s.y);
      const [w, h] = [(s.width / 2) * this.scale * s.scaleX, (s.height / 2) * this.scale * s.scaleY];
      s.setVisible(!this.quiet && this.sees(s) && !list.some((r) => p.x + w > r.x && p.x - w < r.x + r.w && p.y + h > r.y && p.y - h < r.y + r.h));
    }
  }

  // ── Земля ───────────────────────────────────────────────────────────────────────────────────────────────

  /** Дорога: полотно с тёмной кромкой, поверх края — неровная трава, посередине — следы колёс. */
  private road(y: number) {
    const s = this.scene;
    const x0 = -FAR * CELL;
    const w = (MAP_COLS + FAR * 2) * CELL;
    const [top, h] = [y + 12, CELL - 16];
    const g = this.put(s.add.graphics(), Z.band);
    g.fillStyle(0x8a7a5c, 1).fillRect(x0, top - 5, w, h + 10);
    g.fillStyle(0xb9ab92, 1).fillRect(x0, top, w, h);
    if (hasArt(s, ART.tex('road'))) this.put(s.add.tileSprite(x0 + w / 2, top + h / 2, w, h, artKey(ART.tex('road'))).setTileScale(0.45), Z.band + 1);
    // Колеи, камешки и неровный край травы — запечённым куском в восемь клеток: через один он отражён, повтора не видно.
    const part = 8 * CELL;
    const tall = CELL + 40;
    const mid = y + CELL / 2;
    const n = Math.ceil(w / part);
    for (let i = 0; i < n; i++) {
      const img = baked(s, 'fx:roadside', part, tall, (o) => {
        const [t, x] = [top - mid, -part / 2];
        o.fillStyle(0x6b5a44, 0.16).fillRect(x, t + h * 0.24, part, h * 0.14).fillRect(x, t + h * 0.62, part, h * 0.14);
        const r = rng(17);
        for (let k = 0; k < 6; k++) o.fillStyle(r() < 0.5 ? 0x8f8069 : 0xe2d7c2, 0.7).fillEllipse(x + 20 + r() * (part - 40), t + 14 + r() * (h - 28), 9 + r() * 9, 6 + r() * 5);
        for (const edge of [t - 3, t + h + 3]) {
          for (let q = 0; q < part; q += 24 + r() * 20) {
            const [dark, dy, rx, ry] = [r() < 0.5, (r() - 0.5) * 6, 30 + r() * 26, 13 + r() * 9];
            // Кочка на стыке кусков дорисована с обоих концов.
            for (const dx of [-part, 0, part]) o.fillStyle(dark ? C.grass : C.grassDark, 1).fillEllipse(x + q + dx, edge + dy, rx, ry);
          }
        }
      });
      const c = this.chunk(-FAR + i * 8, y / CELL, 8, 1, Z.band + 2, 0.5);
      c.root.add(img.setPosition(x0 + (i + 0.5) * part, mid).setFlipX(i % 2 === 1));
      this.chunks.push(c);
    }
  }

  private river(y: number) {
    const s = this.scene;
    const x0 = -FAR * CELL;
    const w = (MAP_COLS + FAR * 2) * CELL;
    const g = this.put(s.add.graphics(), Z.band);
    g.fillStyle(0xd9c28a, 1).fillRect(x0, y + 6, w, CELL - 8);
    g.fillStyle(0x2f86b8, 1).fillRect(x0, y + 18, w, CELL - 32);
    if (hasArt(s, 'tiles/tex_water')) {
      const water = this.put(s.add.tileSprite(x0 + w / 2, y + CELL / 2 + 2, w, CELL - 38, artKey('tiles/tex_water')).setTileScale(1.1), Z.band + 1);
      // Течение: плитка 512 px уходит ровно на свою ширину — повтора не видно.
      if (motionOn()) s.tweens.add({ targets: water, tilePositionX: -512, duration: 60_000, repeat: -1 });
    } else {
      g.fillStyle(0x4fb4e0, 1).fillRect(x0, y + 24, w, CELL - 42);
      const r = rng(9);
      for (let i = 0; i < 70; i++) g.fillStyle(0xbfeaff, 0.7).fillEllipse(x0 + r() * w, y + 34 + r() * (CELL - 68), 30 + r() * 46, 6);
    }
  }

  /** Мост лежит поверх дорожек: они заходят под его край. */
  private bridge(x: number, y: number) {
    const s = this.scene;
    if (hasArt(s, 'map/bridge')) {
      const img = this.put(s.add.image(x, y + CELL / 2, artKey('map/bridge')), Z.path + 1);
      // Картинка вытянута вверх (2,4 : 1), а река — в одну клетку: сжимаем по высоте, берега с запасом под опоры.
      img.setDisplaySize(CELL * 1.25, CELL * 1.62);
      return;
    }
    const g = this.put(s.add.graphics(), Z.path + 1);
    const w = CELL * 1.05;
    const [t, h] = [y - 14, CELL + 28];
    g.fillStyle(0x1d3a12, 0.25).fillRect(x - w / 2 + 6, t + 10, w, h);
    g.fillStyle(OUTLINE, 1).fillRect(x - w / 2, t, w, h);
    for (let i = 0; i < 7; i++) g.fillStyle(i % 2 ? 0xd99b55 : 0xcb8b48, 1).fillRect(x - w / 2 + 4, t + 3 + (i * (h - 4)) / 7, w - 8, (h - 4) / 7 - 3);
    for (const k of [-1, 1]) {
      const rx = x + k * (w / 2);
      g.fillStyle(OUTLINE, 1).fillRoundedRect(rx - 11, t - 10, 22, h + 20, 8);
      g.fillStyle(0xb9793f, 1).fillRoundedRect(rx - 7, t - 6, 14, h + 12, 6);
      for (const py of [t - 8, t + h - 8]) {
        g.fillStyle(OUTLINE, 1).fillCircle(rx, py + 8, 17);
        g.fillStyle(0xf0c080, 1).fillCircle(rx, py + 8, 13);
      }
    }
  }

  /** Живая трава: пучки и цветы на открытой земле, у границы с дикой — гуще (маленькие картинки — их дёшево прятать за краем экрана). */
  private grass(plots: readonly boolean[]) {
    for (const c of this.decals) c.root.destroy();
    const cells = new Map<string, Chunk>();
    const add = (x: number, y: number, key: string, k: number) => {
      const [i, j] = [Math.floor(x / CHUNK), Math.floor(y / CHUNK)];
      let c = cells.get(`${i}:${j}`);
      if (!c) cells.set(`${i}:${j}`, (c = this.chunk(i * CHUNK, j * CHUNK, CHUNK, CHUNK, Z.decal, 0.4)));
      c.root.add(this.scene.add.image(x * CELL, y * CELL, key).setScale(k));
    };
    const keys = ['tuft', 'flower0', 'flower1', 'flower2'].map((k) => `fx:${k}`);
    if (!this.scene.textures.exists(keys[0])) {
      const g = this.scene.make.graphics({}, false);
      drawTuft(g, 20, 32, 22, C.grassDark);
      g.generateTexture(keys[0], 40, 36);
      [0xffffff, 0xff8fb1, 0xffd23f].forEach((c, i) => {
        g.clear();
        drawFlower(g, 16, 16, 13, c);
        g.generateTexture(keys[i + 1], 32, 32);
      });
      g.destroy();
    }
    const rand = rng(21);
    for (let i = 0; i < 1.2 * MAP_COLS * MAP_ROWS; i++) {
      const [x, y, k, f] = [rand() * MAP_COLS, rand() * MAP_ROWS, rand(), rand()];
      if (!isOpen(plots, Math.floor(x), Math.floor(y))) continue;
      add(x, y, k < 0.7 ? keys[0] : keys[1 + Math.floor(f * 3)], 0.8 + f * 0.4);
    }
    // Граница открытой и дикой земли — неровная: по ней пучки травы.
    for (let y = 0; y < MAP_ROWS; y++)
      for (let x = 0; x < MAP_COLS; x++)
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          if (y === ROAD_Y || y === RIVER_Y || y + dy === ROAD_Y || isOpen(plots, x, y) === isOpen(plots, x + dx, y + dy)) continue;
          for (let i = 0; i < 4; i++) {
            const [a, b] = [(i + rand()) / 4, (rand() - 0.5) * 0.12];
            add(x + (dx ? 1 + b : a), y + (dy ? 1 + b : a), keys[rand() < 0.88 ? 0 : 1], 0.8 + rand() * 0.5);
          }
        }
    this.decals = [...cells.values()];
  }

  // ── Дикая земля, лес, таблички, сетка ───────────────────────────────────────────────────────────────────

  /** Земля изменилась (открыли участок): трава, дикая земля, сетка. */
  setLand(d: SaveData) {
    const sig = d.plots.map(Number).join('');
    if (sig === this.plotsSig) return;
    const first = !this.plotsSig;
    this.plotsSig = sig;
    this.grass(d.plots);
    this.drawShade(d.plots);
    this.drawGrid(d.plots);
    for (let p = 0; p < PLOT_COUNT; p++) {
      if (!d.plots[p] && !this.wild.has(p)) this.grow(p);
      else if (d.plots[p] && this.wild.has(p)) this.clear(p, !first);
    }
  }

  /** Закрытая земля и всё за краем карты чуть темнее. */
  private drawShade(plots: readonly boolean[]) {
    const g = this.shade.clear().fillStyle(0x14300c, 0.15);
    const far = 9;
    g.fillRect(-far * CELL, -far * CELL, (MAP_COLS + far * 2) * CELL, far * CELL).fillRect(-far * CELL, MAP_ROWS * CELL, (MAP_COLS + far * 2) * CELL, far * CELL);
    g.fillRect(-far * CELL, 0, far * CELL, MAP_ROWS * CELL).fillRect(MAP_COLS * CELL, 0, far * CELL, MAP_ROWS * CELL);
    for (let p = 0; p < PLOT_COUNT; p++) {
      const c = plotCell(p);
      if (!plots[p]) g.fillRect(c.x * CELL, c.y * CELL, PLOT_CELLS * CELL, PLOT_CELLS * CELL);
    }
  }

  private grow(p: number) {
    const c = plotCell(p);
    // Участок — один слой по своему нижнему краю: на закрытой земле больше ничего не стоит.
    const w = this.chunk(c.x, c.y, PLOT_CELLS, PLOT_CELLS, (c.y + PLOT_CELLS) * CELL - 1, 1.6);
    const things = wildOf(p).sort((a, b) => a.y - b.y);
    w.root.add(things.map((o) => addWild(this.scene, o.kind, (c.x + o.x) * CELL, (c.y + o.y) * CELL, o.k, o.flip)));
    this.wild.set(p, w);
  }

  /** Участок расчищен: деревья и пни исчезают по одному, каждое — с облачком пыли. */
  private clear(p: number, show: boolean) {
    const { root } = this.wild.get(p)!;
    this.wild.delete(p);
    if (!show || !motionOn()) return root.destroy();
    root.setVisible(true);
    const list = root.list as Phaser.GameObjects.Image[];
    this.scene.time.delayedCall(list.length * 90 + 400, () => root.destroy());
    list.slice().forEach((img, i) => {
      this.scene.tweens.add({
        targets: img,
        scaleX: img.scaleX * 1.15,
        scaleY: 0,
        duration: 220,
        delay: i * 90,
        ease: 'Back.In',
        onComplete: () => {
          const at = this.toScreen(img.x, img.y - 20);
          dust(this.scene, at.x, at.y, -40);
          img.setVisible(false);
        },
      });
    });
  }

  /** Плотный лес — узкой рамкой по краю карты; дорога и река уходят сквозь него. */
  private woods() {
    const art = hasArt(this.scene, ART.map('forest_plot'));
    const step = art ? 1.5 : 0.95;
    if (!art) this.treeTextures();
    const edge = art ? 0.85 : 0.5;
    let row = 0;
    for (let y = -WOODS; y <= MAP_ROWS + WOODS; y += step * 0.8, row++) {
      const line = new Map<number, { img: Phaser.GameObjects.Image; depth: number }[]>();
      for (let x = -WOODS + (row % 2) * step * 0.5; x <= MAP_COLS + WOODS; x += step) {
        const rand = rng(Math.round((x + 40) * 97 + (y + 40) * 7919));
        const px = x + (rand() - 0.5) * 0.5;
        const py = y + (rand() - 0.5) * 0.4;
        if (px > -edge && px < MAP_COLS + edge && py > -edge && py < MAP_ROWS + edge + (art ? 0.3 : 0.9)) continue;
        if (py > ROAD_Y - (art ? 1 : 0.1) && py < ROAD_Y + (art ? 3.1 : 2.5)) continue;
        const img = this.scene.add.image(px * CELL, py * CELL, art ? artKey(ART.map('forest_plot')) : `fx:tree${Math.floor(rand() * 4)}`);
        if (art) img.setScale((2.4 * CELL * (0.9 + rand() * 0.2)) / img.width).setFlipX(rand() < 0.5);
        else img.setOrigin(0.5, 0.92).setScale(0.9 + rand() * 0.3);
        const at = Math.floor(px / CHUNK);
        line.set(at, [...(line.get(at) ?? []), { img, depth: py * CELL + (art ? img.displayHeight * 0.4 : 0) }]);
      }
      // Ряд деревьев — кусками: внутри ближние поверх дальних, весь кусок — по среднему.
      for (const [i, list] of line) {
        const c = this.chunk(i * CHUNK, y, CHUNK, 0, list.reduce((s, o) => s + o.depth, 0) / list.length, 1.8);
        c.root.add(list.sort((a, b) => a.depth - b.depth).map((o) => o.img));
        this.chunks.push(c);
      }
    }
  }

  private treeTextures() {
    FOREST.forEach(([light, dark], i) => {
      const key = `fx:tree${i}`;
      if (this.scene.textures.exists(key)) return;
      const g = this.scene.make.graphics({}, false);
      drawForestTree(g, 80, 158, 62, light, dark);
      g.generateTexture(key, 160, 172);
      g.destroy();
    });
  }

  /** Сетка стройки: светлые линии клеток с тёмной тенью; границ участков нет (план: «Два режима фермы»). */
  private drawGrid(plots: readonly boolean[]) {
    this.grid.removeAll(true);
    const size = PLOT_CELLS * CELL;
    for (let p = 0; p < PLOT_COUNT; p++) {
      if (!plots[p]) continue;
      const c = plotCell(p);
      const odd = (c.x + c.y) % 2;
      const img = baked(this.scene, `fx:grid${odd}`, size, size, (g) => {
        for (let y = 0; y < PLOT_CELLS; y++)
          for (let x = 0; x < PLOT_CELLS; x++) {
            const [px, py] = [x * CELL - size / 2, y * CELL - size / 2];
            if ((x + y + odd) % 2 === 0) g.fillStyle(0xffffff, 0.08).fillRect(px, py, CELL, CELL);
            g.lineStyle(6, 0x1e3a12, 0.16).strokeRect(px + 3, py + 5, CELL - 6, CELL - 6);
            g.lineStyle(4, 0xffffff, 0.6).strokeRect(px + 3, py + 3, CELL - 6, CELL - 6);
          }
      });
      this.grid.add(img.setPosition(c.x * CELL + size / 2, c.y * CELL + size / 2));
    }
  }
  showGrid(on: boolean) {
    this.scene.tweens.killTweensOf(this.grid);
    if (on) this.grid.setVisible(true);
    this.scene.tweens.add({ targets: this.grid, alpha: on ? 1 : 0, duration: 200, onComplete: () => this.grid.setVisible(on) });
  }

  /**
   * Клетки под предметом. Встаёт — все зелёные; мешает хоть одна — все красные, предмет в руке краснеет, а помеха
   * подсвечена поверх: сама занятая клетка спрятана под тем, что на ней стоит.
   */
  showCells(list: { x: number; y: number; ok: boolean }[], held?: Phaser.GameObjects.GameObject) {
    const bad = list.some((c) => !c.ok);
    const g = this.cells.clear();
    const top = this.blocked.clear();
    for (const c of list) {
      g.fillStyle(bad ? 0xf0483e : 0x6fe05a, bad ? 0.85 : 0.6).fillRoundedRect(c.x * CELL + 3, c.y * CELL + 3, CELL - 6, CELL - 6, 14);
      g.lineStyle(5, 0xffffff, 0.9).strokeRoundedRect(c.x * CELL + 5, c.y * CELL + 5, CELL - 10, CELL - 10, 12);
      if (!c.ok) {
        top.fillStyle(0xf0483e, 0.45).fillRoundedRect(c.x * CELL + 3, c.y * CELL + 3, CELL - 6, CELL - 6, 14);
        top.lineStyle(6, 0xd9382c, 1).strokeRoundedRect(c.x * CELL + 5, c.y * CELL + 5, CELL - 10, CELL - 10, 12);
      }
    }
    const next = bad && held ? held : null;
    if (next === this.reddened) return;
    if (this.reddened?.active) redden(this.reddened, false);
    if (next) redden(next, true);
    this.reddened = next;
  }
  /** Отсюда начинать жест: рамка вокруг клетки мягко пульсирует; null — убрать. */
  aim(b: { x: number; y: number } | null) {
    this.aimed?.destroy();
    this.aimed = null;
    if (!b) return;
    const img = baked(this.scene, 'fx:aim', CELL + 56, CELL + 56, (g) => {
      for (const [w, a] of [[44, 0.2], [32, 0.35], [20, 1]] as const) g.lineStyle(w, 0xffb81f, a).strokeRoundedRect(-CELL / 2 - 2, -CELL / 2 - 2, CELL + 4, CELL + 4, 18);
      g.lineStyle(6, 0xfffdf0, 1).strokeRoundedRect(-CELL / 2 - 2, -CELL / 2 - 2, CELL + 4, CELL + 4, 18);
    });
    this.aimed = this.put(img.setPosition((b.x + 0.5) * CELL, (b.y + 0.5) * CELL).setName('aim'), Z.top - 10);
    this.sort();
    if (motionOn()) this.scene.tweens.add({ targets: img, scale: img.scale * 1.1, alpha: { from: 1, to: 0.65 }, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    img.once('destroy', () => this.scene.tweens?.killTweensOf(img));
  }

  /** Картинка предмета — чтобы покрасить, пока он в руке. */
  spriteOf(id: string) {
    return this.sprites.get(id)?.root;
  }

  /**
   * Таблички у закрытых участков рядом с открытой землёй: цена или «с N-го уровня». У соседей с одинаковой подписью —
   * одна на всех, посередине. Тап ловит сцена (по клетке участка).
   */
  setSigns(d: SaveData, label: (p: number) => { icon: IconName; text: string; dim: boolean; dot: boolean }) {
    // Только то, что уже продаётся: с какого уровня остальное — подсказкой по тапу.
    const edge = d.plots.flatMap((_, p) => (onEdge(d.plots, p) && d.level >= plotOffer(d.plots, p).level ? [p] : []));
    const sig = edge.map((p) => `${p}:${Object.values(label(p)).join()}`).join(';');
    if (sig === this.signsSig) return;
    this.signsSig = sig;
    for (const s of this.signs) s.destroy();
    this.signs = groupPlots(edge, (p) => label(p).text).map((group) => {
      const mid = group.map((p) => ((c) => ({ x: c.x + PLOT_CELLS / 2, y: c.y + PLOT_CELLS / 2 }))(plotCell(p)));
      const at = { x: mid.reduce((s, c) => s + c.x, 0) / mid.length, y: mid.reduce((s, c) => s + c.y, 0) / mid.length };
      // Группа уголком: середина может попасть на чужую землю — тогда на ближайший свой участок.
      const far = (c: { x: number; y: number }) => Math.hypot(c.x - at.x, c.y - at.y);
      const near = mid.reduce((a, b) => (far(b) < far(a) ? b : a));
      const l = label(group[0]);
      const p = far(near) > PLOT_CELLS / 2 + 0.01 ? near : at;
      const sign = this.board(p.x * CELL, p.y * CELL, l.icon, l.text, 0.8).setAlpha(l.dim ? 0.88 : 1);
      if (group.some((q) => label(q).dot)) sign.add(addDot(this.scene, sign.width / 2 - 8, -sign.height / 2 + 6));
      return sign;
    });
    this.cover();
    this.sort();
  }

  /** Деревянная доска со значком и подписью. */
  private board(x: number, y: number, icon: IconName, text: string, k = 1): Phaser.GameObjects.Container {
    const s = this.scene;
    const c = s.add.container(x, y);
    const label = s.add.text(0, 0, text, labelStyle(TYPE.body)).setOrigin(0, 0.5).setAlign('center');
    const w = label.width + (text ? 118 : 100);
    const h = Math.max(84, label.height + 34);
    label.setX(-w / 2 + 84);
    const g = s.add.graphics();
    g.fillStyle(OUTLINE, 1).fillRoundedRect(-14, h / 2 - 10, 28, 62, 6);
    g.fillStyle(0x9a5a2a, 1).fillRoundedRect(-9, h / 2 - 10, 18, 57, 4);
    g.fillStyle(0x000000, 0.25).fillRoundedRect(-w / 2, -h / 2 + 8, w, h, 20);
    g.fillStyle(OUTLINE, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 20);
    g.fillStyle(0xa8642c, 1).fillRoundedRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 16);
    g.fillStyle(0xe2ad6b, 1).fillRoundedRect(-w / 2 + 10, -h / 2 + 9, w - 20, h - 24, 12);
    g.fillStyle(0xffffff, 0.25).fillRoundedRect(-w / 2 + 20, -h / 2 + 12, w - 40, 9, 4);
    c.add([g, addIcon(s, text ? -w / 2 + 46 : 0, -2, icon, 66), label]);
    c.setScale(k).setSize(w, h);
    return this.put(c, Z.top);
  }

  // ── Предметы ────────────────────────────────────────────────────────────────────────────────────────────

  /** Привести предметы к сохранению: появились, исчезли, передвинулись, изменили вид. held — их двигает рука. */
  sync(d: SaveData, now: number, held?: string) {
    this.save = d;
    this.measure(d);
    const alive = new Set(d.buildings.map((b) => b.id));
    for (const [id, s] of this.sprites) {
      if (alive.has(id)) continue;
      this.scene.tweens.killTweensOf(s.root);
      s.root.destroy();
      this.sprites.delete(id);
    }
    for (const b of d.buildings) {
      const kind = def(typeOf(b)).kind;
      const mask = kind === 'path' || kind === 'fence' ? joinMask(d, b) : 0;
      const site = isSite(b) ? (buildDone(b, now) < 0.5 ? 1 : 2) : 0;
      const sig = `${site}:${b.type}:${b.lv}:${b.crop ?? ''}:${b.flip ? 1 : 0}:${mask}${kind === 'path' && b.y + 1 === ROAD_Y ? ':road' : ''}`;
      let s = this.sprites.get(b.id);
      if (!s || s.sig !== sig) {
        s?.root.destroy();
        s = site ? this.buildSite(b, site, sig) : this.build(b, mask, sig);
        this.sprites.set(b.id, s);
      }
      // Животные едят, только пока накормлены.
      s.root.setData('busy', jobsOf(b).some((j) => j.end > now));
      if (b.id !== held) this.place(b.id, b, b.x, b.y);
      if (s.plants && isSeed(b.crop)) {
        // Росток растёт от трети до трёх четвертей и стоит неподвижно; созрел — полный размер и мягко «дышит».
        const k = Phaser.Math.Clamp((now - b.t0) / growTime(b), 0, 1);
        if (k < 1) {
          if (s.ripe) this.scene.tweens.killTweensOf(s.plants);
          s.ripe = false;
          for (const o of s.plants) o.setScale(s.cropScale * (0.35 + 0.4 * k)).setAlpha(0.9);
        } else if (!s.ripe) {
          s.ripe = true;
          for (const o of s.plants) o.setScale(s.cropScale).setAlpha(1);
          this.breathe(s.plants, s.cropScale, (b.x + b.y) * 110);
        }
      }
    }
    this.syncBubbles(d, now);
    this.syncSites(d, now);
    this.sort();
    this.cull();
  }

  /** Поставить картинку предмета на клетку (дробную — пока тащат). */
  place(id: string, b: { type: string }, x: number, y: number, lift = 0) {
    const s = this.sprites.get(id);
    if (!s) return;
    const n = sizeOf(b);
    s.root.setPosition((x + n / 2) * CELL, (y + n) * CELL - lift);
    // Пока дорожку несут, въезд остаётся не у дороги — прячем.
    s.mouth?.setVisible(!lift);
    s.root.setDepth(def(typeOf(b)).kind === 'path' ? Z.path : (y + n) * CELL + (lift ? 8000 : 0));
    if (lift) this.sort();
  }

  sprite(id: string) {
    return this.sprites.get(id)?.root;
  }

  /** Стройка: котлован, потом каркас. */
  private buildSite(b: Building, half: 1 | 2, sig: string): Sprite {
    const look = siteLook(this.scene, sizeOf(b), half);
    const root = this.put(this.scene.add.container(0, 0), 0);
    root.add(this.scene.add.image(0, 0, look.key).setOrigin(look.originX, look.originY).setScale(look.scale));
    return { root, sig, cropScale: 1 };
  }

  /** Плашки над стройками и улучшениями: каска, сколько осталось и полоска. */
  private syncSites(d: SaveData, now: number) {
    const busy = new Map(d.buildings.filter((b) => b.build).map((b) => [b.id, b]));
    for (const [id, c] of this.sites) {
      if (busy.has(id)) continue;
      c.root.destroy();
      this.sites.delete(id);
    }
    const { w, h } = SITE_PLATE;
    for (const [id, b] of busy) {
      let c = this.sites.get(id);
      if (!c) {
        const s = this.scene;
        const g = s.add.graphics();
        g.fillStyle(0x000000, 0.2).fillRoundedRect(-w / 2, -h / 2 + 6, w, h, 26);
        g.fillStyle(OUTLINE, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 26);
        g.fillStyle(0xfff1d6, 1).fillRoundedRect(-w / 2 + 5, -h / 2 + 5, w - 10, h - 10, 21);
        const bar = s.add.graphics();
        const label = s.add.text(26, -6, '', labelStyle(TYPE.caption + 2)).setOrigin(0.5);
        const root = this.put(s.add.container(0, 0, [g, bar, label, addIcon(s, -w / 2 + 20, -4, 'helmet', 74)]), Z.top + 1).setVisible(!this.quiet);
        c = { root, bar, label };
        this.sites.set(id, c);
      }
      const text = timeText(buildLeft(b, now));
      if (c.label.text !== text) {
        c.label.setScale(1).setText(text);
        if (c.label.width > w - 78) c.label.setScale((w - 78) / c.label.width);
        const full = w - 84;
        c.bar.clear().fillStyle(0xd9c39a, 1).fillRoundedRect(-w / 2 + 62, 13, full, 9, 4.5).fillStyle(0x5fc931, 1).fillRoundedRect(-w / 2 + 62, 13, Math.max(9, full * buildDone(b, now)), 9, 4.5);
      }
      const n = sizeOf(b);
      c.root.setPosition((b.x + n / 2) * CELL, (b.y + n) * CELL - SITE_PLATE.lift);
    }
  }

  private build(b: Building, mask: number, sig: string): Sprite {
    const s = this.scene;
    const t = typeOf(b);
    const root = this.put(s.add.container(0, 0), 0);
    const kind = def(t).kind;
    if (kind === 'path' || kind === 'fence') {
      root.add(s.add.image(0, 0, tileKey(s, t, mask)).setOrigin(0.5, 1));
      if (kind === 'fence' || b.y + 1 !== ROAD_Y) return { root, sig, cropScale: 1 };
      const mouth = s.add.image(0, -MOUTH.top, mouthKey(s, t, mask)).setOrigin(0.5, 0);
      root.add(mouth);
      return { root, sig, mouth, cropScale: 1 };
    }
    if (kind === 'bed') return this.buildBed(b, root, sig);
    const look = itemLook(s, t);
    const img = s.add.image(0, 0, look.key).setOrigin(b.flip ? 1 - look.originX : look.originX, look.originY);
    img.setScale(look.scale * lookScale(b.lv)).setFlipX(!!b.flip);
    root.add(img);
    /** Точка картинки (доли сторон) относительно низа предмета. */
    const spot = (x: number, y: number) => ({ x: (b.flip ? -1 : 1) * (x - look.originX) * img.displayWidth, y: (y - look.originY) * img.displayHeight });
    // Улучшенная постройка: флажки по уровню у подножия.
    for (let i = 1; i < Math.min(MAX_LEVEL, b.lv); i++) {
      const x = (i === 1 ? -0.44 : 0.44) * sizeOf(b) * CELL;
      // Полотнище — внутрь: за клетки не выходит.
      // 4-й и 5-й уровень — те же флажки, но красные.
      const red = b.type !== 'barn' && b.lv > MAX_LEVEL - 1 + i;
      const flag = baked(s, `fx:flag${red ? 1 : 0}`, 100, 164, (g) => {
        g.fillStyle(OUTLINE, 1).fillRect(-5, -78, 10, 80);
        g.fillStyle(0xf0c080, 1).fillRect(-2, -75, 5, 74);
        g.fillStyle(OUTLINE, 1).fillTriangle(3, -80, 48, -62, 3, -42);
        g.fillStyle(red ? 0xe8423f : 0xffc928, 1).fillTriangle(5, -74, 39, -62, 5, -49);
      });
      root.add(flag.setPosition(x, -14).setFlipX(i !== 1));
    }
    if (t === 'house') this.smoke(root, look.key.startsWith('item:') ? houseChimney(-CELL, -2 * CELL, 2 * CELL) : spot(0.28, 0.13));
    if (t === 'cottage') {
      const code = look.key.startsWith('item:');
      const from = code ? { x: CELL * 0.45, y: -CELL * 1.74 } : spot(0.326, -0.035);
      if (!code) this.curl(root, from);
      this.smoke(root, from);
    }
    const beast = HERDS[t];
    if (beast) this.herd(root, b, beast, (penOf(b)?.animals ?? 1) > 2 ? (b.lv > 1 ? 3 : 2) : b.lv > 1 ? 2 : 1);
    if (t === 'fountain' || t === 'bigfountain') this.drops(root, -spot(0.5, 0.15).y / 0.8);
    if ((t === 'tree' || t === 'birch') && motionOn()) s.tweens.add({ targets: img, angle: { from: -1.4, to: 1.4 }, duration: 1800 + ((b.x * 7 + b.y * 13) % 9) * 100, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    return { root, sig, cropScale: 1 };
  }

  /** Спелое растение мягко пульсирует: глаз цепляется, что пора собирать. Соседи — волной, а не разом. */
  private breathe(plants: NonNullable<Sprite['plants']>, k: number, delay: number) {
    if (!motionOn()) return;
    this.scene.tweens.add({ targets: plants, scaleX: k * 1.07, scaleY: k * 1.13, duration: 760, delay: delay % 760, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    plants[0].once('destroy', () => this.scene.tweens?.killTweensOf(plants));
  }

  private buildBed(b: Building, root: Phaser.GameObjects.Container, sig: string): Sprite {
    const s = this.scene;
    const crop = isSeed(b.crop) ? b.crop : null;
    root.add(s.add.image(0, 0, bedKey(s, CELL, b.id.charCodeAt(b.id.length - 1) % 2 === 1, !!crop)).setOrigin(0.5, BED_LOOK.originY).setScale(BED_LOOK.scale));
    if (!crop) return { root, sig, cropScale: 1 };
    // Растения стоят на земле и растут от корня вверх.
    let k = 1;
    const plants = BED_PLANTS.map(([x, y]) => {
      const art = ART.plant(crop);
      if (!hasArt(s, art)) {
        // Рисунок опирается на корень: растёт от него вверх.
        const g = s.add.graphics({ x: x * CELL, y: y * CELL });
        drawPlant(g, crop, -CELL * PLANT * 0.45, CELL * PLANT);
        return g;
      }
      const img = s.add.image(x * CELL, y * CELL, artKey(art)).setOrigin(0.5, 0.93);
      k = (CELL * PLANT) / Math.max(img.width, img.height);
      return img;
    });
    root.add(plants);
    return { root, sig, plants, cropScale: k };
  }

  /**
   * Что показать в пузыре над предметом: готовый товар или бустер; амбар полон — полный амбар; голодным животным есть
   * корм — сам корм, а кормить нечем — нужный корм с восклицательным знаком; на доске есть выполнимый заказ — галочка.
   */
  private bubbleOf(d: SaveData, b: Building, now: number): { good?: GoodPic; icon?: IconName; feed?: boolean; lack?: boolean } | null {
    if (b.type === 'orders') return ordersReady(d) ? { icon: 'check' } : null;
    if (ready(b, now)) {
      const booster = def(typeOf(b)).booster;
      if (booster) return { icon: BOOSTER_ICON[booster] };
      if (barnBlocks(d, b, now)) return { good: 'barn_full' };
      return { good: b.type === 'bed' ? (isSeed(b.crop) ? b.crop : 'wheat') : doneJobs(b, now)[0].g };
    }
    const feed = canFeed(d, b) > 0 && feedOrder(d, penOf(b)!).find((g) => have(d, g));
    if (feed) return { good: feed, feed: true };
    const lack = hungryFor(d, b);
    if (lack) return { good: lack, feed: true, lack: true };
    // Переработка стоит, а сырьё есть — что можно сделать.
    const make = def(typeOf(b)).kind === 'craft' && !jobsOf(b).length && recipesOf(b.type).find((g) => !craftWhyNot(d, b, g));
    return make ? { good: make, feed: true } : null;
  }

  private syncBubbles(d: SaveData, now: number) {
    const want = new Map<string, { b: Building; what: NonNullable<ReturnType<FarmWorld['bubbleOf']>> }>();
    for (const b of d.buildings) {
      const what = this.bubbleOf(d, b, now);
      if (what) want.set(b.id, { b, what });
    }
    const sig = (w: { good?: string; icon?: string; feed?: boolean; lack?: boolean }) => `${w.good ?? w.icon}:${w.lack ? 2 : w.feed ? 1 : 0}`;
    for (const [id, c] of this.bubbles) {
      const w = want.get(id);
      if (w && c.getData('sig') === sig(w.what)) continue;
      this.scene.tweens.killTweensOf(c.list);
      c.destroy();
      this.bubbles.delete(id);
    }
    for (const [id, { b, what }] of want) {
      const small = b.type === 'bed';
      const n = sizeOf(b);
      let c = this.bubbles.get(id);
      if (!c) {
        c = this.put(this.scene.add.container(0, 0), Z.top - 10).setData('sig', sig(what)).setVisible(!this.quiet);
        // Просьба покормить — меньше и зеленее готового.
        const r = bubbleR(small, n, what.feed);
        const [rim, face] = what.lack ? [0xb4531a, 0xffe2ae] : what.feed ? [0x3d7a2a, 0xe4f6cf] : [OUTLINE, what.icon === 'check' ? 0x6fd13a : 0xfff6e4];
        const g = baked(this.scene, `fx:bubble${r}:${rim}:${face}`, r * 2 + 12, r * 2 + 52, (q) => {
          q.fillStyle(0x000000, 0.18).fillCircle(0, 6, r + 3);
          q.fillStyle(rim, 1).fillCircle(0, 0, r + BUBBLE.rim).fillTriangle(-16, r - 4, 16, r - 4, 0, r + BUBBLE.tail);
          q.fillStyle(face, 1).fillCircle(0, 0, r).fillTriangle(-10, r - 5, 10, r - 5, 0, r + 16);
        });
        const pic = what.icon ? addIcon(this.scene, 0, 0, what.icon, r * 1.45) : addGood(this.scene, 0, 0, what.good!, r * 1.4);
        const body = this.scene.add.container(0, 0, [g, pic]);
        if (what.lack) {
          pic.setAlpha(0.8);
          body.add(addBadge(this.scene, r * 0.78, -r * 0.72, '!', 22));
        }
        c.add(body);
        if (motionOn()) this.scene.tweens.add({ targets: body, y: -10, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.InOut', delay: (b.x * 90 + b.y * 50) % 600 });
        this.bubbles.set(id, c);
      }
      const at = bubbleAt(b, n, small, CELL);
      c.setPosition(at.x, at.y).setData('r', bubbleR(small, n, what.feed));
    }
  }
  bubblePoint(id: string) {
    const c = this.bubbles.get(id);
    return c && { ...this.toScreen(c.x, c.y), r: (c.getData('r') + BUBBLE.rim) * this.scale };
  }
  /** Пузыри и таблички мешают строить. */
  setQuiet(on: boolean) {
    this.quiet = on;
    this.upDot?.setVisible(!on);
    this.cull();
  }

  /** Точка на постройке, которую можно улучшить. */
  setUpgrade(b: Building | null) {
    const at = b && { x: (b.x + sizeOf(b) - 0.16) * CELL, y: (b.y + 0.3) * CELL };
    if (!at) {
      this.upDot?.destroy();
      this.upDot = null;
      return;
    }
    const dot = (this.upDot ??= this.put(addDot(this.scene, 0, 0, 22), Z.top - 9));
    dot.setPosition(at.x, at.y).setVisible(!this.quiet);
    this.sort();
  }

  /** Стройка: значки «нет дороги» над производством без подъезда. */
  setRoadless(list: readonly Building[]) {
    const want = new Map(list.map((b) => [b.id, b]));
    for (const [id, c] of this.noRoad) {
      if (want.has(id)) continue;
      c.destroy();
      this.noRoad.delete(id);
    }
    for (const [id, b] of want) {
      let c = this.noRoad.get(id);
      if (!c) {
        c = this.put(this.scene.add.container(0, 0, [addIcon(this.scene, 0, 0, 'noroad', 84)]), Z.top - 5);
        this.noRoad.set(id, c);
      }
      const n = sizeOf(b);
      c.setPosition((b.x + n / 2) * CELL, (b.y + n * 0.12) * CELL);
    }
    this.sort();
  }

  // ── Жизнь на дороге ─────────────────────────────────────────────────────────────────────────────────────

  /** Раз в 1–2 минуты по дороге проезжает грузовик или пробегает пёс. */
  private traffic() {
    if (!motionOn()) return;
    const next = () =>
      this.scene.time.delayedCall(60_000 + Math.random() * 60_000, () => {
        if (Math.random() < 0.6) this.drive();
        else this.stroll();
        next();
      });
    next();
  }

  private readonly ends = [-3.4, MAP_COLS + 3.4] as const;

  /** Виды «к камере» и «от камеры»; нет картинок — грузовик не сворачивает с главной дороги. */
  private truckViews(): { down: string; up: string } | null {
    const { down, up } = TRUCK;
    return hasArt(this.scene, down) && hasArt(this.scene, up) ? { down, up } : null;
  }

  /** Машина носом по ходу: тень, колёса и кузов, поворачивается через face. Начало координат — низ колёс. */
  private truck() {
    const s = this.scene;
    const views = this.truckViews();
    const shade = s.add.graphics();
    const cab = s.add.container(0, 0);
    const root = this.put(s.add.container(0, 0, [shade, cab]), 0);
    // Новый боковой рисунок — носом вправо, старый и рисунок кодом — влево.
    const side = hasArt(s, TRUCK.right) ? TRUCK.right : hasArt(s, TRUCK_ART) ? TRUCK_ART : null;
    const img = side ? s.add.image(0, 0, artKey(side)) : null;
    // Кузов — верх той же картинки поверх неё: он покачивается, а колёса под ним стоят на месте.
    const body = side ? s.add.image(0, 0, artKey(side)) : null;
    if (img && body) cab.add([img, body]);
    else {
      const g = s.add.graphics();
      g.fillStyle(OUTLINE, 1).fillRoundedRect(-100, -96, 92, 78, 16).fillRoundedRect(-14, -66, 112, 48, 8);
      g.fillStyle(0xe8423f, 1).fillRoundedRect(-95, -91, 82, 68, 12).fillRoundedRect(-9, -61, 102, 38, 6);
      g.fillStyle(0xbfe6f5, 1).fillRoundedRect(-84, -82, 44, 30, 8);
      g.fillStyle(OUTLINE, 1).fillRect(6, -100, 40, 38).fillRect(48, -92, 34, 30);
      g.fillStyle(0xd99b55, 1).fillRect(10, -96, 32, 32).fillRect(52, -88, 26, 24);
      for (const x of [-62, 56]) g.fillStyle(0x3a3029, 1).fillCircle(x, -22, 22).fillStyle(0xd5cbbd, 1).fillCircle(x, -22, 10);
      cab.add(g);
    }
    let mirror = 1;
    const face = (dir: Dir) => {
      const flat = dir === 'left' || dir === 'right';
      mirror = flat && (dir === 'right') !== (side === TRUCK.right) ? -1 : 1;
      const long = CELL * (flat ? TRUCK_SIZE.long : TRUCK_SIZE.wide);
      shade.clear().fillStyle(0x1d2a12, 0.3).fillEllipse(0, -3, long * 0.94, 20);
      if (!img || !body || (!flat && !views)) return;
      const name = flat ? side! : views![dir as 'down' | 'up'];
      // Ширина и опора — по непрозрачной части: на повороте машина не меняет размер, колёса остаются на дороге.
      const [l, , r, b] = artBox(name);
      for (const o of [img, body]) o.setTexture(artKey(name)).setOrigin((l + r) / 2, b).setScale(long / ((r - l) * o.width));
      body.setCrop(0, 0, body.width, body.height * TRUCK_SIZE.body);
    };
    return { root, face, squash: (k: number) => void (cab.scaleX = mirror * k), rock: (y: number) => void ((body ?? cab).y = y) };
  }

  /**
   * Грузовик проезжает по главной дороге. Есть stop (доска заказов) — едет к ней по дороге и дорожкам, встаёт рядом,
   * ждёт, пока погрузят (onStop → готово по done), и уезжает.
   */
  drive(stop?: { type: string; x: number; y: number }, onStop?: (at: { x: number; y: number }, done: () => void) => void) {
    // Колёса — у нижнего края полотна: дорожка уже главной дороги, поэтому на ней чуть выше.
    const place = (c: { x: number; y: number }) => ({ x: (c.x + 0.5) * CELL, y: (c.y + 0.86 - 0.13 * Math.min(1, Math.abs(c.y - ROAD_Y))) * CELL });
    if (!motionOn() || !this.save) return void onStop?.({ x: ((stop?.x ?? 0) + 0.5) * CELL, y: ROAD_Y * CELL }, () => {});
    const { scene: s, save: d } = this;
    const paths = !!this.truckViews();
    const ends = ROAD_ENDS.map((x) => ({ x, y: ROAD_Y }));
    const west = Math.random() < 0.5;
    const to = west ? ends[1] : ends[0];
    const from = stop ? { x: this.entry(stop.x, west), y: ROAD_Y } : west ? ends[0] : ends[1];
    const ok = driveable(d, paths);
    let ride = new Ride(stop ? stopAt(d, stop, from, paths) : route(ok, from, to)!, false, !!stop);
    const { root, face, squash, rock } = this.truck();
    let dir = ride.dir!;
    let turn = 0;
    let shift = 0;
    let puffs = 0;
    let next = 0;
    let wait = false;
    face(dir);
    squash(1);
    const tick = (_t: number, ms: number) => {
      if (!wait) ride.step(Math.min(ms, 50));
      const at = place(ride.at!);
      root.setPosition(at.x, at.y);
      if (root.depth !== at.y) {
        root.setDepth(at.y);
        this.sort();
      }
      // Доворот: кузов сжимается, посреди сжатия меняется рисунок.
      if (ride.dir !== dir) {
        dir = ride.dir!;
        turn = TURN_MS;
      }
      if (turn > 0) {
        const was = turn;
        turn = Math.max(0, turn - ms);
        if (was > TURN_MS / 2 && turn <= TURN_MS / 2) face(dir);
        squash(1 - 0.15 * (1 - Math.abs(turn / TURN_MS - 0.5) * 2));
      }
      // Кузов покачивается тем сильнее, чем быстрее едет; на месте — чуть дрожит мотор.
      shift += ms * (0.008 + 0.012 * (ride.v / RIDE.cruise));
      rock(-Math.abs(Math.sin(shift)) * (1 + ride.v / RIDE.cruise));
      if (puffs > 0 && (next -= ms) <= 0) {
        puffs--;
        next = 90;
        this.wheelDust(at.x, at.y, dir);
      }
      if (!ride.done || wait) return;
      if (!stop) return void root.destroy();
      wait = true;
      const halt = ride.at!;
      onStop?.({ x: at.x, y: at.y - CELL * 0.6 }, () => {
        if (!wait || !root.active) return;
        wait = false;
        stop = undefined;
        puffs = 6;
        // Погрузили — дальше в ту же сторону, а с дорожки — обратно к дороге.
        ride = new Ride(route(ok, halt, to) ?? [halt, halt], true, false);
      });
    };
    s.events.on('update', tick);
    root.once('destroy', () => s.events.off('update', tick));
    tick(0, 0);
  }

  /** Откуда к заказу приезжает грузовик: за краем экрана, но не через всю карту — иначе его долго ждать. */
  private entry(x: number, west: boolean): number {
    const [a, b] = [this.toCell(this.view.x, 0).x, this.toCell(this.view.x + this.view.w, 0).x];
    return west ? Math.max(ROAD_ENDS[0], Math.floor(Math.min(x - RUN_UP, a - 3))) : Math.min(ROAD_ENDS[1], Math.ceil(Math.max(x + RUN_UP, b + 3)));
  }

  /** Пыль из-под колёс, когда грузовик трогается: облачка остаются позади. */
  private wheelDust(x: number, y: number, dir: Dir) {
    const [bx, by] = { right: [-1, 0], left: [1, 0], down: [0, -1], up: [0, 1] }[dir];
    const puff = this.put(this.scene.add.circle(x + bx * CELL * 0.55 + (Math.random() - 0.5) * 24, y + by * CELL * 0.4 - 10, 13, 0xe9d3a6, 0.85), y - 1);
    this.sort();
    this.scene.tweens.add({ targets: puff, x: puff.x + bx * 46, y: puff.y + by * 30 - 26, scale: 2.1, alpha: 0, duration: 620, ease: 'Quad.Out', onComplete: () => puff.destroy() });
  }

  /** Пёс пробегает по дороге на лапах: четыре кадра бега, внизу картинки — линия лап. Нет кадров — едет грузовик. */
  private stroll() {
    const s = this.scene;
    const run = DOG_RUN.map((n) => ART.dog(n));
    if (!run.every((n) => hasArt(s, n))) return this.drive();
    const left = Math.random() < 0.5;
    const from = (this.entry(this.toCell(this.view.x + this.view.w / 2, 0).x, !left) + 0.5) * CELL;
    const to = (left ? this.ends[0] : this.ends[1]) * CELL;
    const y = (ROAD_Y + 0.8) * CELL;
    const shade = s.add.graphics().fillStyle(0x1d2a12, 0.26).fillEllipse(0, -2, CELL * 0.62, 14);
    const pic = s.add.image(0, 0, artKey(run[0])).setOrigin(0.5, 1).setFlipX(left);
    pic.setScale((CELL * 0.95) / pic.width);
    const dog = this.put(s.add.container(from, y, [shade, pic]), y).setName('dog_run');
    this.sort();
    s.tweens.add({
      targets: dog,
      x: to,
      duration: Math.abs(to - from) * 4.2,
      onUpdate: (tw) => void pic.setTexture(artKey(run[Math.floor(tw.elapsed / 90) % run.length])),
      onComplete: () => dog.destroy(),
    });
  }

  /** Сразу грузовик или пёс — кнопки разработки (?traffic). */
  showTraffic(who: 'truck' | 'dog') {
    if (who === 'dog') return this.stroll();
    const board = this.save?.buildings.find((b) => b.type === 'orders');
    this.drive(board, (_at, go) => void this.scene.time.delayedCall(1500, go));
  }

  private sort() {
    this.root.sort('depth');
  }

  // ── Жизнь ───────────────────────────────────────────────────────────────────────────────────────────────

  /** Завиток дыма над трубой: у домика фермера он нарисован на картинке, остальным домам кладём тот же кусочек. */
  private curl(root: Phaser.GameObjects.Container, at: { x: number; y: number }) {
    const look = itemLook(this.scene, 'house');
    if (look.key.startsWith('item:')) return;
    // Завиток на картинке дома: где он и где выходит из трубы (доли сторон).
    const [x0, x1, y1, mouth] = [0.275, 0.475, 0.158, 0.335];
    const pic = this.scene.add.image(at.x, at.y, look.key).setOrigin(mouth, y1).setScale(look.scale);
    root.add(pic.setCrop(x0 * pic.width, 0, (x1 - x0) * pic.width, y1 * pic.height));
  }

  /** Дымок из трубы: облачка поднимаются и тают. */
  private smoke(root: Phaser.GameObjects.Container, from: { x: number; y: number }) {
    if (!motionOn()) return;
    const ev = this.scene.time.addEvent({
      delay: 650,
      loop: true,
      callback: () => {
        if (!root.visible) return;
        const puff = this.scene.add.circle(from.x, from.y, 16, 0xffffff, 0.75);
        root.add(puff);
        this.scene.tweens.add({ targets: puff, x: from.x + 20 + Math.random() * 20, y: from.y - 140, scale: 2.2, alpha: 0, duration: 2400, ease: 'Sine.Out', onComplete: () => puff.destroy() });
      },
    });
    root.once('destroy', () => ev.remove());
  }

  /** Животные гуляют у своей постройки в пределах клетки: перебежка, накормленные — едят, снова перебежка. */
  private herd(root: Phaser.GameObjects.Container, b: Building, animal: Animal, count: number) {
    const { scene: s } = this;
    const art = hasArt(s, ART.animal(animal, false));
    if (!art && !BEAST[animal]) return;
    const stand = art ? artKey(ART.animal(animal, false)) : beastKey(s, animal);
    const eat = art && hasArt(s, ART.animal(animal, true)) ? artKey(ART.animal(animal, true)) : stand;
    /** Мелкие ходят быстрее и клюют чаще. */
    const small = ['hen', 'duck', 'rabbit'].includes(animal);
    const half = (sizeOf(b) * CELL) / 2;
    // Ходят внутри своих клеток: ни боком, ни копытами за край.
    const reach = half - (CELL * HERD[animal]) / 2;
    const rand = rng(b.x * 31 + b.y * 17 + 3);
    for (let i = 0; i < count; i++) {
      const beast = s.add.image((rand() * 2 - 1) * reach, -22 + rand() * 16, stand).setOrigin(0.5, art ? 0.93 : 1);
      const scale = (CELL * HERD[animal]) / beast.width;
      beast.setScale(scale).setFlipX(rand() < 0.5);
      root.add(beast);
      if (!motionOn()) continue;
      const walk = () => {
        const x = (rand() * 2 - 1) * reach;
        const y = -22 + rand() * 18;
        const ms = 300 + Math.abs(x - beast.x) * (small ? 9 : 22);
        beast.setTexture(stand).setFlipX(x < beast.x).setAngle(0);
        // Нос вниз: картинка смотрит вправо, отражённая — влево.
        const nod = (small ? 20 : 5) * (beast.flipX ? -1 : 1);
        const step = Math.max(1, Math.round(ms / 260));
        s.tweens.add({ targets: beast, scaleY: scale * 0.96, duration: ms / step / 2, yoyo: true, repeat: step - 1 });
        s.tweens.chain({
          targets: beast,
          tweens: [
            { x, y, duration: ms },
            ...(root.getData('busy') ? [
            // Ест: голова и тело кивают к земле — у свиньи и курицы поза на картинке почти не отличается.
            { angle: nod, scaleX: scale * 1.03, duration: small ? 130 : 380, ease: 'Sine.InOut', yoyo: true, repeat: 2 + Math.floor(rand() * 3), delay: 300 + rand() * 900, onStart: () => beast.setTexture(eat) },
            ] : []),
          ],
          onComplete: () => beast.active && s.time.delayedCall(root.getData('busy') ? 200 + rand() * 1200 : 1500 + rand() * 2500, () => beast.active && walk()),
        });
      };
      s.time.delayedCall(rand() * 1500, () => beast.active && walk());
      root.once('destroy', () => s.tweens.killTweensOf(beast));
    }
  }

  /** Капли фонтана: вверх и вниз по дуге. */
  private drops(root: Phaser.GameObjects.Container, h: number) {
    if (!motionOn()) return;
    const s = this.scene;
    const ev = s.time.addEvent({
      delay: 160,
      loop: true,
      callback: () => {
        if (!root.visible) return;
        const drop = s.add.circle(0, -h * 0.8, 7, 0xbfeaff, 0.9);
        root.add(drop);
        const dx = (Math.random() - 0.5) * h * 0.6;
        s.tweens.add({ targets: drop, x: dx, duration: 700 });
        s.tweens.chain({ targets: drop, tweens: [{ y: -h * 0.95, duration: 240, ease: 'Quad.Out' }, { y: -h * 0.3, alpha: 0.2, duration: 460, ease: 'Quad.In' }], onComplete: () => drop.destroy() });
      },
    });
    root.once('destroy', () => ev.remove());
  }

  /** Тени облаков: большие мягкие пятна медленно плывут над экраном. */
  private clouds() {
    if (!motionOn()) return;
    const { scene: s, view } = this;
    if (!s.textures.exists('fx:cloud')) {
      const t = s.textures.createCanvas('fx:cloud', 256, 256)!;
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
      const cloud = s.add.container(view.x - 600 + rand() * (view.w + 600), view.y + view.h * (0.2 + i * 0.3) + rand() * 120).setDepth(-40).setAlpha(0.13);
      for (let k = 0; k < 3; k++) cloud.add(s.add.image((k - 1) * 170, (rand() - 0.5) * 80, 'fx:cloud').setScale(2.2 + rand(), 1.3 + rand() * 0.5));
      const fly = () => {
        const to = view.x + view.w + 700;
        s.tweens.add({ targets: cloud, x: to, duration: ((to - cloud.x) / (view.w + 1400)) * 70000, onComplete: () => {
          cloud.x = view.x - 700;
          fly();
        } });
      };
      fly();
    }
  }
}

/** Кто живёт в загоне. */
const HERDS: Partial<Record<ItemType, Animal>> = { coop: 'hen', cowshed: 'cow', sheepfold: 'sheep', pigsty: 'pig', duckpond: 'duck', goatshed: 'goat', rabbitry: 'rabbit', alpacas: 'alpaca', ostriches: 'ostrich' };
/** Ширина животного в клетках. */
const HERD: Record<Animal, number> = { hen: 0.36, cow: 0.86, sheep: 0.66, pig: 0.66, duck: 0.4, goat: 0.62, rabbit: 0.36, alpaca: 0.62, ostrich: 0.6 };

/** Животные кодом — пока нет картинки: 76×66, носом вправо. Остальных без картинки просто не видно. */
const BEAST: Partial<Record<Animal, (g: Phaser.GameObjects.Graphics) => void>> = {
  hen: (g) => {
    g.fillStyle(OUTLINE, 1).fillEllipse(34, 36, 48, 38).fillCircle(54, 20, 14).fillTriangle(4, 14, 22, 26, 12, 40);
    g.fillStyle(0xfffaf0, 1).fillEllipse(34, 36, 41, 31).fillCircle(54, 20, 10.5).fillTriangle(9, 20, 22, 28, 14, 36);
    g.fillStyle(0xe8d8c0, 1).fillEllipse(30, 38, 22, 15);
    g.fillStyle(0xe0392e, 1).fillCircle(50, 8, 4.5).fillCircle(56, 7, 4.5);
    g.fillStyle(0xf59a1f, 1).fillTriangle(63, 17, 74, 22, 63, 26);
    g.fillStyle(OUTLINE, 1).fillCircle(57, 18, 2.6).fillRect(28, 52, 4, 12).fillRect(38, 52, 4, 12);
  },
  duck: (g) => {
    g.fillStyle(0xf59a1f, 1).fillRect(28, 50, 5, 13).fillRect(40, 50, 5, 13).fillEllipse(33, 63, 13, 5).fillEllipse(45, 63, 13, 5);
    g.fillStyle(OUTLINE, 1).fillEllipse(33, 40, 52, 32).fillRect(43, 20, 17, 24).fillCircle(52, 17, 13).fillTriangle(2, 22, 20, 30, 12, 44);
    g.fillStyle(0xffffff, 1).fillEllipse(33, 40, 45, 25).fillRect(46, 20, 11, 22).fillCircle(52, 17, 9.8).fillTriangle(7, 27, 20, 33, 14, 41);
    g.fillStyle(0xd9e6ee, 1).fillEllipse(29, 41, 24, 12);
    g.fillStyle(OUTLINE, 1).fillEllipse(67, 21, 18, 10).fillCircle(54, 14, 2.6);
    g.fillStyle(0xf59a1f, 1).fillEllipse(67, 21, 13, 5.5);
  },
  goat: (g) => {
    g.fillStyle(OUTLINE, 1).fillRect(14, 42, 9, 23).fillRect(26, 42, 9, 23).fillRect(38, 42, 9, 23).fillEllipse(31, 36, 50, 30).fillEllipse(60, 22, 26, 21).fillTriangle(46, 14, 56, 14, 44, 0).fillTriangle(56, 12, 63, 12, 56, 0).fillTriangle(60, 30, 68, 30, 63, 43).fillTriangle(2, 20, 12, 28, 10, 36);
    g.fillStyle(0xf3dfbc, 1).fillRect(17, 42, 4, 20).fillRect(29, 42, 4, 20).fillRect(41, 42, 4, 20).fillEllipse(31, 36, 43, 23).fillEllipse(60, 22, 19.5, 14.5).fillTriangle(62, 31, 66, 31, 63.5, 38);
    g.fillStyle(0xfff6e4, 1).fillEllipse(30, 40, 26, 11);
    g.fillStyle(0xc9b390, 1).fillTriangle(48, 13, 53, 13, 46, 4);
    g.fillStyle(OUTLINE, 1).fillCircle(62, 19, 2.6).fillEllipse(70, 23, 4, 3);
  },
  alpaca: (g) => {
    g.fillStyle(OUTLINE, 1).fillRect(12, 44, 9, 22).fillRect(24, 44, 9, 22).fillRect(36, 44, 9, 22).fillEllipse(29, 40, 50, 30).fillRoundedRect(42, 8, 16, 34, 8).fillEllipse(56, 13, 26, 18).fillTriangle(46, 8, 52, 8, 47, -2);
    g.fillStyle(0xf6e4c8, 1).fillRect(15, 46, 4, 17).fillRect(27, 46, 4, 17).fillRect(39, 46, 4, 17).fillEllipse(29, 40, 43, 23).fillRoundedRect(45, 11, 10, 30, 5).fillEllipse(56, 13, 19.5, 11.5);
    g.fillStyle(0xfffaf0, 1).fillCircle(18, 36, 6).fillCircle(29, 33, 7).fillCircle(39, 37, 6).fillCircle(49, 8, 5);
    g.fillStyle(OUTLINE, 1).fillCircle(56, 11, 2.4).fillEllipse(65, 14, 4, 3);
  },
  ostrich: (g) => {
    g.fillStyle(OUTLINE, 1).fillRect(25, 44, 6, 22).fillRect(37, 44, 6, 22).fillEllipse(32, 34, 50, 32).fillRect(49, 8, 9, 28).fillCircle(56, 9, 8.5).fillTriangle(61, 5, 76, 10, 61, 14);
    g.fillStyle(0xf3b7a0, 1).fillRect(27, 48, 2.6, 16).fillRect(39, 48, 2.6, 16).fillRect(51.5, 10, 4, 25).fillCircle(56, 9, 5.4);
    g.fillStyle(0x4a4450, 1).fillEllipse(33, 34, 43, 25);
    g.fillStyle(0xffffff, 1).fillEllipse(13, 34, 13, 15).fillEllipse(30, 42, 20, 7);
    g.fillStyle(0xf59a1f, 1).fillTriangle(63, 7, 72, 10, 63, 12);
    g.fillStyle(OUTLINE, 1).fillCircle(57, 7, 2.2);
  },
  rabbit: (g) => {
    g.fillStyle(OUTLINE, 1).fillEllipse(32, 46, 46, 34).fillCircle(54, 34, 15).fillEllipse(47, 14, 12, 30).fillEllipse(57, 13, 12, 30).fillCircle(10, 46, 9).fillEllipse(48, 60, 22, 10).fillEllipse(24, 61, 24, 9);
    g.fillStyle(0xd9b48a, 1).fillEllipse(32, 46, 39, 27).fillCircle(54, 34, 11.5).fillEllipse(47, 14, 6, 24).fillEllipse(57, 13, 6, 24).fillEllipse(48, 60, 16, 5).fillEllipse(24, 61, 18, 4);
    g.fillStyle(0xffffff, 1).fillCircle(10, 46, 5.8);
    g.fillStyle(0xf5b6b8, 1).fillEllipse(57, 14, 2.6, 16).fillCircle(66, 36, 2.6);
    g.fillStyle(OUTLINE, 1).fillCircle(58, 31, 2.8);
  },
};
function beastKey(s: Phaser.Scene, animal: Animal): string {
  const key = `fx:${animal}`;
  if (!s.textures.exists(key)) {
    const g = s.make.graphics({}, false);
    BEAST[animal]!(g);
    g.generateTexture(key, 76, 68);
    g.destroy();
  }
  return key;
}
