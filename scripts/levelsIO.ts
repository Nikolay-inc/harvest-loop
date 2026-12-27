// Общее для gen-levels и verify: чтение картинок, запись JSON, отчёт CSV.
import { existsSync, readdirSync, readFileSync } from 'node:fs';

export const pad = (L: number) => String(L).padStart(3, '0');
/** Папка пачки: первые 100 уровней — в самой levels/ (они в основном файле игры), дальше — levels/0101-0200/ и так далее. */
export const packDir = (L: number) => (L <= 100 ? 'levels' : `levels/${[1, 100].map((k) => String(Math.floor((L - 1) / 100) * 100 + k).padStart(4, '0')).join('-')}`);
export const levelPath = (L: number) => `${packDir(L)}/${pad(L)}.json`;
/** Все готовые уровни по порядку — пути к JSON. */
export const levelFiles = (): string[] =>
  ['levels', ...readdirSync('levels').filter((d) => /^\d+-\d+$/.test(d)).map((d) => `levels/${d}`)]
    .flatMap((d) => readdirSync(d).filter((f) => /^\d+\.json$/.test(f)).map((f) => `${d}/${f}`))
    .sort((a, b) => Number(a.match(/(\d+)\.json$/)![1]) - Number(b.match(/(\d+)\.json$/)![1]));

/** Культуры в картинках: O морковь, G капуста, Y пшеница, R помидоры, P баклажаны, B черника. */
export const LETTERS = 'OGYRPB';

/** levels/pics/NNN.txt: строки поля, «.» — пусто; цифра 0–5 — номер случайного цвета, буква — именно эта культура (cols). */
export function readPic(L: number): { pic: (number | null)[][]; cols?: number[] } | undefined {
  const p = `levels/pics/${pad(L)}.txt`;
  if (!existsSync(p)) return undefined;
  const rows = readFileSync(p, 'utf8').trim().split(/\r?\n/).map((row) => [...row.trim()]);
  const cols = [...LETTERS].flatMap((ch, i) => (rows.some((r) => r.includes(ch)) ? [i] : []));
  if (!cols.length) return { pic: rows.map((r) => r.map((ch) => (ch === '.' ? null : Number(ch)))) };
  return { pic: rows.map((r) => r.map((ch) => (ch === '.' ? null : cols.indexOf(LETTERS.indexOf(ch))))), cols };
}

/** Аргументы «1-30» или «5 7 9». */
export function parseRange(args: string[], def: [number, number]): number[] {
  const out: number[] = [];
  for (const a of args.filter((x) => !x.startsWith('-'))) {
    const m = a.match(/^(\d+)-(\d+)$/);
    if (m) for (let L = +m[1]; L <= +m[2]; L++) out.push(L);
    else out.push(+a);
  }
  if (!out.length) for (let L = def[0]; L <= def[1]; L++) out.push(L);
  return out;
}
