import { describe, expect, it } from 'vitest';
import { DOCKS, MarketGame, randomJams, solve, STAGES, type MarketData } from '../src/core/market';
import { BEDS_PER_HELP, enterMarket, EVENT_TRACTOR, HELP_MAX, marketBed, marketEvent, marketOpen, stageData, winStage } from '../src/data/market';
import { SHOP_DECO } from '../src/data/buildings';
import { emptySave } from '../src/state/save';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
const run = (g: MarketGame, n = 200) => {
  const ev = [];
  for (let i = 0; i < n && g.state === 'play'; i++) ev.push(...g.tick());
  return ev;
};
const tiny: MarketData = { stage: 1, belt: 6, lanes: [[{ c: 0, cap: 2 }, { c: 1, cap: 2 }], [{ c: 0, cap: 2 }]], supply: [0, 1, 0, 1, 0, 0] };

describe('правила ленты', () => {
  it('грузовик берёт свой цвет и уезжает полным, док освобождается', () => {
    const g = new MarketGame(tiny);
    expect(g.send(0)).toBe(0);
    const ev = run(g, 30);
    expect(ev.filter((e) => e.type === 'load')).toHaveLength(2);
    expect(ev.some((e) => e.type === 'leave')).toBe(true);
    expect(g.freeDock()).toBe(0);
    expect(g.state).toBe('play');
  });
  it('из двух одного цвета грузится тот, что встал раньше', () => {
    const g = new MarketGame(tiny);
    g.send(0);
    g.send(1);
    const loads = run(g, 60).filter((e) => e.type === 'load');
    expect(loads.map((e) => e.type === 'load' && e.truck.id)).toEqual([1, 1, 2, 2]);
  });
  it('всё развезли — победа; очередь пуста и доки заняты — отказ', () => {
    const g = new MarketGame(tiny);
    g.send(0);
    g.send(0);
    g.send(1);
    expect(g.send(1)).toBe(-1);
    expect(run(g).at(-1)?.type).toBe('win');
  });
  it('доки заняты, нужного на полной ленте нет — затор; лишний док его снимает', () => {
    const g = new MarketGame({ stage: 1, belt: 5, lanes: [[1, 2, 3, 4, 0].map((c) => ({ c, cap: 2 }))], supply: [0, 0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4] });
    for (let i = 0; i < DOCKS; i++) g.send(0);
    expect(run(g).at(-1)?.type).toBe('jam');
    g.addDock();
    expect(g.state).toBe('play');
    expect(g.send(0)).toBe(4);
    expect(run(g, 40).some((e) => e.type === 'load')).toBe(true);
  });
});

describe('готовые этапы', () => {
  it('каждый решается, и решение проходит в самой игре при любой скорости игрока', () => {
    for (let s = 0; s < 3; s++) {
      for (let n = 1; n <= STAGES; n++) {
        const d = stageData(s, n);
        const path = solve(d);
        expect(path, `набор ${s}, этап ${n}`).not.toBeNull();
        for (const wait of [1, 25]) {
          const g = new MarketGame(d);
          let q = 0;
          for (let k = 0; k < 6000 && g.state === 'play'; k++) {
            if (k % wait === 0 && q < path!.length && g.freeDock() >= 0) g.send(path![q++]);
            g.tick();
          }
          expect(g.state, `набор ${s}, этап ${n}, пауза ${wait}`).toBe('win');
        }
      }
    }
  });
  it('сложность растёт: первый без заторов, последние — непростые', () => {
    for (let s = 0; s < 3; s++) {
      expect(randomJams(stageData(s, 1), 100)).toBe(0);
      expect(randomJams(stageData(s, 15), 100)).toBeGreaterThan(0.6);
    }
  });
});

describe('событие', () => {
  const withMarket = () => {
    const d = emptySave();
    d.buildings.push({ id: 'b9', type: 'market', x: 1, y: 14, lv: 1, t0: 0 });
    return d;
  };
  it('3 дня раз в 2 недели и только с постройкой «Рынок»', () => {
    const days = Array.from({ length: 28 }, (_, i) => marketEvent(at(2026, 1, 2 + i)));
    expect(days.filter((e) => e.active)).toHaveLength(6);
    expect(marketEvent(at(2026, 1, 4, 23)).active).toBe(true);
    expect(marketEvent(at(2026, 1, 5, 0)).active).toBe(false);
    expect(marketEvent(at(2026, 1, 3)).end).toBe(at(2026, 1, 5, 0));
    expect(marketOpen(emptySave(), at(2026, 1, 3))).toBe(false);
    expect(marketOpen(withMarket(), at(2026, 1, 3))).toBe(true);
  });
  it('награды: 5 — украшение, 10 — бустеры, 15 — модель; этап засчитывается один раз', () => {
    const d = withMarket();
    enterMarket(d, at(2026, 1, 3));
    expect(winStage(d, 2)).toBeNull();
    for (let n = 1; n <= STAGES; n++) {
      const r = winStage(d, n)!;
      expect(!!r.item).toBe(n === 5);
      expect(r.boosters.length).toBe(n === 10 ? 2 : 0);
      expect(r.tractor).toBe(n === 15 ? EVENT_TRACTOR : undefined);
      expect(winStage(d, n)).toBeNull();
    }
    expect(SHOP_DECO).not.toContain(d.inventory[0].type);
    // Следующее событие — этапы с начала, модель уже есть — монетами.
    enterMarket(d, at(2026, 1, 17));
    expect(d.market.stage).toBe(0);
    d.market.stage = 14;
    expect(winStage(d, 15)).toMatchObject({ coins: 410 });
  });
  it('грядки во время события копят лишние доки', () => {
    const d = withMarket();
    const now = at(2026, 1, 3);
    for (let i = 1; i < BEDS_PER_HELP; i++) expect(marketBed(d, now)).toBe(false);
    expect(marketBed(d, now)).toBe(true);
    expect(d.market.help).toBe(2);
    for (let i = 0; i < 99; i++) marketBed(d, now);
    expect(d.market.help).toBe(HELP_MAX);
    expect(marketBed(d, at(2026, 1, 9))).toBe(false);
  });
});
