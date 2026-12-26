// Цепочки производства (задание 2): амбар, корм, рецепты, продажа, заказы.
import { describe, expect, it } from 'vitest';
import { BUILD, ITEM_TYPES, def, type Seed } from '../src/data/buildings';
import { BARN, GOODS, isCrop, ORDERS, PENS, PRICE, RECIPES, STALL, type Good } from '../src/data/goods';
import * as Ch from '../src/farm/chain';
import * as F from '../src/farm/farm';
import { oldStart } from '../src/farm/legacy';
import * as O from '../src/farm/orders';
import { emptySave, migrate, type SaveData } from '../src/state/save';

const MIN = 60_000;
const H = 60 * MIN;
const DAY = '2027-01-05';
const farm = (over: Partial<SaveData> = {}): SaveData => ({ ...emptySave(), plots: Array(36).fill(true), level: 90, harvest: 99_999, barn: {}, flags: { first_coop: true }, ...over });
/** Поставить постройку в стороне от дорожек; road — у самой дороги. */
function add(d: SaveData, type: string, lv = 1, road = false) {
  const size = F.sizeOf({ type });
  const b = { id: `t${d.buildings.length}`, type, x: 6, y: road ? 12 - size : 0, lv, t0: 0 };
  d.buildings.push(b);
  return d.buildings.at(-1)!;
}

// Стройка по времени — в tests/build.test.ts, здесь всё готово сразу.
BUILD.mult = 0;

describe('данные', () => {
  it('у каждого загона и переработки есть товар, у каждого товара — источник', () => {
    for (const t of ITEM_TYPES) {
      if (def(t).kind === 'pen') expect(PENS[t], t).toBeTruthy();
      if (def(t).kind === 'craft') expect(Ch.recipesOf(t).length, t).toBeGreaterThan(0);
    }
    for (const g of GOODS) expect(isCrop(g) || !!RECIPES[g] || Object.values(PENS).some((p) => p!.out === g), g).toBe(true);
  });
  it('переработка дороже сырья, животное окупает корм', () => {
    for (const g of GOODS) if (RECIPES[g]) expect(PRICE[g], g).toBeGreaterThan(RECIPES[g]!.need.reduce((s, [k, n]) => s + PRICE[k] * n, 0));
    for (const p of Object.values(PENS)) for (const f of p!.feed) expect(PRICE[p!.out]).toBeGreaterThanOrEqual(PRICE[f]);
  });
});

