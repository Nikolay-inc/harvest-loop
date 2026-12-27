// Правила фермы (этап 5): карта, расстановка, покупки, склад, участки, звания, производство, грядки, уют, часы.

import { describe, expect, it } from 'vitest';
import { BUILD, SEEDS, COZY_STEPS, def, ITEM_TYPES, SHOP_BUILD, SHOP_DECO, maxLevel, UPGRADE_COINS, UPGRADE_FROM } from '../src/data/buildings';
import { skewOffset } from '../src/farm/clock';
import { levelData } from '../src/data/levels';
import { levelReward } from '../src/data/rewards';
import * as F from '../src/farm/farm';
import { BRIDGES, groupPlots, MAP_COLS, MAP_ROWS, neighbours, onEdge, PLOT_COLS, PLOT_COUNT, PLOT_LEVELS, PLOT_PRICES, plotCell, plotOf, plotOffer, RIVER_Y, ROAD_Y, START_PLOTS, startPlots } from '../src/farm/map';
import { layoutOf, wildOf } from '../src/farm/wild';
import { START_FARM } from '../src/farm/start';
import { emptySave, type SaveData } from '../src/state/save';

const H = 3600_000;
const rich = (over: Partial<SaveData> = {}): SaveData => ({ ...emptySave(), harvest: 9999, coins: 9999, level: 30, ...over });

// Стройка по времени — в tests/build.test.ts, здесь всё готово сразу.
BUILD.mult = 0;

describe('карта', () => {
  it('у каждого участка 9 клеток, дорога и река ничьи', () => {
    const n = new Map<number, number>();
    for (let y = 0; y < MAP_ROWS; y++) for (let x = 0; x < MAP_COLS; x++) n.set(plotOf(x, y), (n.get(plotOf(x, y)) ?? 0) + 1);
    for (let p = 0; p < PLOT_COUNT; p++) {
      expect(n.get(p)).toBe(9);
      const c = plotCell(p);
      expect(plotOf(c.x, c.y)).toBe(p);
    }
    expect(n.get(-1)).toBe(2 * MAP_COLS);
    expect(plotOf(-1, 0)).toBe(-1);
  });
  it('соседи — во все стороны, через реку — только по мосту', () => {
    expect(neighbours(0).sort((a, b) => a - b)).toEqual([1, PLOT_COLS]);
    // Мосты — в 3-м, 9-м и 14-м столбцах участков; рядом с мостом через реку не попасть.
    for (const [x, col] of BRIDGES.map((x, i) => [x, [2, 8, 13][i]])) {
      const p = 3 * PLOT_COLS + col;
      expect(neighbours(p).sort((a, b) => a - b)).toEqual([p - PLOT_COLS, p - 1, p + 1, p + PLOT_COLS]);
      expect(neighbours(p + PLOT_COLS)).toContain(p);
      expect(neighbours(p - 1)).not.toContain(p - 1 + PLOT_COLS);
      expect(plotOf(x, RIVER_Y + 1)).toBe(p + PLOT_COLS);
    }
  });
  it('старт — в середине; каждый участок к своему уровню соседствует с открытой землёй', () => {
    expect(START_PLOTS).toEqual([39, 40, 55, 56]);
    const plots = startPlots();
    for (const l of [...new Set(PLOT_LEVELS)].sort((a, b) => a - b).slice(1)) {
      const now = PLOT_LEVELS.flatMap((v, p) => (v === l ? [p] : []));
      for (const p of now) expect(onEdge(plots, p), `участок ${p}, уровень ${l}`).toBe(true);
      for (const p of now) plots[p] = true;
    }
    expect(plots.every(Boolean)).toBe(true);
    for (let i = 1; i < PLOT_PRICES.length; i++) expect(PLOT_PRICES[i]).toBeGreaterThan(PLOT_PRICES[i - 1]);
  });
  it('широкая карта: новые участки — со 150-го до 950-го уровня, без пауз длиннее 20, от середины к краям', () => {
    expect([PLOT_COLS, PLOT_COUNT, MAP_COLS]).toEqual([16, 128, 48]);
    const added = PLOT_LEVELS.filter((_, p) => p % PLOT_COLS < 5 || p % PLOT_COLS > 10);
    expect([added.length, Math.min(...added), Math.max(...added)]).toEqual([80, 150, 950]);
    const all = [...new Set(PLOT_LEVELS)].sort((a, b) => a - b);
    for (let i = 1; i < all.length; i++) expect(all[i] - all[i - 1], `после ${all[i - 1]}-го`).toBeLessThanOrEqual(all[i] > 140 ? 20 : 24);
    // В одном ряду дальше от середины — позже.
    for (let p = 0; p < PLOT_COUNT; p++) {
      const x = p % PLOT_COLS;
      if (x < 5) expect(PLOT_LEVELS[p]).toBeGreaterThan(x < 4 ? PLOT_LEVELS[p + 1] : 0);
      if (x > 11) expect(PLOT_LEVELS[p]).toBeGreaterThan(PLOT_LEVELS[p - 1]);
    }
    expect(PLOT_PRICES).toHaveLength(124);
  });
  it('одинаковые подписи соседей — одна табличка', () => {
    const plots = startPlots();
    const edge = plots.flatMap((_, p) => (onEdge(plots, p) ? [p] : []));
    const groups = groupPlots(edge, (p) => String(PLOT_LEVELS[p]));
    expect(groups.flat().sort((a, b) => a - b)).toEqual(edge);
    expect(groups).toContainEqual([23, 24]);
    for (const g of groups) for (const p of g) for (const q of neighbours(p)) if (edge.includes(q) && !g.includes(q)) expect(PLOT_LEVELS[q]).not.toBe(PLOT_LEVELS[p]);
  });
  it('дикая земля: 2–4 дерева и просветы, каждый раз одинаково, соседи не повторяются', () => {
    for (let p = 0; p < PLOT_COUNT; p++) {
      const list = wildOf(p);
      expect(list).toEqual(wildOf(p));
      const trees = list.filter((o) => o.kind.startsWith('tree')).length;
      expect(trees >= 2 && trees <= 4).toBe(true);
      expect(list.length).toBeLessThanOrEqual(7);
      for (const o of list) expect(o.x > 0 && o.x < 3 && o.y > 0 && o.y <= 3).toBe(true);
      for (const q of neighbours(p)) expect(layoutOf(q)).not.toBe(layoutOf(p));
    }
    // На всей карте — все узоры, и ни один не занимает больше пятой части участков.
    const n = new Map<number, number>();
    for (let p = 0; p < PLOT_COUNT; p++) n.set(layoutOf(p), (n.get(layoutOf(p)) ?? 0) + 1);
    expect(n.size).toBe(12);
    expect(Math.max(...n.values())).toBeLessThan(PLOT_COUNT / 5);
  });
});

