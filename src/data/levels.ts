// Готовые уровни из levels/NNN.json (этап 3: генератор `npm run gen-levels`, проверка `npm run verify`).
// Уровня в наборе нет — генерируется при запуске по номеру (детерминированно).

import { genLevel } from '../core/gen';
import type { LevelData } from '../core/level';
import { SEEDS } from './buildings';

/** Уровень в JSON: лимит ходов null — без лимита (в JSON нет Infinity). */
export type LevelJson = Omit<LevelData, 'moves'> & { moves: number | null; rf?: number; gf?: number; sm?: number };

const files = import.meta.glob<LevelJson>('../../levels/*.json', { eager: true, import: 'default' });

export const LEVELS: Record<number, LevelJson> = {};
for (const [path, lv] of Object.entries(files)) LEVELS[Number(path.match(/(\d+)\.json$/)![1])] = lv;

/** Сколько готовых уровней; дальше уровни собирает генератор. */
export const LEVEL_COUNT = Math.max(...Object.keys(LEVELS).map(Number));

/** Добавка к лимиту ходов по уровням (Remote Config). */
let movesExtra: Record<number, number> = {};
export const setMovesExtra = (m: Record<number, number>) => void (movesExtra = m);

export const fromJson = (j: LevelJson): LevelData => ({ ...j, moves: j.moves ?? Infinity });
export const toJson = (d: LevelData & { rf?: number; gf?: number; sm?: number }): LevelJson => ({
  L: d.L, N: d.N, cols: d.cols, g: d.g, rows: d.rows, ...(d.yc ? { yc: d.yc } : {}), SL: d.SL, RC: d.RC,
  moves: Number.isFinite(d.moves) ? d.moves : null, best: d.best, trains: d.trains, E: d.E,
  ...(d.big ? { big: d.big } : {}), ...(d.hay ? { hay: d.hay } : {}), ...(d.gate ? { gate: d.gate } : {}), ...(d.turns ? { turns: d.turns } : {}),
  ...(d.rf !== undefined ? { rf: d.rf, gf: d.gf, sm: d.sm } : {}),
});

// Уровни дня (этап 10.2): levels/daily/NN_имя.txt — картинка, NN.json — готовый уровень (`npm run gen-daily`).
const dailyFiles = import.meta.glob<LevelJson>('../../levels/daily/*.json', { eager: true, import: 'default' });
export const DAILY: Record<number, LevelJson> = {};
for (const [path, lv] of Object.entries(dailyFiles)) DAILY[Number(path.match(/(\d+)\.json$/)![1])] = lv;

/** Культуры ближайших уровней: их игрок сегодня точно увидит (задания дня). */
export function cropsNear(L: number): string[] {
  const crops = Object.keys(SEEDS);
  const out = new Set<string>();
  for (let k = L; k < L + 3; k++) for (const c of LEVELS[((k - 1) % LEVEL_COUNT) + 1]?.cols ?? []) out.add(crops[c]);
  return [...out];
}

/** Уровень по номеру: из набора, иначе генератор (и запасной — мастерский уровень из набора по кругу). */
export function levelData(L: number): LevelData {
  const j = LEVELS[L];
  if (j) {
    const lv = fromJson(j);
    // Меньше лучшего решения лимит не опускаем: уровень должен проходиться.
    if (movesExtra[L]) lv.moves = Math.max(lv.best ?? 1, lv.moves + movesExtra[L]);
    return lv;
  }
  const spare = LEVELS[LEVEL_COUNT - ((L - 1) % 60)];
  return genLevel(L, { runs: 8 }) ?? (spare ? fromJson(spare) : genLevel(((L - 1) % 30) + 1, { runs: 8 })!);
}
