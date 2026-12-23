// Обучение (этап 7). Ведёт пёс: облачко с одной фразой, рука-указатель и светлое «окно» вокруг нужного предмета;
// остальной экран затемнён и не нажимается. Шаг описан условием `when` по состоянию игры, а не порядком: закрыл
// магазин посреди покупки — снова шаг «открой магазин», поэтому застрять нельзя.
//  - шаг-действие: показан, пока `when()` истинно; само действие делает его ложным;
//  - шаг-рассказ (`tap`): показан, пока игрок не тапнет в любом месте.
// Пройдено (`finished`) — отметка `tut_<имя>` в сохранении, больше не показывается. Выключить — `?coach=off`.

import type Phaser from 'phaser';
import { track } from '../analytics';
import { sfx } from '../audio/sfx';
import { t } from '../i18n';
import { SaveService } from '../state/save';
import { ART, artKey, hasArt } from './art';
import { addDog } from './farmArt';
import { pop } from './juice';
import { addPointer, labelStyle } from './kit';
import { motionOn } from './motion';
import { W } from './theme';
import { TYPE } from './typo';
import { currentView } from './viewport';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CoachStep {
  id: string;
  text: string;
  when: () => boolean;
  /** Что подсветить; null — просто затемнить всё. */
  hole?: () => Rect | null;
  /** Жест: рука ведёт по этим точкам экрана снова и снова. */
  path?: () => { x: number; y: number }[];
  /** Предмет, который игрок должен перетащить. */
  item?: () => { x: number; y: number; size: number; id?: string } | null;
  /** Рассказ: дальше — по тапу в любом месте. */
  tap?: boolean;
  /** Рассказ прочитан. */
  done?: () => void;
}

/** Над окнами (20000). */
const DEPTH = 30000;
/** Рассказ нельзя пролистнуть случайным вторым тапом. */
const TAP_GUARD = 400;

export const coachOn = () => typeof location === 'undefined' || new URLSearchParams(location.search).get('coach') !== 'off';
export const tutDone = (name: string) => !!SaveService.load().flags[`tut_${name}`];

/** Прямоугольник вокруг объектов сцены. */
export function around(...objs: ({ getBounds(): Phaser.Geom.Rectangle } | null | undefined)[]): Rect | null {
  const list = objs.filter((o) => !!o).map((o) => o!.getBounds());
  if (!list.length) return null;
  const [l, tp] = [Math.min(...list.map((b) => b.left)), Math.min(...list.map((b) => b.top))];
  return { x: l, y: tp, w: Math.max(...list.map((b) => b.right)) - l, h: Math.max(...list.map((b) => b.bottom)) - tp };
}
export const box = (cx: number, cy: number, w: number, h = w): Rect => ({ x: cx - w / 2, y: cy - h / 2, w, h });

export class Coach {
  private seen = new Set<string>();
  private told = new Set<string>();
  private cur: CoachStep | null = null;
  private layer: Phaser.GameObjects.Container | null = null;
  private hand: Phaser.GameObjects.Container | null = null;
  private at = '';
  /** Подсветка прошлого кадра: новый шаг ждёт, пока окно под ним перестанет расти. */
  private was = '';
  private over = false;
  /** Шаг выбран, но подсветка ещё не встала на место. */
  private pending = false;

  constructor(
    private scene: Phaser.Scene,
    readonly name: string,
    private steps: CoachStep[],
    private finished: () => boolean,
    private onEnd: () => void = () => {},
    /** Помнить пройденные шаги в сохранении: игру перезапустили посреди урока — он продолжится с того же места. */
    private keep = false,
  ) {
    scene.events.once('shutdown', () => (this.over = true));
    if (!keep) return;
    const { flags } = SaveService.load();
    for (const s of steps) if (flags[this.flag(s.id)]) this.told.add(s.id);
  }

