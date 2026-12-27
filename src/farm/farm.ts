// Правила фермы (этап 5) — чистые функции над сохранением, без Phaser: расстановка, покупки, склад, участки,
// производство по времени, грядки, улучшения, уют. Функции меняют переданное сохранение (внутри SaveService.update)
// и возвращают, получилось ли. Время — мс, передаётся снаружи (src/farm/clock.ts). Тест — tests/farm.test.ts.

import { introDone } from './newbie';
import { rushPrice, spendGems } from '../data/gems';
import type { BoosterKind } from '../data/boosters';
import { BUILD, canUpgrade, maxLevel, UPGRADE_FROM, COZY_STEPS, currency, def, isItem, isSeed, ITEMS, MAX_LEVEL, SEEDS, UPGRADE_COINS, type ItemType, type Seed, EXTRA, extraLevels } from '../data/buildings';
import { BARN, BED_YIELD, isGood, ORDERS, PENS, RECIPES } from '../data/goods';
import type { Building, SaveData } from '../state/save';
import { autoStart, barnBlocks, doneJobs, emptyOut, gather, jobsOf, put, type Bag } from './chain';
import { buildLeft, isSite, startBuild } from './build';
import { isOpen, MAP_COLS, MAP_ROWS, onEdge, plotOffer, ROAD_Y, touchesRoad } from './map';

export const typeOf = (b: { type: string }): ItemType => (isItem(b.type) ? b.type : 'rock');
export const sizeOf = (b: { type: string }) => def(typeOf(b)).size;

// ── Расстановка ──────────────────────────────────────────────────────────────

/** Предмет на клетке (кроме except). */
export function itemAt(d: SaveData, x: number, y: number, except?: string): Building | undefined {
  return d.buildings.find((b) => b.id !== except && x >= b.x && x < b.x + sizeOf(b) && y >= b.y && y < b.y + sizeOf(b));
}

/** Свободна ли клетка: открытая земля и на ней ничего нет. */
export const cellFree = (d: SaveData, x: number, y: number, except?: string) => isOpen(d.plots, x, y) && !itemAt(d, x, y, except);

export function fits(d: SaveData, type: ItemType, x: number, y: number, except?: string): boolean {
  const s = def(type).size;
  for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) if (!cellFree(d, x + i, y + j, except)) return false;
  return true;
}

/** Свободное место для предмета, ближайшее к точке (клетки). */
export function findSpot(d: SaveData, type: ItemType, cx: number, cy: number): { x: number; y: number } | null {
  const s = def(type).size;
  let best: { x: number; y: number; r: number } | null = null;
  for (let y = 0; y <= MAP_ROWS - s; y++) {
    for (let x = 0; x <= MAP_COLS - s; x++) {
      const r = Math.hypot(x + s / 2 - cx, y + s / 2 - cy);
      if ((!best || r < best.r) && fits(d, type, x, y)) best = { x, y, r };
    }
  }
  return best && { x: best.x, y: best.y };
}

// ── Дорога и подъезд ─────────────────────────────────────────────────────────

const NEAR = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
const at = (x: number, y: number) => `${x}:${y}`;
const isPath = (b: { type: string }) => def(typeOf(b)).kind === 'path';

/** Клетки дорожек, связанных с главной дорогой. Любые дорожки соединяются друг с другом. */
export function roadNet(d: SaveData): Set<string> {
  const cells = new Set(d.buildings.filter(isPath).map((b) => at(b.x, b.y)));
  const net = new Set<string>();
  const queue = d.buildings.filter((b) => isPath(b) && touchesRoad(b.x, b.y)).map((b) => [b.x, b.y]);
  for (let c = queue.pop(); c; c = queue.pop()) {
    if (net.has(at(c[0], c[1]))) continue;
    net.add(at(c[0], c[1]));
    for (const [dx, dy] of NEAR) if (cells.has(at(c[0] + dx, c[1] + dy))) queue.push([c[0] + dx, c[1] + dy]);
  }
  return net;
}

/** С подъездом: сбоку от постройки — связанная с дорогой дорожка или сама дорога. */
export function hasAccess(d: SaveData, b: { type: string; x: number; y: number }, net = roadNet(d)): boolean {
  const n = sizeOf(b);
  if (b.y + n === ROAD_Y) return true;
  for (let i = 0; i < n; i++) if (net.has(at(b.x + i, b.y - 1)) || net.has(at(b.x + i, b.y + n)) || net.has(at(b.x - 1, b.y + i)) || net.has(at(b.x + n, b.y + i))) return true;
  return false;
}