describe('амбар', () => {
  it('вмещает BARN.base и ещё perLevel за улучшение; лишнее не кладётся', () => {
    const d = farm({ coins: 9999 });
    expect(Ch.barnSize(d)).toBe(BARN.base);
    expect(Ch.put(d, 'egg', BARN.base - 2)).toBe(BARN.base - 2);
    expect(Ch.put(d, 'milk', 5)).toBe(2);
    F.upgrade(d, 's2', 0);
    expect(Ch.barnRoom(d)).toBe(BARN.perLevel);
  });
  it('после 3-го уровня расширяется за монеты без потолка, бонус к урожаю больше не растёт', () => {
    const d = farm({ coins: 0, harvest: 9999 });
    const barn = d.buildings.find((b) => b.type === 'barn')!;
    barn.lv = 3;
    const [size, xp] = [Ch.barnSize(d), d.farmerXp];
    expect(size).toBe(BARN.base + 2 * BARN.perLevel);
    expect(F.upgrade(d, barn.id, 0)).toBe(false);
    d.coins = 3 * BARN.coins + 3 * BARN.step;
    for (let i = 0; i < 3; i++) expect(F.upgrade(d, barn.id, 0)).toBe(true);
    expect([d.coins, d.harvest, d.farmerXp]).toEqual([0, 9999, xp]);
    expect(Ch.barnSize(d)).toBe(size + 3 * BARN.more);
    expect(F.barnBonus(d)).toBeCloseTo(1.2);
    barn.lv = 60;
    expect(F.upgradePrice(barn)).toBe(BARN.coins + 57 * BARN.step);
    // Высокий уровень переживает загрузку, у остальных построек потолок прежний.
    d.buildings.find((b) => b.type === 'house')!.lv = 60;
    const back = migrate(JSON.parse(JSON.stringify(d)));
    expect(back.buildings.find((b) => b.type === 'barn')!.lv).toBe(60);
    expect(back.buildings.find((b) => b.type === 'house')!.lv).toBe(5);
  });
  it('продажа — сразу по цене лавки, не больше, чем есть', () => {
    // Яйца уже не товар дня: сегодня по повышенной цене продавали молоко.
    const d = farm({ coins: 0, barn: { egg: 3 }, stall: { day: DAY, good: 'milk' } });
    expect(Ch.sell(d, 'egg', 5, DAY)).toBe(3 * PRICE.egg);
    expect(d.coins).toBe(3 * PRICE.egg);
    expect(d.barn).toEqual({});
    expect(Ch.sell(d, 'egg', 1, DAY)).toBe(0);
  });
  it('товар дня: один на весь день, завтра другой, только из того, что есть', () => {
    const barn = { egg: 5, milk: 5, wheat: 5, bread: 5, honey: 5 };
    const d = farm({ barn });
    const best = Ch.dailyGood(d, DAY)!;
    expect(Object.keys(barn)).toContain(best);
    // Перезапуск, другое количество и порядок товаров ничего не меняют.
    expect(Ch.dailyGood(migrate(JSON.parse(JSON.stringify(d))), DAY)).toBe(best);
    expect(Ch.dailyGood(farm({ barn: { honey: 1, bread: 9, wheat: 2, milk: 1, egg: 1 } }), DAY)).toBe(best);
    const month = Array.from({ length: 30 }, (_, k) => Ch.dailyGood(d, `2027-01-${String(k + 1).padStart(2, '0')}`));
    expect(new Set(month).size).toBe(5);
    expect(month.some((g, k) => k && g !== month[k - 1])).toBe(true);
    // Кончился, а его ещё не продавали, — другой.
    delete d.barn[best];
    expect(Ch.dailyGood(d, DAY)).not.toBe(best);
    expect(Ch.dailyGood(d, DAY)).not.toBeNull();
    expect(Ch.dailyGood(farm(), DAY)).toBeNull();
  });
  it('товар дня стоит в полтора раза дороже, остальное — как обычно; распродать всё так нельзя', () => {
    const d = farm({ coins: 0, barn: { egg: 4, milk: 4, bread: 4 } });
    const best = Ch.dailyGood(d, DAY)!;
    const price = Math.round(PRICE[best] * STALL.mult);
    expect(STALL.mult).toBe(1.5);
    expect(Ch.sell(d, best, 1, DAY)).toBe(price);
    expect(Ch.sell(d, best, 9, DAY)).toBe(3 * price);
    // Продан весь — до завтра по повышенной цене ничего; появился снова — опять он.
    expect(Ch.dailyGood(d, DAY)).toBeNull();
    const next = GOODS.find((g) => d.barn[g])!;
    expect(Ch.sell(d, next, 1, DAY)).toBe(PRICE[next]);
    d.barn[best] = 1;
    expect(Ch.dailyGood(migrate(JSON.parse(JSON.stringify(d))), DAY)).toBe(best);
    expect(Ch.dailyGood(d, '2027-01-06')).not.toBeNull();
  });
  it('уровень кладёт по единице за полный прицеп, не больше 3, поровну культур, и сверх вместимости', () => {
    const d = farm();
    expect(Ch.levelGoods(d, { carrot: 9, wheat: 9, cabbage: 1 }, false)).toEqual({ carrot: 1, wheat: 1, cabbage: 1 });
    expect(Ch.barnUsed(d)).toBe(3);
    expect(Ch.barnUsed({ ...d, barn: Ch.levelGoods(farm(), { carrot: 9 }, true) })).toBe(1);
    // Награда не теряется: 119 + 3 = 122/120, а грядки и загоны ждут места.
    d.barn = { egg: BARN.base - 1 };
    expect(Ch.levelGoods(d, { carrot: 3 }, false)).toEqual({ carrot: 3 });
    expect(Ch.barnUsed(d)).toBe(BARN.base + 2);
    expect(Ch.barnRoom(d)).toBe(0);
    expect(F.collect(d, 's6', 1000 * 3600_000)).toBe('full');
  });
});

