// Список с прокруткой внутри окна: магазин, амбар, склад, доска заказов, гараж, звёзды, языки; лента «Ярмарки» — вбок. Палец ведёт, инерция и
// упругий край — scroll.ts. Видна только область списка (обрезка при отрисовке), у краёв — мягкое затухание. Карточки
// строятся, когда подъезжают к области; нажатия ловит одна зона поверх списка и отдаёт карточке под пальцем — поэтому
// спрятанное не нажимается, а сдвиг пальца — это прокрутка, не нажатие.

import Phaser from 'phaser';
import { motionOn } from './motion';
import { Scroller } from './scroll';

/** Цвет кремового окна — в него тают карточки у края. */
const FADE = 0xf9e5ba;
const FADE_H = 46;
/** Глубина слоя обучения (coach.ts). */
const COACH = 30000;
/** Через сколько мс неподвижного пальца карточка «нажимается» на вид. */
const PRESS = 70;

type Obj = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform & Phaser.GameObjects.Components.Visible;
interface Item {
  y: number;
  h: number;
  make: () => Obj;
  key?: string;
  obj?: Obj;
}

export interface ScrollList extends Phaser.GameObjects.Container {
  /** Карточка: y — верх от начала списка, h — высота; make строит её с серединой в (0, 0) по вертикали. */
  item(y: number, h: number, make: () => Obj, key?: string): void;
  /** Убрать все карточки; место прокрутки остаётся. */
  reset(): void;
  /** Карточки добавлены: высота всего списка. */
  finish(height: number): void;
  scrollTo(pos: number): void;
  /** Прокрутить так, чтобы карточка с этим key была видна; false — такой нет. */
  reveal(key: string): boolean;
  readonly pos: number;
  /** Список держат пальцем или он ещё катится. */
  readonly busy: boolean;
}

