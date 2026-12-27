// npm run gen-daily [-- 5 7] — уровни дня: 30 картинок levels/daily/NN_имя.txt → NN.json. Буква — культура: O морковь,
// G капуста, Y пшеница, R помидоры, P баклажаны, B черника, «.» — пусто. Сложность ровная и мягче обычной: их играют
// все с 6-го уровня. Каждый решается ботом в лимит ходов.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { DAY_BASE, genLevel, type LevelCfg } from '../src/core/gen';
import { toJson } from '../src/data/levels';
import { LETTERS } from './levelsIO';

const only = process.argv.slice(2).map(Number).filter(Boolean);
let bad = 0;
for (const f of readdirSync('levels/daily').filter((f) => f.endsWith('.txt')).sort()) {
  const n = parseInt(f, 10);
  if (only.length && !only.includes(n)) continue;
  const rows = readFileSync(`levels/daily/${f}`, 'utf8').trim().split(/\r?\n/);
  const cols = [...LETTERS].map((_, i) => i).filter((i) => rows.some((r) => r.includes(LETTERS[i])));
  const pic = rows.map((r) => [...r].map((ch) => (ch === '.' ? null : cols.indexOf(LETTERS.indexOf(ch)))));
  const cfg: Partial<LevelCfg> = {
    pic, cols, N: rows.length, k: cols.length, SL: 7, RC: 10, minT: 1, maxT: 3, dens: 0.8, perturb: 0.55, jump: 6, yc: 7, maxRows: 7, slack: 2,
    target: 0.4, gt: 0.15, gmax: 0.7, rmax: 0.9, weeds: 0, tarps: 0, pumpkins: 0, hay: 0, turns: 0, combines: 0, multi: 0, gate: false,
  };
  const lv = genLevel(DAY_BASE + n, { tries: 45, cfg });
  if (!lv) {
    bad++;
    console.log(`${f}: ✗ не собрался`);
    continue;
  }
  writeFileSync(`levels/daily/${String(n).padStart(2, '0')}.json`, JSON.stringify(toJson(lv)) + '\n');
  console.log(`${f}: поездов ${lv.trains.length}, двор ${lv.yc}×${lv.rows}, ходов ${lv.moves}, случ ${lv.rf.toFixed(2)}, жадн ${lv.gf.toFixed(2)}`);
}
process.exit(bad ? 1 : 0);
