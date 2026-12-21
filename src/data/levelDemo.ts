// Пример уровня по ключевому кадру docs/art-ref/key_level.png (этап 1Б.3): показывает стиль экрана уровня, пока нет
// механики. Этап 2 заменит его настоящим уровнем (логика поездов, levels/*.json); раскладка и рисовалка остаются.

import type { Crop } from '../ui/art';
import type { TrainView } from '../level/trains';

const N = 7;

/** Поле 7×7 кольцами: снаружи морковь, затем капуста, в центре пшеница. */
export const DEMO_FIELD: Crop[][] = Array.from({ length: N }, (_, r) =>
  Array.from({ length: N }, (_, k): Crop => {
    const ring = Math.min(r, k, N - 1 - r, N - 1 - k);
    return ring === 0 ? 'carrot' : ring === 1 ? 'cabbage' : 'wheat';
  }),
);

/** Двор 6×5, плотно заставленный поездами (каждый занимает 1 + прицепы клеток в ряд). */
export const DEMO_YARD = { cols: 6, rows: 5 };
export const DEMO_TRAINS: TrainView[] = [
  { crop: 'carrot', trailers: 1, dir: 'left', x: 0, y: 0 },
  { crop: 'cabbage', trailers: 2, dir: 'up', x: 2, y: 0 },
  { crop: 'wheat', trailers: 2, dir: 'right', x: 5, y: 0 },
  { crop: 'wheat', trailers: 2, dir: 'up', x: 0, y: 1 },
  { crop: 'carrot', trailers: 1, dir: 'up', x: 1, y: 1 },
  { crop: 'cabbage', trailers: 2, dir: 'left', x: 3, y: 1 },
  { crop: 'wheat', trailers: 2, dir: 'up', x: 3, y: 2 },
  { crop: 'carrot', trailers: 1, dir: 'right', x: 5, y: 2 },
  { crop: 'cabbage', trailers: 1, dir: 'right', x: 2, y: 3 },
  { crop: 'carrot', trailers: 1, dir: 'up', x: 4, y: 3 },
  { crop: 'cabbage', trailers: 1, dir: 'down', x: 5, y: 4 },
  { crop: 'wheat', trailers: 2, dir: 'left', x: 0, y: 4 },
];

/** Навес на 7 клеток. */
export const DEMO_SHED = 7;
