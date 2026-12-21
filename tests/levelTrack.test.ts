// Перевод кольца и двора логики в экран: полосы сбора — у середин рядов поля, звенья смотрят по ходу движения.

import { describe, expect, it } from 'vitest';
import { GEO, ringGeometry } from '../src/core/level';
import { levelLayout } from '../src/ui/levelLayout';
import { makeTrack, yardPoint } from '../src/ui/levelTrack';

const L = levelLayout(300, 1700, 7, 6, 6);
const T = makeTrack(L);

describe('кольцо', () => {
  it('начинается в левом нижнем углу средней линии и идёт по часовой', () => {
    const half = L.road.width / 2;
    expect(T.at(0).x).toBeCloseTo(L.road.x + half);
    expect(T.at(0).y).toBeCloseTo(L.road.y + L.road.h - half);
    const q = T.P / 4;
    expect(T.at(q).y).toBeCloseTo(L.road.y + half);
    expect(T.at(2 * q).x).toBeCloseTo(L.road.x + L.road.w - half);
    expect(T.at(T.P).x).toBeCloseTo(T.at(0).x);
    expect(T.at(T.P).y).toBeCloseTo(T.at(0).y);
  });

  it('полосы сбора — напротив середин рядов и столбцов поля (с точностью до 5 % клетки)', () => {
    const { lanes } = ringGeometry(7);
    const { x, y, cell } = L.field;
    for (const ln of lanes) {
      const p = T.at(ln.s);
      if (ln.k === 0 || ln.k === 2) expect(Math.abs(p.y - (y + (ln.i + 0.5) * cell))).toBeLessThan(cell * 0.05);
      else expect(Math.abs(p.x - (x + (ln.i + 0.5) * cell))).toBeLessThan(cell * 0.05);
    }
  });

  it('звено смотрит по ходу: на левой стороне — вверх, на верхней — вправо', () => {
    expect(T.unit(T.P * 0.1).rot).toBeCloseTo(0);
    expect(T.unit(T.P * 0.375).rot).toBeCloseTo(Math.PI / 2);
    // На углу — промежуточный поворот.
    const corner = T.unit(T.P / 4).rot;
    expect(corner).toBeGreaterThan(0.1);
    expect(corner).toBeLessThan(Math.PI / 2 - 0.1);
  });
});

it('двор: середина клетки логики — середина клетки экрана', () => {
  const p = yardPoint(L, 2.5 * GEO.LS, 1.5 * GEO.LS);
  expect(p.x).toBeCloseTo(L.yard.x + 2.5 * L.yard.cell);
  expect(p.y).toBeCloseTo(L.yard.y + 1.5 * L.yard.cell);
});
