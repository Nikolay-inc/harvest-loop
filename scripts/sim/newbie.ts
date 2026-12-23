// Когда у новичка впервые заполняется амбар (задание 3, пункт 2). Новичок собирает и сеет грядки каждый заход, кормит
// кур и отдаёт заказы, которые может, но ничего не продаёт в лавке и не улучшает амбар — хуже него играть трудно.
import { SEEDS, type Seed } from '../../src/data/buildings';
import * as Ch from '../../src/farm/chain';
import * as F from '../../src/farm/farm';
import * as O from '../../src/farm/orders';
import { emptySave } from '../../src/state/save';

const H = 3600_000;

export interface NewbieRun {
  /** Уровень, перед которым амбар впервые полон (null — не заполнился до 40-го). */
  full: number | null;
  /** Сколько в амбаре после каждого уровня. */
  used: number[];
}

export function newbie(trailers: (level: number) => Ch.Bag, start: number, visits: readonly number[], perDay: number, seed = 11): NewbieRun {
  const d = emptySave();
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const used: number[] = [];
  let full: number | null = null;
  for (let day = 0; d.level <= 40 && day < 40; day++)
    for (const [i, h] of visits.entries()) {
      const now = start + (day * 24 + h) * H;
      O.syncOrders(d, now, rand);
      d.orders.list.forEach((_, k) => O.fillOrder(d, k, now, rand));
      for (const b of [...d.buildings]) F.collect(d, b.id, now);
      if (full === null && Ch.barnRoom(d) < 2) full = d.level;
      for (const b of d.buildings) Ch.feed(d, b.id, now);
      const open = (Object.keys(SEEDS) as Seed[]).filter((s) => SEEDS[s].level <= d.level);
      for (const b of F.emptyBeds(d)) F.plant(d, b.id, open[Math.floor(rand() * open.length)], now);
      if (i < perDay) {
        Ch.levelGoods(d, trailers(d.level), false);
        d.level++;
        used.push(Ch.barnUsed(d));
      }
    }
  return { full, used };
}