describe('животные', () => {
  it('один тап кормит всех; через 20 минут — яйца в амбар', () => {
    const d = farm({ barn: { wheat: 5 } });
    const b = add(d, 'coop', 2);
    expect(Ch.feed(d, b.id, 0)).toBe(4);
    expect(d.barn).toEqual({ wheat: 1 });
    expect(Ch.feed(d, b.id, 0)).toBe(0); // уже едят
    expect(F.collect(d, b.id, 19 * MIN)).toBeNull();
    expect(F.waitLeft(b, 19 * MIN)).toBe(MIN);
    expect(F.collect(d, b.id, 20 * MIN)).toEqual({ xp: 0, goods: { egg: 4 } });
    expect(d.barn).toEqual({ wheat: 1, egg: 4 });
    expect(b.jobs).toBeUndefined();
  });
  it('корма мало — едят, на кого хватило; свиньям подходят и кукуруза, и тыква', () => {
    const d = farm({ barn: { corn: 1, pumpkin: 2 } });
    const b = add(d, 'pigsty', 3);
    expect(Ch.feed(d, b.id, 0)).toBe(3);
    expect(d.barn).toEqual({});
    expect(Ch.canFeed(farm(), b)).toBe(0);
  });
  it('сначала едят дешёвое: яблоки и тыквы не пропадают, пока есть кукуруза', () => {
    const d = farm({ barn: { apple: 9, pumpkin: 5, corn: 1 } });
    const b = add(d, 'pigsty');
    Ch.feed(d, b.id, 0);
    expect(d.barn).toEqual({ apple: 9, pumpkin: 4 });
  });
  it('старый корм не подходит, но остаётся и продаётся; начатое на нём доигрывается', () => {
    const d = farm({ barn: { cabbage: 5 } });
    const b = add(d, 'cowshed');
    b.jobs = [{ g: 'milk', n: 2, end: H }];
    expect(F.collect(d, b.id, H)).toMatchObject({ goods: { milk: 2 } });
    expect(Ch.canFeed(d, b)).toBe(0);
    expect(Ch.hungryFor(d, b)).toBe('grass');
    expect(Ch.sell(d, 'cabbage', 5, '2026-12-27')).toBeGreaterThan(0);
  });
  it('в подсказке — только открытые корма и те, что уже в амбаре', () => {
    const bees = PENS.apiary!;
    expect(Ch.feedsFor(farm({ level: 57 }), bees)).toEqual(['sunflower']);
    expect(Ch.feedsFor(farm({ level: 57, barn: { rose: 1 } }), bees)).toEqual(['sunflower', 'rose']);
    expect(Ch.feedsFor(farm({ level: 118 }), bees)).toEqual(['sunflower', 'lavender', 'rose']);
    expect(Ch.feedsFor(farm({ level: 1 }), bees)).toEqual(['sunflower']);
  });
  it('кормить нечем — видно чем: не едят и корма нет; саду корм не нужен', () => {
    const d = farm({ level: 40 });
    const b = add(d, 'pigsty');
    expect(Ch.hungryFor(d, b)).toBe('corn');
    d.barn = { potato: 1 };
    expect(Ch.hungryFor(d, b)).toBeNull();
    Ch.feed(d, b.id, 0);
    expect(Ch.hungryFor(d, b)).toBeNull();
    expect(Ch.hungryFor(d, add(d, 'orchard'))).toBeNull();
    expect(Ch.hungryFor(d, add(d, 'apiary'))).toBe('sunflower');
  });
  it('первый курятник накормлен — готово через 30 секунд', () => {
    const d = farm({ flags: {}, barn: { wheat: 6 } });
    const b = add(d, 'coop');
    Ch.feed(d, b.id, 0);
    expect(F.waitLeft(b, 0)).toBe(30_000);
    F.collect(d, b.id, MIN);
    Ch.feed(d, b.id, MIN);
    expect(F.waitLeft(b, MIN)).toBe(20 * MIN);
  });
  it('подъезд ускоряет на 10 %, две клумбы у пасеки — на 25 %; сад работает без корма', () => {
    const d = farm({ barn: { grass: 2 } });
    const cow = add(d, 'cowshed', 1, true);
    Ch.feed(d, cow.id, 0);
    expect(F.waitLeft(cow, 0)).toBe(54 * MIN);
    const e = farm({ level: 150, barn: { sunflower: 2 } });
    const bees = F.buy(e, 'apiary', 6, 0, 0)!;
    expect(bees.jobs).toBeUndefined();
    expect(Ch.feed(e, bees.id, 0)).toBe(1);
    expect(F.waitLeft(bees, 0)).toBe(3 * H);
    for (const x of [5, 8]) e.buildings.push({ id: `f${x}`, type: 'flowers', x, y: 0, lv: 1, t0: 0 });
    expect(F.collect(e, bees.id, 3 * H)).toMatchObject({ goods: { honey: 1 } });
    Ch.feed(e, bees.id, 3 * H);
    expect(F.waitLeft(e.buildings.find((b) => b.id === bees.id)!, 3 * H)).toBe(2.25 * H);
    const trees = F.buy(e, 'orchard', 0, 0, 0)!;
    expect(F.waitLeft(trees, 0)).toBe(3 * H);
  });
  it('амбар полон — сбор не идёт, ничего не пропадает', () => {
    const d = farm({ barn: { wheat: 3 } });
    const b = add(d, 'coop');
    Ch.feed(d, b.id, 0);
    d.barn = { milk: BARN.base };
    expect(F.collect(d, b.id, H)).toBe('full');
    d.barn = { milk: BARN.base - 2 };
    expect(F.collect(d, b.id, H)).toMatchObject({ goods: { egg: 2 } });
    expect(b.jobs).toEqual([{ g: 'egg', n: 1, end: 20 * MIN }]);
  });
});

