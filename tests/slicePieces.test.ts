import { describe, expect, it } from 'vitest';
import { slicePieces } from '../src/ui/slicePieces';

describe('куски 9-slice для Canvas', () => {
  const area = (p: ReturnType<typeof slicePieces>) => p.reduce((s, q) => s + q.dw * q.dh, 0);
  it('девять кусков закрывают элемент целиком, углы не тянутся', () => {
    const p = slicePieces(100, 80, 400, 300, { left: 20, right: 20, top: 10, bottom: 10 });
    expect(p).toHaveLength(9);
    expect(area(p)).toBe(400 * 300);
    expect(p[8]).toEqual({ sx: 80, sy: 70, sw: 20, sh: 10, dx: 380, dy: 290, dw: 20, dh: 10 });
  });
  it('3-slice — три куска во всю высоту', () => {
    const p = slicePieces(100, 80, 400, 80, { left: 30, right: 30, top: 0, bottom: 0 });
    expect(p).toHaveLength(3);
    expect(area(p)).toBe(400 * 80);
  });
  it('середины нет — остаются только края', () => {
    expect(slicePieces(100, 80, 60, 80, { left: 30, right: 30, top: 0, bottom: 0 })).toHaveLength(2);
  });
});
