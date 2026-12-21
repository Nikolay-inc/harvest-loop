// Раскладка уровня (этап 1Б.3): блоки идут сверху вниз без наложений и помещаются в экран любой высоты.

import { describe, expect, it } from 'vitest';
import { BASE, levelLayout } from '../src/ui/levelLayout';
import { W } from '../src/ui/theme';

const cases = [
  // Узкий 9:16 (375×667): между шапкой и бустерами — около 1530.
  { top: 155, bottom: 1690, n: 7, cols: 6, rows: 5 },
  // Высокий 430×932: раскладка вытянута до 2240.
  { top: 155, bottom: 2010, n: 7, cols: 6, rows: 5 },
  // Самые большие уровни плана: поле 9×9, двор 7×7.
  { top: 155, bottom: 1690, n: 9, cols: 7, rows: 7 },
  { top: 155, bottom: 1690, n: 6, cols: 6, rows: 4 },
];

describe('levelLayout', () => {
  for (const c of cases) {
    it(`поле ${c.n}×${c.n}, двор ${c.cols}×${c.rows}, высота ${c.bottom - c.top}`, () => {
      const l = levelLayout(c.top, c.bottom, c.n, c.cols, c.rows);
      // По вертикали: дорога → навес → двор, всё между top и bottom.
      expect(l.road.y).toBeGreaterThanOrEqual(c.top - 0.01);
      expect(l.road.y + l.road.h).toBeLessThanOrEqual(l.shed.y);
      expect(l.shed.y + l.shed.h).toBeLessThanOrEqual(l.yard.area.y);
      expect(l.yard.area.y + l.yard.area.h).toBeLessThanOrEqual(c.bottom + 0.01);
      // По ширине — внутри экрана с полями.
      for (const r of [l.road, l.shed, l.yard.area]) {
        expect(r.x).toBeGreaterThanOrEqual(BASE.side - 0.01);
        expect(r.x + r.w).toBeLessThanOrEqual(W - BASE.side + 0.01);
      }
      // Поле внутри рамки, рамка внутри кольца дороги (полоса дороги со всех сторон одинаковая).
      expect(l.field.x + l.field.n * l.field.cell + l.frame.t).toBeCloseTo(l.frame.x + l.frame.w);
      expect(l.frame.x - l.road.x).toBeCloseTo(l.road.width);
      expect(l.road.x + l.road.w - (l.frame.x + l.frame.w)).toBeCloseTo(l.road.width);
      expect(l.scale).toBeLessThanOrEqual(BASE.maxScale);
    });
  }

  it('на высоком экране блоки крупнее, чем на узком', () => {
    const narrow = levelLayout(155, 1690, 7, 6, 5);
    const tall = levelLayout(155, 2010, 7, 6, 5);
    expect(tall.field.cell).toBeGreaterThan(narrow.field.cell);
  });
});
