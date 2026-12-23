// Перекраска комбайна: зелёный корпус — в цвет культуры, остальное не трогаем.
import { describe, expect, it } from 'vitest';
import { repaintGreen } from '../src/ui/repaint';

const run = (rgb: number[], color: number) => {
  const px = new Uint8ClampedArray([...rgb, 255]);
  repaintGreen(px, color);
  return [...px].slice(0, 3);
};

describe('перекраска', () => {
  it('зелёный корпус становится красным, синим, оранжевым', () => {
    const [r, g, b] = run([90, 180, 40], 0xe8423f);
    expect(r).toBeGreaterThan(Math.max(g, b) * 2);
    const blue = run([90, 180, 40], 0x3b78e0);
    expect(blue[2]).toBeGreaterThan(blue[1]);
    expect(blue[1]).toBeGreaterThan(blue[0]);
    const orange = run([90, 180, 40], 0xff8a1f);
    expect(orange[0]).toBeGreaterThan(orange[1]);
    expect(orange[1]).toBeGreaterThan(orange[2]);
  });
  it('тень темнее, блик светлее', () => {
    const sum = (a: number[]) => a[0] + a[1] + a[2];
    expect(sum(run([40, 90, 20], 0xe8423f))).toBeLessThan(sum(run([90, 180, 40], 0xe8423f)));
    expect(sum(run([190, 235, 150], 0xe8423f))).toBeGreaterThan(sum(run([90, 180, 40], 0xe8423f)));
  });
  it('колёса, ножи, фары и кабина остаются', () => {
    for (const c of [[60, 58, 60], [240, 180, 40], [255, 140, 20], [240, 228, 200], [74, 46, 27]]) expect(run(c, 0x3b78e0)).toEqual(c);
  });
});
