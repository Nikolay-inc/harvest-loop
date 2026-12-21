import { describe, expect, it } from 'vitest';
import { arcPoint } from '../src/ui/juice';
import { motionAllowed } from '../src/ui/motion';
import { normalize } from '../src/state/save';

describe('сочность', () => {
  it('движение выключается настройкой игрока или системой', () => {
    expect(motionAllowed(false, false)).toBe(true);
    expect(motionAllowed(true, false)).toBe(false);
    expect(motionAllowed(false, true)).toBe(false);
  });

  it('дуга полёта: начинается и кончается в точках, середина выше обеих', () => {
    const a = { x: 100, y: 1500 };
    const b = { x: 900, y: 100 };
    expect(arcPoint(a, b, 0)).toEqual(a);
    const end = arcPoint(a, b, 1);
    expect(end.x).toBeCloseTo(b.x);
    expect(end.y).toBeCloseTo(b.y);
    const mid = arcPoint({ x: 100, y: 500 }, { x: 900, y: 500 }, 0.5);
    expect(mid.y).toBeLessThan(500);
  });

  it('настройка «уменьшить движение» сохраняется, по умолчанию выключена', () => {
    expect(normalize({ settings: {} }).settings.reduceMotion).toBe(false);
    expect(normalize({ settings: { reduceMotion: true } }).settings.reduceMotion).toBe(true);
  });
});
