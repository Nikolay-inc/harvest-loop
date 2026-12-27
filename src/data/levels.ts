// Готовые уровни из levels/ (этап 3: генератор `npm run gen-levels`, проверка `npm run verify`). Первые 100 — в основном
// файле игры, дальше — пачками по 100: пачка грузится, когда игрок до неё дошёл (loadLevels), следующая — заранее.
// Уровня в наборе нет (или пачка не пришла) — генерируется при запуске по номеру (детерминированно).

import { genLevel } from '../core/gen';
import type { LevelData } from '../core/level';
import { SEEDS } from './buildings';

/** Уровень в JSON: лимит ходов null — без лимита (в JSON нет Infinity). */
export type LevelJson = Omit<LevelData, 'moves'> & { moves: number | null; rf?: number; gf?: number; sm?: number };

type Files = Record<string, LevelJson>;
/** Уровней в пачке: первая — в основном файле игры, остальные лежат отдельно (levels/0101-0200/pack.ts и дальше). */
export const PACK = 100;
const files: Files = import.meta.glob<LevelJson>('../../levels/*.json', { eager: true, import: 'default' });
const packs = Object.fromEntries(
  Object.entries(import.meta.glob<Files>('../../levels/*/pack.ts', { import: 'default' })).map(([path, load]) => [Number(path.match(/(\d+)-(\d+)\/pack/)![1]), { to: Number(path.match(/-(\d+)\/pack/)![1]), load }]),
);

/** Готовые уровни, которые уже загружены. */
export const LEVELS: Record<number, LevelJson> = {};
const add = (f: Files) => {
  for (const [path, lv] of Object.entries(f)) LEVELS[Number(path.match(/(\d+)\.json$/)![1])] = lv;
};
add(files);

/** Сколько готовых уровней; дальше уровни собирает генератор. */
export const LEVEL_COUNT = Math.max(PACK, ...Object.values(packs).map((p) => p.to));

/** За сколько уровней до конца пачки подгружается следующая. */
export const PACK_AHEAD = 10;
const packOf = (L: number) => Math.floor((L - 1) / PACK) * PACK + 1;
/** Уровень можно открывать: он загружен или его соберёт генератор. */
export const levelReady = (L: number) => !!LEVELS[L] || !packs[packOf(L)];
const loading = new Map<number, Promise<void>>();

function loadPack(from: number): Promise<void> {
  const pack = packs[from];
  if (!pack || LEVELS[from]) return Promise.resolve();
  let p = loading.get(from);
  if (!p) {
    // Не вышло — в следующий раз пробуем снова.
    p = pack.load().then(add).finally(() => loading.delete(from));
    loading.set(from, p);
  }
  return p;
}

/** Загрузить пачку уровня; до конца пачки близко — следующую тоже, но её не ждём. */
export function loadLevels(L: number): Promise<void> {
  const from = packOf(L);
  if (L > from + PACK - 1 - PACK_AHEAD) void loadPack(from + PACK).catch(() => undefined);
  return loadPack(from);
}
/** Загрузить всё: скрипты и тесты; в вебе — чтобы пачки попали в кэш. */
export async function loadAllLevels(): Promise<void> {
  for (const from of Object.keys(packs)) await loadPack(Number(from));
}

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

/** Трудный уровень: «умный» игрок проходит его не чаще 7 раз из 10, а на 91–150, где трудно всё, — не чаще 5. Пачка должна быть загружена. */
export const isHard = (L: number) => (LEVELS[L]?.sm ?? 1) <= (L > 90 && L <= 150 ? 0.5 : 0.7);

/** Культуры ближайших уровней: их игрок сегодня точно увидит (задания дня). Уровни ещё не пришли — все шесть культур поездов. */
export function cropsNear(L: number): string[] {
  const crops = Object.keys(SEEDS);
  const out = new Set<string>();
  for (let k = L; k < L + 3; k++) for (const c of LEVELS[((k - 1) % LEVEL_COUNT) + 1]?.cols ?? []) out.add(crops[c]);
  return out.size ? [...out] : crops.slice(0, 6);
}

/** Уровень по номеру: из набора, иначе генератор (и запасной — мастерский уровень из первой пачки по кругу). */
export function levelData(L: number): LevelData {
  const j = LEVELS[L];
  if (j) {
    const lv = fromJson(j);
    // Меньше лучшего решения лимит не опускаем: уровень должен проходиться.
    if (movesExtra[L]) lv.moves = Math.max(lv.best ?? 1, lv.moves + movesExtra[L]);
    return lv;
  }
  const spare = LEVELS[PACK - ((L - 1) % 10)];
  return genLevel(L, { runs: 8 }) ?? (spare ? fromJson(spare) : genLevel(((L - 1) % 30) + 1, { runs: 8 })!);
}
