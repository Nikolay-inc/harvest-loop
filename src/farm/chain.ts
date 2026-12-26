// Цепочки производства (задание 2, пункт 2): амбар, корм животных, рецепты, продажа. Чистые функции над сохранением,
// вызывать внутри SaveService.update; время — мс снаружи. Числа — src/data/goods.ts. Тест — tests/chain.test.ts.
//
// Работа постройки — `Building.jobs`: что получится, сколько и когда готово. Срок считается один раз, при запуске:
// переставленная потом дорожка на начатое не влияет. Рецепты идут по очереди, животных кормят всех сразу.

import { def, MAX_LEVEL, SEEDS, type Seed } from '../data/buildings';
import { BARN, BED_YIELD, FLOWERS, GOODS, isCrop, LEVEL_GOODS, levelOf, PENS, PRICE, RECIPES, recipesOf, ROAD_TIME, type Good, type Pen, STALL } from '../data/goods';
import type { Building, SaveData } from '../state/save';
import { isSite } from './build';
import { hasAccess, sizeOf, typeOf } from './farm';

export type Bag = Partial<Record<Good, number>>;

// ── Амбар ────────────────────────────────────────────────────────────────────

export const have = (d: SaveData, g: Good) => d.barn[g] ?? 0;
export const barnLevel = (d: SaveData) => d.buildings.find((b) => b.type === 'barn')?.lv ?? 1;
export const barnSize = (d: SaveData) => {
  const lv = barnLevel(d);
  return BARN.base + BARN.perLevel * (Math.min(MAX_LEVEL, lv) - 1) + BARN.more * Math.max(0, lv - MAX_LEVEL);
};
export const barnUsed = (d: SaveData) => GOODS.reduce((s, g) => s + have(d, g), 0);
export const barnRoom = (d: SaveData) => Math.max(0, barnSize(d) - barnUsed(d));

/** Положить, сколько поместится; возвращает, сколько легло. */
export function put(d: SaveData, g: Good, n: number, force = false): number {
  const k = force ? n : Math.min(n, barnRoom(d));
  if (k > 0) d.barn[g] = have(d, g) + k;
  return Math.max(0, k);
}
export function take(d: SaveData, g: Good, n: number): boolean {
  if (have(d, g) < n) return false;
  d.barn[g] = have(d, g) - n;
  if (!d.barn[g]) delete d.barn[g];
  return true;
}