describe('рецепты', () => {
  it('очередь — по уровню постройки, работы идут одна за другой', () => {
    const d = farm({ barn: { milk: 7 } });
    const b = add(d, 'dairy', 2);
    expect(Ch.craft(d, b.id, 'milk_bottle', 0)).toBe(true);
    expect(Ch.craft(d, b.id, 'butter', 0)).toBe(true);
    expect(Ch.craftWhyNot(d, b, 'milk_bottle')).toBe('busy');
    expect(b.jobs!.map((j) => j.end)).toEqual([30 * MIN, 75 * MIN]);
    expect(F.collect(d, b.id, 40 * MIN)).toMatchObject({ goods: { milk_bottle: 1 } });
    expect(Ch.craftWhyNot(d, b, 'butter')).toBe('need');
    expect(Ch.craft(d, b.id, 'bread', 0)).toBe(false); // не отсюда
    F.hurry(d, b.id, 40 * MIN);
    expect(F.ready(b, 40 * MIN)).toBe(true);
  });
  it('убрали на склад — готовое и сырьё начатого возвращаются', () => {
    const d = farm({ barn: { flour: 2, egg: 2, carrot: 2 } });
    const b = add(d, 'bakery', 2);
    Ch.craft(d, b.id, 'bread', 0);
    Ch.craft(d, b.id, 'cake', 0);
    expect(d.barn).toEqual({});
    F.store(d, b.id, 31 * MIN);
    expect(d.barn).toEqual({ bread: 1, flour: 1, carrot: 2, egg: 1 });
  });
  it('часы перевели назад — начатое не застревает', () => {
    const d = farm({ barn: { milk: 4 } });
    const b = add(d, 'cheese');
    Ch.craft(d, b.id, 'cheese', 100 * H);
    expect(F.healClock(d, 0)).toBe(true);
    expect(F.waitLeft(b, 0)).toBe(1.5 * H);
  });
});

describe('закрытые рецепты', () => {
  const at = (type: string) => ({ id: type, type, x: 0, y: 0, lv: 1, t0: 0 });
  it('постройка уже стоит — рецепт из доступного сырья открыт, даже если уровень игрока ниже её уровня', () => {
    expect(Ch.recipeLock(farm({ level: 8, buildings: [at('mill')] }), 'flour')).toBeNull();
  });
  it('замок — по уровню недостающего сырья; своё сырьё или запас в амбаре его снимают', () => {
    const house = [at('teahouse')];
    expect(Ch.recipeLock(farm({ level: 170, buildings: house }), 'coffee_cup')).toBe(258);
    expect(Ch.recipeLock(farm({ level: 170, buildings: house, barn: { coffee: 3, milk: 1 } }), 'coffee_cup')).toBeNull();
    expect(Ch.recipeLock(farm({ level: 170, buildings: house }), 'tea_cup')).toBeNull();
    // Овчарня куплена раньше своего уровня: шерсть уже есть откуда взять.
    expect(Ch.recipeLock(farm({ level: 10, buildings: [at('weaving')] }), 'sweater')).toBe(18);
    expect(Ch.recipeLock(farm({ level: 10, buildings: [at('weaving'), at('sheepfold')] }), 'sweater')).toBeNull();
  });
});

