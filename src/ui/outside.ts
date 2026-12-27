// Тап по затемнению вокруг окна. Обычно он ничего не делает: окно закрывают крестик и «Назад» на Android. Настройка с
// сервера modal_tap_outside возвращает закрытие, но только честным тапом: палец лёг на затемнение, почти не двигался,
// там же поднялся, и список в окне в это время не ехал. Без Phaser — тест tests/outside.test.ts.

import type Phaser from 'phaser';

export const MODAL = { tapOutside: false };

/** Сдвиг пальца, после которого это уже не тап, точек экрана (CSS px). */
export const TAP_PX = 12;

export class OutsideTap {
  private from: { id: number; x: number; y: number } | null = null;

  /** Палец лёг на затемнение; busy — список в окне держат или он ещё едет. */
  down(id: number, x: number, y: number, busy = false) {
    this.from = busy ? null : { id, x, y };
  }
  move(id: number, x: number, y: number) {
    if (this.from?.id === id && Math.hypot(x - this.from.x, y - this.from.y) >= TAP_PX) this.from = null;
  }
  /** Палец ушёл с затемнения. */
  cancel() {
    this.from = null;
  }
  /** Палец поднялся над затемнением; true — честный тап. */
  up(id: number, x: number, y: number, busy = false): boolean {
    this.move(id, x, y);
    const ok = this.from?.id === id && !busy;
    this.from = null;
    return ok;
  }
}

/** Вызвать fn по честному тапу; busy — см. выше. */
export function onTapOutside(scene: Phaser.Scene, dim: Phaser.GameObjects.GameObject, fn: () => void, busy: () => boolean = () => false) {
  const tap = new OutsideTap();
  const at = (p: Phaser.Input.Pointer) => [p.id, p.x / scene.scale.displayScale.x, p.y / scene.scale.displayScale.y] as const;
  dim.on('pointerdown', (p: Phaser.Input.Pointer) => tap.down(...at(p), busy()));
  dim.on('pointermove', (p: Phaser.Input.Pointer) => tap.move(...at(p)));
  dim.on('pointerout', () => tap.cancel());
  dim.on('pointerup', (p: Phaser.Input.Pointer) => tap.up(...at(p), busy()) && fn());
}
