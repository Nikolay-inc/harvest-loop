// Физика списка с прокруткой: палец, резинка, инерция, край, нажатие или прокрутка.
import { describe, expect, it } from 'vitest';
import { rubber, Scroller, TAP_SLOP } from '../src/ui/scroll';

const make = (view = 1000, content = 3000) => {
  const s = new Scroller();
  s.resize(view, content);
  return s;
};
/** Провести пальцем от a до b за ms и отпустить. */
function swipe(s: Scroller, a: number, b: number, ms = 120, hold = 0) {
  s.down(a, 0);
  for (let t = 10; t <= ms; t += 10) s.move(a + ((b - a) * t) / ms, t);
  s.up(ms + hold);
}
const settle = (s: Scroller, ms = 6000) => {
  for (let t = 0; t < ms; t += 16) s.step(16);
};

describe('прокрутка', () => {
  it('палец ведёт список один в один, малый сдвиг — ещё нажатие', () => {
    const s = make();
    s.down(500, 0);
    s.move(500 - TAP_SLOP + 1, 10);
    expect([s.moved, s.pos]).toEqual([false, 0]);
    s.move(460, 20);
    expect([s.moved, s.pos]).toEqual([true, 0]);
    s.move(260, 30);
    expect(s.pos).toBe(200);
  });
  it('бросок едет дальше и замирает; постоял — броска нет', () => {
    const s = make(1000, 9000);
    swipe(s, 900, 500);
    const at = s.pos;
    settle(s);
    expect(s.pos).toBeGreaterThan(at + 500);
    expect(s.rolling).toBe(false);
    const q = make(1000, 9000);
    swipe(q, 900, 500, 120, 200);
    const held = q.pos;
    settle(q);
    expect(q.pos).toBe(held);
  });
  it('за краем — туже, потом возвращается точно на край', () => {
    expect(rubber(200, 1000)).toBeLessThan(120);
    expect(rubber(5000, 1000)).toBeLessThan(1000);
    const s = make();
    s.down(200, 0);
    s.move(250, 10);
    s.move(650, 400);
    expect(s.pos).toBeLessThan(0);
    expect(s.pos).toBeGreaterThan(-400);
    s.up(1000);
    settle(s, 1500);
    expect(s.pos).toBe(0);
    s.pos = 1990;
    swipe(s, 900, 300);
    settle(s);
    expect(s.pos).toBe(2000);
    expect(s.rolling).toBe(false);
  });
  it('нажатие останавливает едущий список и не считается нажатием на карточку', () => {
    const s = make(1000, 9000);
    swipe(s, 900, 500);
    expect(s.down(400, 500)).toBe(true);
    expect(s.v).toBe(0);
    s.up(520);
    expect(s.down(400, 600)).toBe(false);
  });
  it('взялись за список за краем — он не прыгает', () => {
    const s = make();
    s.pos = -100;
    s.down(500, 0);
    s.move(500 + TAP_SLOP, 10);
    expect(s.pos).toBeCloseTo(-100, 3);
  });
  it('короткий список не ездит, а только пружинит; список укоротился — место в границах', () => {
    const s = make(1000, 600);
    swipe(s, 900, 500);
    settle(s, 2000);
    expect(s.pos).toBe(0);
    const q = make();
    q.pos = 1800;
    q.resize(1000, 2200);
    expect(q.pos).toBe(1200);
  });
});
