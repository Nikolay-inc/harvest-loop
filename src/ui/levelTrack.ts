// Перевод координат логики уровня (единицы прототипа, src/core/level.ts) в экран раскладки (src/ui/levelLayout.ts).
// Чистые функции без Phaser (тест tests/levelTrack.test.ts).
//
// Кольцо: в логике — квадрат со стороной RH вокруг поля, позиция s идёт от левого нижнего угла по часовой (левая
// сторона вверх, верх вправо, правая вниз, низ влево). На экране — средняя линия дороги; каждая сторона кольца
// растягивается на сторону средней линии, поэтому полосы сбора приходятся на середины рядов поля.

import { GEO, ringGeometry } from '../core/level';
import type { LevelLayout } from './levelLayout';

export interface TrackPoint {
  x: number;
  y: number;
  /** Угол поворота звена носом вверх (0 — вверх, по часовой). */
  rot: number;
}

export interface Track {
  /** Периметр кольца в единицах логики. */
  P: number;
  /** Экранных пикселей на единицу логики (вдоль дороги). */
  k: number;
  /** Точка на средней линии дороги для позиции s (единицы логики, можно вне [0, P)). */
  at(s: number): { x: number; y: number };
  /** Точка и сглаженный поворот звена: направление между s − d и s + d (повороты на углах — плавно). */
  unit(s: number, d?: number): TrackPoint;
}

export function makeTrack(l: LevelLayout): Track {
  const { RH, P } = ringGeometry(l.field.n);
  const half = l.road.width / 2;
  const x0 = l.road.x + half;
  const y0 = l.road.y + half;
  const side = l.road.w - l.road.width;
  const x1 = x0 + side;
  const y1 = y0 + side;
  const k = side / RH;
  const at = (s: number) => {
    s = ((s % P) + P) % P;
    const i = Math.min(3, Math.floor(s / RH));
    const f = (s - i * RH) / RH;
    if (i === 0) return { x: x0, y: y1 - f * side };
    if (i === 1) return { x: x0 + f * side, y: y0 };
    if (i === 2) return { x: x1, y: y0 + f * side };
    return { x: x1 - f * side, y: y1 };
  };
  const unit = (s: number, d = GEO.SEG * 0.5): TrackPoint => {
    const p = at(s);
    const a = at(s - d);
    const b = at(s + d);
    return { ...p, rot: Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2 };
  };
  return { P, k, at, unit };
}

/** Центр клетки двора в экране по координатам двора из логики (единицы прототипа, клетка GEO.LS). */
export function yardPoint(l: LevelLayout, hx: number, hy: number): { x: number; y: number } {
  return { x: l.yard.x + (hx / GEO.LS) * l.yard.cell, y: l.yard.y + (hy / GEO.LS) * l.yard.cell };
}