export function addScrollList(scene: Phaser.Scene, x: number, top: number, w: number, h: number, onScroll?: (pos: number) => void, opts: { /** Лента вбок: y карточки — от левого края, h — её ширина. */ across?: boolean; fade?: number } = {}): ScrollList {
  const { across = false, fade: tone = FADE } = opts;
  /** Длина видимой части вдоль прокрутки. */
  const span = across ? w : h;
  const list = scene.add.container(x, top) as ScrollList;
  list.setName('list');
  const inner = scene.add.container(0, 0);
  clip(scene, inner, w, h);
  const fade = scene.add.graphics();
  const bar = scene.add.graphics().setAlpha(0);
  const zone = scene.add.zone(0, h / 2, w, h).setInteractive();
  list.add([inner, fade, bar, zone]);
  const s = new Scroller();
  let items: Item[] = [];
  let shown = NaN;

  /** Карточки сами не слушают палец: список запоминает, что в них нажимается. */
  const targets = new Map<Obj, Obj[]>();
  const quiet = (o: Obj, out: Obj[]) => {
    if (o.input?.enabled) {
      o.input.enabled = false;
      out.push(o);
    }
    ((o as unknown as { list?: Obj[] }).list ?? []).forEach((k) => quiet(k, out));
    return out;
  };

  const place = (force = false) => {
    if (!force && s.pos === shown) return;
    shown = s.pos;
    for (const it of items) {
      const y = it.y - s.pos;
      const near = y < span + 160 && y + it.h > -160;
      if (near && !it.obj) {
        it.obj = it.make();
        targets.set(it.obj, quiet(it.obj, []));
        inner.add(it.obj);
      }
      const at = y + it.h / 2;
      (across ? it.obj?.setX(at - w / 2) : it.obj?.setY(at))?.setVisible(y < span && y + it.h > 0);
    }
    fade.clear();
    const up = Math.min(1, Math.max(0, s.pos) / 40);
    const down = Math.min(1, Math.max(0, s.end - s.pos) / 40);
    if (scene.game.renderer.type === Phaser.CANVAS) {
      // Градиентов в Canvas у Phaser нет — затухание ступеньками.
      const step = FADE_H / 6;
      for (let i = 0; i < 6; i++) {
        const strip = (from: number) => (across ? fade.fillRect(-w / 2 + from, 0, step, h) : fade.fillRect(-w / 2, from, w, step));
        if (up) fade.fillStyle(tone, up * (1 - (i + 0.5) / 6)), strip(i * step);
        if (down) fade.fillStyle(tone, down * (1 - (i + 0.5) / 6)), strip(span - (i + 1) * step);
      }
    } else if (across) {
      if (up) fade.fillGradientStyle(tone, tone, tone, tone, up, 0, up, 0).fillRect(-w / 2, 0, FADE_H, h);
      if (down) fade.fillGradientStyle(tone, tone, tone, tone, 0, down, 0, down).fillRect(w / 2 - FADE_H, 0, FADE_H, h);
    } else {
      if (up) fade.fillGradientStyle(tone, tone, tone, tone, up, up, 0, 0).fillRect(-w / 2, 0, w, FADE_H);
      if (down) fade.fillGradientStyle(tone, tone, tone, tone, 0, 0, down, down).fillRect(-w / 2, h - FADE_H, w, FADE_H);
    }
    bar.clear();
    if (s.end > 0) {
      const len = Math.max(70, (span * span) / (span + s.end));
      const at = Phaser.Math.Clamp(s.pos / s.end, 0, 1) * (span - len - 16) + 8;
      bar.fillStyle(0x7a5230, 0.55);
      if (across) bar.fillRoundedRect(at - w / 2, h - 10, len, 8, 4);
      else bar.fillRoundedRect(w / 2 - 10, at, 8, len, 4);
    }
    onScroll?.(Phaser.Math.Clamp(s.pos, 0, s.end));
  };

  // ── Нажатие ──
  let finger = -1;
  let hit: Obj | null = null;
  let pressed = false;
  let caught = false;
  let since = 0;
  /** Место пальца вдоль прокрутки в точках списка: окно может быть сжато. */
  const along = (p: Phaser.Input.Pointer) => list.getWorldTransformMatrix().applyInverse(p.worldX, p.worldY)[across ? 'x' : 'y'];
  const under = (p: Phaser.Input.Pointer): Obj | null => {
    for (const it of items) {
      if (!it.obj?.visible) continue;
      const mine = targets.get(it.obj) ?? [];
      for (let i = mine.length - 1; i >= 0; i--) {
        const o = mine[i] as Obj & { displayOriginX: number; displayOriginY: number };
        if (!o.active || !o.visible || !o.input) continue;
        const at = o.getWorldTransformMatrix().applyInverse(p.worldX, p.worldY);
        if (o.input.hitAreaCallback(o.input.hitArea, at.x + o.displayOriginX, at.y + o.displayOriginY, o)) return o;
      }
    }
    return null;
  };
  /** Идёт обучение: подсветка стоит на карточке, список под ней не едет. */
  const frozen = () => scene.children.list.some((o) => (o as unknown as { depth: number }).depth === COACH);
  const press = () => {
    if (!hit?.active || pressed) return;
    pressed = true;
    hit.emit('pointerdown');
  };
  const release = () => {
    if (pressed && hit?.active) hit.emit('pointerout');
    hit = null;
    pressed = false;
  };
  zone.on('pointerdown', (p: Phaser.Input.Pointer) => {
    if (finger >= 0) return;
    finger = p.id;
    caught = s.down(along(p), scene.time.now);
    hit = caught ? null : under(p);
    since = 0;
  });
  const move = (p: Phaser.Input.Pointer) => {
    if (p.id !== finger) return;
    if (frozen()) return;
    s.move(along(p), scene.time.now);
    if (s.moved) release();
    place();
  };
  const up = (p: Phaser.Input.Pointer) => {
    if (p.id !== finger) return;
    finger = -1;
    const tap = !s.moved;
    s.up(scene.time.now);
    if (!tap || !hit || under(p) !== hit) return release();
    press();
    const o = hit;
    hit = null;
    pressed = false;
    // Нажатие может перестроить список или закрыть окно — после него ничего не трогаем.
    if (o.active) o.emit('pointerup');
  };
  zone.on('wheel', (_p: unknown, dx: number, dy: number) => void (frozen() || (s.wheel(across && Math.abs(dx) > Math.abs(dy) ? dx : dy), place())));
  const tick = (_t: number, ms: number) => {
    if (hit && !pressed && (since += ms) > PRESS) press();
    s.step(Math.min(ms, 50));
    place();
    const want = s.held && s.moved ? 1 : s.rolling ? 1 : 0;
    if (bar.alpha !== want) bar.setAlpha(motionOn() ? Phaser.Math.Clamp(bar.alpha + (want ? ms / 120 : -ms / 400), 0, 1) : want);
  };
  scene.input.on('pointermove', move).on('pointerup', up).on('pointerupoutside', up);
  scene.events.on('update', tick);
  list.once('destroy', () => {
    scene.input.off('pointermove', move).off('pointerup', up).off('pointerupoutside', up);
    scene.events.off('update', tick);
  });

  // ── Содержимое ──
  list.item = (y, ih, make, key) => void items.push({ y, h: ih, make, key });
  list.reset = () => {
    release();
    for (const it of items) it.obj?.destroy();
    items = [];
    targets.clear();
  };
  list.finish = (height) => {
    s.resize(span, height);
    place(true);
  };
  list.scrollTo = (pos) => {
    s.v = 0;
    s.pos = Phaser.Math.Clamp(pos, 0, s.end);
    place(true);
  };
  list.reveal = (key) => {
    const it = items.find((o) => o.key === key);
    if (!it) return false;
    if (it.y < s.pos + FADE_H || it.y + it.h > s.pos + span - FADE_H) list.scrollTo(it.y + it.h / 2 - span / 2);
    return true;
  };
  Object.defineProperty(list, 'pos', { get: () => Phaser.Math.Clamp(s.pos, 0, s.end) });
  Object.defineProperty(list, 'busy', { get: () => s.held || s.rolling });
  return list;
}

