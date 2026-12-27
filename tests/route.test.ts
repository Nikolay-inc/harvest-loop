// Грузовик: путь только по дороге и дорожкам, плавная езда, остановка у доски.
import { describe, expect, it } from 'vitest';
import { BRIDGES, RIVER_Y, ROAD_Y } from '../src/farm/map';
import { driveable, Ride, RIDE, ROAD_ENDS, route, stopAt, type Cell } from '../src/farm/route';
import { emptySave } from '../src/state/save';

const farm = (...paths: [number, number][]) => {
  const d = emptySave();
  d.buildings = paths.map(([x, y], i) => ({ id: `p${i}`, type: 'path', x, y, lv: 1, t0: 0 }));
  return d;
};
const BRIDGE = BRIDGES[1];
const left: Cell = { x: ROAD_ENDS[0], y: ROAD_Y };
const right: Cell = { x: ROAD_ENDS[1], y: ROAD_Y };
/** Дорожка вверх от дороги и вправо: 8:11, 8:10, 8:9, 9:9, 10:9. */
const lane: [number, number][] = [[8, 11], [8, 10], [8, 9], [9, 9], [10, 9]];

describe('путь грузовика', () => {
  it('едет по дороге и дорожкам, на траву не съезжает', () => {
    const ok = driveable(farm(...lane, [3, 3]), true);
    const path = route(ok, left, { x: 10, y: 9 })!;
    expect(path.every(ok)).toBe(true);
    for (let i = 1; i < path.length; i++) expect(Math.abs(path[i].x - path[i - 1].x) + Math.abs(path[i].y - path[i - 1].y)).toBe(1);
    expect(path[path.length - 1]).toEqual({ x: 10, y: 9 });
    // Дорожка, не связанная с дорогой.
    expect(route(ok, left, { x: 3, y: 3 })).toBeNull();
    expect(route(ok, left, { x: 5, y: 10 })).toBeNull();
  });
  it('за реку — через мост', () => {
    const ok = driveable(farm([BRIDGE, RIVER_Y + 1], [BRIDGE + 1, RIVER_Y + 1]), true);
    const path = route(ok, right, { x: BRIDGE + 1, y: RIVER_Y + 1 })!;
    expect(path).toContainEqual({ x: BRIDGE, y: RIVER_Y });
  });
  it('без спрайтов «вверх» и «вниз» — только по главной дороге', () => {
    const d = farm(...lane);
    const board = { type: 'orders', x: 9, y: 8 };
    const flat = stopAt(d, board, left, false);
    expect(flat.every((c) => c.y === ROAD_Y)).toBe(true);
    expect(flat[flat.length - 1]).toEqual({ x: 9, y: ROAD_Y });
    const full = stopAt(d, board, left, true);
    expect(full[full.length - 1]).toEqual({ x: 9, y: 9 });
  });
  it('доска у дороги — встаёт напротив неё', () => {
    const p = stopAt(farm(), { type: 'orders', x: 11, y: ROAD_Y - 1 }, right, true);
    expect(p[p.length - 1]).toEqual({ x: 11, y: ROAD_Y });
    expect(p.every((c) => c.y === ROAD_Y)).toBe(true);
  });
});

describe('езда', () => {
  it('без прыжков: скорость меняется плавно, перед поворотом медленнее, в конце — стоп', () => {
    const ok = driveable(farm(...lane), true);
    const ride = new Ride(route(ok, left, { x: 10, y: 9 })!, false, true);
    let was = ride.at!;
    let v = ride.v;
    let dir = ride.dir;
    const dirs = [dir];
    for (let t = 0; !ride.done; t += 16) {
      expect(t).toBeLessThan(30_000);
      ride.step(16);
      const at = ride.at!;
      expect(Math.hypot(at.x - was.x, at.y - was.y)).toBeLessThanOrEqual(RIDE.cruise * 16 + 1e-9);
      expect(Math.abs(ride.v - v)).toBeLessThan(RIDE.acc * 16 * 6 + RIDE.crawl);
      // Всегда на середине клетки поперёк движения — с дорожки не съезжает.
      expect(ok({ x: Math.round(at.x), y: Math.round(at.y) })).toBe(true);
      expect(Math.min(Math.abs(at.x - Math.round(at.x)), Math.abs(at.y - Math.round(at.y)))).toBeLessThan(1e-9);
      if (ride.dir !== dir) {
        expect(ride.v).toBeLessThan(RIDE.turn * 1.2);
        dirs.push((dir = ride.dir));
      }
      [was, v] = [at, ride.v];
    }
    expect(dirs).toEqual(['right', 'up', 'right']);
    expect(ride.at).toEqual({ x: 10, y: 9 });
    expect(ride.v).toBe(0);
  });
  it('трогается с места', () => {
    const ride = new Ride(route(driveable(farm(), false), { x: 5, y: ROAD_Y }, right)!, true, false);
    ride.step(16);
    expect(ride.v).toBeLessThan(RIDE.cruise / 5);
    while (!ride.done) ride.step(16);
    expect(ride.v).toBeCloseTo(RIDE.cruise, 6);
  });
});
