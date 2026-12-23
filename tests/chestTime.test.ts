// Сцена сундука: без рывков от начала до конца, около 2,5 с, награды по одной.
import { describe, expect, it } from 'vitest';
import { CHEST_T, chestEnd, chestPose, DROP, lootPose } from '../src/ui/chestTime';

describe('сундук', () => {
  it('длится около 2,5 с, тряска — 0,8 с', () => {
    expect(CHEST_T.open - CHEST_T.shake).toBe(800);
    for (const n of [1, 2, 3, 4]) {
      expect(chestEnd(n)).toBeGreaterThan(2100);
      expect(chestEnd(n)).toBeLessThan(2800);
    }
  });
  it('прилетает сверху и плавно меняет позу — ни одного скачка', () => {
    expect(chestPose(0).y).toBe(-DROP);
    let a = chestPose(0);
    for (let t = 2; t <= chestEnd(4); t += 2) {
      const b = chestPose(t);
      expect(Math.abs(b.y - a.y), `y ${t}`).toBeLessThan(14);
      expect(Math.abs(b.angle - a.angle), `угол ${t}`).toBeLessThan(1.2);
      expect(Math.abs(b.sx - a.sx), `ширина ${t}`).toBeLessThan(0.02);
      expect(Math.abs(b.sy - a.sy), `высота ${t}`).toBeLessThan(0.02);
      a = b;
    }
    expect(a).toEqual({ y: 0, sx: 1, sy: 1, angle: 0, open: true, shake: 0 });
  });
  it('тряска нарастает, открывается в прыжке до 1,15', () => {
    const at = (k: number) => Math.max(...Array.from({ length: 40 }, (_, i) => chestPose(CHEST_T.shake + 800 * k + i * 2).shake));
    expect(at(0.2)).toBeLessThan(at(0.5));
    expect(at(0.5)).toBeLessThan(at(0.8));
    expect(chestPose(CHEST_T.swap - 1).open).toBe(false);
    expect(chestPose(CHEST_T.swap).open).toBe(true);
    expect(chestPose(CHEST_T.swap).y).toBeLessThan(-20);
    expect(chestPose((CHEST_T.open + CHEST_T.rest) / 2).sx).toBeCloseTo(1.15, 3);
  });
  it('награды вылетают по одной через 0,15 с и к концу все на месте', () => {
    expect(lootPose(CHEST_T.loot + 149, 1).fly).toBe(-1);
    expect(lootPose(CHEST_T.loot + 151, 1).fly).toBeGreaterThan(0);
    for (let i = 0; i < 4; i++) {
      const end = lootPose(chestEnd(4), i);
      expect(end.fly).toBe(1);
      expect(end.count).toBe(1);
      expect(end.hop).toBeCloseTo(0, 6);
    }
  });
});
