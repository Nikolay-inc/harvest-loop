// Поезд на дворе (общие типы для рисовалки и, с этапа 2, для логики уровня). Без Phaser — проверяется в тестах.

import type { Crop } from '../ui/art';

export type Dir = 'up' | 'down' | 'left' | 'right';

/** Поезд: голова — клетка (x, y), прицепы тянутся назад от направления. */
export interface TrainView {
  crop: Crop;
  trailers: number;
  dir: Dir;
  x: number;
  y: number;
  /** Груз каждого прицепа; нет — пустые. */
  fill?: Load[];
  /** Культура каждого прицепа, если они разные. */
  cars?: Crop[];
  /** Вместо трактора — комбайн. */
  comb?: boolean;
  /** Накрыт брезентом: видны только место и направление. */
  tarp?: boolean;
  /** Везёт ключ от шлагбаума. */
  key?: boolean;
}

/** Груз прицепа: занятых мест (0–3), из них сорняков; тыква — весь прицеп. */
export interface Load {
  n: number;
  weeds?: number;
  pumpkin?: boolean;
}

/** Шаг от головы к прицепам — против направления движения. */
export const BACK: Record<Dir, [number, number]> = { up: [0, 1], down: [0, -1], left: [1, 0], right: [-1, 0] };

/** Клетки поезда: голова, затем прицепы. */
export function trainCells(t: TrainView): [number, number][] {
  const [dx, dy] = BACK[t.dir];
  return Array.from({ length: t.trailers + 1 }, (_, k) => [t.x + dx * k, t.y + dy * k]);
}