/** Постоянное для дня случайное число товара: по нему решается, что сегодня товар дня. */
function luck(day: string, g: Good): number {
  let h = 2166136261;
  for (const c of `${day}:${g}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return (h ^ (h >>> 13)) >>> 0;
}
/**
 * Товар дня — из того, что лежит в амбаре. Пока его не продавали, он может смениться (кончился — берём другой), а после
 * первой продажи закреплён до конца дня: иначе по повышенной цене по очереди ушло бы всё.
 */
export function dailyGood(d: SaveData, day: string): Good | null {
  const sold = d.stall.day === day ? (d.stall.good as Good) : null;
  if (sold) return have(d, sold) ? sold : null;
  return GOODS.filter((g) => have(d, g)).sort((a, b) => luck(day, a) - luck(day, b))[0] ?? null;
}
/** Цена за штуку в лавке сегодня. */
export const stallPrice = (d: SaveData, g: Good, day: string) => (dailyGood(d, day) === g ? Math.round(PRICE[g] * STALL.mult) : PRICE[g]);

/** Продать в лавке; возвращает монеты (0 — продавать нечего). */
export function sell(d: SaveData, g: Good, n: number, day: string): number {
  const k = Math.min(Math.max(0, Math.floor(n)), have(d, g));
  const price = stallPrice(d, g, day);
  const daily = dailyGood(d, day) === g;
  if (!k || !take(d, g, k)) return 0;
  if (daily) d.stall = { day, good: g };
  d.coins += k * price;
  return k * price;
}

/**
 * Урожай уровня в амбар: по единице за полный прицеп, по кругу по культурам, чтобы досталось каждой, не больше
 * положенного. Заработанное не пропадает: ложится и сверх вместимости (55/50), а сбор на ферме ждёт места.
 */
export function levelGoods(d: SaveData, full: Bag, replay: boolean): Bag {
  const left: Bag = { ...full };
  const got: Bag = {};
  let room = replay ? LEVEL_GOODS.replay : LEVEL_GOODS.max;
  while (room > 0 && Object.values(left).some((n) => (n ?? 0) > 0)) {
    for (const g of GOODS) {
      if (room <= 0 || !left[g]) continue;
      left[g]!--;
      got[g] = (got[g] ?? 0) + 1;
      room--;
    }
  }
  for (const [g, n] of Object.entries(got)) put(d, g as Good, n!, true);
  return got;
}

// ── Работа построек ──────────────────────────────────────────────────────────

export const penOf = (b: { type: string }) => PENS[typeOf(b)];
/** Животных в загоне: +1 за каждое улучшение; у пчёл растёт мёд за один сбор. */
export const animals = (b: Pick<Building, 'type' | 'lv'>) => (penOf(b)?.animals ?? 0) + b.lv - 1;
/** Мест в очереди переработки. */
export const slots = (b: Pick<Building, 'lv'>) => b.lv;
export const isMaker = (b: { type: string }) => ['pen', 'craft'].includes(def(typeOf(b)).kind);
export const jobsOf = (b: Building) => b.jobs ?? [];
export const doneJobs = (b: Building, now: number) => jobsOf(b).filter((j) => j.end <= now);

/** Сколько клумб рядом с пасекой. */
export function flowersNear(d: SaveData, b: Building): number {
  const n = sizeOf(b);
  return d.buildings.filter((q) => FLOWERS.types.includes(q.type) && q.x >= b.x - FLOWERS.near && q.x < b.x + n + FLOWERS.near && q.y >= b.y - FLOWERS.near && q.y < b.y + n + FLOWERS.near).length;
}

/** Время работы с подъездом и клумбами, мс. */
export function workTime(d: SaveData, b: Building, seconds: number): number {
  const flowers = b.type === 'apiary' && flowersNear(d, b) >= FLOWERS.count ? FLOWERS.time : 1;
  return Math.round(seconds * 1000 * (hasAccess(d, b) ? ROAD_TIME : 1) * flowers);
}

/** Корма загона по порядку, в котором их едят: сначала дешёвый, чтобы яблоки и розы не ушли раньше кукурузы; цена та же — чего больше. */
export const feedOrder = (d: SaveData, pen: Pen): Good[] => [...pen.feed].sort((a, c) => PRICE[a] - PRICE[c] || have(d, c) - have(d, a));

/** Корма, о которых стоит говорить игроку: уже открытые или лежащие в амбаре. */
export function feedsFor(d: SaveData, pen: Pen): Good[] {
  const open = pen.feed.filter((g) => have(d, g) > 0 || levelOf(g) <= d.level);
  return open.length ? open : pen.feed.slice(0, 1);
}

/** Сколько животных можно накормить сейчас: они голодны, и корм есть. */
export function canFeed(d: SaveData, b: Building): number {
  const pen = penOf(b);
  if (!pen || isSite(b) || jobsOf(b).length) return 0;
  return pen.feed.length ? Math.min(animals(b), pen.feed.reduce((s, g) => s + have(d, g), 0)) : animals(b);
}

/** Голодны, а в амбаре ничего из их корма: чем их кормить. */
export function hungryFor(d: SaveData, b: Building): Good | null {
  const pen = penOf(b);
  return pen?.feed.length && !isSite(b) && !jobsOf(b).length && !canFeed(d, b) ? feedsFor(d, pen)[0] : null;
}

/** Покормить всех, на кого хватает корма. Первый корм курам — готово через 30 с (обучение). Возвращает, сколько накормлено. */
export function feed(d: SaveData, id: string, now: number): number {
  const b = d.buildings.find((q) => q.id === id);
  const n = b ? canFeed(d, b) : 0;
  if (!b || !n) return 0;
  const pen = penOf(b)!;
  let left = n;
  for (const g of feedOrder(d, pen)) {
    const k = Math.min(left, have(d, g));
    if (k && take(d, g, k)) left -= k;
  }
  const quick = b.type === 'coop' && !d.flags.first_coop;
  if (quick) d.flags.first_coop = true;
  b.jobs = [{ g: pen.out, n, end: now + (quick ? 30_000 : workTime(d, b, pen.time)) }];
  return n;
}

/** Сад работает сам: поставили или собрали — снова пошло. */
export function autoStart(d: SaveData, b: Building, now: number) {
  if (penOf(b) && !penOf(b)!.feed.length && !jobsOf(b).length) feed(d, b.id, now);
}

export type CraftRefusal = 'busy' | 'need' | 'site';
export function craftWhyNot(d: SaveData, b: Building, g: Good): CraftRefusal | null {
  if (isSite(b)) return 'site';
  if (jobsOf(b).length >= slots(b)) return 'busy';
  return RECIPES[g]!.need.some(([k, n]) => have(d, k) < n) ? 'need' : null;
}

/**
 * С какого уровня откроется рецепт стоящей постройки; null — уже открыт. Уровень самой постройки не важен: раз она
 * стоит, она работает (в старых сохранениях постройки открывались раньше). Сырьё в амбаре или своё — тоже не помеха.
 */
export function recipeLock(d: SaveData, g: Good): number | null {
  const need = RECIPES[g]!.need;
  if (need.every(([k, n]) => have(d, k) >= n)) return null;
  const own = known(d, (s) => SEEDS[s].level <= d.level);
  const from = Math.max(...need.map(([k]) => (own.includes(k) ? 1 : levelOf(k))));
  return from > d.level ? from : null;
}

/** Поставить рецепт в очередь: начнётся, когда закончится предыдущий. */
export function craft(d: SaveData, id: string, g: Good, now: number): boolean {
  const b = d.buildings.find((q) => q.id === id);
  const r = RECIPES[g];
  if (!b || !r || r.at !== b.type || craftWhyNot(d, b, g)) return false;
  for (const [k, n] of r.need) take(d, k, n);
  const from = Math.max(now, ...jobsOf(b).map((j) => j.end));
  b.jobs = [...jobsOf(b), { g, n: 1, end: from + workTime(d, b, r.time) }];
  return true;
}

/** Собрать готовое в амбар; не поместилось — остаётся в постройке. */
export function gather(d: SaveData, b: Building, now: number): Bag {
  const got: Bag = {};
  const rest: NonNullable<Building['jobs']> = [];
  for (const j of jobsOf(b)) {
    const n = j.end <= now ? put(d, j.g, j.n) : 0;
    if (n) got[j.g] = (got[j.g] ?? 0) + n;
    if (n < j.n) rest.push({ ...j, n: j.n - n });
  }
  if (rest.length) b.jobs = rest;
  else delete b.jobs;
  autoStart(d, b, now);
  return got;
}

/** Готовое есть, а класть некуда. */
export function barnBlocks(d: SaveData, b: Building, now: number): boolean {
  if (b.type === 'bed') return barnRoom(d) < BED_YIELD.n;
  return doneJobs(b, now).length > 0 && barnRoom(d) < 1;
}

/** Постройку убирают: готовое и сырьё начатого возвращаются в амбар, даже если он полон. */
export function emptyOut(d: SaveData, b: Building, now: number) {
  for (const j of jobsOf(b)) {
    if (j.end <= now) put(d, j.g, j.n, true);
    else if (RECIPES[j.g]) for (const [k, n] of RECIPES[j.g]!.need) put(d, k, n, true);
    else if (penOf(b)?.feed.length) put(d, feedOrder(d, penOf(b)!)[0], j.n, true);
  }
  delete b.jobs;
}

/** Что игрок уже умеет получать: культуры по уровню и товары стоящих построек, для которых есть всё сырьё. */
export function known(d: SaveData, seedOpen: (s: Seed) => boolean): Good[] {
  const types = new Set(d.buildings.filter((b) => !isSite(b)).map((b) => b.type));
  const can = (g: Good): boolean => {
    if (isCrop(g)) return seedOpen(g);
    const r = RECIPES[g];
    if (r) return types.has(r.at) && r.need.every(([k]) => can(k));
    return Object.entries(PENS).some(([t, p]) => types.has(t) && p!.out === g && (!p!.feed.length || p!.feed.some(can)));
  };
  return GOODS.filter(can);
}

export { recipesOf };
