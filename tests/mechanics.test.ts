// Механики этапов (этап 4): каждое правило — на маленьком уровне.

import { describe, expect, it } from 'vitest';
import { genLayout, lvCfg, mechanics } from '../src/core/gen';
import { botRandom, sim } from '../src/core/bots';
import { levelData } from '../src/data/levels';
import { capacity, LevelGame, mechanicsOf, PUMPKIN, WEED, yardPath, type Dir, type LevelData, type LevelEvent, type TrainSpec } from '../src/core/level';

const train = (id: number, c: number, trailers: number, x: number, y: number, d: Dir, over: Partial<TrainSpec> = {}): TrainSpec => ({ id, c, cap: trailers * 3, len: trailers + 1, x, y, d, ...over });
const level = (over: Partial<LevelData>): LevelData => ({ L: 50, N: 2, cols: [0, 1], g: [[0, 0], [0, 1]], rows: 5, yc: 5, SL: 6, RC: 12, moves: Infinity, trains: [], E: [], ...over });

function run(G: LevelGame, seconds: number) {
  const log: LevelEvent[] = [];
  const off = G.on((e) => log.push(e));
  for (let t = 0; t < seconds * 30 && G.status === 'play'; t++) G.update(1 / 30);
  off();
  return log;
}
const kinds = (log: LevelEvent[]) => log.flatMap((e) => (e.type === 'collect' ? [e.what] : []));

describe('сорняки', () => {
  it('первый проезжающий поезд любой культуры выбрасывает сорняк: места не занимает, но в этой полосе больше ничего не берёт', () => {
    const G = new LevelGame(level({ N: 3, g: [[1, 1, 1], [WEED, 0, 1], [1, 1, 1]], trains: [train(1, 0, 1, 0, 0, 0)] }));
    G.launchTrain(G.headOf(1)!);
    const first = run(G, 1.6);
    expect(first.filter((e) => e.type === 'weed')).toHaveLength(1);
    expect(kinds(first)).toEqual([]);
    expect(G.ring[0].a).toBe(3);
    // Со следующего круга грядка за сорняком открыта.
    run(G, 10);
    expect(G.shed).toHaveLength(1);
    G.launchShed(0);
    expect(kinds(run(G, 2))).toEqual(['crop']);
  });

  it('для победы сорняки не нужны и в урожай не идут', () => {
    const G = new LevelGame(level({ g: [[0, null], [null, WEED]], trains: [train(1, 0, 1, 0, 0, 0)] }));
    expect(G.total).toBe(1);
    G.launchTrain(G.headOf(1)!);
    run(G, 8);
    expect(G.status).toBe('win');
  });

  it('поездов не осталось, а грядки есть — пауза «stuck», продолжить нельзя', () => {
    const G = new LevelGame(level({ g: [[0, 0], [0, 0]], trains: [train(1, 0, 1, 0, 0, 0)] }));
    G.launchTrain(G.headOf(1)!);
    const log = run(G, 12);
    expect(log.at(-1)).toEqual({ type: 'pause', why: 'stuck' });
    G.cont(5);
    expect(G.status).toBe('pause');
  });
});

describe('брезент', () => {
  it('поезд открывается, когда его путь освободился', () => {
    const G = new LevelGame(level({ trains: [train(1, 0, 1, 0, 2, 0, { tarp: true }), train(2, 1, 1, 0, 0, 3)] }));
    expect(G.headOf(1)!.open).toBe(false);
    G.on((e) => e.type === 'reveal' && expect(e.train.id).toBe(1));
    G.launchTrain(G.headOf(2)!);
    expect(G.headOf(1)!.open).toBe(true);
  });
  it('накрытый со свободным путём виден сразу', () => {
    const G = new LevelGame(level({ trains: [train(1, 0, 1, 0, 0, 0, { tarp: true })] }));
    expect(G.headOf(1)!.open).toBe(true);
  });
});

