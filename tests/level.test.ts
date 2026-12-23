// Правила уровня (этап 2.1): каждое правило из плана — отдельной проверкой на маленьких уровнях.

import { describe, expect, it } from 'vitest';
import { botGreedy, botPatient, botPlan, botRandom, rng, sim } from '../src/core/bots';
import { genLayout, genLevel, lvCfg } from '../src/core/gen';
import { levelData } from '../src/data/levels';
import { levelReward } from '../src/data/rewards';
import { exposedCells, LevelGame, ringGeometry, starsFor, starSteps, type LevelData, type LevelEvent, type TrainSpec } from '../src/core/level';

const train = (id: number, c: number, trailers: number, x: number, y: number, d: TrainSpec['d']): TrainSpec => ({ id, c, cap: trailers * 3, len: trailers + 1, x, y, d });

function level(over: Partial<LevelData> = {}): LevelData {
  return {
    L: 5,
    N: 2,
    cols: [0, 1],
    g: [
      [0, 0],
      [0, 1],
    ],
    rows: 3,
    yc: 3,
    SL: 6,
    RC: 9,
    moves: Infinity,
    trains: [train(1, 0, 1, 0, 1, 0)],
    E: [1],
    ...over,
  };
}

function run(G: LevelGame, seconds: number, log: LevelEvent[] = []) {
  const off = G.on((e) => log.push(e));
  for (let t = 0; t < seconds * 30 && G.status === 'play'; t++) G.update(1 / 30);
  off();
  return log;
}

describe('двор', () => {
  it('поезд занимает голову и клетки за ней по числу прицепов', () => {
    const G = new LevelGame(level({ trains: [train(1, 0, 2, 1, 2, 2)], rows: 4 }));
    expect(G.cells(G.headOf(1)!)).toEqual([
      [1, 2],
      [1, 1],
      [1, 0],
    ]);
    const G2 = new LevelGame(level({ trains: [train(1, 0, 2, 0, 0, 3)] }));
    expect(G2.occ[0].map((t) => t?.id ?? 0)).toEqual([1, 1, 1]);
  });

  it('выезд только прямо по стрелке и только при свободном пути; каждый выезд — ход', () => {
    const G = new LevelGame(level({ trains: [train(1, 0, 1, 0, 2, 0), train(2, 1, 1, 1, 0, 1)], rows: 4 }));
    const a = G.headOf(1)!;
    const b = G.headOf(2)!;
    expect(G.pathFree(a)).toBe(false); // впереди (вверх) стоит второй
    expect(G.launchTrain(a)).toBe(false);
    expect(G.used).toBe(0);
    expect(G.pathFree(b)).toBe(true);
    expect(G.launchTrain(b)).toBe(true);
    expect(G.used).toBe(1);
    expect(G.pathFree(a)).toBe(true);
  });

  it('ходы кончились — выезда нет', () => {
    const G = new LevelGame(level({ moves: 0 }));
    expect(G.launchTrain(G.headOf(1)!)).toBe(false);
  });
});

describe('дорога', () => {
  it('вмещает RC клеток длины: выехавший поезд её уже занимает', () => {
    const G = new LevelGame(level({ RC: 3, trains: [train(1, 0, 1, 0, 1, 0), train(2, 1, 1, 2, 1, 0)] }));
    expect(G.launchTrain(G.headOf(1)!)).toBe(true);
    expect(G.room(G.headOf(2)!)).toBe(false);
    expect(G.launchTrain(G.headOf(2)!)).toBe(false);
  });

  it('следующий въезжает на кольцо, только когда хвост предыдущего прошёл начало', () => {
    const G = new LevelGame(level({ g: [[1, 1], [1, 0]], trains: [train(1, 0, 1, 0, 1, 0), train(2, 0, 1, 2, 1, 0)] }));
    G.launchTrain(G.headOf(1)!);
    G.launchTrain(G.headOf(2)!);
    const enters: number[] = [];
    G.on((e) => e.type === 'enter' && enters.push(G.ring[0]?.s ?? -1));
    run(G, 0.3);
    expect(G.ring).toHaveLength(1);
    run(G, 2);
    expect(G.ring.length).toBe(2);
    const [first, second] = G.ring;
    expect(first.s - second.s).toBeGreaterThan(21);
  });

  it('полосы сбора идут по кругу от левого нижнего угла', () => {
    const { lanes, P } = ringGeometry(7);
    expect(lanes).toHaveLength(28);
    expect(lanes.every((l, i) => i === 0 || l.s > lanes[i - 1].s)).toBe(true);
    expect(lanes[0]).toMatchObject({ k: 0, i: 6 });
    expect(lanes[7]).toMatchObject({ k: 1, i: 0 });
    expect(lanes[14]).toMatchObject({ k: 2, i: 0 });
    expect(lanes[21]).toMatchObject({ k: 3, i: 6 });
    expect(lanes[27].s).toBeLessThan(P);
  });
});

