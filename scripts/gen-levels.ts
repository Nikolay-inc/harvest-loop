// npm run gen-levels [-- 1-30 | 5 7] [--new] [--seed=N] — готовые уровни в levels/ (после 100-го — пачками, см. levelsIO.ts).
// --seed — другие кандидаты: для уровней, которые не попали в цели за отведённое время (BUDGET — секунд на уровень).
// Уровень, который уже лежит в levels/ и попадает в нынешние цели, остаётся (обновляются навес и лимит ходов); --new —
// собрать заново всё равно.
// На уровень — до 140 кандидатов основного узора; не попал в цели ботов — запасные варианты (другой узор, больше
// перестановок, поле другого размера), берётся первый, попавший в цели, иначе лучший из всех. Проверка — npm run verify.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { botFails, genLevel, judge, lvCfg, meetsTarget, parkRate, SHED_LESSON, SHED_LESSON_MIN, type GenReport, type LevelCfg } from '../src/core/gen';
import { mechanicsOf } from '../src/core/level';
import { fromJson, toJson, type LevelJson } from '../src/data/levels';
import { levelPath, packDir, parseRange, readPic } from './levelsIO';

const VARIANTS: Partial<LevelCfg>[] = [{}, { pat: 'rings1' }, { pat: 'halves' }, { pat: 'quads' }, { perturb: 0.6 }, { pat: 'rings1', perturb: 0.6 }, { pat: 'halves', perturb: 0.6 }, { pat: 'quads', perturb: 0.6 }, { dens: 1 }, { dens: 1, perturb: 0.6 }];

/** Первые уровни: поезда короткие, и навес переполняется, только если порядок поездов сбит сильнее. */
const EARLY: Partial<LevelCfg>[] = [0.8, 1].flatMap((perturb) => (['rings1', 'halves', 'quads'] as const).flatMap((pat) => [4, 6].map((jump) => ({ perturb, pat, jump }))));

/** Сколько искать уровень, попадающий в цели, прежде чем взять лучший из найденных. */
const BUDGET_MS = Number(process.env.BUDGET ?? 45) * 1000;

const fresh = process.argv.includes('--new');
const seedArg = process.argv.find((a) => a.startsWith('--seed='));
/** Сдвиг номеров кандидатов: у каждого --seed они свои. */
const SHIFT = Number(seedArg?.slice(7) ?? 0) * 40 * 280;
const stats = (lv: GenReport) => `best ${lv.best} ходов ${lv.moves} случ ${lv.rf.toFixed(2)} жадн ${lv.gf.toFixed(2)} умный ${lv.sm.toFixed(2)}`;

/** Собрать один уровень и записать JSON. false — мимо целей. */
function build(L: number): boolean {
  const t0 = Date.now();
  const pic = readPic(L);
  if (!fresh && existsSync(levelPath(L))) {
    const C = lvCfg(L);
    const old = fromJson(JSON.parse(readFileSync(levelPath(L), 'utf8')) as LevelJson);
    const lv = judge({ ...old, SL: C.SL, RC: C.RC }, C, undefined, true);
    if (lv && meetsTarget(L, lv, C) && (L !== SHED_LESSON || parkRate(lv) >= SHED_LESSON_MIN)) {
      writeFileSync(levelPath(L), JSON.stringify(toJson(lv)) + '\n');
      console.log(`L${L} прежний ${stats(lv)} ✓ ${Date.now() - t0} мс`);
      return true;
    }
  }
  let best: GenReport | null = null;
  let used: Partial<LevelCfg> = {};
  // Последний запасной на Хуторе — поле на клетку больше или меньше (в пределах 6×6–7×7 плана).
  const other = { N: lvCfg(L).N === 6 ? 7 : 6 };
  // 2-й уровень учит навесу: нужен такой, где под навес кто-то встаёт почти в любой игре, но проиграть нельзя.
  if (L === SHED_LESSON) {
    for (let from = 0; from < 600; from++) {
      const lv = genLevel(L, { tries: 1, from });
      if (!lv || parkRate(lv) < SHED_LESSON_MIN) continue;
      const f = botFails(lv);
      if (f.rf || f.gf) continue;
      writeFileSync(levelPath(L), JSON.stringify(toJson(lv)) + '\n');
      console.log(`L${L} кандидат ${from} поездов ${lv.trains.length} best ${lv.best} навес в ${Math.round(parkRate(lv) * 100)}% игр ✓ ${Date.now() - t0} мс`);
      return true;
    }
    return false;
  }
  const variants: Partial<LevelCfg>[] = pic ? [{}, { perturb: 0.6 }, { dens: 1 }, { dens: 1, perturb: 0.6 }].map((v) => ({ ...v, pic: pic.pic, N: pic.pic.length, ...(pic.cols ? { cols: pic.cols, k: pic.cols.length } : {}) })) : L <= 30 && L > 2 ? [...VARIANTS, other, { ...other, perturb: 0.6 }, ...(L <= 7 ? EARLY : [])] : VARIANTS;
  // Волнами: все варианты по 140 кандидатов, не вышло — следующие кандидаты тех же вариантов, пока есть время.
  const waves = 40;
  search: for (let w = 0; w < waves; w++) {
    for (const cfg of variants) {
      if (best && Date.now() - t0 > BUDGET_MS) break search;
      const lv = genLevel(L, { tries: 140, cfg, from: SHIFT + w * 280, until: t0 + BUDGET_MS });
      if (!lv) continue;
      if (meetsTarget(L, lv, { ...lvCfg(L), ...cfg })) {
        [best, used] = [lv, cfg];
        break search;
      }
      if (!best || lv.sc > best.sc) [best, used] = [lv, cfg];
    }
  }
  if (!best) {
    console.log(`L${L}: ✗ не удалось собрать решаемый уровень ${Date.now() - t0} мс`);
    return false;
  }
  const ok = meetsTarget(L, best, { ...lvCfg(L), ...used });
  writeFileSync(levelPath(L), JSON.stringify(toJson(best)) + '\n');
  const how = JSON.stringify({ ...used, ...(used.pic ? { pic: 'картинка' } : {}) });
  console.log(`L${L} N${best.N} поездов ${best.trains.length} ${stats(best)} ${mechanicsOf(best).join('+')} ${how} ${ok ? '✓' : '✗ мимо целей'} ${Date.now() - t0} мс`);
  return ok;
}

const args = process.argv.slice(2).filter((a) => a !== '--');
const levels = parseRange(args, [1, 30]);
for (const L of levels) mkdirSync(packDir(L), { recursive: true });
const missed: number[] = [];
let bad = 0;
if (args.includes('--one') || levels.length === 1) bad = levels.filter((L) => !build(L)).length;
else {
  // Уровни независимы — считаем в нескольких процессах (на пару ядер меньше, чем есть).
  const queue = levels.slice();
  const run = (L: number) => new Promise<void>((done) => {
    const p = spawn('npx', ['vite-node', 'scripts/gen-levels.ts', '--', '--one', ...(fresh ? ['--new'] : []), ...(seedArg ? [seedArg] : []), String(L)], { stdio: ['ignore', 'inherit', 'inherit'] });
    p.on('exit', (code) => {
      if (code) bad++, missed.push(L);
      done();
    });
  });
  await Promise.all(Array.from({ length: Math.max(1, cpus().length - 3) }, async () => {
    for (let L = queue.shift(); L !== undefined; L = queue.shift()) await run(L);
  }));
}
if (bad) console.log(`Мимо целей: ${bad}${missed.length ? ` — ${missed.sort((a, b) => a - b).join(' ')}` : ''}`);
process.exit(bad ? 1 : 0);
