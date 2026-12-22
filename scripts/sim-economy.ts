// npm run sim-economy — модель игрока: столько-то уровней в день, сбор раз в 3 часа с утра до вечера, покупки по
// простой стратегии. Отчёт docs/economy.md: когда что куплено и сходится ли цель плана — к 30-му уровню около 70 %
// каталога Хутора, 90-й уровень и все три этапа за 2–3 недели. Меняешь цены или таймеры — перезапусти.
import { writeFileSync } from 'node:fs';
import { canUpgrade, COZY_STEPS, def, ITEM_TYPES, SEEDS, SHOP_DECO, type ItemType, type Seed } from '../src/data/buildings';
import { claimFarmer, openStarChest } from '../src/data/chests';
import { claimLogin, DAILY_HARVEST, dailyOpen, winDaily } from '../src/data/daily';
import { enterMarket, marketOpen, winStage } from '../src/data/market';
import { claimQuest, claimQuestChest, dayKey } from '../src/data/quests';
import { levelReward } from '../src/data/rewards';
import { buyTractor, claimStarTractors, TRACTOR_IDS, wayOf } from '../src/data/tractors';
import { levelData } from '../src/data/levels';
import { PUMPKIN, WEED } from '../src/core/level';
import { STAGES } from '../src/core/market';
import * as F from '../src/farm/farm';
import { DISTRICT_RULES, districtOf, PLOT_COUNT, type District } from '../src/farm/map';
import { emptySave, type SaveData, type Stars } from '../src/state/save';

const H = 3600_000;
/** Первый день игры: от него считаются уровни дня и события «Рынка». */
const START = new Date(2026, 11, 31).getTime();
/** Этапов «Рынка» в день события. */
const MARKET_PER_DAY = 5;
/** Уровней в день: 90 уровней за 18 дней. */
const PER_DAY = 5;
/** Когда игрок заходит (часы). */
const VISITS = [8, 11, 14, 17, 20];

const beds = (L: number) => levelData(L).g.flat().filter((c) => c !== null && (c >= 0 || c === PUMPKIN) && c !== WEED).length;

/** Что купил и на каком уровне. */
const log: { day: number; level: number; what: string }[] = [];
const d: SaveData = emptySave();
let earned = { levelCoins: 0, farmCoins: 0, cozyCoins: 0, progressCoins: 0, dailyCoins: 0, marketCoins: 0, harvest: 0 };
/** Случайность сундуков — одинаковая при каждом запуске. */
let seed = 7;
const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const total = () => earned.levelCoins + earned.farmCoins + earned.cozyCoins + earned.progressCoins + earned.dailyCoins + earned.marketCoins;
const boosters = { made: 0 };

const center = (era: number) => ({ x: 4, y: (era - 1) * 13 + 6 });
function tryBuy(t: ItemType, day: number, now: number): boolean {
  if (F.whyNot(d, t)) return false;
  const c = center(def(t).era);
  const at = F.findSpot(d, t, c.x, c.y);
  if (!at || !F.buy(d, t, at.x, at.y, now)) return false;
  if (def(t).kind !== 'deco') log.push({ day, level: d.level, what: t });
  return true;
}

function collectAll(now: number) {
  for (const b of [...d.buildings]) {
    const got = F.collect(d, b.id, now);
    if (!got) continue;
    earned.farmCoins += got.coins;
    if (got.booster) boosters.made++;
  }
  const crop = (Object.keys(SEEDS) as Seed[]).filter((s) => SEEDS[s].level <= d.level).at(-1)!;
  for (const b of F.emptyBeds(d)) F.plant(d, b.id, crop, now);
}

