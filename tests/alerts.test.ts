// Точки «доступно»: горят, только когда игрок правда может это сделать.
import { describe, expect, it } from 'vitest';
import { canBuild, canBuyTractors, farmCalls, nextBuild, nextUpgrade, shopCalls, stockNew } from '../src/farm/alerts';
import { def, SHOP_BUILD, SHOP_DECO } from '../src/data/buildings';
import { grant } from '../src/data/chests';
import { limitOf, owned, priceOf, upgradePrice } from '../src/farm/farm';
import { emptySave } from '../src/state/save';

const poor = () => ({ ...emptySave(), coins: 0, harvest: 0 });

describe('точки «доступно»', () => {
  it('грядка — среди построек, а не в декоре', () => {
    expect(SHOP_BUILD).toContain('bed');
    expect(SHOP_DECO).not.toContain('bed');
  });
  it('без денег не горит ничего', () => {
    const d = poor();
    expect([canBuild(d), canBuyTractors(d), nextUpgrade(d), farmCalls(d)]).toEqual([[], [], null, false]);
  });
  it('постройка: нужны и уровень, и деньги, и место в лимите', () => {
    const d = poor();
    d.harvest = 5000;
    expect(canBuild(d)).toContain('coop');
    expect(canBuild(d).every((t) => def(t).level <= d.level)).toBe(true);
    d.level = 90;
    expect(canBuild(d)).toContain('dairy');
    while (owned(d, 'coop') < limitOf(d, 'coop')) d.inventory.push({ type: 'coop', lv: 1 });
    expect(canBuild(d)).not.toContain('coop');
  });
  it('в магазине точка одна: самая дешёвая постройка, которой ещё нет', () => {
    const d = poor();
    expect(nextBuild(d)).toBeNull();
    Object.assign(d, { level: 90, harvest: 100_000, coins: 100_000 });
    const first = nextBuild(d)!;
    const fresh = canBuild(d).filter((t) => !owned(d, t));
    expect(fresh).toContain(first);
    for (const t of fresh) expect(priceOf(d, t)).toBeGreaterThanOrEqual(priceOf(d, first));
    d.inventory.push({ type: first, lv: 1 });
    expect(nextBuild(d)).not.toBe(first);
    // Новых нет, а деньги есть: точка вкладки не остаётся без карточки.
    for (const t of SHOP_BUILD) if (!owned(d, t)) d.inventory.push({ type: t, lv: 1 });
    expect(canBuild(d)).toContain(nextBuild(d));
  });
  it('дешёвый декор точку не зажигает', () => {
    const d = poor();
    d.coins = 9;
    expect(shopCalls(d)).toBe(false);
    d.coins = 10; // хватает на грядку
    expect(shopCalls(d)).toBe(true);
  });
  it('новый предмет на складе — после награды, а не после уборки', () => {
    const d = poor();
    d.inventory.push({ type: 'rock', lv: 1 });
    expect(stockNew(d)).toBe(false);
    grant(d, { coins: 0, boosters: [], item: 'fountain' });
    expect(stockNew(d)).toBe(true);
    d.inventory = [];
    expect(stockNew(d)).toBe(false);
  });
  it('тракторы — только за монеты и ещё не купленные', () => {
    const d = poor();
    d.coins = 1500;
    expect(canBuyTractors(d)).toEqual(['mini', 'racer']);
    d.tractorsOwned.push('mini');
    expect(canBuyTractors(d)).toEqual(['racer']);
  });
  it('улучшение на карте — одно, самое дешёвое', () => {
    const d = poor();
    d.harvest = 100_000;
    const b = nextUpgrade(d)!;
    for (const q of d.buildings) expect(upgradePrice(q) ?? Infinity).toBeGreaterThanOrEqual(upgradePrice(b)!);
    d.harvest = upgradePrice(b)! - 1;
    expect(nextUpgrade(d)).toBeNull();
  });
});
