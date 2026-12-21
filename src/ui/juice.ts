// «Сочность» интерфейса (этап 1Б.2): появление с отскоком, подпрыгивание, тряска при ошибке, полёт значка в
// счётчик по дуге, пульс. Всё — твины Phaser; при уменьшении движения (motion.ts) — сразу конечное состояние.

import type Phaser from 'phaser';
import { motionOn } from './motion';

type Target = Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject;

/**
 * Исходный масштаб объекта: запоминается при первой анимации, чтобы повторная (прерванная на середине) не принимала
 * растянутый масштаб за исходный — иначе значок растёт с каждым пополнением счётчика.
 */
const base = (t: Target) => {
  const s = t.getData?.('baseScale') as number | undefined;
  if (s !== undefined) return s;
  t.setData?.('baseScale', t.scaleX);
  return t.scaleX;
};

/** Появиться с отскоком (из 0 в свой масштаб). */
export function pop(scene: Phaser.Scene, t: Target, delay = 0, duration = 320): void {
  const s = base(t);
  if (!motionOn()) return void t.setScale(s);
  t.setScale(s * 0.2);
  scene.tweens.add({ targets: t, scale: s, delay, duration, ease: 'Back.Out' });
}

/** Подпрыгнуть: короткое растяжение и возврат (пополнился счётчик, тап по постройке). */
export function bounce(scene: Phaser.Scene, t: Target, amount = 0.18): void {
  if (!motionOn()) return;
  const s = base(t);
  scene.tweens.killTweensOf(t);
  t.setScale(s);
  scene.tweens.add({ targets: t, scaleX: s * (1 + amount), scaleY: s * (1 - amount * 0.6), duration: 90, yoyo: true, ease: 'Sine.Out', onComplete: () => t.setScale(s) });
}

/** Тряска по горизонтали (ошибка: путь занят, не хватает урожая). */
export function shake(scene: Phaser.Scene, t: Target, px = 16): void {
  if (!motionOn()) return;
  // Исходная x — тоже с первой тряски: повторная, начатая посреди прошлой, не сдвигает объект.
  const x0 = (t.getData?.('baseX') as number | undefined) ?? t.x;
  t.setData?.('baseX', x0);
  scene.tweens.add({
    targets: t,
    x: { from: x0 - px, to: x0 + px },
    duration: 45,
    yoyo: true,
    repeat: 3,
    ease: 'Sine.InOut',
    onComplete: () => void (t.x = x0),
  });
}

/** Пульс: мягко увеличиваться и уменьшаться, пока не остановят (подсказка «нажми сюда»). */
export function pulse(scene: Phaser.Scene, t: Target, amount = 0.08): Phaser.Tweens.Tween | null {
  if (!motionOn()) return null;
  const s = base(t);
  return scene.tweens.add({ targets: t, scale: s * (1 + amount), duration: 520, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
}

/** Точка дуги полёта: квадратичная кривая от a к b с вершиной над серединой (чистая функция, тест). */
export function arcPoint(a: { x: number; y: number }, b: { x: number; y: number }, t: number, lift = 0.35): { x: number; y: number } {
  const mx = (a.x + b.x) / 2 + (b.y - a.y) * lift * 0.3;
  const my = Math.min(a.y, b.y) - Math.hypot(b.x - a.x, b.y - a.y) * lift;
  const u = 1 - t;
  return { x: u * u * a.x + 2 * u * t * mx + t * t * b.x, y: u * u * a.y + 2 * u * t * my + t * t * b.y };
}

/**
 * Полёт объекта по дуге в точку (монета в счётчик). В конце — onArrive и объект исчезает. При уменьшении движения —
 * сразу onArrive.
 */
export function flyTo(scene: Phaser.Scene, obj: Target, to: { x: number; y: number }, onArrive?: () => void, delay = 0, duration = 620): void {
  if (!motionOn()) {
    obj.destroy();
    onArrive?.();
    return;
  }
  const from = { x: obj.x, y: obj.y };
  const s0 = obj.scaleX;
  const p = { t: 0 };
  scene.tweens.add({
    targets: p,
    t: 1,
    delay,
    duration,
    ease: 'Sine.In',
    onUpdate: () => {
      const q = arcPoint(from, to, p.t);
      obj.setPosition(q.x, q.y).setScale(s0 * (1 - p.t * 0.35));
    },
    onComplete: () => {
      obj.destroy();
      onArrive?.();
    },
  });
}

/** Число «накручивается» от a к b; onStep получает текущее целое. */
export function countTo(scene: Phaser.Scene, a: number, b: number, onStep: (n: number) => void, duration = 500): void {
  if (!motionOn() || a === b) return onStep(b);
  const p = { v: a };
  scene.tweens.add({ targets: p, v: b, duration, ease: 'Cubic.Out', onUpdate: () => onStep(Math.round(p.v)), onComplete: () => onStep(b) });
}
