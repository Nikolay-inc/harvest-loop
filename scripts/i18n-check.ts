// npm run i18n-check — переводы (по образцу Tinker Stack):
//  1) все ключи есть во всех языках (LANGS; en — основной), лишних нет, подстановки {…} совпадают, пустых строк нет,
//     у множественного числа все формы языка (Intl.PluralRules), длина — в пределах места на экране (`limit`);
//  2) каждый ключ используется в коде (литералом или семейством `prefix.${id}`);
//  3) в коде нет текста игрока литералом — ни русского, ни английского в t()-обход: русский ловится по буквам.
//   --only=de,fr  — только эти языки.
// Вёрстку на длинных языках смотреть руками: ?lang=qps (английский +40 %, акценты, [скобки]).

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import en from '../src/i18n/en.json';
import ru from '../src/i18n/ru.json';
import { LANGS } from '../src/i18n';

const errors: string[] = [];
const BASE: Record<string, string> = en;
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const TABLES: Record<string, Record<string, string>> = {};
for (const l of LANGS) {
  if (only && !only.includes(l)) continue;
  if (existsSync(`src/i18n/${l}.json`)) TABLES[l] = JSON.parse(readFileSync(`src/i18n/${l}.json`, 'utf8'));
  else errors.push(`${l}: нет файла src/i18n/${l}.json`);
}

/** Сколько знаков помещается: место рассчитано по en и ru, запас — как у псевдо-языка (+40 %). */
const limit = (k: string) => {
  const n = Math.max(shown(BASE[k]), shown((ru as Record<string, string>)[k] ?? ''));
  return k.startsWith('coach_') ? Math.max(68, n) : Math.max(n + 5, Math.ceil(n * 1.4));
};
/** Видимая длина: подстановка — 2 знака, у множественного числа — самая длинная форма. */
function shown(s: string): number {
  const flat = s.replace(/\{\w+,\s*plural,((?:[^{}]|\{[^{}]*\})*)\}/g, (_, f: string) => [...f.matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]).sort((a, b) => b.length - a.length)[0] ?? '');
  return [...flat.replace(/\{\w+\}/g, '00').replace('#', '00')].length;
}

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
  const cats = new Intl.PluralRules(lang).resolvedOptions().pluralCategories;
  for (const [k, v] of Object.entries(tbl)) {
    for (const m of v.matchAll(/\{\w+,\s*plural,((?:[^{}]|\{[^{}]*\})*)\}/g)) {
      const forms = [...m[1].matchAll(/(=?\w+)\s*\{/g)].map((x) => x[1]);
      for (const c of cats) if (!forms.includes(c)) errors.push(`${lang}: ${k} — нет формы ${c}`);
    }
    if (k in BASE && lang !== 'en' && lang !== 'ru' && shown(v) > limit(k)) errors.push(`${lang}: ${k} — длинно: ${shown(v)} из ${limit(k)}: ${v}`);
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

console.log(`Ключей: ${keys.length} × ${Object.keys(TABLES).length} яз.`);
if (errors.length) {
  console.error(errors.join('\n'));
  console.error(`\nОшибок: ${errors.length}`);
  process.exit(1);
}
console.log('Переводы в порядке ✓');
