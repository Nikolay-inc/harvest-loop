// Правила фермы (этап 5): карта, расстановка, покупки, склад, участки и районы, производство, грядки, уют, часы.

import { describe, expect, it } from 'vitest';
import { SEEDS, COZY_STEPS, def, ITEM_TYPES, SHOP_BUILD, SHOP_DECO } from '../src/data/buildings';
import { skewOffset } from '../src/farm/clock';
import * as F from '../src/farm/farm';
import { BRIDGE_X, MAP_COLS, MAP_ROWS, neighbours, PLOT_COUNT, plotCell, plotOf, plotOffer, roadRow, type District } from '../src/farm/map';
import { START_FARM } from '../src/farm/start';
import { emptySave, type SaveData } from '../src/state/save';

const H = 3600_000;
const rich = (over: Partial<SaveData> = {}): SaveData => ({ ...emptySave(), harvest: 9999, coins: 9999, level: 30, ...over });

describe('карта', () => {
  it('у каждого участка 9 клеток, границы районов ничьи', () => {
    const n = new Map<number, number>();
    for (let y = 0; y < MAP_ROWS; y++) for (let x = 0; x < MAP_COLS; x++) n.set(plotOf(x, y), (n.get(plotOf(x, y)) ?? 0) + 1);
    for (let p = 0; p < PLOT_COUNT; p++) {
      expect(n.get(p)).toBe(9);
      const c = plotCell(p);
      expect(plotOf(c.x, c.y)).toBe(p);
    }
    expect(n.get(-1)).toBe(2 * 2 * MAP_COLS); // дорога и река на двух границах
    expect(plotOf(-1, 0)).toBe(-1);
  });
  it('соседи — только в своём районе', () => {
    expect(neighbours(0).sort((a, b) => a - b)).toEqual([1, 3]);
    expect(neighbours(10).every((p) => p < 12)).toBe(true);
    expect(neighbours(13).every((p) => p >= 12 && p < 24)).toBe(true);
  });
});

describe('стартовая ферма', () => {
  it('стоит на открытой земле без наложений', () => {
    const d = emptySave();
    for (const b of d.buildings) expect(F.fits(d, F.typeOf(b), b.x, b.y, b.id), `${b.type} ${b.x},${b.y}`).toBe(true);
    expect(START_FARM.filter((b) => b.type === 'bed')).toHaveLength(4);
  });
  it('грядки сразу созрели, на курятник хватает урожая', () => {
    const d = emptySave();
    expect(d.buildings.filter((b) => F.ready(b, Date.now()))).toHaveLength(4);
    expect(F.whyNot(d, 'coop')).toBeNull();
    expect(F.findSpot(d, 'coop', 3, 6)).toBeTruthy();
  });
});

describe('главная дорога', () => {
  const put = (d: SaveData, type: string, x: number, y: number) => void d.buildings.push({ id: `p${d.buildings.length}`, type, x, y, lv: 1, t0: 0 });
  it('идёт под районом и не застраивается; дорожка от крыльца с ней связана', () => {
    const d = emptySave();
    expect(roadRow(0)).toBe(12);
    d.plots.fill(true);
    for (const y of [12, 13]) expect(F.cellFree(d, 4, y)).toBe(false);
    expect([...F.roadNet(d)].sort()).toEqual(['2:10', '2:11', '2:8', '2:9']);
    expect(F.hasAccess(d, { type: 'house', x: 1, y: 6 })).toBe(true);
  });
  it('подъезд — только по связанной дорожке; земляная и каменная соединяются', () => {
    const d = rich();
    d.plots.fill(true);
    put(d, 'coop', 6, 6);
    const coop = d.buildings.at(-1)!;
    expect(F.hasAccess(d, coop)).toBe(false);
    for (const y of [8, 9, 10]) put(d, 'path', 6, y);
    expect(F.hasAccess(d, coop)).toBe(false); // тропинка ни к чему не ведёт
    expect(F.roadless(d).map((b) => b.id)).toEqual([coop.id]);
    put(d, 'stonepath', 6, 11);
    expect(F.hasAccess(d, coop)).toBe(true);
    expect(F.hasAccess(d, { type: 'mill', x: 7, y: 10 })).toBe(true); // стоит у самой дороги
    expect(F.joinMask(d, d.buildings.at(-1)!)).toBe(1 | 4);
  });
  it('за рекой дорога — от моста', () => {
    const d = rich();
    d.plots.fill(true);
    const top = roadRow(0) + 2;
    put(d, 'path', 0, top);
    expect(F.roadNet(d).has(`0:${top}`)).toBe(false);
    put(d, 'path', BRIDGE_X, top);
    expect(F.roadNet(d).has(`${BRIDGE_X}:${top}`)).toBe(true);
    expect(F.joinMask(d, d.buildings.at(-1)!)).toBe(1);
  });
});

