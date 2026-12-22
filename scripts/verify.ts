// npm run verify — каждый уровень levels/*.json решается в лимит ходов, цели ботов выполнены (кроме исключений с
// причиной), мест каждого цвета столько же, сколько урожая, и ни одна из OUTCOME_RUNS партий случайного и жадного ботов
// не кончилась тупиком «поезда кончились». Отчёт docs/levels.csv. Код выхода 1 — есть ошибки.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { bestMoves, botFails, lvCfg, meetsTarget, TARGET_EXCEPTIONS } from '../src/core/gen';
import { botGreedy, botRandom, sim } from '../src/core/bots';
import { capacity, mechanicsOf, TR, type LevelData } from '../src/core/level';
import { solve, STAGES, type MarketData } from '../src/core/market';
import { DAILY_LEVELS } from '../src/data/daily';
import { fromJson, type LevelJson } from '../src/data/levels';

const files = readdirSync('levels').filter((f) => /^\d+\.json$/.test(f)).sort();
const rows = ['level,mechanics,field,crops,trains,shed,road,best,moves,random_fail,greedy_fail,target_random,target_greedy,win,lost_shed,lost_moves,stuck,status'];
let errors = 0;
/** Партий каждого бота на уровень для счёта исходов. */
const OUTCOME_RUNS = 200;
/** Чем кончаются партии: проигрыш «навес» и «ходы» — сложность, «stuck» и «time» — ошибка уровня. */
function outcomes(lv: LevelData) {
  const n = { win: 0, shed: 0, moves: 0, stuck: 0, time: 0 };
  for (const bot of [botRandom, botGreedy]) for (let i = 1; i <= OUTCOME_RUNS; i++) n[sim(lv, bot, i * 13).why ?? 'win']++;
  return n;
}
for (const f of files) {
  const lv = fromJson(JSON.parse(readFileSync(`levels/${f}`, 'utf8')) as LevelJson);
  const C = lvCfg(lv.L);
  const bm = bestMoves(lv);
  const problems: string[] = [];
  if (bm === Infinity) problems.push('боты не решают');
  else if (bm > lv.moves) problems.push(`решение ${bm} > ходов ${lv.moves}`);
  if (lv.best !== undefined && bm < lv.best) problems.push(`решение ${bm} лучше записанного ${lv.best}`);
  const fails = C.target ? botFails(lv) : { rf: 0, gf: 0 };
  const hit = meetsTarget(lv.L, fails, C);
  if (!hit && !TARGET_EXCEPTIONS[lv.L]) problems.push(`боты: случ ${fails.rf.toFixed(2)}, жадн ${fails.gf.toFixed(2)}`);
  for (const q of capacity(lv)) if (q.seats !== q.crop) problems.push(`цвет ${q.color}: мест ${q.seats}, урожая ${q.crop}`);
  const out = outcomes(lv);
  if (out.stuck || out.time) problems.push(`тупик: ${out.stuck} партий, не доиграно ${out.time}`);
  const status = problems.length ? 'FAIL: ' + problems.join('; ') : hit ? 'ok' : 'exception: ' + TARGET_EXCEPTIONS[lv.L];
  if (problems.length) errors++;
  const crops = new Set(lv.g.flat().filter((c) => c !== null && c >= 0)).size;
  const tgt = (x: number, max: number) => (C.target ? `${x}-${max}` : '');
  rows.push([lv.L, mechanicsOf(lv).join('+'), `${lv.N}x${lv.N}`, crops, lv.trains.length, lv.SL, lv.RC, lv.best ?? bm, Number.isFinite(lv.moves) ? lv.moves : 'inf',
    fails.rf.toFixed(2), fails.gf.toFixed(2), tgt(C.target, Math.max(C.rmax, C.target)), tgt(C.gt, C.gmax), out.win, out.shed, out.moves, out.stuck + out.time, `"${status}"`].join(','));
  console.log(`L${lv.L}: ${status}`);
}
writeFileSync('docs/levels.csv', rows.join('\n') + '\n');
// Уровни дня и этапы «Рынка»: решаются, и их столько, сколько ждёт игра.
const daily = readdirSync('levels/daily').filter((f) => f.endsWith('.json')).sort();
for (const f of daily) {
  const lv = fromJson(JSON.parse(readFileSync(`levels/daily/${f}`, 'utf8')) as LevelJson);
  const bm = bestMoves(lv);
  if (bm > lv.moves) errors++, console.log(`уровень дня ${f}: FAIL: решение ${bm} > ходов ${lv.moves}`);
  // На картинках урожай не кратен прицепу: лишних мест меньше прицепа, но не меньше урожая.
  for (const q of capacity(lv)) if (q.seats < q.crop || q.seats - q.crop >= TR) errors++, console.log(`уровень дня ${f}: FAIL: цвет ${q.color}: мест ${q.seats}, урожая ${q.crop}`);
  const out = outcomes(lv);
  if (out.stuck || out.time) errors++, console.log(`уровень дня ${f}: FAIL: тупик ${out.stuck}, не доиграно ${out.time}`);
}
if (daily.length !== DAILY_LEVELS) errors++, console.log(`уровней дня ${daily.length}, нужно ${DAILY_LEVELS}`);
const sets = JSON.parse(readFileSync('levels/market/stages.json', 'utf8')) as MarketData[][];
for (const [s, set] of sets.entries()) {
  if (set.length !== STAGES) errors++, console.log(`рынок, набор ${s + 1}: этапов ${set.length}`);
  for (const st of set) if (!solve(st)) errors++, console.log(`рынок, набор ${s + 1}, этап ${st.stage}: FAIL: не решается`);
}
console.log(`Уровней дня: ${daily.length}, этапов рынка: ${sets.flat().length}`);
console.log(`${files.length} уровней, ошибок: ${errors}. Отчёт — docs/levels.csv`);
process.exit(errors ? 1 : 0);
