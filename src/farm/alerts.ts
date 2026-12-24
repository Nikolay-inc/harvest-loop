// «Доступно»: что игрок может сделать прямо сейчас — из этого точки на кнопках, вкладках и карточках.
// Чистые функции над сохранением, тест — tests/alerts.test.ts. Декора здесь нет: дорожка за 5 монет доступна всегда,
// и точка не гасла бы. Готовое на карте отмечают пузыри, сундуки и задания — кружки с числом.
// Точка зовёт посмотреть, а не купить: увидел товар, когда на него хватало, — погасла насовсем (SEEN, lookAt).

import { MAX_LEVEL, SHOP_BUILD, type ItemType } from '../data/buildings';
import { chestsReady } from '../data/chests';
import { claimable } from '../data/pass';
import { questsReady } from '../data/quests';
import { COLLECTION, wayOf, type TractorId } from '../data/tractors';
import { SaveService, type Building, type SaveData } from '../state/save';
import { owned, plotWhyNot, priceOf, upgradeLock, upgradePrice, whyNot } from './farm';
import { ordersReady } from './orders';
import { newInShop } from './unlocks';

/** Отметки «уже посмотрел» в save.flags. Участок — один на все: цена у них общая и меняется, только когда один куплен. */
export const SEEN = {
  build: (t: ItemType) => `seen_${t}`,
  tractor: (id: TractorId) => `seen_tractor_${id}`,
  plot: (d: SaveData) => `seen_plot_${d.plots.filter(Boolean).length}`,
  upgrade: (b: Pick<Building, 'id' | 'lv'>) => `seen_up_${b.id}_${b.lv}`,
};

/** Игрок посмотрел то, что может купить. Звать, только когда хватает денег: иначе точка не загорится, когда накопит. */
export function lookAt(keys: string[]) {
  const flags = SaveService.load().flags;
  const fresh = keys.filter((k) => !flags[k]);
  if (fresh.length) SaveService.update((d) => fresh.forEach((k) => (d.flags[k] = true)));
}

/** Постройки, на которые хватает и уровня, и денег, и место в лимите ещё есть. */
export const canBuild = (d: SaveData): ItemType[] => SHOP_BUILD.filter((t) => !whyNot(d, t));

/** Из них те, что игрок ещё не видел, — точка на магазине и вкладке. */
export const newBuilds = (d: SaveData) => canBuild(d).filter((t) => !d.flags[SEEN.build(t)]);

/** Что отметить точкой в магазине: самая дешёвая из построек, которых ещё не было; все уже есть — самая дешёвая доступная. */
export function nextBuild(d: SaveData): ItemType | null {
  const all = newBuilds(d);
  const fresh = all.filter((t) => !owned(d, t));
  return (fresh.length ? fresh : all).reduce<ItemType | null>((best, t) => (best === null || priceOf(d, t) < priceOf(d, best) ? t : best), null);
}

/** Флаг «на склад пришёл новый предмет»: ставит награда, снимает открытая вкладка «Склад». */
export const STOCK_NEW = 'stock_new';
export const stockNew = (d: SaveData) => d.inventory.length > 0 && !!d.flags[STOCK_NEW];

/** Модели, которые можно купить за монеты. */
export const canBuyTractors = (d: SaveData): TractorId[] =>
  COLLECTION.filter((id) => {
    const w = wayOf(id);
    return w.by === 'coins' && !d.tractorsOwned.includes(id) && d.coins >= w.n;
  });

export const newTractors = (d: SaveData) => canBuyTractors(d).filter((id) => !d.flags[SEEN.tractor(id)]);

/** Участок можно купить, и на эту цену игрок ещё не смотрел. */
export const plotCalls = (d: SaveData, p: number) => plotWhyNot(d, p) === null && !d.flags[SEEN.plot(d)];

/** Самое дешёвое улучшение, на которое хватает монет и которое ещё не смотрели: точка на карте одна, чтобы не пестрило.
 * Амбар после 3-го уровня точку не зажигает: он расширяется без конца, и она горела бы всегда. */
export function nextUpgrade(d: SaveData): Building | null {
  let best: Building | null = null;
  let least = Infinity;
  for (const b of d.buildings) {
    const price = upgradePrice(b);
    if (b.build || (b.type === 'barn' && b.lv >= MAX_LEVEL) || price === null || upgradeLock(d, b) || price > d.coins || price >= least || d.flags[SEEN.upgrade(b)]) continue;
    [best, least] = [b, price];
  }
  return best;
}

/** Точка на вкладке магазина: новая постройка по карману, новинка с меткой «NEW» или подарок на складе. */
export const tabCalls = (d: SaveData, tab: 'build' | 'deco' | 'stock') =>
  tab === 'stock' ? stockNew(d) : newInShop(d, tab).length > 0 || (tab === 'build' && newBuilds(d).length > 0);
export const shopCalls = (d: SaveData) => tabCalls(d, 'build') || tabCalls(d, 'deco') || tabCalls(d, 'stock');

/** На ферме есть чем заняться — точка на «Ферма» в окне победы. */
export const farmCalls = (d: SaveData) =>
  shopCalls(d) || !!nextUpgrade(d) || newTractors(d).length > 0 || d.plots.some((_, p) => plotCalls(d, p)) || chestsReady(d) > 0 || questsReady(d) > 0 || claimable(d).length > 0 || ordersReady(d) > 0;
