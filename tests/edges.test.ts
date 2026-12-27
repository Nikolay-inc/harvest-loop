import { describe, expect, it } from 'vitest';
import { AIR, BUBBLE, bubbleAt, bubbleTop, contentBox, limits, type Thing } from '../src/farm/edges';

const CELL = 132;
const frame = { x0: 176, y0: 400, x1: 904, y1: 1800 };
const coop: Thing = { x: 20, y: 0, n: 2, up: 300, down: 37, bubble: true, bed: false };

describe('края карты', () => {
  it('пустая карта — рамка земли при любом её размере', () => {
    expect(contentBox(48, 24, CELL, [])).toEqual({ x0: 0, y0: 0, x1: 48 * CELL, y1: 24 * CELL });
    expect(contentBox(5, 7, CELL, []).y1).toBe(7 * CELL);
  });

  it('постройка и пузырь верхнего ряда поднимают верх, нижнего — опускают низ, в середине ничего не меняют', () => {
    expect(contentBox(48, 24, CELL, [{ ...coop, y: 10 }])).toEqual(contentBox(48, 24, CELL, []));
    // Пузырь выше крыши.
    expect(contentBox(48, 24, CELL, [coop]).y0).toBe(bubbleTop(coop, 2, false, CELL));
    // Крыша выше пузыря.
    expect(contentBox(48, 24, CELL, [{ ...coop, up: 480 }]).y0).toBe(2 * CELL - 480);
    // Без пузыря — только крыша.
    expect(contentBox(48, 24, CELL, [{ ...coop, bubble: false }]).y0).toBe(2 * CELL - 300);
    expect(contentBox(48, 24, CELL, [{ ...coop, y: 22 }]).y1).toBe(24 * CELL + 37);
  });

  it('верх пузыря — с каймой и покачиванием', () => {
    expect(bubbleTop(coop, 2, false, CELL)).toBe(bubbleAt(coop, 2, false, CELL).y - BUBBLE.done - BUBBLE.rim - BUBBLE.bob);
  });

  it('на любом масштабе до упора — содержимое ровно на воздух от панели', () => {
    const box = contentBox(48, 24, CELL, [coop, { ...coop, y: 22 }]);
    for (const s of [0.7, 0.86, 1, 1.4]) {
      const l = limits(frame, box, s);
      expect(l.y1 + box.y0 * s).toBeCloseTo(frame.y0 + AIR);
      expect(l.y0 + box.y1 * s).toBeCloseTo(frame.y1 - AIR);
      expect(l.x1 + box.x0 * s).toBeCloseTo(frame.x0 + AIR);
      expect(l.x0 + box.x1 * s).toBeCloseTo(frame.x1 - AIR);
      expect(l.x0).toBeLessThan(l.x1);
      expect(l.y0).toBeLessThan(l.y1);
    }
  });

  it('карта меньше свободного места — стоит по середине', () => {
    const l = limits(frame, { x0: 0, y0: 0, x1: 100, y1: 100 }, 1);
    expect([l.x0, l.y0]).toEqual([l.x1, l.y1]);
    expect(l.x0 + 50).toBe((frame.x0 + frame.x1) / 2);
  });
});
