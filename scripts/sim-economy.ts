// npm run sim-economy — модель игрока: столько-то уровней в день, сбор раз в 3 часа с утра до вечера, покупки по
// простой стратегии. Отчёт docs/economy.md: когда что куплено и сходятся ли цели — постройки открываются равномерно, к
// последнему уровню открыты все участки, это месяц игры. Меняешь цены, уровни или таймеры — перезапусти.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { canUpgrade, COZY_STEPS, def, EXTRA, extraLevels, ITEM_TYPES, MAX_LEVEL, maxLevel, SEEDS, SHOP_DECO, type ItemType, type Seed } from '../src/data/buildings';
import { claimFarmer, openStarChest } from '../src/data/chests';
import { claimLogin, DAILY_HARVEST, dailyOpen, winDaily } from '../src/data/daily';
import { enterMarket, marketOpen, winStage } from '../src/data/market';
import { addPoints, buyPremium, claimAll, PASS, passEvent, syncPass, tierOf } from '../src/data/pass';
import { claimQuest, dayKey, type QuestEvent } from '../src/data/quests';
import { GEMS } from '../src/data/gems';
import { AD_RULES } from '../src/monetization/rules';
import { HARVEST_SAFE, levelReward } from '../src/data/rewards';
import { buyTractor, claimStarTractors, TRACTOR_IDS, wayOf } from '../src/data/tractors';
import { boostersFor, buyBooster, continuePrice, payContinue, useBooster } from '../src/data/boosters';
import { LEVEL_COUNT as LAST, LEVELS, levelData, loadAllLevels } from '../src/data/levels';
import { PUMPKIN, WEED } from '../src/core/level';
import { STAGES } from '../src/core/market';
import { CROPS } from '../src/ui/art';
import { GOODS, isCrop, PENS, PRICE, RECIPES, recipesOf, type Good } from '../src/data/goods';
import { finishBuilds } from '../src/farm/build';
import * as Ch from '../src/farm/chain';
import * as F from '../src/farm/farm';
import * as O from '../src/farm/orders';
import { HOME, PLOT_COUNT, PLOT_LEVELS, PLOT_PRICES, plotOffer, START_PLOTS } from '../src/farm/map';
import { emptySave, type SaveData, type Stars } from '../src/state/save';
import { newbie } from './sim/newbie';

const H = 3600_000;
/** Первый день игры: от него считаются уровни дня и события «Рынка». */
const START = new Date(2026, 11, 31).getTime();
/** Этапов «Рынка» в день события. */
const MARKET_PER_DAY = 5;
/** Уровней в день: обычный игрок — все уровни за месяц, неторопливый — за полтора. */
const PER_DAY = 5;
const SLOW = 3;
/** Бустеров за уровень и с какого уровня их начинают тратить; заданий дня в день. */
const USE = 0.5;
const USE_FROM = 11;
const QUESTS_DONE = 2;
/** Заданий недели «Ярмарки» игрок закрывает не больше: одно из шести не по душе. */
const WEEKLY_DONE = 5;
/** Какую долю цены доступного участка не тратят на улучшения. */
const PLOT_KEEP = 0.5;
/** Процессов для средних чисел: ядра остаются и на сам расчёт, и на другие программы. */
const PARTS = Math.max(1, Math.min(6, cpus().length - 3));
/** Когда игрок заходит (часы). */
const VISITS = [8, 11, 14, 17, 20];

// События аналитики в разработке пишутся в консоль — модели они ни к чему.
console.debug = () => {};
await loadAllLevels();

/** Земля открывается до этого уровня. */
const FAR = Math.max(...PLOT_LEVELS);
/** До этого уровня открываются новые постройки; дальше — земля и ещё по одной такой же. */
const END = 300;
/** Участков, которые к уровню L уже можно открыть. */
const plotsBy = (L: number) => PLOT_LEVELS.filter((l) => l <= L).length;

const beds = (L: number) => levelData(L).g.flat().filter((c) => c !== null && (c >= 0 || c === PUMPKIN) && c !== WEED).length;

const BUILD = ITEM_TYPES.filter((t) => canUpgrade(t) && !def(t).fixed);
/** Рецепты постройки — по списку один раз: модель спрашивает их миллионы раз. */
const RECIPES_OF = new Map(ITEM_TYPES.map((t) => [t as string, recipesOf(t)]));
const recipes = (type: string) => RECIPES_OF.get(type) ?? [];
const pct = (x: number) => `${Math.round(x * 100)} %`;
/** Полных прицепов на уровне по культурам. */
function trailers(L: number): Ch.Bag {
  const data = levelData(L);
  const out: Ch.Bag = {};
  for (const t of data.trains) for (let k = 0; k < t.len - 1; k++) {
    const g = CROPS[data.cols[t.cs?.[k] ?? t.c]] as Good;
    if (isCrop(g)) out[g] = (out[g] ?? 0) + 1;
  }
  return out;
}

/** Грядки уровня по культурам. */
function fieldCrops(L: number): [string, number][] {
  const data = levelData(L);
  return CROPS.map((c, i) => [c, data.g.flat().filter((k) => k !== null && k >= 0 && data.cols[k] === i).length]);
}

type Use = Record<string, { feed: number; craft: number; orders: number; sold: number }>;
/** Снимок хозяйства: доли построек и улучшений, что на руках. */
type Mark = { items: number; levels: number; day: number; cozy: number; plots: number; coins: number; harvest: number; farmer: number; gems: number; barn: number; extras: number };
/** Уровни, на которых смотрим, что у игрока на руках. */
const HANDS = [30, 60, 150, 300, 600, 1000] as const;
const PURSE = ['harvest', 'coins', 'gems'] as const;