/** Подъезд ускоряет производство — остальным он не нужен. */
export const needsRoad = (t: ItemType) => ['pen', 'craft'].includes(def(t).kind);
export const roadless = (d: SaveData, net = roadNet(d)) => d.buildings.filter((b) => needsRoad(typeOf(b)) && !hasAccess(d, b, net));

/** Соседи дорожки или забора для рисунка: бит 1 — сверху, 2 — справа, 4 — снизу, 8 — слева; дорожка тянется и к дороге. */
export function joinMask(d: SaveData, b: { type: string; x: number; y: number }): number {
  const kind = def(typeOf(b)).kind;
  const same = (x: number, y: number) => d.buildings.some((q) => q.x === x && q.y === y && def(typeOf(q)).kind === kind);
  return NEAR.reduce((m, [dx, dy], i) => {
    const road = kind === 'path' && touchesRoad(b.x, b.y) && dy === (b.y + 1 === ROAD_Y ? 1 : -1);
    return m | (road || same(b.x + dx, b.y + dy) ? 1 << i : 0);
  }, 0);
}

const nextId = (d: SaveData) => {
  let n = 1;
  for (const b of d.buildings) n = Math.max(n, Number(/^b(\d+)$/.exec(b.id)?.[1] ?? 0) + 1);
  return `b${n}`;
};

export function move(d: SaveData, id: string, x: number, y: number): boolean {
  const b = d.buildings.find((q) => q.id === id);
  if (!b || !fits(d, typeOf(b), x, y, id)) return false;
  [b.x, b.y] = [x, y];
  return true;
}

/** Поворот декора и заборов — зеркально (картинки нарисованы с одной стороны). */
export const canFlip = (t: ItemType) => def(t).kind === 'deco';
export function flip(d: SaveData, id: string): boolean {
  const b = d.buildings.find((q) => q.id === id);
  if (!b || !canFlip(typeOf(b))) return false;
  if (b.flip) delete b.flip;
  else b.flip = true;
  return true;
}

// ── Магазин и склад ──────────────────────────────────────────────────────────

/** Сколько таких предметов есть — на карте и на складе. */
export const owned = (d: SaveData, t: ItemType) => d.buildings.filter((b) => b.type === t).length + d.inventory.filter((b) => b.type === t).length;

/** Уровень фермера по опыту: 10 · n · (n − 1) до уровня n, всего 80 уровней. */
export const FARMER_MAX = 200;
export const xpFor = (n: number) => 10 * n * (n - 1);
export function farmerLevel(xp: number): number {
  let n = 1;
  while (n < FARMER_MAX && xp >= xpFor(n + 1)) n++;
  return n;
}

/** Предел грядок на уровне фермера. */
export const bedLimit = (farmer: number) => Math.min(30, 5 + Math.floor(farmer / 2));
/** Сколько предметов этого типа можно иметь (грядок — больше с уровнем фермера). */
export const limitOf = (d: SaveData, t: ItemType) => (t === 'bed' ? bedLimit(farmerLevel(d.farmerXp)) : (def(t).max ?? Infinity) + extraLevels(t).filter((l) => l <= d.level).length);

/** Основа цены улучшений и опыта: от цены в урожае и её множителя не зависит. */
const base = (t: ItemType) => def(t).coinBase ?? def(t).price;

/** Следующая такая постройка — сверх обычного числа (EXTRA). */
export const isExtra = (d: SaveData, t: ItemType) => extraPrice(d, t) !== null;
/** Цена постройки сверх обычного числа; null — обычная. */
function extraPrice(d: SaveData, t: ItemType): number | null {
  const over = owned(d, t) - (def(t).max ?? 1);
  return over >= 0 && extraLevels(t).length ? EXTRA.price[Math.min(over, EXTRA.price.length - 1)] : null;
}
/** Цена сейчас: каждая новая грядка дороже (10 → 40 монет), как и постройки сверх обычного числа (EXTRA). */
export const priceOf = (d: SaveData, t: ItemType) =>
  t === 'bed' ? Math.min(40, 10 + 2 * Math.max(0, owned(d, 'bed') - 4)) : def(t).gems ?? extraPrice(d, t) ?? def(t).price;

/**
 * Урок «Знакомство с фермой» начинается с курятника: урожая на него должно хватать, иначе урок встанет. Обычно хватает
 * запаса и двух уровней; не хватило (сервер поднял цену, игра обновилась посреди урока) — добавляем до цены.
 */
export function coopMoney(d: SaveData): boolean {
  if (introDone(d) || d.flags.first_coop || owned(d, 'coop') || d.harvest >= priceOf(d, 'coop')) return false;
  d.harvest = priceOf(d, 'coop');
  return true;
}

