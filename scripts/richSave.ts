// Развитая ферма 66-го уровня: для прогонов и картинок сторов.
import { TRACTOR_IDS } from '../src/data/tractors';
import { emptySave, type SaveData } from '../src/state/save';

export function richSave(): SaveData {
  const d = emptySave();
  Object.assign(d, { level: 66, harvest: 4000, coins: 9000, farmerSeen: 1, chests: 9, tractorsOwned: [...TRACTOR_IDS] });
  for (let i = 1; i <= 65; i++) d.stars[i] = 3;
  d.plots = d.plots.map((_, p) => p < 12 || [13, 14, 16, 25, 26, 28].includes(p));
  const add = (type: string, x: number, y: number, lv = 1, t0 = 0) => d.buildings.push({ id: `b${d.buildings.length}`, type, x, y, lv, t0 });
  // Хутор: дорожка вдоль построек — от крыльца и к дороге.
  add('coop', 6, 6, 3);
  add('mill', 6, 9, 2);
  add('garage', 3, 0);
  add('cottage', 0, 0, 2);
  add('well', 5, 1);
  add('pond', 6, 0);
  for (let x = 3; x < 9; x++) add('path', x, 8);
  add('path', 8, 9);
  for (let x = 0; x < 4; x++) add('fence', x, 3);
  // Деревня: дорожка от моста.
  add('bakery', 3, 15);
  add('dairy', 6, 15, 2);
  for (let y = 14; y < 19; y++) add('path', 5, y);
  add('path', 4, 14);
  add('smithy', 3, 17);
  add('birch', 3, 14);
  add('cafe', 4, 19);
  // Городок.
  add('path', 4, 28);
  for (let y = 28; y < 32; y++) add('stonepath', 3, y);
  add('cheese', 6, 28);
  for (let x = 4; x < 6; x++) add('stonepath', x, 31);
  add('citylamp', 5, 28);
  add('kiosk', 4, 29);
  add('clock', 5, 30);
  add('bigfountain', 4, 32);
  return d;
}
