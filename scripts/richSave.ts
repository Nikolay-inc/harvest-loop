// Развитая ферма 66-го уровня: для прогонов и картинок сторов.
import { TRACTOR_IDS } from '../src/data/tractors';
import { shopItemsAt } from '../src/data/buildings';
import type { Good } from '../src/data/goods';
import { PLOT_LEVELS } from '../src/farm/map';
import { emptySave, type SaveData } from '../src/state/save';

export function richSave(): SaveData {
  const d = emptySave();
  Object.assign(d, { level: 71, unlocksSeenLevel: 71, shopSeen: shopItemsAt(71), harvest: 4000, coins: 9000, gems: 85, farmerSeen: 1, chests: 9, tractorsOwned: [...TRACTOR_IDS] });
  for (let i = 1; i <= 70; i++) d.stars[i] = 3;
  d.plots = PLOT_LEVELS.map((l, p) => l <= 70 && p !== 29);
  const add = (type: string, x: number, y: number, lv = 1, jobs?: [Good, number, number][]) =>
    d.buildings.push({ id: `b${d.buildings.length}`, type, x, y, lv, t0: 0, ...(jobs ? { jobs: jobs.map(([g, n, min]) => ({ g, n, end: Date.now() + min * 60_000 })) } : {}) });
  d.barn = { grass: 6, carrot: 7, cabbage: 5, wheat: 9, tomato: 4, blueberry: 3, egg: 6, milk: 8, wool: 3, flour: 4, bread: 2, milk_bottle: 1 };
  d.orders.done = 12;
  d.orders.list = [
    { at: 0, want: [['bread', 2], ['egg', 3]], coins: 140, xp: 6 },
    { at: 0, want: [['milk_bottle', 2], ['wool', 2], ['carrot', 4]], coins: 205, xp: 10 },
    { at: 0, want: [['wheat', 5]], coins: 27, xp: 2 },
    { at: Date.now() + 7 * 60_000, want: [], coins: 0, xp: 0 },
    { at: 0, want: [['cheese', 1]], coins: 171, xp: 8 },
  ];
  // У дома: дорожка вдоль построек — от крыльца и к дороге.
  d.buildings = d.buildings.filter((b) => b.type !== 'rock');
  d.buildings.find((b) => b.type === 'barn')!.lv = 2;
  add('coop', 12, 6, 3, [['egg', 5, 12]]);
  add('mill', 12, 9, 2, [['flour', 1, -5], ['flour', 1, 9]]);
  add('cowshed', 12, 3, 2, [['milk', 3, -1]]);
  add('sheepfold', 9, 4);
  for (let y = 4; y < 8; y++) add('path', 14, y);
  add('garage', 9, 0);
  add('cottage', 6, 0, 2);
  add('well', 11, 1);
  add('pond', 12, 0);
  for (let x = 9; x < 15; x++) add('path', x, 8);
  add('path', 14, 9);
  for (let x = 6; x < 9; x++) add('fence', x, 3);
  // На востоке — площадь с часами.
  add('cheese', 15, 6);
  for (let x = 15; x < 18; x++) add('stonepath', x, 9);
  add('kiosk', 15, 5);
  add('clock', 15, 10);
  add('citylamp', 15, 11);
  add('bigfountain', 16, 10);
  // За рекой: дорожка от моста.
  add('path', 10, 14);
  for (let y = 14; y < 19; y++) add('path', 11, y);
  add('bakery', 9, 15);
  add('dairy', 12, 15, 2);
  add('smithy', 9, 17);
  add('birch', 9, 14);
  add('cafe', 10, 19);
  return d;
}