/** Почему нельзя купить: мал уровень, больше не положено, не хватает валюты. */
export type Refusal = 'level' | 'limit' | 'money';
export function whyNot(d: SaveData, t: ItemType): Refusal | null {
  const it = def(t);
  // Награды «Рынка» не продаются; декор сезона — за клевер, пока идёт сезон (магазин показывает его сам).
  if (it.event && !it.gems) return 'level';
  if (d.level < it.level) return 'level';
  if (owned(d, t) >= limitOf(d, t)) return 'limit';
  if (d[currency(t)] < priceOf(d, t)) return 'money';
  return null;
}

/** Купить и поставить. Опыт — 10 % основы цены (coinBase). */
export function buy(d: SaveData, t: ItemType, x: number, y: number, now: number): Building | null {
  if (def(t).fixed || whyNot(d, t) || !fits(d, t, x, y)) return null;
  const price = priceOf(d, t);
  const over = isExtra(d, t);
  const pay = currency(t);
  if (pay === 'gems') spendGems(d, price, 'deco');
  else d[pay] -= price;
  if (canUpgrade(t)) d.farmerXp += Math.round((over ? EXTRA.xp * 10 : base(t)) / 10);
  const b: Building = { id: nextId(d), type: t, x, y, lv: 1, t0: now };
  d.buildings.push(b);
  startBuild(d, b, now, false, over);
  return b;
}

/** Убрать на склад (дом, амбар, лавку, доску и то, что строится, — нельзя); готовое и сырьё начатого возвращаются в амбар. */
export function store(d: SaveData, id: string, now: number): boolean {
  const i = d.buildings.findIndex((b) => b.id === id);
  if (i < 0 || def(typeOf(d.buildings[i])).fixed || d.buildings[i].build) return false;
  const [b] = d.buildings.splice(i, 1);
  emptyOut(d, b, now);
  d.inventory.push({ type: b.type, lv: b.lv });
  return true;
}

/** Достать со склада (index — номер в списке); производство начинается заново. */
export function unstore(d: SaveData, index: number, x: number, y: number, now: number): Building | null {
  const it = d.inventory[index];
  if (!it || !fits(d, typeOf(it), x, y)) return null;
  d.inventory.splice(index, 1);
  const b: Building = { id: nextId(d), type: it.type, x, y, lv: it.lv, t0: now };
  d.buildings.push(b);
  autoStart(d, b, now);
  return b;
}

// ── Участки ──────────────────────────────────────────────────────────────────

export type PlotRefusal = 'neighbour' | 'level' | 'money';
export function plotWhyNot(d: SaveData, p: number): PlotRefusal | null {
  if (!onEdge(d.plots, p)) return 'neighbour';
  const o = plotOffer(d.plots, p);
  if (d.level < o.level) return 'level';
  if (d.coins < o.price) return 'money';
  return null;
}

export function openPlot(d: SaveData, p: number): boolean {
  if (d.plots[p] || plotWhyNot(d, p)) return false;
  d.coins -= plotOffer(d.plots, p).price;
  d.plots[p] = true;
  return true;
}

export const totalStars = (d: SaveData) => Object.values(d.stars).reduce<number>((s, v) => s + v, 0);

// ── Производство ─────────────────────────────────────────────────────────────

/** Цикл мастерской, мс: короче в 1,3 раза за уровень. */
export const period = (b: Pick<Building, 'type' | 'lv'>) => ((def(typeOf(b)).period ?? 0) * 1000) / 1.3 ** (b.lv - 1);

const isWork = (b: { type: string }) => def(typeOf(b)).kind === 'work';

/** Сколько растёт посаженное, мс: срок записан при посадке, поэтому новые числа начатое не трогают. */
export const growTime = (b: Pick<Building, 'crop' | 'grow'>) => (isSeed(b.crop) ? (b.grow ?? SEEDS[b.crop].time) * 1000 : 0);
/** Грядка созрела. */
export const grown = (b: Building, now: number) => isSeed(b.crop) && now - b.t0 >= growTime(b);

/** Есть что собрать. */
export const ready = (b: Building, now: number) => !isSite(b) && (b.type === 'bed' ? grown(b, now) : isWork(b) ? now - b.t0 >= period(b) : doneJobs(b, now).length > 0);

/** Сколько до готового, мс (0 — уже готово или ждать нечего). */
export function waitLeft(b: Building, now: number): number {
  if (isSite(b) || ready(b, now)) return 0;
  if (b.type === 'bed') return isSeed(b.crop) ? b.t0 + growTime(b) - now : 0;
  if (isWork(b)) return b.t0 + period(b) - now;
  return jobsOf(b).length ? Math.min(...jobsOf(b).map((j) => j.end)) - now : 0;
}

