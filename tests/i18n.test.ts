import { afterEach, describe, expect, it } from 'vitest';
import names from '../src/data/languages.json';
import { allKeys, format, LANGS, loadLang, pseudo, setLocale, systemLang, table, tk } from '../src/i18n';

describe('i18n: шаблоны, множественное число, числа', () => {
  afterEach(() => setLocale('en'));

  it('множественное число по Intl.PluralRules', () => {
    const tpl = '{n, plural, one {# грядка} few {# грядки} many {# грядок} other {# грядки}}';
    setLocale('ru');
    expect(format(tpl, { n: 1 })).toBe('1 грядка');
    expect(format(tpl, { n: 3 })).toBe('3 грядки');
    expect(format(tpl, { n: 11 })).toBe('11 грядок');
    expect(format(tpl, { n: 21 })).toBe('21 грядка');
    setLocale('en');
    expect(format('{n, plural, one {# crop} other {# crops}}', { n: 1 })).toBe('1 crop');
    expect(format('{n, plural, =1 {one tractor} other {# tractors}}', { n: 1 })).toBe('one tractor');
    expect(format('{n, plural, one {# crop} other {# crops}}', { n: 2 })).toBe('2 crops');
  });

  it('подстановки по ключу', () => {
    setLocale('ru');
    expect(tk('version_label', { v: '0.1.0', build: 3 })).toBe('0.1.0 (сборка 3)');
    setLocale('en');
    expect(tk('version_label', { v: '0.1.0', build: 3 })).toBe('0.1.0 (build 3)');
  });

  it('числа — по языку, значки валют остаются', () => {
    setLocale('en');
    expect(format('{n} {coin}', { n: 12345 })).toBe('12,345 {coin}');
    expect(format('{n} {harvest}', { n: 7 })).toBe('7 {harvest}');
    setLocale('ru');
    expect(format('{n}', { n: 12345 }).replace(/\s/g, ' ')).toBe('12 345');
  });

  it('псевдо-язык: длиннее на 40%, акценты, скобки, значки не трогает', () => {
    const p = pseudo('Restore {coin}');
    expect(p.startsWith('[') && p.endsWith(']')).toBe(true);
    expect(p).toContain('{coin}');
    expect(p).toMatch(/Ŕéšţóŕé/);
    expect(p.length).toBeGreaterThanOrEqual(Math.floor('Restore '.length * 1.4));
  });

  it('язык системы: первый из игры, иначе en', () => {
    expect(systemLang(['ru-RU'])).toBe('ru');
    expect(systemLang(['be-BY'])).toBe('be');
    expect(systemLang(['ja-JP', 'de-DE', 'ru'])).toBe('de');
    expect(systemLang(['pt-AO'])).toBe('pt-PT');
    expect(systemLang(['pt'])).toBe('pt-BR');
    expect(systemLang(['no'])).toBe('nb');
    expect(systemLang(['ja'])).toBe('en');
    expect(systemLang([])).toBe('en');
  });

  it('все ключи во всех языках', async () => {
    await Promise.all(LANGS.map(loadLang));
    expect(Object.keys(names).sort()).toEqual([...LANGS].sort());
    for (const lang of LANGS) expect(Object.keys(table(lang)).sort()).toEqual([...allKeys()].sort());
  });
});