describe('заказы', () => {
  const seedOpen = (_: Seed) => true;
  it('доска открывается с 6-го уровня; мест 3, с 31-го — 4, с 61-го — 5', () => {
    expect(O.syncOrders(farm({ level: ORDERS.from - 1 }), 0)).toBe(false);
    const d = farm({ level: 30 });
    O.syncOrders(d, 0);
    expect(d.orders.list).toHaveLength(3);
    expect([31, 60, 61, 150, 151].map((level) => O.orderSlots(farm({ level })))).toEqual([4, 4, 5, 5, 7]);
  });
  it('просят только то, что игрок умеет получать; награда — ×1,3–1,6 от лавки', () => {
    const d = farm({ level: 12, plots: emptySave().plots });
    add(d, 'coop');
    add(d, 'mill');
    const can = Ch.known(d, (s) => ['carrot', 'cabbage', 'wheat', 'grass', 'tomato', 'eggplant'].includes(s));
    expect(can).toContain('flour');
    expect(can).not.toContain('bread');
    expect(Ch.known(d, seedOpen)).toContain('egg');
    for (let k = 0; k < 200; k++) {
      d.orders = { list: [], done: 1 };
      O.syncOrders(d, 0);
      for (const o of d.orders.list) {
        expect(o.want.length).toBeGreaterThanOrEqual(1);
        expect(o.want.length).toBeLessThanOrEqual(3);
        for (const [g] of o.want) expect(can).toContain(g);
        const v = O.orderValue(o.want);
        expect(o.coins).toBeGreaterThanOrEqual(Math.round(v * 1.3));
        expect(o.coins).toBeLessThanOrEqual(Math.round(v * 1.6));
      }
    }
  });
  it('самый первый заказ выполним сразу; дальше — новый через 15–25 минут, вместо выброшенного — через 30', () => {
    const d = farm({ coins: 0, barn: { cabbage: 4 } });
    O.syncOrders(d, 0);
    expect(O.ordersReady(d)).toBeGreaterThanOrEqual(1);
    const xp = d.farmerXp;
    const cozy = F.cozy(d);
    const o = O.fillOrder(d, 0, 0)!;
    expect(o.want).toEqual([['cabbage', 3]]);
    expect(d).toMatchObject({ coins: o.coins, barn: { cabbage: 1 }, farmerXp: xp + o.xp });
    expect(F.cozy(d)).toBe(cozy + ORDERS.cozy);
    expect(O.fillOrder(d, 0, 0)).toBeNull();
    expect(d.orders.list[0].at).toBeGreaterThanOrEqual(15 * MIN);
    expect(d.orders.list[0].at).toBeLessThanOrEqual(25 * MIN);
    O.dropOrder(d, 1, 0);
    expect(d.orders.list[1].at).toBe(30 * MIN);
    expect(O.ordersDue(d, 14 * MIN)).toBe(false);
    O.syncOrders(d, 25 * MIN);
    expect(d.orders.list.map((q) => q.want.length > 0)).toEqual([true, false, true, true, true]);
  });
});

describe('сохранение', () => {
  it('v6 → v7: лавка и доска встают на свободное место, стартовый корм в амбаре', () => {
    const old = { ...emptySave(), version: 6, ...oldStart(), buildings: oldStart().buildings.filter((b) => !['stall', 'orders'].includes(b.type)), barn: undefined, orders: undefined };
    const d = migrate(JSON.parse(JSON.stringify(old)));
    for (const type of ['stall', 'orders']) {
      const b = d.buildings.find((q) => q.type === type)!;
      expect(F.fits(d, type as 'stall', b.x, b.y, b.id)).toBe(true);
    }
    expect(d.barn.wheat).toBeGreaterThanOrEqual(3);
  });
  it('битый амбар, работы и заказы чинятся', () => {
    const raw = { ...emptySave(), barn: { egg: 3.7, milk: -1, gold: 5 }, orders: { done: 2, list: [{ at: 5, want: [['egg', 2], ['x', 1]], coins: 9, xp: 1 }, null] }, buildings: [{ id: 'a', type: 'coop', x: 0, y: 0, lv: 1, t0: 0, jobs: [{ g: 'egg', n: 3, end: 7 }, { g: 'x', n: 1, end: 1 }] }] };
    const d = migrate(raw);
    expect(d.barn).toEqual({ egg: 3 });
    expect(d.orders.list).toEqual([{ at: 5, want: [['egg', 2]], coins: 9, xp: 1 }, { at: 0, want: [], coins: 0, xp: 0 }]);
    expect(d.buildings[0].jobs).toEqual([{ g: 'egg' as Good, n: 3, end: 7 }]);
  });
});
