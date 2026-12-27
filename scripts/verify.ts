// npm run verify — каждый уровень из levels/ решается в лимит ходов, цели выполнены на CHECK_RUNS партиях случайного и
// жадного ботов, «умный» игрок (smartWin) выигрывает достаточно часто, мест каждого цвета столько же, сколько урожая, и
// ни одна из этих партий не кончилась тупиком «поезда кончились». Отчёт docs/levels.csv. Код выхода 1 — есть ошибки.
// Уровни независимы и делятся между процессами (`--part i/n` — внутренний запуск одной части).
import { spawn } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { bestMoves, botFails, CHECK_RUNS, lvCfg, meetsTarget, smartWin } from '../src/core/gen';
import { capacity, mechanicsOf, TR } from '../src/core/level';
import { solve, STAGES, type MarketData } from '../src/core/market';
import { DAILY_LEVELS } from '../src/data/daily';
import { fromJson, type LevelJson } from '../src/data/levels';
import { levelFiles } from './levelsIO';

const read = (path: string) => fromJson(JSON.parse(readFileSync(path, 'utf8')) as LevelJson);
const files = levelFiles();
const daily = readdirSync('levels/daily').filter((f) => f.endsWith('.json')).sort();
/** Что вернула часть: строка отчёта (у уровней дня её нет) и найденные ошибки. */
interface Result {
  name: string;
  row?: string;
  problems: string[];
}

function checkLevel(f: string): Result {
  const lv = read(f);
  const C = lvCfg(lv.L);
  const bm = bestMoves(lv);
  const problems: string[] = [];
  if (bm === Infinity) problems.push('боты не решают');
  else if (bm > lv.moves) problems.push(`решение ${bm} > ходов ${lv.moves}`);
  if (lv.best !== undefined && bm < lv.best) problems.push(`решение ${bm} лучше записанного ${lv.best}`);
  if (lv.SL !== C.SL || lv.RC !== C.RC) problems.push(`навес ${lv.SL}, дорога ${lv.RC} вместо ${C.SL} и ${C.RC}`);
  if (C.slack < 50 && lv.moves - (lv.best ?? bm) !== C.slack) problems.push(`запас ходов ${lv.moves - (lv.best ?? bm)} вместо ${C.slack}`);
  const { rf, gf, out } = botFails(lv, CHECK_RUNS);
  const sm = smartWin(lv);
  if (!meetsTarget(lv.L, { rf, gf, sm }, C)) problems.push(`цели: случ ${rf.toFixed(2)}, жадн ${gf.toFixed(2)}, умный ${sm.toFixed(2)}`);
  for (const q of capacity(lv)) if (q.seats !== q.crop) problems.push(`цвет ${q.color}: мест ${q.seats}, урожая ${q.crop}`);
  if (out.stuck || out.time) problems.push(`тупик: ${out.stuck} партий, не доиграно ${out.time}`);
  const crops = new Set(lv.g.flat().filter((c) => c !== null && c >= 0)).size;
  const tgt = (x: number, max: number) => (C.target ? `${x}-${max}` : '');
  const row = [lv.L, mechanicsOf(lv).join('+'), `${lv.N}x${lv.N}`, crops, lv.trains.length, lv.SL, lv.RC, lv.best ?? bm, Number.isFinite(lv.moves) ? lv.moves : 'inf',
    rf.toFixed(2), gf.toFixed(2), sm.toFixed(2), tgt(C.target, Math.max(C.rmax, C.target)), tgt(C.gt, C.gmax), C.smart ? (C.smax < 1 ? `${C.smart}-${C.smax}` : C.smart) : '', out.win, out.shed, out.moves, out.stuck + out.time, `"${problems.length ? 'FAIL: ' + problems.join('; ') : 'ok'}"`].join(',');
  return { name: `L${lv.L}`, row, problems };
}

/** Уровень дня: решается, не заходит в тупик. На картинках урожай не кратен прицепу: лишних мест меньше прицепа. */
function checkDaily(f: string): Result {
  const lv = read(`levels/daily/${f}`);
  const problems: string[] = [];
  const bm = bestMoves(lv);
  if (bm > lv.moves) problems.push(`решение ${bm} > ходов ${lv.moves}`);
  for (const q of capacity(lv)) if (q.seats < q.crop || q.seats - q.crop >= TR) problems.push(`цвет ${q.color}: мест ${q.seats}, урожая ${q.crop}`);
  const { out } = botFails(lv, CHECK_RUNS);
  if (out.stuck || out.time) problems.push(`тупик ${out.stuck}, не доиграно ${out.time}`);
  return { name: `уровень дня ${f}`, problems };
}

const tasks = [...files.map((f) => () => checkLevel(f)), ...daily.map((f) => () => checkDaily(f))];
const part = process.argv[process.argv.indexOf('--part') + 1]?.match(/^(\d+)\/(\d+)$/);
if (part) {
  // Выходим, только когда всё записано: длинный вывод в трубу обрывается на process.exit.
  const out = JSON.stringify(tasks.map((run, i) => (i % +part[2] === +part[1] ? [i, run()] : null)).filter(Boolean));
  await new Promise((ok) => process.stdout.write(out, ok));
  process.exit(0);
}

/** На своём компьютере два ядра остаются человеку, на GitHub работают все. */
const n = Math.max(1, Math.min(6, cpus().length - (process.env.CI ? 0 : 2)));
const parts = await Promise.all(Array.from({ length: n }, (_, i) => new Promise<[number, Result][]>((done, fail) => {
  const p = spawn('npx', ['vite-node', 'scripts/verify.ts', '--', '--part', `${i}/${n}`], { stdio: ['ignore', 'pipe', 'inherit'] });
  let text = '';
  p.stdout.on('data', (d) => (text += d));
  p.on('close', (code) => (code ? fail(new Error(`часть ${i} упала с кодом ${code}`)) : done(JSON.parse(text))));
})));
const results = parts.flat().sort((a, b) => a[0] - b[0]).map(([, r]) => r);
if (results.length !== tasks.length) throw new Error(`проверено ${results.length} из ${tasks.length}`);
let errors = 0;
for (const r of results) if (r.problems.length) errors++, console.log(`${r.name}: FAIL: ${r.problems.join('; ')}`);
const head = 'level,mechanics,field,crops,trains,shed,road,best,moves,random_fail,greedy_fail,smart_win,target_random,target_greedy,target_smart,win,lost_shed,lost_moves,stuck,status';
writeFileSync('docs/levels.csv', [head, ...results.flatMap((r) => r.row ?? [])].join('\n') + '\n');
if (daily.length !== DAILY_LEVELS) errors++, console.log(`уровней дня ${daily.length}, нужно ${DAILY_LEVELS}`);
const sets = JSON.parse(readFileSync('levels/market/stages.json', 'utf8')) as MarketData[][];
for (const [s, set] of sets.entries()) {
  if (set.length !== STAGES) errors++, console.log(`рынок, набор ${s + 1}: этапов ${set.length}`);
  for (const st of set) if (!solve(st)) errors++, console.log(`рынок, набор ${s + 1}, этап ${st.stage}: FAIL: не решается`);
}
console.log(`Уровней дня: ${daily.length}, этапов рынка: ${sets.flat().length}`);
console.log(`${files.length} уровней, ошибок: ${errors}. Отчёт — docs/levels.csv`);
process.exit(errors ? 1 : 0);