  private flag(id: string) {
    return `step_${this.name}_${id}`;
  }
  /** Шаг пройден — больше не показывать. */
  mark(id: string) {
    this.told.add(id);
    if (this.keep) SaveService.update((d) => void (d.flags[this.flag(id)] = true));
  }
  /** Урок пройден. */
  finish() {
    if (this.over) return;
    this.over = true;
    this.hide();
    SaveService.update((d) => void (d.flags[`tut_${this.name}`] = true));
    this.onEnd();
  }

  /** Сейчас на экране шаг — уровень стоит на паузе. */
  get active() {
    return !!this.cur || this.pending;
  }
  get step() {
    return this.cur;
  }
  /** Рассказ прочитан. */
  did(id: string) {
    return this.told.has(id);
  }

  /** Каждый кадр сцены. */
  update() {
    if (this.over) return;
    this.pending = false;
    if (this.finished()) return this.finish();
    const next = this.steps.find((s) => !this.told.has(s.id) && s.when()) ?? null;
    const hole = next?.hole?.() ?? null;
    // Предмет сдвинулся (карта, поезд) — подсветка за ним.
    const at = next ? `${next.id}|${hole ? [hole.x, hole.y, hole.w, hole.h].map((v) => Math.round(v / 4)).join() : ''}` : '';
    const still = at === this.was;
    this.was = at;
    if (at === this.at) return;
    const fresh = next !== this.cur;
    if (fresh && next && !still) {
      if (this.cur) this.hide();
      this.at = '';
      this.pending = true;
      return;
    }
    this.at = at;
    this.hide();
    this.cur = next;
    if (next) this.show(next, hole, fresh);
  }

  private hide() {
    this.layer?.destroy();
    this.hand?.destroy();
    this.layer = this.hand = null;
    this.cur = null;
  }