describe('сбор', () => {
  it('у ряда поезд берёт первую непустую грядку со своей стороны, только своего цвета, в первый свободный прицеп', () => {
    const G = new LevelGame(level());
    G.launchTrain(G.headOf(1)!);
    const log = run(G, 8).filter((e) => e.type === 'collect');
    // Левая сторона снизу вверх: ряд 1 → (0,1), ряд 0 → (0,0); верх: столбец 0 пуст, столбец 1 → (1,0). Синяя (1,1) — не его.
    expect(log.map((e) => (e.type === 'collect' ? [e.x, e.y, e.car] : null))).toEqual([
      [0, 1, 0],
      [0, 0, 0],
      [1, 0, 0],
    ]);
    expect(G.g[1][1]).toBe(1);
  });

  it('поезд уезжает, когда прицепы полны', () => {
    const G = new LevelGame(level({ g: [[0, 0], [0, 0]], trains: [train(1, 0, 1, 0, 1, 0)] }));
    G.launchTrain(G.headOf(1)!);
    const log = run(G, 8);
    expect(log.some((e) => e.type === 'leave')).toBe(true);
    expect(G.ring).toHaveLength(0);
    expect(G.left).toBe(1);
  });

  it('поезд уезжает, когда его цвета на поле не осталось; такие же под навесом — тоже', () => {
    const G = new LevelGame(level({ g: [[0, null], [null, 1]], trains: [train(1, 0, 2, 0, 2, 2), train(2, 0, 1, 2, 1, 0)], yc: 3, rows: 4 }));
    G.shed.push({ ...train(9, 0, 1, 0, 0, 0), a: 3, s: 0, ln: 0, cars: [{ c: 0, n: 0 }], open: true });
    G.launchTrain(G.headOf(1)!);
    const log = run(G, 6);
    expect(log.find((e) => e.type === 'leave')).toBeTruthy();
    expect(log.some((e) => e.type === 'shedLeave')).toBe(true);
    expect(G.shed).toHaveLength(0);
  });
});

