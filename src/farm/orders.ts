// Доска заказов (задание 2, пункт 2.5): 3–5 заказов на товары, которые игрок уже умеет получать. Награда — монеты
// ×1,4–1,7 к цене лавки, опыт фермера и немного уюта. Чистые функции — тест tests/chain.test.ts.

import { SEEDS, stageOf } from '../data/buildings';
import { isCrop, ORDERS, PENS, PRICE, type Good } from '../data/goods';
import type { Order, SaveData } from '../state/save';
import { have, known, take } from './chain';

export const ordersOpen = (d: SaveData) => d.level >= ORDERS.from && d.buildings.some((b) => b.type === 'orders');
export const orderSlots = (d: SaveData) => ORDERS.slots[d.level > 220 ? 4 : d.level > 150 ? 3 : stageOf(d.level) - 1];

const PEN_GOODS = new Set(Object.values(PENS).map((p) => p!.out));
export const orderValue = (want: Order['want']) => want.reduce((s, [g, n]) => s + PRICE[g] * n, 0);

/** Во сколько раз больше просят заказы на этом уровне. */
export const orderGrow = (level: number) => ORDERS.grow.filter(([l]) => level >= l).at(-1)![1];

/** Новый заказ. Самый первый — из того, что уже лежит в амбаре: его можно выполнить сразу. */
function makeOrder(d: SaveData, rand: () => number): Order {
  const pool = known(d, (s) => SEEDS[s].level <= d.level);
  const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  const grow = orderGrow(d.level);
  const want: Order['want'] = [];
  const easy = pool.filter((g) => isCrop(g) && have(d, g) >= 2).sort((a, b) => have(d, b) - have(d, a))[0];
  if (!d.orders.done && !d.orders.list.some((o) => o.want.length) && easy) want.push([easy, Math.min(3, have(d, easy))]);
  else {
    const kinds = Math.min(pool.length, 1 + (rand() < 0.6 ? 1 : 0) + (pool.length > 8 && rand() < 0.4 ? 1 : 0));
    while (want.length < kinds) {
      // Продукты — втрое чаще культур: ради них и цепочки.
      // И чаще то, что уже лежит в амбаре: заказ, который можно выполнить, ищут глазами по всей доске.
      const left = pool.filter((g) => !want.some(([k]) => k === g)).flatMap((g) => Array<Good>((isCrop(g) ? 1 : 3) * (have(d, g) ? 6 : 1)).fill(g));
      const g = left[Math.floor(rand() * left.length)];
      want.push([g, Math.round((isCrop(g) ? int(...(SEEDS[g].time >= ORDERS.long ? ORDERS.longCrops : ORDERS.crops)) : PEN_GOODS.has(g) ? int(2, 4) : int(1, 2)) * grow)]);
    }
  }
  const value = orderValue(want);
  const [lo, hi] = ORDERS.bonus;
  return { at: 0, want, coins: Math.round(value * (lo + rand() * (hi - lo))), xp: Math.max(2, Math.round(value / 12)) };
}

/** Заполнить доску: новые места и заказы, чьё время пришло. true — что-то изменилось. */
export function syncOrders(d: SaveData, now: number, rand: () => number = Math.random): boolean {
  if (!ordersOpen(d)) return false;
  let changed = false;
  const list = d.orders.list;
  for (let i = 0; i < orderSlots(d); i++) {
    const o = list[i];
    // Часы переводили: ждать дольше положенного нельзя.
    if (o && !o.want.length && o.at > now + ORDERS.dropped) o.at = now + ORDERS.dropped;
    if (o && (o.want.length || o.at > now)) continue;
    list[i] = makeOrder(d, rand);
    changed = true;
  }
  return changed;
}
/** Пора ли обновить доску — без изменений сохранения. */
export const ordersDue = (d: SaveData, now: number) => ordersOpen(d) && Array.from({ length: orderSlots(d) }, (_, i) => d.orders.list[i]).some((o) => !o || (!o.want.length && (o.at <= now || o.at > now + ORDERS.dropped)));

export const canFill = (d: SaveData, o: Order) => o.want.length > 0 && o.want.every(([g, n]) => have(d, g) >= n);
export const ordersReady = (d: SaveData) => (ordersOpen(d) ? d.orders.list.slice(0, orderSlots(d)).filter((o) => canFill(d, o)).length : 0);

const empty = (at: number): Order => ({ at, want: [], coins: 0, xp: 0 });

/** Выполнить: товары уходят, награда приходит, новый заказ — через 15–25 минут. */
export function fillOrder(d: SaveData, i: number, now: number, rand: () => number = Math.random): Order | null {
  const o = d.orders.list[i];
  if (!o || !canFill(d, o)) return null;
  for (const [g, n] of o.want) take(d, g as Good, n);
  d.coins += o.coins;
  d.farmerXp += o.xp;
  d.orders.done++;
  const [lo, hi] = ORDERS.next;
  d.orders.list[i] = empty(now + Math.round(lo + rand() * (hi - lo)));
  return o;
}

/** Выбросить: новый — через 30 минут: дольше, чем после выполненного. */
export function dropOrder(d: SaveData, i: number, now: number): boolean {
  if (!d.orders.list[i]?.want.length) return false;
  d.orders.list[i] = empty(now + ORDERS.dropped);
  return true;
}