  private show(s: CoachStep, hole: Rect | null, fresh: boolean) {
    const { scene } = this;
    const v = currentView(scene);
    if (!this.seen.has(s.id)) {
      this.seen.add(s.id);
      track('tutorial_step', { tutorial: this.name, step: this.steps.indexOf(s) + 1, id: s.id });
    }
    const layer = (this.layer = scene.add.container(0, 0).setDepth(DEPTH));
    const pad = 14;
    const h = hole && { x: hole.x - pad, y: hole.y - pad, w: hole.w + 2 * pad, h: hole.h + 2 * pad };
    const [l, tp, r, b] = [v.x - 4, v.y - 4, v.x + v.w + 4, v.y + v.h + 4];
    const born = scene.time.now;
    const dark = (x1: number, y1: number, x2: number, y2: number, alpha = 0.62) => {
      if (x2 <= x1 || y2 <= y1) return;
      const q = scene.add.rectangle((x1 + x2) / 2, (y1 + y2) / 2, x2 - x1, y2 - y1, 0x1d120a, alpha).setInteractive();
      if (alpha < 0.01) q.setAlpha(0.001);
      if (s.tap)
        q.on('pointerup', () => {
          if (scene.time.now - born < TAP_GUARD || this.told.has(s.id)) return;
          sfx('tap');
          this.mark(s.id);
          s.done?.();
        });
      layer.add(q);
    };
    if (h) {
      dark(l, tp, r, h.y);
      dark(l, h.y + h.h, r, b);
      dark(l, h.y, h.x, h.y + h.h);
      dark(h.x + h.w, h.y, r, h.y + h.h);
      // Рассказ: сам предмет виден, но тоже не нажимается.
      if (s.tap) dark(h.x, h.y, h.x + h.w, h.y + h.h, 0);
      const frame = scene.add.graphics();
      frame.lineStyle(18, 0x4a2e1b, 0.9).strokeRoundedRect(h.x, h.y, h.w, h.h, 22);
      frame.lineStyle(10, 0xffd23f, 1).strokeRoundedRect(h.x, h.y, h.w, h.h, 22);
      layer.add(frame);
      if (motionOn()) scene.tweens.add({ targets: frame, alpha: 0.45, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    } else dark(l, tp, r, b);

    // Пёс с облачком — там, где свободнее: над подсветкой или под ней.
    const above = h ? h.y - v.y : 0;
    const below = h ? v.y + v.h - h.y - h.h : 0;
    const cy = !h ? v.y + v.h / 2 : above > below ? v.y + Math.max(190, above / 2) : v.y + v.h - Math.max(190, below / 2);
    const talk = scene.add.container(W / 2, cy).setName('coach_talk');
    const tw = 700;
    const txt = scene.add.text(0, 0, s.text, labelStyle(TYPE.body + 6, false)).setOrigin(0.5, 0).setAlign('center').setWordWrapWidth(tw - 90);
    const more = s.tap ? scene.add.text(0, 0, t('coach_next'), labelStyle(TYPE.caption, false)).setOrigin(0.5, 0).setAlpha(0.65) : null;
    const th = txt.height + (more ? more.height + 14 : 0) + 72;
    const x0 = 130;
    const g = scene.add.graphics();
    g.fillStyle(0x4a2e1b, 1).fillRoundedRect(x0 - tw / 2 - 6, -th / 2 - 6, tw + 12, th + 12, 42);
    g.fillStyle(0x4a2e1b, 1).fillTriangle(x0 - tw / 2 + 4, 6, x0 - tw / 2 + 4, 70, x0 - tw / 2 - 52, 62);
    g.fillStyle(0xfffaf0, 1).fillRoundedRect(x0 - tw / 2, -th / 2, tw, th, 36);
    g.fillStyle(0xfffaf0, 1).fillTriangle(x0 - tw / 2 + 6, 15, x0 - tw / 2 + 6, 61, x0 - tw / 2 - 36, 56);
    txt.setPosition(x0, -th / 2 + 34);
    more?.setPosition(x0, txt.y + txt.height + 12);
    const dog = this.addDog(-375, 165);
    talk.add([g, txt, dog]);
    if (more) talk.add(more);
    layer.add(talk);
    if (fresh) pop(scene, talk);
    const path = s.path?.();
    if (path?.length) this.hand = this.gesture(path);
    else if (h && !s.tap) this.hand = addPointer(scene, h.x + h.w / 2 + 6, h.y + Math.min(h.h * 0.55, h.h - 20)).setDepth(DEPTH + 1);
  }

  /** Рука нажимает в первой точке и ведёт до последней. */
  private gesture(path: { x: number; y: number }[]) {
    const { scene } = this;
    const hand = addPointer(scene, path[0].x, path[0].y).setDepth(DEPTH + 1);
    if (!motionOn() || path.length < 2) return hand;
    scene.tweens.killTweensOf(hand);
    const len = path.map((q, i) => (i ? Math.hypot(q.x - path[i - 1].x, q.y - path[i - 1].y) : 0));
    const total = len.reduce((a, b) => a + b, 0) || 1;
    const run = { k: 0 };
    const tween = scene.tweens.add({
      targets: run,
      k: 1,
      duration: 700 + total * 1.6,
      hold: 350,
      repeatDelay: 250,
      repeat: -1,
      ease: 'Sine.InOut',
      onUpdate: () => {
        let left = run.k * total;
        let i = 1;
        while (i < path.length - 1 && left > len[i]) left -= len[i++];
        const q = len[i] ? Math.min(1, left / len[i]) : 1;
        hand.setPosition(path[i - 1].x + (path[i].x - path[i - 1].x) * q, path[i - 1].y + (path[i].y - path[i - 1].y) * q);
      },
    });
    hand.once('destroy', () => tween.remove());
    return hand;
  }

  private addDog(x: number, y: number): Phaser.GameObjects.GameObject {
    const { scene } = this;
    const name = ART.dog('point');
    if (!hasArt(scene, name)) return addDog(scene, x, y, 300);
    const img = scene.add.image(x, y, artKey(name)).setOrigin(0.5, 1);
    return img.setScale(310 / img.height);
  }
}
