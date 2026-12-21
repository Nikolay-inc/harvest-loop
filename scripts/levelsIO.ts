// Общее для gen-levels и verify: чтение картинок, запись JSON, отчёт CSV.
import { existsSync, readFileSync } from 'node:fs';

export const pad = (L: number) => String(L).padStart(3, '0');
export const levelPath = (L: number) => `levels/${pad(L)}.json`;

/** levels/pics/NNN.txt: строки поля, цифра 0–5 — номер цвета, «.» — пусто. */
export function readPic(L: number): (number | null)[][] | undefined {
  const p = `levels/pics/${pad(L)}.txt`;
  if (!existsSync(p)) return undefined;
  return readFileSync(p, 'utf8').trim().split(/\r?\n/).map((row) => [...row.trim()].map((ch) => (ch === '.' ? null : Number(ch))));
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