describe('стартовая ферма', () => {
  it('стоит на открытой земле без наложений', () => {
    const d = emptySave();
    for (const b of d.buildings) expect(F.fits(d, F.typeOf(b), b.x, b.y, b.id), `${b.type} ${b.x},${b.y}`).toBe(true);
    expect(START_FARM.filter((b) => b.type === 'bed')).toHaveLength(4);
  });
  it('грядки сразу созрели, после двух уровней на курятник хватает урожая', () => {
    const d = emptySave();
    // Уровни 1 и 2 идут до первого захода на ферму.
    for (const L of [1, 2]) d.harvest += levelReward(L, levelData(L).g.flat().filter((c) => c !== null).length, 0, 1, false).harvest;
    expect(d.buildings.filter((b) => F.ready(b, Date.now()))).toHaveLength(4);
    expect(F.whyNot(d, 'coop')).toBeNull();
    expect(F.findSpot(d, 'coop', 24, 6)).toBeTruthy();
  });
});

describe('первый курятник', () => {
  it('не хватает урожая — до цены добавляют один раз; дальше — нет', () => {
    const d: SaveData = { ...emptySave(), level: 3, harvest: 10 };
    expect([F.coopMoney(d), d.harvest, F.whyNot(d, 'coop')]).toEqual([true, def('coop').price, null]);
    expect(F.coopMoney(d)).toBe(false);
    const at = F.findSpot(d, 'coop', 24, 6)!;
    expect(F.buy(d, 'coop', at.x, at.y, 0)).toBeTruthy();
    expect([F.coopMoney(d), d.harvest]).toEqual([false, 0]);
    expect(F.coopMoney({ ...emptySave(), harvest: 0, flags: { tut_farm_intro: true } })).toBe(false);
  });
});