describe('тыква', () => {
  const g = () => [[PUMPKIN, PUMPKIN, 0], [PUMPKIN, PUMPKIN, 0], [1, 1, 1]];
  it('оранжевый поезд увозит её целиком, если есть три места', () => {
    const G = new LevelGame(level({ N: 3, g: g(), big: [[0, 0]], trains: [train(1, 0, 2, 0, 0, 0)] }));
    G.launchTrain(G.headOf(1)!);
    const log = run(G, 10);
    expect(kinds(log)).toEqual(['pumpkin', 'crop', 'crop']);
    expect(G.pumpkins).toBe(0);
    expect(G.left).toBe(3);
  });
  it('мест не хватает — увозят по долькам, остаток ждёт следующего оранжевого', () => {
    const G = new LevelGame(level({ N: 3, g: [[0, PUMPKIN, PUMPKIN], [0, PUMPKIN, PUMPKIN], [0, 1, 1]], big: [[1, 0]], trains: [train(1, 0, 1, 0, 0, 0), train(2, 0, 1, 1, 0, 0), train(3, 1, 1, 2, 0, 0)] }));
    const log: LevelEvent[] = [];
    G.on((e) => log.push(e));
    G.launchTrain(G.headOf(3)!); // чужой цвет тыкву не трогает
    G.launchTrain(G.headOf(1)!);
    G.launchTrain(G.headOf(2)!);
    run(G, 14);
    for (let i = 0; i < 3 && G.shed.length; i++) G.launchShed(0), run(G, 14);
    const slices = log.flatMap((e) => (e.type === 'collect' && e.what === 'pumpkin' ? [e] : []));
    expect(slices.reduce((s, e) => s + e.n, 0)).toBe(3);
    expect(slices.at(-1)!.rest).toBe(0);
    expect(slices.every((e) => e.train.c === 0)).toBe(true);
    expect(G.status).toBe('win');
  });
});

describe('мест столько же, сколько урожая', () => {
  it('любая раскладка генератора — равенство по каждому цвету, на картинках лишних меньше прицепа', () => {
    for (let L = 1; L <= 150; L += 4) {
      for (let s = 0; s < 6; s++) {
        const lay = genLayout(L, 300 + s);
        if (lay) for (const q of capacity(lay)) expect(q.seats, `L${L}, цвет ${q.color}`).toBe(q.crop);
      }
    }
    const pic = [[0, 0, 0, 0, 0, 0], [0, 1, 1, 1, 1, 0], [0, 1, 0, 0, 1, 0], [0, 1, 1, 1, 1, 0], [0, 0, 0, 0, 0, null]];
    for (const q of capacity(genLayout(8, 5, { pic, N: 6, k: 2, cols: [0, 1] }) ?? level({}))) expect(q.seats - q.crop).toBeLessThan(3);
  });
  it('случайный бот не застревает без поездов', () => {
    for (const L of [13, 17, 33, 38, 47, 58, 83]) for (let seed = 1; seed <= 15; seed++) expect(sim(levelData(L), botRandom, seed).why, `L${L}`).not.toBe('stuck');
  });
});

describe('разноцветные прицепы', () => {
  it('каждый прицеп собирает свою культуру', () => {
    const G = new LevelGame(level({ g: [[0, 1], [0, 1]], trains: [train(1, 0, 2, 0, 0, 0, { cs: [0, 1] })] }));
    G.launchTrain(G.headOf(1)!);
    const log = run(G, 10);
    const cars = log.flatMap((e) => (e.type === 'collect' ? [[e.color, e.car]] : []));
    expect(cars.sort()).toEqual([[0, 0], [0, 0], [1, 1], [1, 1]]);
    expect(G.status).toBe('win');
  });
});

describe('шлагбаум', () => {
  it('закрывает путь, пока не выехал поезд с ключом', () => {
    const G = new LevelGame(level({ trains: [train(1, 0, 1, 0, 3, 0), train(2, 1, 1, 4, 0, 0)], gate: { cells: [[0, 1], [1, 1]], key: 2 } }));
    expect(G.pathFree(G.headOf(1)!)).toBe(false);
    const log: LevelEvent[] = [];
    G.on((e) => log.push(e));
    G.launchTrain(G.headOf(2)!);
    expect(log.some((e) => e.type === 'gate')).toBe(true);
    expect(G.pathFree(G.headOf(1)!)).toBe(true);
  });
});

describe('стога', () => {
  it('первый проход снимает стог и не занимает место, грядку берут следующим проходом', () => {
    const G = new LevelGame(level({ N: 3, g: [[1, 1, 1], [0, 1, 1], [1, 1, 1]], hay: [[0, 1]], trains: [train(1, 0, 1, 0, 0, 0)] }));
    expect(G.exCount()[0]).toBeUndefined();
    G.launchTrain(G.headOf(1)!);
    let log = run(G, 10);
    expect(log.filter((e) => e.type === 'hay')).toHaveLength(1);
    expect(kinds(log)).toEqual([]);
    expect(G.shed).toHaveLength(1);
    G.launchShed(0);
    log = run(G, 6);
    expect(kinds(log)).toEqual(['crop']);
  });
});