describe('каталог', () => {
  it('всё, кроме стартовых построек, есть в магазине; на этап 15–20 предметов декора и дорожек', () => {
    expect([...SHOP_BUILD, ...SHOP_DECO, 'house', 'barn', 'stall', 'orders'].sort()).toEqual(ITEM_TYPES.filter((t) => !def(t).event).sort());
    const deco = (era: number) => SHOP_DECO.filter((t) => def(t).era === era).length;
    expect(deco(1)).toBeGreaterThanOrEqual(15);
    expect(deco(2)).toBeGreaterThanOrEqual(12);
    expect(deco(3)).toBeGreaterThanOrEqual(12);
  });
});

describe('покупки и расстановка', () => {
  it('покупка тратит нужную валюту, даёт опыт, занимает клетки', () => {
    const d = rich();
    const at = F.findSpot(d, 'mill', 3, 6)!;
    const b = F.buy(d, 'mill', at.x, at.y, 1000)!;
    expect(d.harvest).toBe(9999 - def('mill').price);
    expect(d.coins).toBe(9999);
    expect(d.farmerXp).toBe(def('mill').price / 10);
    expect(F.fits(d, 'rock', at.x + 1, at.y + 1)).toBe(false);
    expect(F.fits(d, 'mill', at.x, at.y, b.id)).toBe(true);
    F.buy(d, 'lamp', ...(Object.values(F.findSpot(d, 'lamp', 3, 6)!) as [number, number]), 0);
    expect(d.coins).toBe(9999 - 25);
  });
  it('отказы: район, уровень, лимит, деньги', () => {
    expect(F.whyNot(rich({ level: 90 }), 'bakery')).toBe('district');
    expect(F.whyNot(rich({ level: 1 }), 'mill')).toBe('level');
    expect(F.whyNot(rich({ harvest: 10 }), 'mill')).toBe('money');
    const d = rich();
    d.inventory.push({ type: 'garage', lv: 1 });
    expect(F.whyNot(d, 'garage')).toBe('limit');
    expect(F.buy(rich(), 'house', 0, 0, 0)).toBeNull();
  });
  it('перенос, поворот, склад и обратно — уровень сохраняется', () => {
    const d = rich();
    const { x, y } = F.findSpot(d, 'coop', 3, 6)!;
    const b = F.buy(d, 'coop', x, y, 0)!;
    b.lv = 2;
    expect(F.move(d, b.id, 1, 6)).toBe(false); // там дом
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

describe('участки и районы', () => {
  it('открываются только соседние, за монеты и по уровню', () => {
    const d = rich({ level: 2, coins: 100 });
    expect(F.plotWhyNot(d, 1)).toBe('neighbour');
    expect(F.openPlot(d, 4)).toBe(true);
    expect(d.coins).toBe(10);
    expect(F.plotWhyNot(d, 1)).toBe('level');
    expect(F.plotWhyNot({ ...d, level: 30 }, 1)).toBe('money');
  });
  it('последний участок района ждёт уюта', () => {
    const d = rich();
    for (let p = 0; p < 11; p++) d.plots[p] = true;
    expect(plotOffer(d.plots, 11).last).toBe(true);
    expect(F.plotWhyNot(d, 11)).toBe('cozy');
  });
  it('Деревня — с 31-го уровня и 60 звёзд, Городок — с 61-го и 150, по порядку', () => {
    const stars = (n: number) => Object.fromEntries(Array.from({ length: n / 3 }, (_, i) => [i + 1, 3 as const]));
    expect(F.canOpenDistrict(rich({ level: 31, stars: stars(57) }), 1)).toBe(false);
    expect(F.canOpenDistrict(rich({ level: 30, stars: stars(60) }), 1)).toBe(false);
    const d = rich({ level: 61, stars: stars(150) });
    expect(F.canOpenDistrict(d, 2)).toBe(false);
    for (const k of [1, 2] as District[]) expect(F.openDistrict(d, k)).toBe(true);
    expect(d.plots.filter(Boolean)).toHaveLength(8);
    expect(F.whyNot({ ...d, level: 90 }, 'townhall')).toBeNull();
    expect(F.findSpot(d, 'townhall', 4, 30)).toBeTruthy();
  });
});

describe('производство', () => {
  it('мастерская быстрее в 1,5 раза за уровень и копит один бустер', () => {
    const g = { id: 'g', type: 'garage', x: 0, y: 0, lv: 2, t0: 0 };
    expect(F.period(g)).toBe(2 * H);
    const d = rich({ buildings: [g] });
    const before = d.boosters.tow;
    expect(F.collect(d, 'g', 50 * H)).toMatchObject({ booster: 'tow' });
    expect(d.boosters.tow).toBe(before + 1);
    expect(F.waitLeft(d.buildings[0], 50 * H)).toBe(2 * H);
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
    F.plant(d, 'g1', 'carrot', 0);
    expect(F.nearestBed(d, row[0], (b) => !b.crop && b.id !== 'g0')!.id).toBe('g2');
    expect(F.nearestBed(d, row[0], () => false)).toBeNull();
    expect(F.seedOrder(1, 'cabbage')[0]).toBe('cabbage');
    expect(F.seedOrder(1, 'blueberry')[0]).toBe('carrot'); // закрытая — не первая
    expect(F.seedOrder(99, '')).toEqual(Object.keys(SEEDS));
  });
});

describe('улучшения и уют', () => {
  it('улучшение стоит цена × уровень, до 3-го уровня; амбар даёт +10 % урожая', () => {
    const d = rich();
    expect(F.barnBonus(d)).toBe(1);
    expect(F.upgrade(d, 's2')).toBe(true);
    expect(F.upgrade(d, 's2')).toBe(true);
    expect(d.harvest).toBe(9999 - 180 - 360);
    expect(F.upgrade(d, 's2')).toBe(false);
    expect(F.barnBonus(d)).toBeCloseTo(1.2);
  });
  it('пороги уюта растут и выдают монеты один раз', () => {
    for (let i = 1; i < COZY_STEPS.length; i++) expect(COZY_STEPS[i][0]).toBeGreaterThan(COZY_STEPS[i - 1][0]);
    const d = rich({ coins: 0 });
    expect(F.cozy(d)).toBeGreaterThanOrEqual(5);
    const first = F.claimCozy(d);
    expect(d.coins).toBe(first?.coins ?? 0);
    expect(F.claimCozy(d)).toBeNull();
    F.upgrade(d, 's1');
    F.upgrade(d, 's1');
    expect(F.claimCozy(d)!.coins).toBeGreaterThan(0);
  });
  it('декора каталога хватает на все пороги своего этапа', () => {
    const sum = (era: number) => ITEM_TYPES.filter((t) => def(t).era <= era).reduce((s, t) => s + (def(t).cozy ?? 0) * (def(t).kind === 'deco' ? 2 : 3 * (def(t).max ?? 1)), 0);
    for (const era of [1, 2, 3]) expect(sum(era), `этап ${era}`).toBeGreaterThanOrEqual(COZY_STEPS[era * 8 - 1][0]);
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
