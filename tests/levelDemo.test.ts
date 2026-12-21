// Пример уровня (этап 1Б.3): поезда двора не налезают друг на друга и не выходят за двор.

import { describe, expect, it } from 'vitest';
import { DEMO_FIELD, DEMO_TRAINS, DEMO_YARD } from '../src/data/levelDemo';
import { trainCells } from '../src/level/trains';

describe('пример уровня', () => {
  it('поле 7×7 кольцами', () => {
    expect(DEMO_FIELD).toHaveLength(7);
    expect(DEMO_FIELD[0][3]).toBe('carrot');
    expect(DEMO_FIELD[1][3]).toBe('cabbage');
    expect(DEMO_FIELD[3][3]).toBe('wheat');
  });

  it('поезда занимают свои клетки без наложений', () => {
    const taken = new Set<string>();
    for (const t of DEMO_TRAINS) {
      for (const [x, y] of trainCells(t)) {
        expect(x >= 0 && x < DEMO_YARD.cols && y >= 0 && y < DEMO_YARD.rows, `${t.crop} ${x},${y}`).toBe(true);
        expect(taken.has(`${x},${y}`), `${x},${y}`).toBe(false);
        taken.add(`${x},${y}`);
      }
    }
    expect(taken.size).toBe(DEMO_YARD.cols * DEMO_YARD.rows);
  });
});