describe('посаженное', () => {
  it('дозревает по сроку, записанному при посадке, — новые числа его не трогают', () => {
    const d = rich({ level: 80 });
    const bed = d.buildings.find((b) => b.type === 'bed')!;
    delete bed.crop;
    expect(F.plant(d, bed.id, 'grape', 0)).toBe(true);
    expect(bed.grow).toBe(SEEDS.grape.time);
    bed.grow = 600;
    expect([F.ready(bed, 599_000), F.ready(bed, 600_000), F.waitLeft(bed, 0)]).toEqual([false, true, 600_000]);
    expect(F.collect(d, bed.id, 600_000)).toMatchObject({ crop: 'grape' });
    expect(bed.grow).toBeUndefined();
  });
});

describe('главная дорога', () => {
  const put = (d: SaveData, type: string, x: number, y: number) => void d.buildings.push({ id: `p${d.buildings.length}`, type, x, y, lv: 1, t0: 0 });
  it('не застраивается; дорожка от крыльца с ней связана', () => {
    const d = emptySave();
    expect(ROAD_Y).toBe(12);
    d.plots.fill(true);
    for (const y of [12, 13]) expect(F.cellFree(d, 19, y)).toBe(false);
    expect([...F.roadNet(d)].sort()).toEqual(['23:10', '23:11', '23:8', '23:9']);
    expect(F.hasAccess(d, { type: 'house', x: 22, y: 6 })).toBe(true);
  });
  it('подъезд — только по связанной дорожке; земляная и каменная соединяются', () => {
    const d = rich();
    d.plots.fill(true);
    put(d, 'coop', 12, 6);
    const coop = d.buildings.at(-1)!;
    expect(F.hasAccess(d, coop)).toBe(false);
    for (const y of [8, 9, 10]) put(d, 'path', 12, y);
    expect(F.hasAccess(d, coop)).toBe(false); // тропинка ни к чему не ведёт
    expect(F.roadless(d).map((b) => b.id)).toEqual([coop.id]);
    put(d, 'stonepath', 12, 11);
    expect(F.hasAccess(d, coop)).toBe(true);
    expect(F.hasAccess(d, { type: 'mill', x: 13, y: 10 })).toBe(true); // стоит у самой дороги
    expect(F.joinMask(d, d.buildings.at(-1)!)).toBe(1 | 4);
  });
  it('за рекой дорога — от моста', () => {
    const d = rich();
    d.plots.fill(true);
    const top = RIVER_Y + 1;
    put(d, 'path', 0, top);
    expect(F.roadNet(d).has(`0:${top}`)).toBe(false);
    for (const x of BRIDGES) {
      put(d, 'path', x, top);
      expect(F.roadNet(d).has(`${x}:${top}`)).toBe(true);
      expect(F.joinMask(d, d.buildings.at(-1)!)).toBe(1);
    }
  });
});

describe('каталог', () => {
  it('всё, кроме стартовых построек, есть в магазине; новое открывается без долгих пауз', () => {
    expect([...SHOP_BUILD, ...SHOP_DECO, 'house', 'barn', 'stall', 'orders'].sort()).toEqual(ITEM_TYPES.filter((t) => !def(t).event).sort());
    for (const list of [SHOP_BUILD, SHOP_DECO]) {
      // Дальше 90-го новинки идут вперемешку (tests/content.test.ts), в одном списке пауза длиннее.
      const at = [...list.map((t) => def(t).level), 90].sort((a, b) => a - b);
      for (let i = 1; at[i] <= 90; i++) expect(at[i] - at[i - 1], `после ${at[i - 1]}-го`).toBeLessThanOrEqual(12);
    }
  });
});

