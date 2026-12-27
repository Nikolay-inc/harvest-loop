// Открытие сундука (задание 3, пункт 8) — одна сцена на все сундуки: за звёзды, за задания, за уровень фермера.
// Прилетает → трясётся всё сильнее → подпрыгивает и открывается → награды по дуге встают в слоты → «Забрать», и они
// летят туда, где хранятся. Поза в каждый момент — из chestTime.ts, тап ускоряет время. Награда уже выдана до показа.

import type Phaser from 'phaser';
import { buzz } from '../audio/haptics';
import { sfx } from '../audio/sfx';
import { pushBack } from '../backNav';
import { itemsOf, tractorsOf, type Reward } from '../data/chests';
import { t } from '../i18n';
import { artKey, hasArt } from './art';
import { CHEST_T, chestEnd, chestPose, lootPose, SKIP_MS } from './chestTime';
import { button, fitText, itemName, text } from './farmWindows';
import { arcPoint, pop } from './juice';
import { addIcon, addRibbon, type Window } from './kit';
import { motionOn } from './motion';
import { onTapOutside } from './outside';
import { confetti, sparkles, sparks } from './particles';
import { addRewardRow, gainsOf, type Gain } from './rewardRow';
import { tractorName } from './progressWindows';
import { TYPE } from './typo';

/** Откуда на экране забирают награду. */
export interface Loot {
  gain: Gain;
  x: number;
  y: number;
  size: number;
}

const DEPTH = 20000;
const SIZE = 400;
/** Без движения: закрытый сундук виден столько, потом сразу открытый. */
const STILL_MS = 350;

/** Мягкое свечение и лучи — одной текстурой на игру. */
function ensureTextures(scene: Phaser.Scene) {
  if (scene.textures.exists('fx:glow')) return;
  const make = (key: string, size: number, draw: (g: CanvasRenderingContext2D, r: number) => void) => {
    const tex = scene.textures.createCanvas(key, size, size)!;
    const g = tex.getContext();
    g.translate(size / 2, size / 2);
    draw(g, size / 2);
    tex.refresh();
  };
  const fade = (g: CanvasRenderingContext2D, r: number, stops: [number, number][]) => {
    const f = g.createRadialGradient(0, 0, 0, 0, 0, r);
    for (const [at, a] of stops) f.addColorStop(at, `rgba(255,255,255,${a})`);
    g.fillStyle = f;
  };
  make('fx:glow', 256, (g, r) => {
    fade(g, r, [[0, 1], [0.35, 0.62], [0.7, 0.16], [1, 0]]);
    g.fillRect(-r, -r, r * 2, r * 2);
  });
  make('fx:rays', 1024, (g, r) => {
    fade(g, r, [[0, 0], [0.16, 0.95], [0.55, 0.4], [1, 0]]);
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const w = (Math.PI / n) * (i % 2 ? 0.36 : 0.52);
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, r, a - w, a + w);
      g.fill();
    }
  });
}

const addChest = (scene: Phaser.Scene, name: 'chest' | 'chest_open' | 'chest_gold' | 'chest_gold_open') => {
  const big = `icons/${name}_big`;
  // Золотой нарезан сразу крупным.
  const key = hasArt(scene, big) ? big : `icons/${name}`;
  if (!hasArt(scene, key)) return addIcon(scene, 0, 0, name, name.endsWith('open') ? SIZE * 1.08 : SIZE);
  const img = scene.add.image(0, 0, artKey(key));
  // Оба рисунка одной ширины: открытый выше на крышку.
  return img.setScale(SIZE / img.width);
};