/** Ускорить: ближайшее готово сейчас, остальная очередь сдвигается (ролик за награду). */
export function hurry(d: SaveData, id: string, now: number): boolean {
  const b = d.buildings.find((q) => q.id === id);
  const left = b ? waitLeft(b, now) : 0;
  if (!b || !left) return false;
  if (b.jobs) for (const j of b.jobs) j.end -= left;
  else b.t0 -= left;
  return true;
}

/** Не ждать: ближайшее готово за клевер. Возвращает, сколько списано; 0 — нечего ускорять или не хватает. */
export function rush(d: SaveData, id: string, now: number): number {
  const b = d.buildings.find((q) => q.id === id);
  const left = b ? waitLeft(b, now) : 0;
  const price = rushPrice(left);
  if (!left || !spendGems(d, price, 'rush')) return 0;
  hurry(d, id, now);
  return price;
}

export interface Collected {
  xp: number;
  booster?: BoosterKind;
  /** Что легло в амбар. */
  goods?: Bag;
  /** Культура с грядки. */
  crop?: Seed;
}

/** Собрать готовое: товары — в амбар, бустер — в запас. null — нечего; 'full' — амбар полон, всё остаётся на месте. */
export function collect(d: SaveData, id: string, now: number): Collected | 'full' | null {
  const b = d.buildings.find((q) => q.id === id);
  if (!b || !ready(b, now)) return null;
  if (isWork(b)) {
    b.t0 = now;
    const booster = def(typeOf(b)).booster!;
    d.boosters[booster] += 1;
    return { xp: 0, booster };
  }
  if (barnBlocks(d, b, now)) return 'full';
  if (b.type === 'bed') {
    const crop = b.crop as Seed;
    put(d, crop, BED_YIELD.n);
    d.farmerXp += SEEDS[crop].xp;
    delete b.crop;
    delete b.grow;
    b.t0 = now;
    return { xp: SEEDS[crop].xp, crop, goods: { [crop]: BED_YIELD.n } };
  }
  return { xp: 0, goods: gather(d, b, now) };
}

export function plant(d: SaveData, id: string, crop: Seed, now: number): boolean {
  const b = d.buildings.find((q) => q.id === id);
  if (!b || b.type !== 'bed' || b.crop || d.level < SEEDS[crop].level) return false;
  b.crop = crop;
  b.grow = SEEDS[crop].time;
  b.t0 = now;
  return true;
}

/** Грядки, над которыми прошёл палец от точки a до точки b (в клетках, дробных), по порядку. */
export function bedsAlong(d: SaveData, a: { x: number; y: number }, b: { x: number; y: number }): Building[] {
  const at = new Map(d.buildings.filter((q) => q.type === 'bed').map((q) => [`${q.x},${q.y}`, q]));
  const out = new Set<Building>();
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.12));
  for (let i = 0; i <= n; i++) {
    const q = at.get(`${Math.floor(a.x + ((b.x - a.x) * i) / n)},${Math.floor(a.y + ((b.y - a.y) * i) / n)}`);
    if (q) out.add(q);
  }
  return [...out];
}

/**
 * Жест начинается только со своей грядки — той, над которой висел пузырь (задача 25). Палец прошёл от a до b: точка,
 * где он впервые оказался над ней, или null — ещё не дошёл. Быстрый палец между кадрами грядку не проскакивает.
 */
export function armPoint(bed: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): { x: number; y: number } | null {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.12));
  for (let i = 0; i <= n; i++) {
    const p = { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n };
    if (Math.floor(p.x) === bed.x && Math.floor(p.y) === bed.y) return p;
  }
  return null;
}

/** Ближайшая к предмету грядка из подходящих. */
export function nearestBed(d: SaveData, from: { x: number; y: number }, fit: (b: Building) => boolean): Building | null {
  const dist = (b: Building) => Math.hypot(b.x - from.x, b.y - from.y);
  return d.buildings.filter((b) => b.type === 'bed' && fit(b)).sort((a, b) => dist(a) - dist(b))[0] ?? null;
}

/** Культуры для пузыря: всегда по порядку открытия, в конце — ближайшие закрытые: что откроется скоро. */
export const SEEDS_AHEAD = 2;
export function seedOrder(level: number): Seed[] {
  const all = (Object.keys(SEEDS) as Seed[]).sort((a, b) => SEEDS[a].level - SEEDS[b].level);
  return all.slice(0, all.filter((s) => SEEDS[s].level <= level).length + SEEDS_AHEAD);
}