describe('покупки и расстановка', () => {
  it('покупка тратит нужную валюту, даёт опыт, занимает клетки', () => {
    const d = rich();
    const at = F.findSpot(d, 'mill', 24, 6)!;
    const b = F.buy(d, 'mill', at.x, at.y, 1000)!;
    expect(d.harvest).toBe(9999 - def('mill').price);
    expect(d.coins).toBe(9999);
    expect(d.farmerXp).toBe(def('mill').coinBase! / 10);
    expect(F.fits(d, 'rock', at.x + 1, at.y + 1)).toBe(false);
    expect(F.fits(d, 'mill', at.x, at.y, b.id)).toBe(true);
    F.buy(d, 'lamp', ...(Object.values(F.findSpot(d, 'lamp', 24, 6)!) as [number, number]), 0);
    expect(d.coins).toBe(9999 - 25);
  });
  it('отказы: уровень, лимит, деньги', () => {
    expect(F.whyNot(rich({ level: 32 }), 'bakery')).toBe('level');
    expect(F.whyNot(rich({ level: 33 }), 'bakery')).toBeNull();
    expect(F.whyNot(rich({ level: 1 }), 'mill')).toBe('level');
    expect(F.whyNot(rich({ harvest: 10 }), 'mill')).toBe('money');
    const d = rich();
    d.inventory.push({ type: 'garage', lv: 1 });
    expect(F.whyNot(d, 'garage')).toBe('limit');
    expect(F.buy(rich(), 'house', 0, 0, 0)).toBeNull();
  });
  it('перенос, поворот, склад и обратно — уровень сохраняется', () => {
    const d = rich();
    const { x, y } = F.findSpot(d, 'coop', 24, 6)!;
    const b = F.buy(d, 'coop', x, y, 0)!;
    b.lv = 2;
    expect(F.move(d, b.id, 22, 6)).toBe(false); // там дом
    expect(F.move(d, 's1', 0, 0)).toBe(false); // закрытый участок
    expect(F.store(d, b.id, 0)).toBe(true);
    expect(F.store(d, 's1', 0)).toBe(false); // дом
    expect(d.inventory).toEqual([{ type: 'coop', lv: 2 }]);
    expect(F.unstore(d, 0, x, y, 5)).toMatchObject({ type: 'coop', lv: 2, t0: 5 });
    expect(F.flip(d, 's3')).toBe(true);
    expect(d.buildings.find((q) => q.id === 's3')!.flip).toBe(true);
    expect(F.flip(d, 's1')).toBe(false);
  });
  it('грядки дорожают до 40 монет, их число растёт с уровнем фермера', () => {
    const d = rich();
    expect(F.priceOf(d, 'bed')).toBe(10);
    expect(F.limitOf(d, 'bed')).toBe(5);
    d.farmerXp = F.xpFor(10);
    expect(F.limitOf(d, 'bed')).toBe(10);
    d.inventory = Array.from({ length: 30 }, () => ({ type: 'bed', lv: 1 }));
    expect(F.priceOf(d, 'bed')).toBe(40);
  });
});

describe('участки', () => {
  it('открываются только соседние, за монеты и по уровню; каждый следующий дороже', () => {
    const d = rich({ level: 2, coins: 310 });
    expect(F.plotWhyNot(d, 0)).toBe('neighbour');
    expect(F.openPlot(d, 41)).toBe(true);
    expect(d.coins).toBe(10);
    expect(F.plotWhyNot(d, 57)).toBe('level');
    expect(F.plotWhyNot({ ...d, level: 30 }, 57)).toBe('money');
    expect(plotOffer(d.plots, 57).price).toBeGreaterThan(300);
  });
  it('звёзды для земли не нужны: за мост пускает уровень', () => {
    const d = rich({ level: 23 });
    expect(F.plotWhyNot(d, 72)).toBeNull();
    expect(F.plotWhyNot(d, 71)).toBe('neighbour');
  });
});