/**
 * Вся игра от первого до последнего уровня: perDay уровней в день, seed — случайность сундуков, заказов и проигрышей.
 * season — доиграть до конца первой «Ярмарки»: после последнего уровни повторяют. upTo — играть дальше 300-го.
 */
function play(perDay: number, seed = 7, season = false, upTo = END) {
  /** Что купил и на каком уровне. */
  const log: { day: number; level: number; what: string }[] = [];
  const d: SaveData = emptySave();
  const start = d.boosters.tow + d.boosters.shed + d.boosters.turn;
  let earned = { levelCoins: 0, sellCoins: 0, orderCoins: 0, cozyCoins: 0, progressCoins: 0, dailyCoins: 0, marketCoins: 0, passCoins: 0, harvest: 0 };
  /** Случайность сундуков — одинаковая при каждом запуске. */
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const total = () => earned.levelCoins + earned.sellCoins + earned.orderCoins + earned.cozyCoins + earned.progressCoins + earned.dailyCoins + earned.marketCoins + earned.passCoins;
  /** Победа на уровне — для заданий недели. */
  const events = (L: number, harvest: number, stars: number, left: number) => {
    for (const [c, n] of fieldCrops(L)) week(`crop_${c}` as QuestEvent, n);
    week('harvest', harvest);
    week('win');
    if (stars === 3) week('perfect');
    week('spare', left);
  };
  /** Бустеры: даром (мастерские и всё остальное), купленные за монеты, потраченные; продолжения после проигрыша. */
  const boosters = { made: 0, free: 0, bought: 0, used: 0 };
  const continues = { n: 0, coins: 0 };
  const stock = () => d.boosters.tow + d.boosters.shed + d.boosters.turn;

  /** Событие для заданий недели. */
  const week = (on: QuestEvent, n = 1) => passEvent(d, on, n);
  /** «Ярмарка»: день, когда пройдена каждая ступень, ступень и клевер в последний день, закрыто заданий по неделям. */
  const fair = { begin: 0, full: 0, tier: 0, gems: 0, coins: 0, weeks: [] as number[], golden: 0 };

  function tryBuy(t: ItemType, day: number, now: number): boolean {
    if (F.whyNot(d, t)) return false;
    const at = F.findSpot(d, t, HOME.x, 9);
    if (!at || !F.buy(d, t, at.x, at.y, now)) return false;
    if (def(t).kind !== 'deco') log.push({ day, level: d.level, what: t });
    else week('deco');
    return true;
  }

  /** Сколько чего нужно до следующего захода: корм, сырьё рецептов и открытые заказы. */
  function demand(): Ch.Bag {
    const need: Ch.Bag = {};
    const add = (g: Good, n: number) => (need[g] = (need[g] ?? 0) + n);
    for (const b of d.buildings) {
      const pen = PENS[F.typeOf(b)];
      if (pen) for (const g of pen.feed) add(g, Ch.animals(b) / pen.feed.length);
      for (const r of recipes(b.type)) for (const [g, n] of RECIPES[r]!.need) add(g, (n * b.lv) / recipes(b.type).length);
    }
    for (const o of d.orders.list) for (const [g, n] of o.want) add(g, n);
    return need;
  }
  /** Куда ушли культуры за игру: корм, рецепты, заказы, лавка. */
  const use: Use = Object.fromEntries((Object.keys(SEEDS) as Seed[]).map((g) => [g, { feed: 0, craft: 0, orders: 0, sold: 0 }]));
  /** Сделать и записать, сколько каких культур на это ушло. */
  function spent<T>(on: keyof Use[string], act: () => T): T {
    const was = { ...d.barn };
    const got = act();
    for (const g of Object.keys(use)) use[g][on] += Math.max(0, (was[g as Good] ?? 0) - Ch.have(d, g as Good));
    return got;
  }
  /** Который день в расчёте: от него зависит товар дня в лавке. */
  let selling = '';
  function sell(g: Good, n: number) {
    if (n < 1 || !Ch.have(d, g)) return;
    const got = spent('sold', () => Ch.sell(d, g, Math.floor(n), selling));
    week('farmcoins', got);
    earned.sellCoins += got;
  }
  /** Продать лишнее: сверх нужного — всё, кроме небольшого запаса. */
  function sellSpare(keep: number) {
    const need = demand();
    // Запас под будущие заказы: по нескольку штук каждого.
    const stock = (g: Good) => (keep > 1 ? Math.round((isCrop(g) ? 5 : 3) * O.orderGrow(d.level) ** 2) : 0);
    for (const g of GOODS) sell(g, Ch.have(d, g) - Math.max(stock(g), Math.ceil((need[g] ?? 0) * keep)));
  }
  function fillOrders(now: number) {
    O.syncOrders(d, now, rand);
    d.orders.list.forEach((_, i) => {
      const o = spent('orders', () => O.fillOrder(d, i, now, rand));
      if (!o) return;
      earned.orderCoins += o.coins;
      week('orders');
      week('farmcoins', o.coins);
    });
  }
  let blocked = 0;
  /** Один заход: каждую постройку — не больше раза на действие. */
  function farmRound(now: number) {
    finishBuilds(d, now);
    fillOrders(now);
    for (const b of [...d.buildings]) {
      let got = F.collect(d, b.id, now);
      if (got === 'full') {
        blocked++;
        sellSpare(1);
        got = F.collect(d, b.id, now);
      }
      if (got && got !== 'full' && got.booster) boosters.made++;
      if (got && got !== 'full' && got.crop) week(`crop_${got.crop}` as QuestEvent);
    }
    fillOrders(now);
    for (const b of d.buildings) if (PENS[F.typeOf(b)]) spent('feed', () => Ch.feed(d, b.id, now));
    // Рецепты: сначала то, что просят заказы, потом самое выгодное.
    for (const b of d.buildings) {
      if (!recipes(b.type).length) continue;
      const want = (g: Good) => d.orders.list.reduce((s, o) => s + (o.want.find(([k]) => k === g)?.[1] ?? 0), 0) - Ch.have(d, g);
      const gain = (g: Good) => PRICE[g] - RECIPES[g]!.need.reduce((s, [k, n]) => s + PRICE[k] * n, 0);
      for (let k = 0; k < b.lv; k++) [...recipes(b.type)].sort((x, y) => Math.sign(want(y)) - Math.sign(want(x)) || gain(y) - gain(x)).some((g) => spent('craft', () => Ch.craft(d, b.id, g, now)));
    }
    sellSpare(2);
    // Сеем то, чего меньше всего относительно нужного.
    const crops = (Object.keys(SEEDS) as Seed[]).filter((s) => SEEDS[s].level <= d.level);
    const plan: Ch.Bag = {};
    for (const b of F.emptyBeds(d)) {
      const need = demand();
      const lack = (g: Good) => ((need[g] ?? 0) + 1) / (Ch.have(d, g) + (plan[g] ?? 0) + 1);
      const g = crops.sort((x, y) => lack(y) - lack(x))[0];
      if (!F.plant(d, b.id, g, now)) continue;
      plan[g] = (plan[g] ?? 0) + 2;
      week('plant');
    }
    // Заказ, который не выполнить с нынешним хозяйством за два захода, выбрасывают.
    d.orders.list.forEach((o, i) => {
      if (!o.want.length) return;
      const key = JSON.stringify(o.want);
      seen.set(key, (seen.get(key) ?? 0) + 1);
      if (seen.get(key)! > 4) O.dropOrder(d, i, now);
    });
  }
  /** Участки по порядку открытия. */
  const lands = PLOT_LEVELS.map((_, p) => p).sort((a, b) => PLOT_LEVELS[a] - PLOT_LEVELS[b]);
  const seen = new Map<string, number>();
  /** Сколько уровней участок ждал монет. */
  const waited: number[] = [];

  /** Стратегия: новые постройки → участки → улучшения → декор вровень с уютом. */
  function spend(day: number, now: number) {
    for (let guard = 0; guard < 200; guard++) {
      const unique = ITEM_TYPES.filter((t) => canUpgrade(t) && !def(t).fixed && F.owned(d, t) === 0).sort((a, b) => def(a).level - def(b).level);
      // Постройки — по порядку открытия: копим на ту, что открылась раньше.
      const next = unique.find((t) => def(t).level <= d.level);
      if (next && tryBuy(next, day, now)) continue;
      const plot = lands.find((p) => !d.plots[p] && !F.plotWhyNot(d, p));
      if (plot !== undefined && F.openPlot(d, plot)) {
        log.push({ day, level: d.level, what: 'участок' });
        waited.push(d.level - PLOT_LEVELS[plot]);
        continue;
      }
      // Вторая такая же постройка — на урожай, который не нужен новой.
      const saving = unique.find((t) => def(t).level <= d.level + 6);
      if (!saving && BUILD.some((t) => F.owned(d, t) < F.limitOf(d, t) && tryBuy(t, day, now))) continue;
      // Декор: каждого по разу, пока остаются монеты на следующий участок.
      const deco = SHOP_DECO.filter((t) => def(t).kind === 'deco' && F.owned(d, t) < 3).sort((a, b) => def(b).cozy! / def(b).price - def(a).cozy! / def(a).price);
      // Под постройку, которая скоро откроется, место оставляют.
      const room = !unique.length || !!F.findSpot(d, unique[0], HOME.x, 9);
      if (room && d.coins > 250 && deco.some((t) => tryBuy(t, day, now))) continue;
      if (room && d.coins > 150 && tryBuy('bed', day, now)) continue;
      // Улучшения — за монеты, самое дешёвое первым; участку, который уже продаётся, оставляют половину его цены.
      const next1 = Array.from({ length: PLOT_COUNT }, (_, p) => p).find((p) => !d.plots[p] && PLOT_LEVELS[p] <= d.level);
      const wait = next1 === undefined ? 200 : plotOffer(d.plots, next1).price * PLOT_KEEP;
      const top = d.buildings.filter((b) => !b.build && b.lv < maxLevel(F.typeOf(b)) && !F.upgradeLock(d, b) && (F.upgradePrice(b) ?? Infinity) + wait <= d.coins).sort((a, b) => F.upgradePrice(a)! - F.upgradePrice(b)!)[0];
      if (top) {
        const to = top.lv + 1;
        if (F.upgrade(d, top.id, now)) {
          log.push({ day, level: d.level, what: `${top.type} → ${to}` });
          week('upgrade');
          continue;
        }
      }
      // Модели тракторов — когда на участки и декор уже хватает.
      const model = TRACTOR_IDS.find((id) => ((w) => w.by === 'coins' && !d.tractorsOwned.includes(id) && d.coins > w.n + 1500)(wayOf(id)));
      if (model && buyTractor(d, model)) {
        log.push({ day, level: d.level, what: `трактор ${model}` });
        continue;
      }
      // Амбар за монеты — на лишнее: пока не открыты все участки, запас на следующие важнее.
      const barn = d.buildings.find((b) => b.type === 'barn')!;
      if (barn.lv >= MAX_LEVEL && d.coins > F.upgradePrice(barn)! + (d.plots.every(Boolean) ? 1500 : Math.max(3000, wait / PLOT_KEEP)) && F.upgrade(d, barn.id, now)) {
        log.push({ day, level: d.level, what: `амбар → ${barn.lv}` });
        week('upgrade');
        continue;
      }
      break;
    }
    const got = F.claimCozy(d);
    if (got) {
      earned.cozyCoins += got.coins;
      log.push({ day, level: d.level, what: `уют ${got.step}` });
    }
  }

  /** Построек из тех, что уже продаются, и уровней улучшений из всех. */
  const share = () => {
    const open = BUILD.filter((t) => def(t).level <= d.level);
    const lv = d.buildings.filter((b) => canUpgrade(F.typeOf(b))).reduce((s, b) => s + Math.min(maxLevel(F.typeOf(b)), b.lv), 0);
    return { items: open.filter((t) => F.owned(d, t) > 0).length / open.length, levels: lv / ITEM_TYPES.filter(canUpgrade).reduce((s, t) => s + maxLevel(t), 0) };
  };
  const mark = (day: number): Mark => ({ day, ...share(), cozy: F.cozy(d), plots: d.plots.filter(Boolean).length, coins: d.coins, harvest: d.harvest, farmer: F.farmerLevel(d.farmerXp), gems: d.gems, barn: d.buildings.find((b) => b.type === 'barn')!.lv, extras: BUILD.reduce((s, t) => s + Math.max(0, F.owned(d, t) - (def(t).max ?? 1)), 0) });

  const rows: string[] = [];
  const marks: Record<number, Mark & { total: number }> = {};
  let day = 0;
  /** Итог на последнем уровне — после покупок этого дня; дальше только «Ярмарка». */
  const finish = () => {
    marks[END] = { ...mark(day), total: total() };
    boosters.free = stock() + boosters.used - boosters.bought - start;
    return structuredClone({ d, log, earned, total: total(), boosters, continues, waited, blocked, use });
  };
  let done: ReturnType<typeof finish> | null = null;
  while ((!done || d.level <= upTo || (season && day < fair.begin + PASS.days - 1)) && day < 400) {
    day++;
    for (const [i, h] of VISITS.entries()) {
      const now = START + (day * 24 + h) * H;
      const today = dayKey(now);
      selling = today;
      // «Ярмарка»: сезон и неделя; одно задание из шести игрок не делает.
      const was = d.pass.week;
      const tasks = d.pass.tasks;
      const closed = tasks.filter((q) => q.claimed).length;
      syncPass(d, now, { rand, crops: d.level > upTo ? undefined : [...new Set(fieldCrops(d.level).filter(([, n]) => n).map(([c]) => c))] });
      if (d.pass.week !== was) {
        if (was) fair.weeks.push(closed);
        if (was && process.argv.includes('--tasks')) console.log(perDay, d.level, was, tasks.map((q) => `${q.id} ${q.progress}/${q.goal}`).join(', '));
        while (d.pass.tasks.length > WEEKLY_DONE) d.pass.tasks.splice(Math.floor(rand() * d.pass.tasks.length), 1);
      }
      fair.begin ||= d.pass.season ? day : 0;
      farmRound(now);
      if (i < perDay && d.level > upTo) {
        // Всё пройдено: старые уровни ради звёзд.
        const L = END - ((day * perDay + i) % 60);
        const r = levelReward(L, beds(L), 1, F.barnBonus(d), true);
        d.harvest += r.harvest;
        d.coins += r.coins;
        events(L, r.harvest, 3, 1);
        addPoints(d, PASS.replay);
      }
      if (i < perDay && d.level <= upTo) {
        const L = d.level;
        // Бустеры: пол-бустера на уровень, запас кончился — за монеты. Продолжение — так часто, как проигрывает «умный» бот.
        if (L >= USE_FROM && (L - USE_FROM) % Math.round(1 / USE) === 0) {
          const kind = [...boostersFor(L)].sort((a, b) => d.boosters[b] - d.boosters[a])[0];
          if (!d.boosters[kind] && buyBooster(d, kind)) boosters.bought++;
          if (useBooster(d, kind)) boosters.used++, week('booster');
        }
        const lost = rand() < 1 - (LEVELS[L].sm ?? 1) && payContinue(d, continuePrice(L));
        if (lost) {
          continues.n++;
          continues.coins += continuePrice(L);
        }
        const r = levelReward(L, beds(L), lost ? 0 : 1, F.barnBonus(d), false);
        d.harvest += r.harvest;
        d.coins += r.coins;
        d.farmerXp += r.xp;
        earned.harvest += r.harvest;
        earned.levelCoins += r.coins;
        d.stars[L] = (lost ? 1 : L % 3 ? 3 : 2) as Stars; // средний игрок — 2,67★
        Ch.levelGoods(d, trailers(L), false);
        events(L, r.harvest, d.stars[L]!, lost ? 0 : 1);
        addPoints(d, PASS.win);
        d.level++;
        if (L % 10 === 0) marks[L] = { ...mark(day), total: total() };
      }
      // Прокачка: сундуки за звёзды, уровни фермера, модели; вечером — два задания дня из трёх (без сундука за все).
      // Раз в день: вход (с 4-го уровня), уровень дня; во время события — этапы «Рынка».
      if (i === 0) {
        const had = d.coins;
        if (d.level >= 4) claimLogin(d, today, rand);
        if (dailyOpen(d, today)) {
          const r = levelReward(d.level, 40, 1, F.barnBonus(d), false);
          winDaily(d, today);
          d.harvest += r.harvest * DAILY_HARVEST;
          d.farmerXp += r.xp * DAILY_HARVEST;
          earned.harvest += r.harvest * DAILY_HARVEST;
          d.coins += r.coins;
          events(d.level, r.harvest * DAILY_HARVEST, 3, 1);
          addPoints(d, PASS.win);
        }
        earned.dailyCoins += d.coins - had;
        const mid = d.coins;
        if (marketOpen(d, now)) {
          enterMarket(d, now);
          for (let k = 0; k < MARKET_PER_DAY && d.market.stage < STAGES; k++) winStage(d, d.market.stage + 1);
        }
        earned.marketCoins += d.coins - mid;
      }
      const before = d.coins;
      while (openStarChest(d, rand));
      claimFarmer(d);
      claimStarTractors(d);
      if (i === VISITS.length - 1) {
        d.quests = { day: String(day), list: [0, 1, 2].map(() => ({ id: 'win', goal: 1, progress: 1, claimed: false })), chestClaimed: false };
        for (let k = 0; k < QUESTS_DONE; k++) claimQuest(d, k);
      }
      earned.progressCoins += d.coins - before;
      const fairWas = d.coins;
      claimAll(d, rand);
      // Клевер без покупок копится на золотую дорожку: хватило — открывает.
      if (buyPremium(d)) fair.golden++;
      earned.passCoins += d.coins - fairWas;
      fair.coins += d.coins - fairWas;
      if (tierOf(d) >= PASS.tiers) fair.full ||= day - fair.begin + 1;
      spend(day, now);
      // Уровень пройден — ещё раз заглянуть на ферму перед уходом.
      farmRound(now + 8 * 60_000);
    }
    if (fair.begin && day <= fair.begin + PASS.days - 1) Object.assign(fair, { tier: tierOf(d), gems: d.gems });
    if (d.level > END) done ??= finish();
  }
  const far = { waited, plots: d.plots.filter(Boolean).length, golden: fair.golden, marks: Object.fromEntries(Object.entries(marks).filter(([L]) => Number(L) >= END && Number(L) % 50 === 0)) };
  for (const [L, m] of Object.entries(marks)) rows.push(`| ${L} | ${m.day} | ${pct(m.items)} | ${pct(m.levels)} | ${m.plots}/${PLOT_COUNT} | ${m.cozy} | ${m.farmer} | ${m.harvest} | ${m.coins} |`);
  // Покупки — и те, что случились уже после готовых построек: иначе последняя из них выглядит некупленной.
  return { ...done!, all: log, marks, rows, fair, far };
}

