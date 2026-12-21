// Стартовая ферма (этап 1Б.3): постройки стоят на открытых участках, не налезают друг на друга.

import { describe, expect, it } from 'vitest';
import { cozyOf, MAP_COLS, MAP_ROWS, openCenter, openPlots, plotOf, START_FARM } from '../src/data/farmStart';

describe('стартовая ферма', () => {
  const plots = openPlots([]);

  it('новое сохранение — 4 стартовых участка, иначе — из сохранения', () => {
    expect(plots.filter(Boolean)).toHaveLength(4);
    expect(openPlots([true]).filter(Boolean)).toHaveLength(1);
  });

  it('постройки на открытой земле и без наложений', () => {
    const taken = new Set<string>();
    for (const b of START_FARM) {
      for (let dy = 0; dy < b.size; dy++) {
        for (let dx = 0; dx < b.size; dx++) {
          const x = b.x + dx;
          const y = b.y + dy;
          expect(x < MAP_COLS && y < MAP_ROWS).toBe(true);
          expect(plots[plotOf(x, y)], `${b.type} ${x},${y}`).toBe(true);
          expect(taken.has(`${x},${y}`)).toBe(false);
          taken.add(`${x},${y}`);
        }
      }
    }
  });

  it('четыре грядки с культурами, как в плане', () => {
    const beds = START_FARM.filter((b) => b.type === 'bed');
    expect(beds).toHaveLength(4);
    expect(beds.every((b) => b.crop && b.size === 1)).toBe(true);
  });

  it('уют дома и центр открытой земли', () => {
    expect(cozyOf(START_FARM)).toBe(5);
    expect(openCenter(plots)).toEqual({ x: 3, y: 6 });
  });
});
