// Точки «доступно»: горят, только когда игрок правда может это сделать.
import { describe, expect, it } from 'vitest';
import { canBuild, canBuyTractors, farmCalls, lookAt, newBuilds, newTractors, nextBuild, nextUpgrade, plotCalls, SEEN, shopCalls, stockNew } from '../src/farm/alerts';
import { def, SHOP_BUILD, SHOP_DECO, shopItemsAt } from '../src/data/buildings';
import { grant } from '../src/data/chests';
import { limitOf, owned, priceOf, upgradePrice } from '../src/farm/farm';
import { emptySave, SaveService } from '../src/state/save';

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
  it('улучшение на карте — одно, самое дешёвое; большой амбар точку не зажигает', () => {
    const d = poor();
    d.coins = 100_000;
    const b = nextUpgrade(d)!;
    for (const q of d.buildings) expect(upgradePrice(q) ?? Infinity).toBeGreaterThanOrEqual(upgradePrice(b)!);
    d.coins = upgradePrice(b)! - 1;
    expect(nextUpgrade(d)).toBeNull();
    d.coins = 100_000;
    for (const q of d.buildings) q.lv = 3;
    expect(nextUpgrade(d)).toBeNull();
  });
  it('посмотрел и не купил — точка гаснет, купить по-прежнему можно', () => {
    const d = Object.assign(poor(), { level: 90, coins: 1500, harvest: 100_000, shopSeen: shopItemsAt(90) });
    d.flags[SEEN.tractor('mini')] = true;
    expect(newTractors(d)).toEqual(['racer']);
    expect(canBuyTractors(d)).toEqual(['mini', 'racer']);
    // Магазин: точка переходит к следующей постройке, а просмотрел все — гаснет совсем.
    const first = nextBuild(d)!;
    d.flags[SEEN.build(first)] = true;
    expect(nextBuild(d)).not.toBe(first);
    for (const t of canBuild(d)) d.flags[SEEN.build(t)] = true;
    expect([nextBuild(d), newBuilds(d), shopCalls(d)]).toEqual([null, [], false]);
    // Улучшение: эта ступень просмотрена, следующая — нет.
    const b = nextUpgrade(d)!;
    d.flags[SEEN.upgrade(b)] = true;
    expect(nextUpgrade(d)?.id).not.toBe(b.id);
    b.lv++;
    expect(d.flags[SEEN.upgrade(b)]).toBeUndefined();
  });
  it('участок: посмотрел цену — погасли все; купил — новая цена зовёт снова', () => {
    const d = Object.assign(poor(), { level: 90, coins: 100_000 });
    const sale = () => d.plots.flatMap((_, p) => (plotCalls(d, p) ? [p] : []));
    const [p] = sale();
    d.flags[SEEN.plot(d)] = true;
    expect(sale()).toEqual([]);
    d.plots[p] = true;
    expect(sale().length).toBeGreaterThan(0);
  });
  it('lookAt пишет отметку в сохранение один раз', () => {
    SaveService.replace(emptySave());
    let writes = 0;
    const off = SaveService.subscribe(() => writes++);
    lookAt([SEEN.tractor('mini')]);
    lookAt([SEEN.tractor('mini')]);
    lookAt([]);
    off();
    expect([SaveService.load().flags.seen_tractor_mini, writes]).toEqual([true, 1]);
  });
});