describe('производство', () => {
  it('мастерская быстрее в 1,3 раза за уровень и копит один бустер', () => {
    const g = { id: 'g', type: 'garage', x: 0, y: 0, lv: 2, t0: 0 };
    expect(F.period(g)).toBeCloseTo((24 * H) / 1.3);
    const d = rich({ buildings: [g] });
    const before = d.boosters.tow;
    expect(F.collect(d, 'g', 50 * H)).toMatchObject({ booster: 'tow' });
    expect(d.boosters.tow).toBe(before + 1);
    expect(F.waitLeft(d.buildings[0], 50 * H)).toBeCloseTo((24 * H) / 1.3);
  });
  it('грядка: посадить, дождаться, собрать в амбар — без монет, с опытом', () => {
    const d = rich({ coins: 0, level: 1 });
    expect(F.collect(d, 's6', 1000 * H)).toMatchObject({ goods: { carrot: 2 }, crop: 'carrot' });
    expect(d.coins).toBe(0);
    expect(d.barn.carrot).toBe(2);
    expect(F.emptyBeds(d)).toHaveLength(1);
    expect(F.plant(d, 's6', 'blueberry', 0)).toBe(false); // ещё не открыта
    expect(F.plant(d, 's6', 'cabbage', 0)).toBe(true);
    expect(F.plant(d, 's6', 'cabbage', 0)).toBe(false);
    const b = d.buildings.find((q) => q.id === 's6')!;
    expect(F.grown(b, 19 * 60_000)).toBe(false);
    expect(F.grown(b, 20 * 60_000)).toBe(true);
    expect(d.farmerXp).toBe(1);
  });
  it('жест: все грядки под пальцем по порядку, без пропусков; ближайшая и порядок культур', () => {
    const row = Array.from({ length: 5 }, (_, i) => ({ id: `g${i}`, type: 'bed', x: i, y: 2, lv: 1, t0: 0 }));
    const d = rich({ buildings: [...row, { id: 't', type: 'tree', x: 5, y: 2, lv: 1, t0: 0 }, { id: 'far', type: 'bed', x: 4, y: 4, lv: 1, t0: 0 }] });
    expect(F.bedsAlong(d, { x: -0.5, y: 2.5 }, { x: 6, y: 2.4 }).map((b) => b.id)).toEqual(['g0', 'g1', 'g2', 'g3', 'g4']);
    expect(F.bedsAlong(d, { x: 4.5, y: 2.5 }, { x: 4.5, y: 4.5 }).map((b) => b.id)).toEqual(['g4', 'far']);
    expect(F.bedsAlong(d, { x: 2.5, y: 5 }, { x: 2.5, y: 5 })).toEqual([]);
    // Жест начинается только со своей грядки: до неё — null, над ней — точка входа, даже если палец её перелетел.
    const own = { x: 2, y: 2 };
    expect(F.armPoint(own, { x: 2.5, y: 6 }, { x: 2.5, y: 3.1 })).toBeNull();
    expect(F.armPoint(own, { x: 4.5, y: 2.5 }, { x: 3.2, y: 2.5 })).toBeNull();
    const start = F.armPoint(own, { x: 2.5, y: 4 }, { x: 2.5, y: 0.5 })!;
    expect(Math.floor(start.x) === 2 && Math.floor(start.y) === 2 && start.y > 2.8).toBe(true);
    expect(F.armPoint(own, { x: 2.5, y: 2.5 }, { x: 2.6, y: 2.4 })).toEqual({ x: 2.5, y: 2.5 });
    // Дальше — обычный путь от точки входа: соседние грядки по дороге к своей в него не попадают.
    expect(F.bedsAlong(d, F.armPoint(own, { x: 0.5, y: 2.5 }, { x: 4.5, y: 2.5 })!, { x: 4.5, y: 2.5 }).map((b) => b.id)).toEqual(['g2', 'g3', 'g4']);
    F.plant(d, 'g1', 'carrot', 0);
    expect(F.nearestBed(d, row[0], (b) => !b.crop && b.id !== 'g0')!.id).toBe('g2');
    expect(F.nearestBed(d, row[0], () => false)).toBeNull();
    // Порядок всегда один — по уровню открытия; закрытых — только две ближайшие.
    expect(F.seedOrder(1)).toEqual(['carrot', 'cabbage', 'wheat', 'grass', 'tomato']);
    expect(F.seedOrder(14)).toEqual(['carrot', 'cabbage', 'wheat', 'grass', 'tomato', 'eggplant', 'blueberry', 'oats']);
    expect(new Set(F.seedOrder(280))).toEqual(new Set(Object.keys(SEEDS)));
    expect(F.seedOrder(280).at(-1)).toBe('pineapple');
  });
});