describe('навес', () => {
  it('после полного круга недогруженный поезд встаёт под навес; оттуда выезд — тоже ход', () => {
    const G = new LevelGame(level({ g: [[1, null], [null, null]], trains: [train(1, 0, 1, 0, 1, 0)], cols: [0, 1] }));
    // Цвета 0 на поле нет — поезд сразу уедет; поэтому для проверки навеса — культура есть, но закрыта.
    const G2 = new LevelGame(level({ g: [[1, 1, 1], [1, 0, 1], [1, 1, 1]], N: 3, trains: [train(1, 0, 1, 0, 1, 0)] }));
    G2.launchTrain(G2.headOf(1)!);
    const log = run(G2, 10);
    expect(log.some((e) => e.type === 'park')).toBe(true);
    expect(G2.shed).toHaveLength(1);
    expect(G2.launchShed(0)).toBe(true);
    expect(G2.used).toBe(2);
    expect(G.status).toBe('play');
  });

  it('поезд, снова выпущенный из-под навеса, едет по кругу и собирает (не исчезает)', () => {
    const G = new LevelGame(level({ g: [[1, 1, 1], [1, 0, 1], [1, 1, 1]], N: 3, trains: [train(1, 0, 1, 0, 1, 0), train(2, 1, 3, 2, 2, 0)], rows: 6 }));
    G.launchTrain(G.headOf(1)!);
    run(G, 10);
    expect(G.shed.map((t) => t.id)).toEqual([1]);
    // Синий поезд снимает кольцо — центр открывается.
    G.launchTrain(G.headOf(2)!);
    run(G, 12);
    expect(G.launchShed(0)).toBe(true);
    const log = run(G, 12);
    expect(log.some((e) => e.type === 'collect' && e.train.id === 1)).toBe(true);
    expect(G.status).toBe('win');
  });

  it('не помещается под навес — пауза «навес»; продолжение расширяет навес на его длину', () => {
    const G = new LevelGame(level({ SL: 1, g: [[1, 1, 1], [1, 0, 1], [1, 1, 1]], N: 3, trains: [train(1, 0, 1, 0, 1, 0)] }));
    G.launchTrain(G.headOf(1)!);
    run(G, 10);
    expect(G.status).toBe('pause');
    expect(G.why).toBe('shed');
    G.cont(5);
    expect(G.status).toBe('play');
    expect(G.SL).toBe(3);
    expect(G.shed).toHaveLength(1);
  });

  it('«Навес +2» после переполнения: поезд встаёт, второй раз бустер не применить', () => {
    const jam = (SL: number, trailers: number) => {
      const G = new LevelGame(level({ SL, g: [[1, 1, 1], [1, 0, 1], [1, 1, 1]], N: 3, trains: [train(1, 0, trailers, 0, 0, 0)] }));
      G.launchTrain(G.headOf(1)!);
      run(G, 12);
      expect(G.why).toBe('shed');
      G.cont(5, true);
      expect([G.status, G.shed.length, G.shedBoosted, G.boostShed()]).toEqual(['play', 1, true, false]);
      expect(G.stars()).toBe(1);
      return G.SL;
    };
    expect(jam(1, 1)).toBe(3); // хватает двух клеток
    expect(jam(0, 2)).toBe(3); // не хватает — ровно на поезд
  });

  it('бустер «Навес +2» — один раз', () => {
    const G = new LevelGame(level());
    expect(G.boostShed()).toBe(true);
    expect(G.SL).toBe(8);
    expect(G.boostShed()).toBe(false);
  });
});

describe('конец уровня', () => {
  it('поле пусто — победа', () => {
    const G = new LevelGame(level({ g: [[0, 0], [0, null]], trains: [train(1, 0, 1, 0, 1, 0)] }));
    G.launchTrain(G.headOf(1)!);
    const log = run(G, 8);
    expect(G.status).toBe('win');
    expect(log.at(-1)).toMatchObject({ type: 'win', total: 3 });
  });

  it('ходы кончились, дорога пуста, грядки остались — пауза «ходы»; +5 ходов продолжают', () => {
    const G = new LevelGame(level({ moves: 1, trains: [train(1, 0, 1, 0, 1, 0), train(2, 1, 1, 2, 1, 0)] }));
    G.launchTrain(G.headOf(1)!);
    run(G, 10);
    expect(G.status).toBe('pause');
    expect(G.why).toBe('moves');
    G.cont(5);
    expect(G.movesLeft()).toBe(5);
    expect(G.used).toBe(1);
    expect(G.launchTrain(G.headOf(2)!)).toBe(true);
  });

  it('уровень 13: проиграть по ходам, продолжить, доиграть — 1★ и ни одного сбережённого хода', () => {
    const lv = levelData(13);
    let seen = 0;
    for (let seed = 1; seed <= 200 && seen < 5; seed++) {
      const G = new LevelGame(lv);
      const s = { i: 0, r: rng(seed) };
      let byMoves = 0;
      for (let k = 0; k < 9000 && G.status !== 'win'; k++) {
        if (G.status === 'pause') {
          if (G.why === 'moves') byMoves++;
          const used = G.used;
          G.cont(5);
          expect(G.used).toBe(used);
        }
        botRandom(G, lv.E, s);
        G.update(1 / 15);
      }
      if (G.status !== 'win' || !byMoves) continue;
      seen++;
      expect(G.continues).toBeGreaterThan(0);
      expect(G.used).toBeGreaterThan(lv.moves);
      expect(G.stars()).toBe(1);
      expect(G.spareMoves()).toBe(0);
      expect(levelReward(13, G.total, G.spareMoves(), 1, false).bonus).toBe(0);
    }
    expect(seen).toBe(5);
  });

  it('сбережённые ходы: без продолжения — остаток, без лимита — ноль', () => {
    const one = level({ moves: 4, trains: [train(1, 0, 1, 0, 1, 0)], g: [[0, 0], [0, null]] });
    for (const [moves, spare] of [[4, 3], [Infinity, 0]]) {
      const G = new LevelGame({ ...one, moves });
      G.launchTrain(G.headOf(1)!);
      run(G, 8);
      expect(G.status).toBe('win');
      expect(G.spareMoves()).toBe(spare);
    }
  });

  it('звёзды: 3 — не больше лучшего решения, 2 — не больше лучшего + половина запаса, иначе 1', () => {
    expect(starsFor(10, 10, 14)).toBe(3);
    expect(starsFor(12, 10, 14)).toBe(2);
    expect(starsFor(13, 10, 14)).toBe(1);
    expect(starsFor(40, 10, Infinity)).toBe(3);
    // Запас +1: лишний ход — 2★, а не сразу 1★. Нечётный запас округляется в пользу игрока.
    expect(starsFor(11, 10, 11)).toBe(2);
    expect(starsFor(12, 10, 13)).toBe(2);
    expect(starsFor(13, 10, 13)).toBe(1);
    expect(starsFor(12, 10, 12)).toBe(1);
  });

  it('границы, которые видит игрок, совпадают с подсчётом; без лимита их нет', () => {
    expect(starSteps(10, Infinity)).toBeNull();
    for (const slack of [1, 2, 3, 5]) {
      const [three, two] = starSteps(10, 10 + slack)!;
      expect([starsFor(three, 10, 10 + slack), starsFor(three + 1, 10, 10 + slack), starsFor(two, 10, 10 + slack), starsFor(two + 1, 10, 10 + slack)]).toEqual([3, 2, 2, 1]);
    }
  });
});

