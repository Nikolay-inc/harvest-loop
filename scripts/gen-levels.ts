// npm run gen-levels [-- 1-30 | 5 7] — готовые уровни в levels/NNN.json.
// На уровень — до 140 кандидатов основного узора; не попал в цели ботов — запасные варианты (другой узор, больше
// перестановок, поле другого размера), берётся первый, попавший в цели, иначе лучший из всех. Проверка — npm run verify.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { botFails, genLevel, lvCfg, meetsTarget, parkRate, SHED_LESSON, SHED_LESSON_MIN, TARGET_EXCEPTIONS, type GenReport, type LevelCfg } from '../src/core/gen';
import { mechanicsOf } from '../src/core/level';
import { toJson } from '../src/data/levels';
import { levelPath, parseRange, readPic } from './levelsIO';

const VARIANTS: Partial<LevelCfg>[] = [{}, { pat: 'rings1' }, { pat: 'halves' }, { pat: 'quads' }, { perturb: 0.6 }, { pat: 'rings1', perturb: 0.6 }, { pat: 'halves', perturb: 0.6 }, { pat: 'quads', perturb: 0.6 }, { dens: 1 }, { dens: 1, perturb: 0.6 }];

/** Сколько искать уровень, попадающий в цели, прежде чем взять лучший из найденных. */
const BUDGET_MS = Number(process.env.BUDGET ?? 45) * 1000;

/** Собрать один уровень и записать JSON. false — мимо целей (и не исключение). */
function build(L: number): boolean {
  const t0 = Date.now();
  const pic = readPic(L);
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
  const variants: Partial<LevelCfg>[] = pic ? [{ pic, N: pic.length }] : L <= 30 && L > 2 ? [...VARIANTS, other, { ...other, perturb: 0.6 }] : VARIANTS;
  // Волнами: все варианты по 140 кандидатов, не вышло — следующие кандидаты тех же вариантов, пока есть время.
  // Известные исключения (TARGET_EXCEPTIONS) и картинки — одна волна.
  const waves = pic || TARGET_EXCEPTIONS[L] ? 1 : 20;
  search: for (let w = 0; w < waves; w++) {
    for (const cfg of variants) {
      if (best && Date.now() - t0 > BUDGET_MS) break search;
      const lv = genLevel(L, { tries: 140, cfg, from: w * 280 });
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
  const how = 'pic' in used ? 'картинка' : JSON.stringify(used);
  console.log(`L${L} N${best.N} поездов ${best.trains.length} best ${best.best} ходов ${best.moves} случ ${best.rf.toFixed(2)} жадн ${best.gf.toFixed(2)} ${mechanicsOf(best).join('+')} ${how} ${ok ? '✓' : TARGET_EXCEPTIONS[L] ? '(исключение)' : '✗ мимо целей'} ${Date.now() - t0} мс`);
  return ok || !!TARGET_EXCEPTIONS[L];
}

mkdirSync('levels', { recursive: true });
const args = process.argv.slice(2).filter((a) => a !== '--');
const levels = parseRange(args, [1, 30]);
let bad = 0;
if (args.includes('--one') || levels.length === 1) bad = levels.filter((L) => !build(L)).length;
else {
  // Уровни независимы — считаем в нескольких процессах (на пару ядер меньше, чем есть).
  const queue = levels.slice();
  const run = (L: number) => new Promise<void>((done) => {
    const p = spawn('npx', ['vite-node', 'scripts/gen-levels.ts', '--', '--one', String(L)], { stdio: ['ignore', 'inherit', 'inherit'] });
    p.on('exit', (code) => {
      if (code) bad++;
      done();
    });
  });
  await Promise.all(Array.from({ length: Math.max(1, cpus().length - 3) }, async () => {
    for (let L = queue.shift(); L !== undefined; L = queue.shift()) await run(L);
  }));
}
if (bad) console.log(`Мимо целей: ${bad}`);
process.exit(bad ? 1 : 0);
