// v12 → v13: бывшие постройки 3×3 стали 2×2 и не потеряли ни места, ни подъезда.
import { describe, expect, it } from 'vitest';
import { def, ITEM_TYPES, canUpgrade } from '../src/data/buildings';
import { hasAccess, sizeOf } from '../src/farm/farm';
import { ROAD_Y } from '../src/farm/map';
import { emptySave, migrate, type SaveData } from '../src/state/save';

const old = (buildings: object[]) => ({ ...emptySave(), version: 12, plots: Array(36).fill(true), buildings });
/** Где стоит на карте той версии: широкая карта (v18) сдвинула всё на 15 клеток. */
const at = (d: SaveData, id: string) => ((b) => ({ ...b, x: b.x - 15 }))(d.buildings.find((b) => b.id === id)!);
const item = (id: string, type: string, x: number, y: number, more = {}) => ({ id, type, x, y, lv: 1, t0: 0, ...more });
const lane = (x: number, from: number) => Array.from({ length: ROAD_Y - from }, (_, i) => item(`p${x}_${from + i}`, 'path', x, from + i));

describe('постройки 2×2', () => {
  it('в каталоге больше нет построек крупнее 2×2', () => {
    for (const t of ITEM_TYPES) if (canUpgrade(t)) expect(def(t).size, t).toBe(2);
  });

  it('остаётся у переднего края своего места, уровень и работа — как были', () => {
    const jobs = [{ g: 'cheese', n: 1, end: 5 }];
    const d = migrate(old([item('c', 'cheese', 3, 3, { lv: 2, jobs }), item('m', 'mill', 9, 3)]));
    expect(at(d, 'c')).toMatchObject({ x: 3, y: 4, lv: 2, jobs });
    expect(at(d, 'm')).toMatchObject({ x: 9, y: 3 });
  });

  it('подъезд не пропадает: дорожка слева, справа, спереди и сзади', () => {
    const cases: [object[], number, number][] = [
      [lane(2, 4), 3, 3], // слева
      [lane(6, 4), 3, 3], // справа
      [lane(5, 6), 3, 3], // спереди, под правым краем
      [[...lane(6, 2), item('q1', 'path', 5, 2), item('q2', 'path', 4, 2)], 3, 3], // справа и сзади
    ];
    for (const [paths, x, y] of cases) {
      const d = migrate(old([...paths, item('t', 'townhall', x, y)]));
      const b = at(d, 't');
      expect(hasAccess(d, d.buildings.find((q) => q.id === 't')!), JSON.stringify([b.x, b.y])).toBe(true);
      expect(b.x >= x && b.x + sizeOf(b) <= x + 3 && b.y >= y && b.y + sizeOf(b) <= y + 3).toBe(true);
    }
  });
});