/** Рисовать контейнер только внутри прямоугольника (−w/2…w/2, 0…h) его координат. Маски Phaser внутри окон не работают. */
function clip(scene: Phaser.Scene, box: Phaser.GameObjects.Container, w: number, h: number) {
  const rect = (cam: Phaser.Cameras.Scene2D.Camera) => {
    const m = box.getWorldTransformMatrix();
    const [a, b] = [m.transformPoint(-w / 2, 0), m.transformPoint(w / 2, h)];
    const px = (v: number, from: number) => Math.round((v - from) * cam.zoom);
    const [x, y] = [px(a.x, cam.worldView.x), px(a.y, cam.worldView.y)];
    return [x, y, Math.max(1, px(b.x, cam.worldView.x) - x), Math.max(1, px(b.y, cam.worldView.y) - y)] as const;
  };
  type Draw = (renderer: unknown, src: unknown, cam: Phaser.Cameras.Scene2D.Camera, parent: unknown) => void;
  const o = box as unknown as { renderWebGL: Draw; renderCanvas: Draw };
  const [gl, canvas] = [o.renderWebGL, o.renderCanvas];
  if (scene.game.renderer.type === Phaser.WEBGL)
    o.renderWebGL = function (renderer, src, cam, parent) {
      const r = renderer as Phaser.Renderer.WebGL.WebGLRenderer;
      r.pushScissor(...rect(cam));
      gl.call(this, renderer, src, cam, parent);
      r.popScissor();
    };
  else
    o.renderCanvas = function (renderer, src, cam, parent) {
      const c = (renderer as Phaser.Renderer.Canvas.CanvasRenderer).currentContext;
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.beginPath();
      c.rect(...rect(cam));
      c.clip();
      canvas.call(this, renderer, src, cam, parent);
      c.restore();
    };
}
