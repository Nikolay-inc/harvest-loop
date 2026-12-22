// npm run gen-market — этапы события «Рынок»: levels/market/stages.json, 3 набора по 15 (события чередуют наборы).
// Каждый этап решается (`solve`) и близок к желаемой доле заторов случайного игрока (`stageCfg`).
import { writeFileSync } from 'node:fs';
import { genStage, randomJams, STAGES, stageCfg, type MarketData } from '../src/core/market';

const sets: MarketData[][] = [];
let bad = 0;
for (let s = 0; s < 3; s++) {
  sets.push([]);
  for (let n = 1; n <= STAGES; n++) {
    const d = genStage(s, n);
    if (!d) {
      bad++;
      console.log(`набор ${s + 1}, этап ${n}: ✗ не собрался`);
      continue;
    }
    sets[s].push(d);
    console.log(`набор ${s + 1}, этап ${n}: грузовиков ${d.lanes.flat().length}, ящиков ${d.supply.length}, заторы ${randomJams(d, 200, 5).toFixed(2)} (цель ${stageCfg(n).jams.toFixed(2)})`);
  }
}
writeFileSync('levels/market/stages.json', JSON.stringify(sets) + '\n');
process.exit(bad ? 1 : 0);
