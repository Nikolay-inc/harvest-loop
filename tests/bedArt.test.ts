// Грядка под углом (src/ui/bedArt.ts): растения стоят внутри своей клетки, дальние рисуются раньше ближних.

import { describe, expect, it } from 'vitest';
import { BED_PLANTS, PLANT } from '../src/ui/bedArt';

describe('грядка под углом', () => {
  it('четыре растения внутри своей клетки и не налезают на соседние по ширине', () => {
    expect(BED_PLANTS).toHaveLength(4);
    for (const [x, y] of BED_PLANTS) {
      expect(Math.abs(x) + PLANT / 2).toBeLessThan(0.55);
      expect(y).toBeGreaterThan(-0.9);
      expect(y).toBeLessThan(-0.2);
    }
  });

  it('дальний ряд первым — ближний закрывает его', () => {
    const ys = BED_PLANTS.map(([, y]) => y);
    expect(ys).toEqual([...ys].sort((a, b) => a - b));
  });
});
