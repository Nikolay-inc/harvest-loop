// Развитая ферма 66-го уровня: для прогонов и картинок сторов.
import { TRACTOR_IDS } from '../src/data/tractors';
import { emptySave, type SaveData } from '../src/state/save';

export function richSave(): SaveData {
  const d = emptySave();
  Object.assign(d, { level: 66, harvest: 4000, coins: 9000, farmerSeen: 1, chests: 9, tractorsOwned: [...TRACTOR_IDS] });
  for (let i = 1; i <= 65; i++) d.stars[i] = 3;
  d.plots = d.plots.map((_, p) => p < 11 || [13, 14, 16, 25, 28].includes(p));
  const add = (type: string, x: number, y: number, lv = 1, t0 = 0) => d.buildings.push({ id: `b${d.buildings.length}`, type, x, y, lv, t0 });
  add('coop', 6, 3, 3);
  add('mill', 6, 6, 2);
  add('garage', 3, 0);
  add('cottage', 0, 0, 2);
  add('well', 5, 1);
  add('dairy', 0, 9, 2);
  add('pond', 6, 0);
  for (let x = 3; x < 8; x++) add('path', x, 8);
  for (let x = 6; x < 9; x++) add('fence', x, 5);
  add('fence', 8, 4);
  add('fence', 8, 3);
  add('bakery', 3, 13);
  add('smithy', 6, 13);
  add('birch', 5, 15);
  add('gazebo', 3, 16);
  add('cafe', 5, 17);
  for (let x = 3; x < 6; x++) add('stonepath', x, 18);
  add('cheese', 3, 26);
  add('citylamp', 3, 29);
  add('kiosk', 4, 29);
  add('clock', 5, 29);
  add('bigfountain', 3, 30);
  return d;
}
