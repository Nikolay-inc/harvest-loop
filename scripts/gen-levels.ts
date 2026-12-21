// npm run gen-levels [-- 1-30 | 5 7] — готовые уровни в levels/NNN.json.
// На уровень — до 140 кандидатов основного узора; не попал в цели ботов — запасные варианты (другой узор, больше
// перестановок, поле другого размера), берётся первый, попавший в цели, иначе лучший из всех. Проверка — npm run verify.
import { mkdirSync, writeFileSync } from 'node:fs';
import { genLevel, lvCfg, meetsTarget, TARGET_EXCEPTIONS, type GenReport, type LevelCfg } from '../src/core/gen';
import { toJson } from '../src/data/levels';
import { levelPath, parseRange, readPic } from './levelsIO';

const VARIANTS: Partial<LevelCfg>[] = [{}, { pat: 'rings1' }, { pat: 'halves' }, { pat: 'quads' }, { perturb: 0.6 }, { pat: 'rings1', perturb: 0.6 }, { pat: 'halves', perturb: 0.6 }, { pat: 'quads', perturb: 0.6 }, { dens: 1 }, { dens: 1, perturb: 0.6 }];

mkdirSync('levels', { recursive: true });
let bad = 0;
for (const L of parseRange(process.argv.slice(2), [1, 30])) {
  const t0 = Date.now();
  const pic = readPic(L);
  let best: GenReport | null = null;
  let used: Partial<LevelCfg> = {};
  // Последний запасной — поле на клетку больше или меньше (в пределах 6×6–7×7 плана).
  const other = { N: lvCfg(L).N === 6 ? 7 : 6 };
  const variants = pic ? [{ pic, N: pic.length }] : L <= 30 && L > 2 ? [...VARIANTS, other, { ...other, perturb: 0.6 }] : VARIANTS;
  for (const cfg of variants) {
    const lv = genLevel(L, { tries: 140, cfg });
    if (!lv) continue;
    if (meetsTarget(L, lv, { ...lvCfg(L), ...cfg })) {
      [best, used] = [lv, cfg];
      break;
    }
    if (!best || lv.sc > best.sc) [best, used] = [lv, cfg];
  }
  if (!best) {
    console.error(`L${L}: не удалось собрать решаемый уровень`);
    bad++;
    continue;
  }
  const ok = meetsTarget(L, best, { ...lvCfg(L), ...used });
  if (!ok && !TARGET_EXCEPTIONS[L]) bad++;
  writeFileSync(levelPath(L), JSON.stringify(toJson(best)) + '\n');
  const how = 'pic' in used ? 'картинка' : JSON.stringify(used);
  console.log(`L${L} N${best.N} поездов ${best.trains.length} best ${best.best} ходов ${best.moves} случ ${best.rf.toFixed(2)} жадн ${best.gf.toFixed(2)} ${how} ${ok ? '✓' : TARGET_EXCEPTIONS[L] ? '(исключение)' : '✗ мимо целей'} ${Date.now() - t0} мс`);
}
if (bad) console.error(`Мимо целей: ${bad}`);
process.exit(bad ? 1 : 0);
