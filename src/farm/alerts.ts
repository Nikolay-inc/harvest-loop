// «Доступно»: что игрок может сделать прямо сейчас — из этого точки на кнопках, вкладках и карточках.
// Чистые функции над сохранением, тест — tests/alerts.test.ts. Декора здесь нет: дорожка за 5 монет доступна всегда,
// и точка не гасла бы. Готовое на карте отмечают пузыри, сундуки и задания — кружки с числом.

import { SHOP_BUILD, type ItemType } from '../data/buildings';
import { chestsReady } from '../data/chests';
import { questsReady } from '../data/quests';
import { COLLECTION, wayOf, type TractorId } from '../data/tractors';
import type { Building, SaveData } from '../state/save';
import { plotWhyNot, upgradePrice, whyNot } from './farm';
import { ordersReady } from './orders';

/** Постройки, на которые хватает и уровня, и денег, и место в лимите ещё есть. */
export const canBuild = (d: SaveData): ItemType[] => SHOP_BUILD.filter((t) => !whyNot(d, t));

/** Флаг «на склад пришёл новый предмет»: ставит награда, снимает открытая вкладка «Склад». */
export const STOCK_NEW = 'stock_new';
export const stockNew = (d: SaveData) => d.inventory.length > 0 && !!d.flags[STOCK_NEW];

/** Модели, которые можно купить за монеты. */
export const canBuyTractors = (d: SaveData): TractorId[] =>
  COLLECTION.filter((id) => {
    const w = wayOf(id);
    return w.by === 'coins' && !d.tractorsOwned.includes(id) && d.coins >= w.n;
  });

/** Самое дешёвое улучшение, на которое хватает урожая: точка на карте одна, чтобы не пестрило. */
export function nextUpgrade(d: SaveData): Building | null {
  let best: Building | null = null;
  for (const b of d.buildings) {
    const price = upgradePrice(b);
    if (price !== null && price <= d.harvest && (!best || price < upgradePrice(best)!)) best = b;
  }
  return best;
}

export const shopCalls = (d: SaveData) => canBuild(d).length > 0 || stockNew(d);

/** На ферме есть чем заняться — точка на «Ферма» в окне победы. */
export const farmCalls = (d: SaveData) =>
  shopCalls(d) || !!nextUpgrade(d) || canBuyTractors(d).length > 0 || d.plots.some((_, p) => plotWhyNot(d, p) === null) || chestsReady(d) > 0 || questsReady(d) > 0 || ordersReady(d) > 0;