describe('улучшения и уют', () => {
  it('улучшения — за монеты: до 5-го уровня, дальше некуда; 4-й и 5-й — с уровнем игрока; урожай не тратится', () => {
    const d = rich({ harvest: 500, coins: 50_000 });
    d.buildings.push({ id: 'c', type: 'coop', x: 9, y: 9, lv: 1, t0: 0 });
    const b = d.buildings.at(-1)!;
    let left = 50_000;
    for (const [i, k] of UPGRADE_COINS.entries()) {
      expect(F.upgradePrice(b)).toBe(def('coop').coinBase! * k);
      if (UPGRADE_FROM[i] > 1) {
        d.level = UPGRADE_FROM[i] - 1;
        expect([F.upgradeLock(d, b), F.upgrade(d, b.id, 0)]).toEqual([UPGRADE_FROM[i], false]);
        d.level++;
      }
      const xp = d.farmerXp;
      expect([F.upgradeLock(d, b), F.upgrade(d, b.id, 0)]).toEqual([null, true]);
      expect([d.harvest, d.coins, d.farmerXp > xp]).toEqual([500, (left -= def('coop').coinBase! * k), true]);
      b.build = undefined;
      b.lv = i + 2;
    }
    expect([F.upgradePrice(b), F.upgrade(d, b.id, 0)]).toEqual([null, false]);
    const house = d.buildings.find((q) => q.type === 'house')!;
    d.coins = F.upgradePrice(house)! - 1;
    expect(F.upgrade(d, house.id, 0)).toBe(false);
  });
  it('амбар: каждое место дороже прежнего, +10 % урожая за 2-й и 3-й уровень', () => {
    const d = rich({ coins: 99999 });
    const b = d.buildings.find((q) => q.id === 's2')!;
    expect(F.barnBonus(d)).toBe(1);
    const paid: number[] = [];
    for (let i = 0; i < 6; i++) {
      paid.push(F.upgradePrice(b)!);
      expect(F.upgrade(d, 's2', 0)).toBe(true);
      if (b.build) Object.assign(b, { build: undefined, lv: i + 2 });
    }
    expect(b.lv).toBe(7);
    for (let i = 1; i < paid.length; i++) expect(paid[i]).toBeGreaterThan(paid[i - 1]);
    expect(d.coins).toBe(99999 - paid.reduce((s, n) => s + n, 0));
    expect(F.barnBonus(d)).toBeCloseTo(1.2);
  });
  it('пороги уюта растут и выдают монеты один раз', () => {
    for (let i = 1; i < COZY_STEPS.length; i++) expect(COZY_STEPS[i][0]).toBeGreaterThan(COZY_STEPS[i - 1][0]);
    const d = rich({ coins: 0 });
    expect(F.cozy(d)).toBeGreaterThanOrEqual(5);
    const first = F.claimCozy(d);
    expect(d.coins).toBe(first?.coins ?? 0);
    expect(F.claimCozy(d)).toBeNull();
    d.coins = 9999;
    F.upgrade(d, 's1', 0);
    F.upgrade(d, 's1', 0);
    expect(F.claimCozy(d)!.coins).toBeGreaterThan(0);
  });
  it('декора каталога хватает на все пороги', () => {
    const sum = ITEM_TYPES.reduce((s, t) => s + (def(t).cozy ?? 0) * (def(t).kind === 'deco' ? 2 : maxLevel(t) * (def(t).max ?? 1)), 0);
    expect(sum).toBeGreaterThanOrEqual(COZY_STEPS.at(-1)![0]);
  });
});

describe('часы', () => {
  it('спешащие часы поправляются по серверу, отставшие и мелкая разница — нет', () => {
    expect(skewOffset(1_000_000, 1_000_000 + 5 * H)).toBe(-5 * H);
    expect(skewOffset(5 * H, 0)).toBe(0);
    expect(skewOffset(0, 60_000)).toBe(0);
  });
  it('цикл из далёкого будущего начинается заново', () => {
    const d = rich({ buildings: [{ id: 'c', type: 'coop', x: 0, y: 0, lv: 1, t0: 100 * H }] });
    expect(F.healClock(d, 0)).toBe(true);
    expect(d.buildings[0].t0).toBe(0);
    expect(F.healClock(d, 0)).toBe(false);
  });
});
