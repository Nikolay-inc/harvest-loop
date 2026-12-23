import { describe, expect, it } from 'vitest';
import { placeRow } from '../src/ui/rowLayout';

describe('строка наград', () => {
  const cases: [number[], number, number][] = [
    [[70], 100, 700],
    [[70, 40, 95], 100, 700],
    [[60, 60, 60, 60, 60, 60], 80, 640],
    [[120, 120, 120, 120, 120, 120], 90, 300],
    [[0, 0, 50], 120, 260],
  ];
  it('пары не касаются друг друга, число — после своей картинки, строка не шире плашки', () => {
    for (const [texts, size, max] of cases) {
      const p = placeRow(texts, size, max);
      const s = size * p.scale;
      expect(p.slots).toHaveLength(texts.length);
      expect(p.w).toBeLessThanOrEqual(max + 0.01);
      p.slots.forEach((q, i) => {
        const end = texts[i] ? q.text + texts[i] * p.scale : q.x + s / 2;
        expect(q.text, 'число за картинкой').toBeGreaterThanOrEqual(q.x + s / 2);
        expect(Math.max(-(q.x - s / 2), end), 'внутри плашки').toBeLessThanOrEqual(max / 2 + 0.01);
        const next = p.slots[i + 1];
        if (next && next.y === q.y) expect(next.x - s / 2, 'следующая картинка — после числа').toBeGreaterThan(end);
        if (next && next.y !== q.y) expect(next.y - q.y).toBeGreaterThanOrEqual(s);
      });
    }
  });
  it('много пар — вторая строка, а не муравьи; две пары остаются в одной', () => {
    expect(new Set(placeRow([60, 60, 60, 60, 60, 60], 80, 500).slots.map((q) => q.y)).size).toBe(2);
    expect(new Set(placeRow([200, 200], 80, 200).slots.map((q) => q.y)).size).toBe(1);
    expect(placeRow([60, 60, 60, 60, 60, 60], 80, 500, 1).scale).toBeLessThan(0.7);
    expect(placeRow([], 80, 500).slots).toEqual([]);
  });
});