describe('буксир', () => {
  it('вытаскивает поезд с занятым путём поверх остальных и тратит ход', () => {
    const G = new LevelGame(level({ trains: [train(1, 0, 1, 0, 2, 0), train(2, 1, 1, 1, 0, 1)], rows: 4 }));
    const a = G.headOf(1)!;
    expect(G.pathFree(a)).toBe(false);
    expect(G.launchTrain(a, true)).toBe(true);
    expect(G.used).toBe(1);
    expect(G.leaving[0].fly).toBe(true);
    run(G, 1);
    expect(G.ring.some((v) => v.id === 1)).toBe(true);
  });
});

describe('разворот', () => {
  it('поворот на 90° по часовой вокруг головы, только если хватает места', () => {
    const G = new LevelGame(level({ trains: [train(1, 0, 1, 0, 1, 0)], rows: 3, yc: 3 }));
    const t = G.headOf(1)!;
    expect(G.canTurn(t)).toBeNull(); // вправо: хвост ушёл бы влево за край двора
    const G2 = new LevelGame(level({ trains: [train(1, 0, 1, 1, 1, 0)], rows: 3, yc: 3 }));
    const t2 = G2.headOf(1)!;
    expect(G2.turn(t2)).toBe(true);
    expect(t2.d).toBe(1);
    expect(G2.occ[1][0]?.id).toBe(1);
    expect(G2.occ[2][1]).toBeNull();
  });
});

describe('генератор и боты', () => {
  it('открытые клетки — первые непустые с каждой стороны', () => {
    const g = [
      [null, 1, null],
      [2, 3, 4],
      [null, 5, null],
    ];
    const ex = exposedCells(g, 3).map(([x, y]) => g[y][x]);
    expect(ex.sort()).toEqual([1, 2, 4, 5]);
  });

  it('уровни 1–6: детерминированы и решаются ботом по плану', () => {
    for (let L = 1; L <= 6; L++) {
      const a = genLevel(L)!;
      expect(a, `L${L}`).toBeTruthy();
      expect(genLayout(L, L * 7919)).toEqual(genLayout(L, L * 7919));
      expect(a.N).toBe(lvCfg(L).N);
      const plan = sim({ ...a, moves: Infinity }, botPlan);
      expect(plan.win, `L${L} plan`).toBe(true);
      if (L >= 3) expect(Number.isFinite(a.moves)).toBe(true);
      else expect(a.moves).toBe(Infinity);
    }
  }, 20_000);

  it('с 5-го уровня случайный бот проигрывает чаще, чем терпеливый', () => {
    const lv = genLevel(6)!;
    let rnd = 0;
    let pat = 0;
    for (let i = 1; i <= 6; i++) {
      if (!sim(lv, botRandom, i).win) rnd++;
      if (!sim(lv, botPatient, i * 17, 0.8).win) pat++;
    }
    expect(rnd).toBeGreaterThan(pat);
    expect(typeof sim(lv, botGreedy, 3).win).toBe('boolean');
  });
});

