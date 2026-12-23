// Отсчёт на экране (задание 3, пункт 3). Слова — src/farm/time.ts.

import type Phaser from 'phaser';
import { clockText, timeText } from '../farm/time';
import { labelStyle } from './kit';

export interface TimerOptions {
  size: number;
  light?: boolean;
  /** Не шире этого. */
  max?: number;
  /** Подпись вокруг времени: «Новый заказ через …». */
  wrap?: (time: string) => string;
  /** «01:59:07» вместо «1ч 59м»: короткое предложение, важна каждая секунда. */
  clock?: boolean;
  /** Что показать, когда время вышло; без него — «0с». */
  done?: string;
}

/**
 * Отсчёт, который обновляет себя сам раз в секунду; x — середина. Место занимает по самым широким цифрам, поэтому
 * подпись не ёрзает и окно ради неё не перерисовывается.
 */
export function addTimer(scene: Phaser.Scene, x: number, y: number, left: () => number, o: TimerOptions): Phaser.GameObjects.Text {
  const label = scene.add.text(x, y, '', labelStyle(o.size, !!o.light)).setOrigin(0, 0.5);
  let shape = '';
  const tick = () => {
    const ms = left();
    const s = ms <= 0 && o.done !== undefined ? o.done : (o.wrap ?? String)((o.clock ? clockText : timeText)(ms));
    if (s === label.text) return;
    const wide = s.replace(/\d/g, '0');
    if (wide !== shape) {
      shape = wide;
      const w = label.setScale(1).setText(wide).width;
      const k = o.max && w > o.max ? o.max / w : 1;
      label.setScale(k).setX(x - (w * k) / 2);
    }
    label.setText(s);
  };
  tick();
  // Чаще секунды: смена цифры не запаздывает и ни одна не пропускается.
  const ev = scene.time.addEvent({ delay: 200, loop: true, callback: tick });
  label.once('destroy', () => ev.remove());
  return label;
}
