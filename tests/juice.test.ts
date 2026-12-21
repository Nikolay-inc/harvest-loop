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

describe('повторные анимации', () => {
  it('bounce посреди прошлого bounce не растит масштаб, shake посреди тряски не сдвигает', async () => {
    const { bounce, shake } = await import('../src/ui/juice');
    const data = new Map<string, unknown>();
    const obj = {
      x: 100,
      scaleX: 1,
      scaleY: 1,
      getData: (k: string) => data.get(k),
      setData: (k: string, v: unknown) => void data.set(k, v),
      setScale(s: number) {
        this.scaleX = this.scaleY = s;
        return this;
      },
    };
    const added: Record<string, unknown>[] = [];
    const scene = { tweens: { add: (c: Record<string, unknown>) => void added.push(c), killTweensOf: () => undefined } };
    const run = () => {
      bounce(scene as never, obj as never);
      obj.scaleX = 1.25; // прервали на пике
    };
    run();
    run();
    run();
    expect(added.length).toBe(3); // движение включено — твины были
    expect(data.get('baseScale')).toBe(1);
    shake(scene as never, obj as never);
    obj.x = 113; // прервали на середине
    shake(scene as never, obj as never);
    expect(data.get('baseX')).toBe(100);
  });
});