export function openChest(scene: Phaser.Scene, title: string, r: Reward, opts: { onTake?: (loot: Loot[]) => void; gold?: boolean; /** Плашка между лентой и сундуком и её высота. */ above?: { box: Phaser.GameObjects.Container; h: number } | null } = {}): Window {
  ensureTextures(scene);
  const move = motionOn();
  const cam = scene.cameras.main;
  const [cx, cy] = [cam.midPoint.x, cam.midPoint.y];
  const gains = gainsOf(r);
  const end = chestEnd(gains.length);
  const root = scene.add.container(0, 0).setDepth(DEPTH).setName('chest_scene') as Window;
  const dim = scene.add.rectangle(cx, cy, cam.width / cam.zoom + 4, cam.height / cam.zoom + 4, 0x24150b, 0.78).setInteractive();
  const rays = scene.add.image(0, -10, 'fx:rays').setTint(0xffdf7a).setVisible(false);
  const glow = scene.add.image(0, -10, 'fx:glow').setTint(0xffd96b);
  const shade = scene.add.graphics();
  shade.fillStyle(0x140a04, 0.45).fillEllipse(0, 0, SIZE * 1.05, 62).setPosition(0, SIZE * 0.42);
  // Низ сундука — ноль контейнера: сжимается и качается от земли.
  const chest = scene.add.container(0, SIZE * 0.4);
  const pics = opts.gold ? [addChest(scene, 'chest_gold'), addChest(scene, 'chest_gold_open')] : [addChest(scene, 'chest'), addChest(scene, 'chest_open')];
  for (const p of pics) p.setY(-((p as { displayHeight?: number }).displayHeight ?? SIZE) / 2);
  chest.add(pics);
  const flash = scene.add.image(0, -40, 'fx:glow').setVisible(false);
  // Под плашку лента уходит вверх, а всё остальное — вниз; вся сцена — чуть ниже, чтобы лента не ушла под строку состояния.
  const lift = opts.above ? (opts.above.h + 40) / 2 : 0;
  const drop = lift ? 50 : 0;
  const low = cy + lift + drop;
  const stage = scene.add.container(cx, low - 215, [rays, glow, shade, chest, flash]);

  const names = [...itemsOf(r).map(itemName), ...tractorsOf(r).map(tractorName)].join(' · ');
  const plateH = 210 + (gains.length > 3 ? 140 : 0) + (names ? 84 : 0);
  const plate = scene.add.container(cx, low + 60 + plateH / 2);
  const g = scene.add.graphics();
  g.fillStyle(0x4a2e1b, 1).fillRoundedRect(-436, -plateH / 2 - 6, 872, plateH + 12, 42);
  g.fillStyle(0xcfae7c, 1).fillRoundedRect(-430, -plateH / 2, 860, plateH, 36);
  g.fillStyle(0xfff6e0, 1).fillRoundedRect(-422, -plateH / 2 + 8, 844, plateH - 22, 30);
  const row = addRewardRow(scene, 0, names ? -40 : 0, gains, { size: gains.length === 1 ? 160 : 130, max: 780 });
  plate.add([g, row]);
  const label = names ? fitText(text(scene, 0, plateH / 2 - 56, names, TYPE.body), 780) : null;
  if (label) plate.add(label);
  const slots = row.slots.map((s) => ({ ...s, x: s.box.x, y: s.box.y, k: s.box.scaleX, n: Number(s.gain.text?.slice(1) ?? 0), text: s.gain.text ?? '' }));
  // Из сундука — в координатах плашки.
  const mouth = { x: stage.x - plate.x, y: stage.y + 30 - plate.y - row.y };

  const ribbon = addRibbon(scene, cx, cy - 640 - lift + drop, Math.min(960, Math.max(460, title.length * 44 + 220)), title);
  const take = button(scene, cx, plate.y + plateH / 2 + 140, t('take'), () => root.close(), 480, 'green', 132).setName('chest_take').setVisible(false);
  const above = opts.above?.box.setPosition(cx, ribbon.y + 90 + (opts.above.h) / 2);
  root.add([dim, ...(above ? [above] : []), ribbon, stage, plate, take]);
  root.content = plate;

  let time = 0;
  let rate = 1;
  let still = 0;
  let done = false;
  let closed = false;
  let spark = 0;
  const landed = slots.map(() => false);
  const passed = new Set<string>();
  const once = (id: string, ok: boolean, fn: () => void) => {
    if (!ok || passed.has(id)) return;
    passed.add(id);
    fn();
  };

  const pose = () => {
    const p = chestPose(move ? time : time >= CHEST_T.swap ? end : CHEST_T.shake);
    chest.setPosition(0, SIZE * 0.4 + p.y).setScale(p.sx, p.sy).setAngle(p.angle);
    pics[0].setVisible(!p.open);
    pics[1].setVisible(p.open);
    const near = 1 + Math.min(0, p.y) / 1150;
    shade.setScale(near).setAlpha(near);
    const warm = Math.min(1, Math.max(0, (time - CHEST_T.land + 120) / 400));
    glow.setAlpha(0.75 * warm).setScale((3.4 + 0.5 * p.shake + (p.open ? 0.6 : 0)) * (0.6 + 0.4 * warm));
    const lit = Math.min(1, Math.max(0, (time - CHEST_T.swap) / 260));
    rays.setVisible(move && lit > 0).setAlpha(0.6 * lit).setScale(0.5 + 0.75 * (1 - (1 - lit) ** 2));
    flash.setVisible(move && lit > 0 && lit < 1).setAlpha(0.95 * (1 - lit)).setScale(2 + 5 * lit);
    const up = Math.min(1, Math.max(0, (time - CHEST_T.open) / 180));
    plate.setAlpha(up).setScale(0.85 + 0.15 * up);
    // Предмет и трактор — последние в ряду: название появляется вместе с ними.
    label?.setAlpha(lootPose(time, slots.length - 1).count);
    slots.forEach((s, i) => {
      const q = lootPose(time, i);
      s.box.setVisible(q.fly >= 0);
      if (q.fly < 0) return;
      const at = q.fly < 1 ? arcPoint(mouth, s, q.fly, 0.55) : s;
      s.box.setPosition(at.x, at.y).setScale(s.k * (0.3 + 0.7 * q.fly) * (1 + 0.24 * q.hop));
      s.label?.setVisible(q.fly >= 1).setText(q.count >= 1 ? s.text : `+${Math.max(1, Math.round(s.n * q.count))}`);
    });
  };

  const events = (ms: number) => {
    const T = CHEST_T;
    if (!move) return once('open', time >= T.swap, () => sfx('chest'));
    once('land', time >= T.land, () => sfx('place'));
    [0.05, 0.3, 0.5, 0.67, 0.8, 0.91].forEach((k, i) => once(`rattle${i}`, time >= T.shake + (T.open - T.shake) * k, () => rate === 1 && sfx('rattle')));
    once('buzz', time >= T.open - 160, () => buzz('medium'));
    const k = (time - T.shake) / (T.open - T.shake);
    if (k > 0.15 && k < 1 && (spark -= ms) <= 0) {
      spark = 150 - 110 * k;
      sparks(scene, stage.x + (Math.random() - 0.5) * SIZE * 0.6, stage.y - 6, DEPTH + 1);
    }
    once('open', time >= T.swap, () => {
      sfx('chest');
      confetti(scene, stage.x, stage.y - 60, SIZE * 0.7, DEPTH + 1, true);
    });
    slots.forEach((s, i) => {
      if (landed[i] || lootPose(time, i).fly < 1) return;
      landed[i] = true;
      sfx(s.gain.icon === 'coin' ? 'coin' : 'star');
      sparkles(scene, plate.x + s.x, plate.y + row.y + s.y, DEPTH + 1);
    });
  };

  const tick = (_t: number, delta: number) => {
    const ms = Math.min(delta, 50);
    rays.angle += ms * 0.018;
    if (done || closed) return;
    if (move) time = Math.min(end, time + ms * rate);
    else if ((still += ms) >= STILL_MS) time = end;
    events(ms);
    pose();
    if (time < end) return;
    done = true;
    take.setVisible(true);
    pop(scene, take);
  };
  /** Не обрываем: оставшееся время проходит за 0,3 с. */
  const skip = () => {
    if (done) return;
    rate = Math.max(rate, (end - time) / SKIP_MS);
    still = STILL_MS;
  };
  root.close = () => {
    if (!done) return skip();
    if (closed) return;
    closed = true;
    const loot = slots.map((s) => ({ gain: s.gain, x: plate.x + s.x, y: plate.y + row.y + s.y, size: row.slots[0].box.scaleX * (gains.length === 1 ? 160 : 130) }));
    opts.onTake?.(loot);
    if (!move) return void root.destroy();
    row.setVisible(false);
    take.disableInteractive();
    scene.tweens.add({ targets: root, alpha: 0, duration: 260, onComplete: () => root.destroy() });
  };
  onTapOutside(scene, dim, skip);
  scene.events.on('update', tick);
  const off = pushBack(() => root.close());
  root.once('destroy', () => {
    off();
    scene.events.off('update', tick);
  });
  pose();
  if (move) {
    dim.setAlpha(0);
    scene.tweens.add({ targets: dim, alpha: 1, duration: 220 });
  }
  pop(scene, ribbon);
  if (above) pop(scene, above, 120);
  sfx('pop');
  return root;
}