describe('отмена хода', () => {
  /** Всё, что видит игрок и считают правила. */
  const look = (G: LevelGame) => JSON.stringify({
    g: G.g, occ: G.occ.map((r) => r.map((t) => t?.id ?? 0)), yard: [...G.yard.keys()], shed: G.shed.map((t) => t.id), ring: G.ring.map((t) => [t.id, t.s, t.ln]),
    entering: G.entering.map((t) => t.id), leaving: G.leaving.map((l) => [l.t.id, l.dist]), used: G.used, left: G.left, cl: G.cl, parts: G.parts, hay: [...G.hay], gate: G.gateOpen, SL: G.SL, MV: G.MV,
    cars: [...G.yard.values(), ...G.ring, ...G.entering, ...G.shed].map((t) => [t.id, t.a, t.open, t.cars.map((c) => c.n)]),
  });

  it('на уровнях всех механик возвращает ровно то, что было перед выездом', () => {
    for (const L of [5, 15, 25, 35, 45, 55, 65, 75, 85]) {
      const G = new LevelGame(levelData(L));
      G.undoable = true;
      const r = rng(L);
      let checked = 0;
      for (let step = 0; step < 60 && G.status === 'play'; step++) {
        for (let k = 0; k < 40 + r() * 80; k++) G.update(1 / 30);
        if (G.status !== 'play') break;
        const list = G.freeList().filter((t) => G.room(t));
        const was = look(G);
        const go = () => (G.shed.length && r() < 0.3 && G.launchShed(0)) || (list.length > 0 && G.launchTrain(list[0]));
        if (!go()) continue;
        for (let k = 0; k < 20 + r() * 200 && G.status === 'play'; k++) G.update(1 / 30);
        if (!G.canUndo()) break;
        expect(G.undo()).toBe(true);
        expect(look(G)).toBe(was);
        expect(G.canUndo()).toBe(false); // только один шаг назад
        checked++;
        go();
      }
      expect(checked, `уровень ${L}`).toBeGreaterThan(2);
    }
  });

  it('после отмены уровень проходится как обычно и звёзды не страдают', () => {
    const data = levelData(12);
    const G = new LevelGame(data);
    G.undoable = true;
    G.launchTrain(G.freeList()[0]);
    for (let k = 0; k < 60; k++) G.update(1 / 30);
    G.undo();
    const [st, end] = [{ i: 0, r: rng(1), thr: 0 }, 9000];
    for (let k = 0; k < end && G.status === 'play'; k++) {
      botPlan(G, data.E, st);
      G.update(1 / 30);
    }
    const clean = sim(data, botPlan);
    expect([G.status === 'win', G.used]).toEqual([clean.win, clean.used]);
  });

  it('бустер, продолжение и конец уровня отменить нельзя', () => {
    const start = () => {
      const G = new LevelGame(levelData(5));
      G.undoable = true;
      return G;
    };
    let G = start();
    expect(G.undo()).toBe(false); // ещё не ходили
    G.launchTrain(G.freeList()[0]);
    expect(G.canUndo()).toBe(true);
    G.boostShed();
    expect(G.canUndo()).toBe(false);
    G = start();
    G.launchTrain(G.freeList()[0]);
    G.launchTrain([...G.yard.values()][0], true);
    expect(G.canUndo()).toBe(false);
    G = new LevelGame(level({ moves: 1, g: [[0, 0], [1, 1]] }));
    G.undoable = true;
    G.launchTrain(G.headOf(1)!);
    run(G, 30);
    expect(G.status).not.toBe('play');
    expect(G.canUndo()).toBe(false);
  });

  it('ботам положение не запоминается', () => {
    const G = new LevelGame(levelData(5));
    G.launchTrain(G.freeList()[0]);
    expect(G.canUndo()).toBe(false);
  });
});