/** Случайностей для средних чисел: каждая — обычный и неторопливый игрок до конца сезона. Считаются в нескольких процессах. */
const SEEDS_N = 12;
/** Что стало с землёй после готовых уровней: ожидание каждого участка, сколько открыто, монеты на руках каждые 50 уровней. */
type Land = { waited: number[]; plots: number; golden: number; marks: Record<string, Mark & { total: number }> };
type Part = { share: number; waited: number[]; far: Land; use: Use; hands: number[][]; lags: number[]; fair: ReturnType<typeof play>['fair']; slow: ReturnType<typeof play>['fair'] };
const part = (i: number): Part => ((a, b) => ({ share: a.earned.orderCoins / (a.earned.orderCoins + a.earned.sellCoins), waited: a.waited, far: a.far, use: a.use, hands: HANDS.map((L) => PURSE.map((k) => a.marks[L][k])), lags: BUILD.map((t) => (a.all.find((e) => e.what === t)?.level ?? 199 + def(t).level) - def(t).level), fair: a.fair, slow: b.fair }))(play(PER_DAY, 7 + 31 * i, true, LAST), play(SLOW, 7 + 31 * i, true));
const only = process.argv.indexOf('--part');
if (only > 0) {
  const k = Number(process.argv[only + 1]);
  const mine: string[] = [];
  for (let i = k; i < SEEDS_N; i += PARTS) mine.push(`\nPART ${JSON.stringify(part(i))}\n`);
  // Выходим, только когда канал всё принял, — иначе конец теряется.
  await new Promise<void>((done) => process.stdout.write(mine.join(''), () => done()));
  process.exit(0);
}
const parts = Promise.all(
  Array.from({ length: PARTS }, (_, k) => new Promise<Part[]>((done, fail) => {
    const p = spawn('npx', ['vite-node', 'scripts/sim-economy.ts', '--', '--part', String(k)], { stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    p.stdout.on('data', (s) => (out += s));
    p.on('exit', (code) => (code ? fail(new Error(`часть ${k}: код ${code}`)) : done(out.split('\n').filter((l) => l.startsWith('PART ')).map((l) => JSON.parse(l.slice(5)) as Part))));
  })),
).then((l) => l.flat());

const { d, log, earned, total, boosters, continues, waited, marks, rows, blocked, fair } = play(PER_DAY, 7, true);
const slow = play(SLOW, 7, true);
/** Сколько на участок копят: в среднем по 12 разным случайностям (одна игра гуляет на уровень-другой). */
const all = await parts;
if (all.length !== SEEDS_N) throw new Error(`посчитано ${all.length} из ${SEEDS_N}`);
const games = all.map((g) => g.waited);
const waits = waited.map((_, k) => games.reduce((s, w) => s + (w[k] ?? 12), 0) / games.length);
/** Земля после готовых уровней: в среднем ждут участок, самое долгое ожидание и монеты на руках в долях цены следующего участка. */
const farWaits = PLOT_PRICES.map((_, k) => all.reduce((s, g) => s + (g.far.waited[k] ?? 99), 0) / all.length);
const farMean = farWaits.reduce((s, n) => s + n, 0) / farWaits.length;
const avg = (L: number, k: keyof Mark | 'total') => Math.round(all.reduce((s, g) => s + g.far.marks[L][k], 0) / all.length);
/** Всего построек «ещё одна такая же» продаётся к уровню L и сколько стоит следующая (в среднем). */
const EXTRAS = ITEM_TYPES.flatMap((t) => extraLevels(t).map((level, k) => ({ level, price: EXTRA.price[k] }))).sort((a, b) => a.level - b.level);
const farRows = Array.from({ length: Math.floor((LAST - END) / 50) + 1 }, (_, i) => END + i * 50).map((L) => ({
  L, open: plotsBy(L), next: PLOT_PRICES[Math.min(PLOT_PRICES.length - 1, plotsBy(L) - START_PLOTS.length)],
  ...(Object.fromEntries((['plots', 'coins', 'harvest', 'gems', 'farmer', 'barn', 'extras', 'day', 'total'] as const).map((k) => [k, avg(L, k)])) as Record<'plots' | 'coins' | 'harvest' | 'gems' | 'farmer' | 'barn' | 'extras' | 'day' | 'total', number>),
  build: EXTRAS.filter((e) => e.level <= L).length, buildNext: (EXTRAS.find((e) => e.level > L) ?? EXTRAS[EXTRAS.length - 1]).price,
}));
const far1000 = farRows[farRows.length - 1];
const farHarvest = Math.max(...farRows.slice(1).map((q) => q.harvest / q.buildNext));
const farGems = Math.max(...farRows.map((q) => q.gems));
const farPile = Math.max(...farRows.map((q) => q.coins / q.next));
const farOpen = Math.min(...all.map((g) => g.far.plots));
/** Доля заказов в монетах фермы — тоже средняя: одна игра гуляет на десятую. */
const orderShare = all.reduce((s, g) => s + g.share, 0) / all.length;
/** «Ярмарка» — по тем же 12 случайностям: день последней ступени и ступень неторопливого в конце сезона. */
const mean = (list: number[]) => list.reduce((s, n) => s + n, 0) / list.length;
/** Спрос на культуры и монеты на руках — тоже средние по 12 случайностям. */
const uses = (Object.keys(SEEDS) as Seed[]).map((g) => ({ g, feed: 0, craft: 0, orders: 0, sold: 0, ...Object.fromEntries((['feed', 'craft', 'orders', 'sold'] as const).map((k) => [k, Math.round(mean(all.map((a) => a.use[g][k])))])) }));
const hands = HANDS.map((_, k) => PURSE.map((_, j) => Math.round(mean(all.map((a) => a.hands[k][j])))));
/** На каком уровне в среднем куплена постройка. */
const bought = BUILD.map((t, k) => Math.round((def(t).level + mean(all.map((a) => a.lags[k]))) * 10) / 10);
const fairs = all.map((g) => [g.fair, g.slow]);
const passDay = Math.round(mean(fairs.map(([f]) => f.full || 99)));
const passTier = Math.round(mean(fairs.map(([, s]) => s.tier)));
const freeGems = Math.round(mean(fairs.map(([f]) => f.gems)));
/** То же с роликом за клевер каждый день: «около 70» — с допуском в пару штук. */
const adGems = freeGems + PASS.days * AD_RULES.places.gems * GEMS.ad;
const [quick, long] = [Math.min(...waits), Math.max(...waits)].map((x) => Math.round(x * 10) / 10);
const first = (w: string) => log.find((e) => e.what === w);
/** Новинки: постройки и растения. */
const sold = [...BUILD.map((t) => def(t).level), ...Object.values(SEEDS).map((s) => s.level)].sort((a, b) => a - b);
const gap = Math.max(...sold.map((l, i) => l - (sold[i - 1] ?? 1)));
/** Через сколько уровней после открытия куплена постройка — самая долгая, в среднем по 12 случайностям. */
const lag = Math.round(Math.max(...BUILD.map((_, k) => mean(all.map((a) => a.lags[k])))));
/** То же в среднем по постройкам, которые открываются после урока. */
const lagMean = Math.round(mean(BUILD.flatMap((t, k) => (def(t).level > HARVEST_SAFE ? [mean(all.map((a) => a.lags[k]))] : []))) * 10) / 10;
/** Урожая на руках к 30, 60 и 150-му уровню — не больше, чем до подорожания построек (задача 27). */
const HARVEST_MAX = [405, 825, 2523];
const m90 = marks[90];
const last = marks[END];
// Амбар новичка: 20 разных случайностей, по 5 уровней в день и по 10.
const runs = Array.from({ length: 20 }, (_, i) => [newbie(trailers, START, VISITS, 5, 37 * (i + 1)), newbie(trailers, START, [8, 8.4, 8.8, 9.2, 9.6, 10, 14, 17, 20, 21], 10, 37 * (i + 1))]).flat();
const late = runs.filter((r) => (r.full ?? 41) >= 20).length / runs.length;
const middle = runs.map((r) => r.full ?? 41).sort((a, b) => a - b)[runs.length / 2];
const goals: [string, boolean][] = [
  [`амбар новичка, который ничего не продаёт, не полон до 20-го уровня в ${pct(late)} прогонов, обычно — до ${middle}-го (цель — не меньше трёх четвертей)`, late >= 0.75],
  [`новинки открываются равномерно: постройка или растение не реже, чем через ${gap} уровней (цель — до 12), постройка куплена не позже, чем через ${lag} после открытия (цель — до 12)`, gap <= 12 && lag <= 12],
  [`урожай — ограничение, а не запас: на руках к 30 / 60 / 150-му уровню ${hands.slice(0, 3).map((h) => h[0]).join(' / ')} (цель — не больше ${HARVEST_MAX.join(' / ')}), постройки после урока куплены в среднем через ${lagMean} уровня после открытия (цель — 3–8)`, HARVEST_MAX.every((n, k) => hands[k][0] <= n) && lagMean >= 3 && lagMean <= 8],
  [`90-й уровень — день ${m90.day} (цель — 14–21)`, m90.day >= 14 && m90.day <= 21],
  [`${END}-й уровень — день ${last.day}, у неторопливого — ${slow.marks[END].day} (цель — не раньше 28-го)`, last.day >= 28],
  [`к ${END}-му уровню куплены все постройки: ${pct(last.items)}`, last.items === 1],
  [`к ${END}-му уровню открыта вся земля, что уже продаётся: ${last.plots} из ${plotsBy(END)}, на участок копят в среднем ${quick}–${long} уровня после открытия (цель — до 6, без последнего — он открывается под конец)`, last.plots >= plotsBy(END) - 1 && long <= 6],
  [`дальше ${END}-го без доната открываются все ${PLOT_COUNT} участков: к ${FAR}-му уровню — ${farOpen}, на участок копят в среднем ${farMean.toFixed(1)} уровня, самое долгое — ${Math.max(...farWaits).toFixed(1)} (цель — 1–4 и до 7)`, farOpen >= PLOT_COUNT - 1 && farMean >= 1 && farMean <= 4 && Math.max(...farWaits) <= 7],
  [`после ${END}-го монеты не копятся горой: на руках не больше ${farPile.toFixed(1)} цены следующего участка (цель — до 2)`, farPile <= 2],
  [`урожай после ${END}-го идёт в дело: на руках не больше ${farHarvest.toFixed(1)} цены следующей постройки (цель — до 3), к ${LAST}-му построено ещё ${far1000.extras} из ${EXTRAS.length}`, farHarvest <= 3 && far1000.extras >= EXTRAS.length - 3],
  [`клевер без покупок не копится: на руках не больше ${farGems}, золотую дорожку «Ярмарки» на него открывают ${mean(all.map((g) => g.far.golden)).toFixed(1)} раза за ${far1000.day} дней (цель — не больше её цены, ${PASS.price})`, farGems <= PASS.price],
  [`звание фермера растёт до конца: на ${LAST}-м уровне — ${far1000.farmer} из ${F.FARMER_MAX}`, far1000.farmer < F.FARMER_MAX && far1000.farmer > farRows[farRows.length - 2].farmer],
  [`бесплатных бустеров к ${END}-му уровню ${boosters.free}, у неторопливого ${slow.boosters.free} (цель — 0,75–1,1 на уровень; неторопливому — до 1,9: уровней в день у него меньше, а мастерские работают столько же)`, boosters.free <= END * 1.1 && slow.boosters.free <= END * 1.9 && boosters.free >= END * 0.75],
  [`ферма даёт смысл урожаю: из монет фермы заказы — ${pct(orderShare)} (цель — около половины, не меньше 45 %)`, orderShare >= 0.45],
  [`монеты тратятся: на руках к ${END}-му уровню ${last.coins} из ${total} (цель — меньше трети)`, last.coins * 3 < total],
  [`«Ярмарку» обычный игрок закрывает на ${passDay}-й день из ${PASS.days} (цель — 22–25)`, passDay >= 22 && passDay <= 25],
  [`неторопливый (${SLOW} уровня в день) доходит до ${passTier}-й ступени из ${PASS.tiers} (цель — 20–24)`, passTier >= 20 && passTier <= 24],
  [`клевера за сезон без покупок и роликов — ${freeGems}, со всеми роликами (${AD_RULES.places.gems} в день, только в приложениях) — ${adGems} (цель — не больше 50 и около 70: набор за $0.99 остаётся осмысленным)`, freeGems <= 50 && adGems <= 73],
  [`к 60-му уровню на руках ${marks[60].coins} из ${marks[60].total} монет, у неторопливого ${slow.marks[60].coins} из ${slow.marks[60].total} (цель — не больше четверти)`, [marks, slow.marks].every((m) => m[60].coins * 4 <= m[60].total)],
  [`неторопливый игрок (${SLOW} уровня в день, ${slow.marks[END].day} дней): на руках ${slow.marks[END].coins} из ${slow.total} (цель — меньше трети)`, slow.marks[END].coins * 3 < slow.total],
];
writeFileSync('docs/economy.md', `# Модель экономики фермы

Считает \`npm run sim-economy\`: игрок без покупок и роликов проходит ${PER_DAY} уровней в день и заходит на ферму раз в 3 часа: собирает готовое, кормит животных, ставит рецепты, выполняет доступные заказы, лишнее продаёт в лавке (${VISITS.join(', ')} ч). Сначала новые постройки и участки, потом улучшения и декор. С ${USE_FROM}-го уровня тратит по ${String(USE).replace('.', ',')} бустера на уровень (нет в запасе — покупает), после проигрыша продолжает за монеты — так часто, как проигрывает «умный» бот на этом уровне. Заданий дня закрывает ${QUESTS_DONE} из 3.

## Цели плана

${goals.map(([g, ok]) => `- ${ok ? '✓' : '✗'} ${g}`).join('\n')}

## По уровням

Построек — из тех, что уже продаются; улучшений — из всех уровней всех построек.

| Уровень | День | Постройки | Улучшения | Участки | Уют | Фермер | Урожай | Монеты |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
${rows.join('\n')}

Заработано за ${last.day} дн.: урожай ${earned.harvest}; монеты — уровни ${earned.levelCoins}, лавка ${earned.sellCoins}, заказы ${earned.orderCoins} (выполнено ${d.orders.done}), пороги уюта ${earned.cozyCoins}, сундуки, уровни фермера и задания дня ${earned.progressCoins}, вход и уровень дня ${earned.dailyCoins}, «Рынок» ${earned.marketCoins}. Моделей тракторов: ${d.tractorsOwned.length} из ${TRACTOR_IDS.length}. Бустеры: даром ${boosters.free} (из мастерских ${boosters.made}), куплено ${boosters.bought}, потрачено ${boosters.used}. Продолжений: ${continues.n} на ${continues.coins} монет. Порогов уюта: ${d.cozyClaimed} из ${COZY_STEPS.length}.

## Земля после ${END}-го уровня

Готовых уровней — ${LAST}, участки открываются до ${FAR}-го, ещё по одной такой же постройке — раз в ${EXTRA.step} уровней до ${EXTRAS[EXTRAS.length - 1].level}-го. Среднее по ${SEEDS_N} случайностям.

| Уровень | День | Участки | Следующий стоит | Монет на руках | Ещё построек | Следующая стоит | Урожая на руках | Клевера | Фермер | Амбар |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${farRows.map((q) => `| ${q.L} | ${q.day} | ${q.plots} из ${q.open} | ${q.next} | ${q.coins} | ${q.extras} из ${q.build} | ${q.buildNext} | ${q.harvest} | ${q.gems} | ${q.farmer} | ${q.barn} |`).join('\n')}

Первые 32 покупки стоят столько же, сколько на прежней карте; дальше цена растёт мягче: с прежней кривой к ${FAR}-му уровню открывалось только около 100 участков, а на последние копили по 200 уровней.

## Спрос на культуры

Сколько штук за всю игру (до ${END}-го уровня) ушло в корм, рецепты и заказы, остальное — в лавку. Среднее по ${SEEDS_N} случайностям.

| Культура | С уровня | Корм | Рецепты | Заказы | В дело | Лавка |
| --- | --- | --- | --- | --- | --- | --- |
${uses.map((u) => `| ${u.g} | ${SEEDS[u.g].level} | ${u.feed} | ${u.craft} | ${u.orders} | ${u.feed + u.craft + u.orders} | ${u.sold} |`).join('\n')}

## На руках

Среднее по ${SEEDS_N} случайностям.

| Уровень | Урожай | Монеты | Клевер |
| --- | --- | --- | --- |
${HANDS.map((L, k) => `| ${L} | ${hands[k].join(' | ')} |`).join('\n')}

## «Ярмарка»

Сезон ${PASS.days} дней, ${PASS.tiers} ступеней по ${PASS.perTier} очков. Очки в модели настоящие: события заданий недели идут из самой игры (победы, урожай, грядки, заказы), одно задание из шести игрок пропускает, заданий дня закрывает ${QUESTS_DONE} из 3. После ${END}-го уровня он повторяет старые.

- Обычный (${PER_DAY} уровней в день): ${passDay}-й день, закрыто заданий по неделям — ${fair.weeks.join(', ')} (первая неделя неполная), монет с бесплатной дорожки — ${fair.coins}.
- Неторопливый (${SLOW} в день): ступень ${passTier}, заданий по неделям — ${slow.fair.weeks.join(', ')}.
- Почему ${PASS.perTier} очков на ступень, а не 100: при 100 обычный игрок закрывал сезон за 11 дней, и две с половиной недели делать было нечего.
- Почему уровень фермера даёт 2 клевера, а не 5: при 5 бесплатного клевера выходило больше 60 за сезон — столько же, сколько в наборе за $0.99.
- Цели заданий недели на уровнях рассчитаны на 5 уровней в день: при трёх часть из них не успеть, поэтому неторопливый не доходит до конца.

## Сохранение владельца: 59-й уровень, 5200 монет, 184 урожая

Проверено 23.12.2026. Та же модель на правилах до коммита 7854cca (заказы ×1,5–2 через 5–10 минут, высокие пороги уюта, дешёвые первые участки) приходит к 60-му уровню с 4352 монетами и 169 урожая — почти как в сохранении. По нынешним правилам у обычного игрока на 60-м уровне ${marks[60].coins} монет, у неторопливого — ${slow.marks[60].coins}. Вывод: монеты накоплены по старым правилам, до 7854cca, ошибки в начислении нет. Точнее по трём числам не сказать: дни игры и покупки в них не видны. Отбирать накопленное не нужно: участки теперь дороже, и 5200 монет — это 2–3 участка.

## Когда куплено впервые

Уровень — среднее по ${SEEDS_N} случайностям, день — в одной игре.

| Постройка | Продаётся с | Куплена на уровне | День |
| --- | --- | --- | --- |
${BUILD.map((t, k) => `| ${t} | ${def(t).level} | ${bought[k]} | ${first(t)?.day ?? '—'} |`).join('\n')}
`);
for (const [g, ok] of goals) console.log(ok ? '✓' : '✗', g);
console.log('Ждали участка, уровней:', waited.join(' '), '| медленный:', slow.waited.join(' '), '| бустеры:', boosters, slow.boosters, continues);
console.log('Ждут в среднем:', waits.map((x) => x.toFixed(1)).join(' '));
console.log('Ярмарка:', fair, 'медленный:', slow.fair, 'к 60-му:', marks[60], slow.marks[60]);
console.log('Доля заказов:', all.map((g) => pct(g.share)).join(' '));
console.log(`Амбар был полон при сборе: ${blocked} раз`);
console.log(`Монеты: уровни ${earned.levelCoins}, лавка ${earned.sellCoins}, заказы ${earned.orderCoins} (${d.orders.done} шт.), уют ${earned.cozyCoins}, сундуки, фермер и задания ${earned.progressCoins}; урожай ${earned.harvest}. Отчёт — docs/economy.md`);
process.exit(goals.every(([, ok]) => ok) ? 0 : 1);