describe('повороты двора', () => {
  const map = (turns: [number, number, Dir][], blocked: [number, number][] = []) => ({
    yc: 5, rows: 5, blocked: (x: number, y: number) => blocked.some(([a, b]) => a === x && b === y), turn: (x: number, y: number) => turns.find(([a, b]) => a === x && b === y)?.[2],
  });
  it('поезд сворачивает по стрелке, путь считается с учётом поворота', () => {
    const p = yardPath(map([[1, 1, 1]]), 1, 3, 0);
    expect(p).toEqual({ cells: [[1, 2], [1, 1], [2, 1], [3, 1], [4, 1]], out: 1, free: true });
    expect(yardPath(map([[1, 1, 1]], [[3, 1]]), 1, 3, 0).free).toBe(false);
  });
  it('стрелка навстречу и круг — пути нет', () => {
    expect(yardPath(map([[1, 1, 2]]), 1, 3, 0).free).toBe(false);
    expect(yardPath(map([[1, 1, 1], [3, 1, 2], [3, 3, 3], [1, 3, 0]]), 1, 2, 0).free).toBe(false);
  });
  it('состав едет за трактором по той же ломаной и целиком выезжает на дорогу', () => {
    const G = new LevelGame(level({ trains: [train(1, 0, 1, 1, 3, 0)], turns: [[1, 1, 1]] }));
    G.launchTrain(G.headOf(1)!);
    const l = G.leaving[0];
    const seen = new Set<Dir>();
    for (let i = 0; i < 60 && G.leaving.length; i++) {
      const [a, b] = [G.leavingAt(l, 0), G.leavingAt(l, 1)];
      seen.add(a.d);
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThanOrEqual(44.1);
      G.update(1 / 60);
    }
    expect([...seen].sort()).toEqual([0, 1]);
    run(G, 1);
    expect(G.ring).toHaveLength(1);
  });
});

describe('комбайн', () => {
  it('собирает все грядки своего цвета в ряду', () => {
    const g = () => [[1, 1, 1], [0, 0, 0], [1, 1, 1]];
    const one = new LevelGame(level({ N: 3, g: g(), trains: [train(1, 0, 2, 0, 0, 0, { comb: true })] }));
    one.launchTrain(one.headOf(1)!);
    const first = run(one, 1.6).filter((e) => e.type === 'collect');
    expect(first).toHaveLength(3);
  });
});

describe('генератор с механиками', () => {
  it('механики приходят по плану — новая каждые 10 уровней', () => {
    expect(mechanics(10)).toMatchObject({ weeds: 0, tarps: 0, gate: false });
    expect(mechanics(11).weeds).toBeGreaterThan(0);
    expect(mechanics(21).tarps).toBeGreaterThan(0);
    expect(mechanics(31).pumpkins).toBeGreaterThan(0);
    expect(mechanics(41).multi).toBeGreaterThan(0);
    expect(mechanics(51).gate).toBe(true);
    expect(mechanics(61).hay).toBeGreaterThan(0);
    expect(mechanics(71).turns).toBeGreaterThan(0);
    expect(mechanics(81).combines).toBeGreaterThan(0);
  });
  it('раскладка содержит свою механику, поезда не стоят на стрелках и шлагбауме', () => {
    for (const [L, m] of [[15, 'weed'], [25, 'tarp'], [35, 'pumpkin'], [45, 'multi'], [55, 'gate'], [65, 'hay'], [75, 'turns'], [85, 'combine']] as const) {
      let lay: LevelData | null = null;
      for (let s = 0; s < 400 && !(lay && mechanicsOf(lay).includes(m)); s++) lay = genLayout(L, 100 + s);
      expect(lay, `L${L}`).toBeTruthy();
      expect(mechanicsOf(lay!), `L${L}`).toContain(m);
      const G = new LevelGame(lay!);
      const special = [...(lay!.gate?.cells ?? []), ...(lay!.turns ?? [])];
      for (const [x, y] of special) expect(G.occ[y][x], `L${L}`).toBeNull();
      expect(lay!.N).toBe(lvCfg(L).N);
    }
  });
});
