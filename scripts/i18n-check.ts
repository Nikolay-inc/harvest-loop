// npm run i18n-check — переводы (по образцу Tinker Stack):
//  1) все ключи есть во всех языках (en — основной), лишних нет, подстановки {…} совпадают, пустых строк нет;
//  2) каждый ключ используется в коде (литералом или семейством `prefix.${id}`);
//  3) в коде нет текста игрока литералом — ни русского, ни английского в t()-обход: русский ловится по буквам.
// Вёрстку на длинных языках смотреть руками: ?lang=qps (английский +40 %, акценты, [скобки]).

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import en from '../src/i18n/en.json';
import ru from '../src/i18n/ru.json';

const errors: string[] = [];
const BASE: Record<string, string> = en;
const TABLES: Record<string, Record<string, string>> = { en, ru };

/** Имена подстановок шаблона (с вложенными формами plural). */
export function vars(s: string): string[] {
  const out: string[] = [];
  const close = (from: number) => {
    let d = 0;
    for (let j = from; j < s.length; j++) {
      if (s[j] === '{') d++;
      else if (s[j] === '}' && --d === 0) return j;
    }
    return -1;
  };
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== '{') continue;
    const end = close(i);
    if (end < 0) {
      out.push('<unbalanced>');
      break;
    }
    const body = s.slice(i + 1, end);
    const pl = /^\s*(\w+)\s*,\s*plural\s*,(.*)$/s.exec(body);
    if (pl) {
      out.push(pl[1]);
      for (const m of pl[2].matchAll(/=?\w+\s*\{([^{}]*)\}/g)) out.push(...vars(m[1]));
    } else if (/^\s*\w+\s*$/.test(body)) out.push(body.trim());
    i = end;
  }
  return [...new Set(out)].sort();
}

const keys = Object.keys(BASE);
for (const [lang, tbl] of Object.entries(TABLES)) {
  for (const k of keys) if (!(k in tbl)) errors.push(`${lang}: нет ключа ${k}`);
  for (const k of Object.keys(tbl)) if (!(k in BASE)) errors.push(`${lang}: лишний ключ ${k}`);
  for (const k of keys) {
    if (!(k in tbl)) continue;
    const a = vars(BASE[k]).join(',');
    const b = vars(tbl[k]).join(',');
    if (a !== b) errors.push(`${lang}: ${k} — подстановки {${b}} вместо {${a}}`);
  }
  for (const [k, v] of Object.entries(tbl)) if (!v.trim()) errors.push(`${lang}: пустая строка ${k}`);
}

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.ts$/.test(f) ? [p] : [];
  });
}
const files = walk('src');
const code = files.map((f) => readFileSync(f, 'utf8')).join('\n');
const prefixes = [...code.matchAll(/`([a-z_.]+)\$\{/g)].map((m) => m[1]);
for (const k of keys) {
  const literal = code.includes(`'${k}'`) || code.includes(`"${k}"`) || code.includes(`\`${k}\``);
  if (!literal && !prefixes.some((p) => k.startsWith(p))) errors.push(`ключ не используется: ${k}`);
}

// Русский текст в коде (комментарии можно): новые тексты — только через ключи src/i18n/*.json.
for (const f of files) {
  readFileSync(f, 'utf8')
    .split('\n')
    .forEach((line, i) => {
      const noComment = line.replace(/\/\/.*$/, '').replace(/\/\*.*$/, '').replace(/^\s*\*.*$/, '');
      if (/['"`][^'"`]*[А-Яа-яЁё]/.test(noComment)) errors.push(`русский текст в коде: ${f}:${i + 1}: ${line.trim().slice(0, 80)}`);
    });
}

console.log(`Ключей: ${keys.length} × ${Object.keys(TABLES).length} языка.`);
if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`\nОшибок: ${errors.length}`);
  process.exit(1);
}
console.log('Переводы в порядке ✓');