export const emptyBeds = (d: SaveData) => d.buildings.filter((b) => b.type === 'bed' && !b.crop);

// ── Улучшения и уют ──────────────────────────────────────────────────────────

/** Цена следующего уровня в монетах; null — дальше некуда. Амбар после 3-го уровня расширяется без потолка. */
export function upgradePrice(b: Pick<Building, 'type' | 'lv'>): number | null {
  const t = typeOf(b);
  if (!canUpgrade(t)) return null;
  if (t === 'barn') return b.lv >= BARN.max ? null : (BARN.early[b.lv - 1] ?? BARN.coins + BARN.step * (b.lv - MAX_LEVEL));
  return b.lv < maxLevel(t) ? base(t) * UPGRADE_COINS[b.lv - 1] : null;
}

/** С какого уровня игрока откроется следующее улучшение; null — уже открыто (или улучшать некуда). */
export function upgradeLock(d: Pick<SaveData, 'level'>, b: Pick<Building, 'type' | 'lv'>): number | null {
  const from = b.type === 'barn' || upgradePrice(b) === null ? 1 : UPGRADE_FROM[b.lv - 1];
  return d.level < from ? from : null;
}

/** Улучшить; накопленное должно быть собрано до этого (сцена собирает сама). Пока идёт стройка — второй раз нельзя. */
export function upgrade(d: SaveData, id: string, now: number): boolean {
  const b = d.buildings.find((q) => q.id === id);
  if (b?.build) return false;
  const price = b && upgradePrice(b);
  if (!b || !price || d.coins < price || upgradeLock(d, b)) return false;
  d.coins -= price;
  // Новые места в большом амбаре — сразу и без опыта: конца у них нет. Остальное строится.
  if (b.type === 'barn' && b.lv >= MAX_LEVEL) b.lv++;
  else {
    d.farmerXp += Math.round((base(typeOf(b)) * b.lv) / 10);
    startBuild(d, b, now, true);
  }
  return true;
}

/** Урожай с уровня умножается: +10 % за улучшение амбара, но не больше +20 % — дальше растут только места. */
export const barnBonus = (d: SaveData) => 1 + 0.1 * (Math.min(MAX_LEVEL, d.buildings.find((b) => b.type === 'barn')?.lv ?? 1) - 1);

/** Уют: всё, что стоит на карте (склад не в счёт), и выполненные заказы. */
export const cozy = (d: SaveData) => d.buildings.reduce((s, b) => s + (isSite(b) ? 0 : (def(typeOf(b)).cozy ?? 0) * b.lv), 0) + d.orders.done * ORDERS.cozy;

/** Выдать награды за пройденные пороги уюта. Возвращает монеты и последний порог. */
export function claimCozy(d: SaveData): { coins: number; step: number } | null {
  const z = cozy(d);
  let coins = 0;
  while (d.cozyClaimed < COZY_STEPS.length && z >= COZY_STEPS[d.cozyClaimed][0]) coins += COZY_STEPS[d.cozyClaimed++][1];
  if (!coins) return null;
  d.coins += coins;
  return { coins, step: COZY_STEPS[d.cozyClaimed - 1][0] };
}

/** Дольше этого не строится ничего, мс. */
const LONGEST_BUILD = () => BUILD.max * 1000;
/** Часы переводили: что-то началось в будущем или строится дольше возможного. */
export const clockBroken = (d: SaveData, now: number) => d.buildings.some((b) => b.t0 > now + 24 * 3600_000 || buildLeft(b, now) > LONGEST_BUILD());

/**
 * Часы перевели назад (или починили после перевода вперёд): начало цикла оказалось в будущем больше чем на день —
 * начать его сейчас, иначе постройка встала бы надолго.
 */
export function healClock(d: SaveData, now: number): boolean {
  let fixed = false;
  const late = now + 24 * 3600_000;
  for (const b of d.buildings) {
    for (const j of jobsOf(b)) {
      if (j.end <= late || !isGood(j.g)) continue;
      j.end = now + (RECIPES[j.g]?.time ?? PENS[typeOf(b)]?.time ?? 0) * 1000;
      fixed = true;
    }
    if (b.build && buildLeft(b, now) > LONGEST_BUILD()) {
      b.build = { ...b.build, from: now, end: now + Math.min(b.build.end - b.build.from, LONGEST_BUILD()) };
      fixed = true;
    }
    if (b.t0 <= late) continue;
    b.t0 = now;
    fixed = true;
  }
  return fixed;
}

/** Все типы каталога — для проверок. */
export const catalogSize = Object.keys(ITEMS).length;