/** Стратегия: новые постройки → районы и участки → улучшения → декор вровень с уютом. */
function spend(day: number, now: number) {
  for (let guard = 0; guard < 200; guard++) {
    if (([1, 2] as District[]).some((k) => F.openDistrict(d, k) && log.push({ day, level: d.level, what: `район ${k + 1}` }))) continue;
    const unique = ITEM_TYPES.filter((t) => canUpgrade(t) && !def(t).fixed && F.owned(d, t) === 0);
    if (unique.some((t) => tryBuy(t, day, now))) continue;
    const plot = Array.from({ length: PLOT_COUNT }, (_, p) => p).find((p) => !d.plots[p] && !F.plotWhyNot(d, p));
    if (plot !== undefined && F.openPlot(d, plot)) {
      log.push({ day, level: d.level, what: `участок (район ${districtOf(plot) + 1})` });
      continue;
    }
    // Копим на постройку, которая скоро откроется или уже открыта; иначе — улучшения.
    const saving = unique.find((t) => F.whyNot(d, t) === 'money');
    const up = d.buildings.filter((b) => (F.upgradePrice(b) ?? Infinity) <= d.harvest - (saving ? def(saving).price * 0.5 : 0)).sort((a, b) => F.upgradePrice(a)! - F.upgradePrice(b)!)[0];
    if (up && !saving && F.upgrade(d, up.id)) {
      log.push({ day, level: d.level, what: `${up.type} → ${up.lv}` });
      continue;
    }
    // Декор: каждого по разу, пока остаются монеты на следующий участок.
    const deco = SHOP_DECO.filter((t) => def(t).kind === 'deco' && F.owned(d, t) < 3).sort((a, b) => def(b).cozy! / def(b).price - def(a).cozy! / def(a).price);
    if (d.coins > 250 && deco.some((t) => tryBuy(t, day, now))) continue;
    if (d.coins > 150 && tryBuy('bed', day, now)) continue;
    // Модели тракторов — когда на участки и декор уже хватает.
    const model = TRACTOR_IDS.find((id) => ((w) => w.by === 'coins' && !d.tractorsOwned.includes(id) && d.coins > w.n + 1500)(wayOf(id)));
    if (model && buyTractor(d, model)) {
      log.push({ day, level: d.level, what: `трактор ${model}` });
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

const share = (era: number) => {
  const all = ITEM_TYPES.filter((t) => canUpgrade(t) && !def(t).fixed && def(t).era === era);
  const have = all.filter((t) => F.owned(d, t) > 0);
  const lv = d.buildings.filter((b) => canUpgrade(F.typeOf(b)) && def(F.typeOf(b)).era === era).reduce((s, b) => s + b.lv, 0);
  const max = ITEM_TYPES.filter((t) => canUpgrade(t) && def(t).era === era).length * 3;
  return { items: have.length / all.length, levels: lv / max };
};
const pct = (x: number) => `${Math.round(x * 100)} %`;

const rows: string[] = [];
const marks: Record<number, { day: number; e1: ReturnType<typeof share>; e2: ReturnType<typeof share>; e3: ReturnType<typeof share>; cozy: number; plots: number; coins: number; harvest: number; farmer: number }> = {};
let day = 0;
while (d.level <= 90 && day < 60) {
  day++;
  for (const [i, h] of VISITS.entries()) {
    const now = START + (day * 24 + h) * H;
    const today = dayKey(now);
    collectAll(now);
    if (i < PER_DAY && d.level <= 90) {
      const L = d.level;
      const r = levelReward(L, beds(L), 1, F.barnBonus(d), false);
      d.harvest += r.harvest;
      d.coins += r.coins;
      d.farmerXp += r.harvest;
      earned.harvest += r.harvest;
      earned.levelCoins += r.coins;
      d.stars[L] = (L % 3 ? 3 : 2) as Stars; // средний игрок — 2,67★
      d.level++;
      if (L % 10 === 0) marks[L] = { day, e1: share(1), e2: share(2), e3: share(3), cozy: F.cozy(d), plots: d.plots.filter(Boolean).length, coins: d.coins, harvest: d.harvest, farmer: F.farmerLevel(d.farmerXp) };
    }
    // Прокачка: сундуки за звёзды, уровни фермера, модели; вечером — задания дня с сундуком.
    // Раз в день: вход (с 4-го уровня), уровень дня; во время события — этапы «Рынка».
    if (i === 0) {
      const had = d.coins;
      if (d.level >= 4) claimLogin(d, today, rand);
      if (dailyOpen(d, today)) {
        const r = levelReward(d.level, 40, 1, F.barnBonus(d), false);
        winDaily(d, today);
        d.harvest += r.harvest * DAILY_HARVEST;
        d.farmerXp += r.harvest * DAILY_HARVEST;
        earned.harvest += r.harvest * DAILY_HARVEST;
        d.coins += r.coins;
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
      for (const k of [0, 1, 2]) claimQuest(d, k);
      claimQuestChest(d, rand);
    }
    earned.progressCoins += d.coins - before;
    spend(day, now);
  }
}
// Итог — после покупок последнего дня.
marks[90] = { day, e1: share(1), e2: share(2), e3: share(3), cozy: F.cozy(d), plots: d.plots.filter(Boolean).length, coins: d.coins, harvest: d.harvest, farmer: F.farmerLevel(d.farmerXp) };
for (const [L, m] of Object.entries(marks)) rows.push(`| ${L} | ${m.day} | ${pct(m.e1.items)} · ${pct(m.e1.levels)} | ${pct(m.e2.items)} · ${pct(m.e2.levels)} | ${pct(m.e3.items)} · ${pct(m.e3.levels)} | ${m.plots}/36 | ${m.cozy} | ${m.farmer} | ${m.harvest} | ${m.coins} |`);

const m30 = marks[30];
const m90 = marks[90];
const goals: [string, boolean][] = [
  [`к 30-му уровню куплено построек Хутора: ${pct(m30.e1.items)}, уровней улучшений: ${pct(m30.e1.levels)} (цель — около 70 % каталога)`, m30.e1.levels >= 0.5 && m30.e1.levels <= 0.9],
  [`90-й уровень — день ${m90.day} (цель — 14–21)`, m90.day >= 14 && m90.day <= 21],
  [`к 90-му уровню куплены постройки: Хутор ${pct(m90.e1.items)}, Деревня ${pct(m90.e2.items)}, Городок ${pct(m90.e3.items)}`, m90.e1.items === 1 && m90.e2.items === 1 && m90.e3.items === 1],
  [`монеты тратятся: на руках к 90-му уровню ${m90.coins} из ${total()} (цель — меньше трети)`, m90.coins * 3 < total()],
  [`районы открываются вовремя (${DISTRICT_RULES[1].stars}★ и ${DISTRICT_RULES[2].stars}★): дни ${log.filter((e) => e.what.startsWith('район')).map((e) => `${e.day} (ур. ${e.level})`).join(', ')}`, log.filter((e) => e.what.startsWith('район')).length === 2],
];
const first = (w: string) => log.find((e) => e.what === w);
writeFileSync('docs/economy.md', `# Модель экономики фермы

Считает \`npm run sim-economy\`: игрок без покупок и роликов проходит ${PER_DAY} уровней в день и собирает ферму раз в 3 часа (${VISITS.join(', ')} ч). Сначала новые постройки и участки, потом улучшения и декор.

## Цели плана

${goals.map(([g, ok]) => `- ${ok ? '✓' : '✗'} ${g}`).join('\n')}

## По уровням

Доли: куплено построек · набрано уровней улучшений.

| Уровень | День | Хутор | Деревня | Городок | Участки | Уют | Фермер | Урожай | Монеты |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${rows.join('\n')}

Заработано за ${m90.day} дн.: урожай ${earned.harvest}; монеты — уровни ${earned.levelCoins}, ферма ${earned.farmCoins}, пороги уюта ${earned.cozyCoins}, сундуки, уровни фермера и задания дня ${earned.progressCoins}, вход и уровень дня ${earned.dailyCoins}, «Рынок» ${earned.marketCoins}. Моделей тракторов: ${d.tractorsOwned.length} из ${TRACTOR_IDS.length}. Бустеров из мастерских: ${boosters.made}. Порогов уюта: ${d.cozyClaimed} из ${COZY_STEPS.length}.

## Когда куплено впервые

| Постройка | Уровень | День |
| --- | --- | --- |
${ITEM_TYPES.filter((t) => canUpgrade(t) && !def(t).fixed).map((t) => `| ${t} | ${first(t)?.level ?? '—'} | ${first(t)?.day ?? '—'} |`).join('\n')}
`);
for (const [g, ok] of goals) console.log(ok ? '✓' : '✗', g);
console.log(`Монеты: уровни ${earned.levelCoins}, ферма ${earned.farmCoins}, уют ${earned.cozyCoins}, сундуки, фермер и задания ${earned.progressCoins}; урожай ${earned.harvest}. Отчёт — docs/economy.md`);
process.exit(goals.every(([, ok]) => ok) ? 0 : 1);
