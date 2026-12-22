// Релиз (этап 12): тексты сторов влезают в лимиты, страницы и проект iOS на месте.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LANGS } from '../src/i18n';

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const LIMITS: Record<string, number> = { Title: 30, 'Short description': 80, 'Full description': 4000, Name: 30, Subtitle: 30, Keywords: 100, 'Promotional text': 170 };

describe('тексты сторов', () => {
  for (const lang of ['en', 'ru']) {
    it(lang, () => {
      const parts = [...read(`docs/store/${lang}.md`).matchAll(/^### (.+)\n([\s\S]*?)(?=\n##|(?![\s\S]))/gm)];
      for (const [name, max] of Object.entries(LIMITS)) {
        const text = parts.find((p) => p[1] === name)?.[2].trim() ?? '';
        expect(text.length, name).toBeGreaterThan(0);
        expect(text.length, name).toBeLessThanOrEqual(max);
      }
    });
  }
});

describe('страницы и iOS', () => {
  it('политика, условия и удаление аккаунта — на двух языках', () => {
    for (const p of ['privacy', 'terms', 'delete']) for (const l of ['en', 'ru']) expect(read(`site/${p}.html`)).toContain(`<section id="${l}"`);
  });
  it('ссылки между страницами ведут на существующие файлы', () => {
    for (const p of ['privacy', 'terms', 'delete']) for (const [, f] of read(`site/${p}.html`).matchAll(/href="([a-z]+\.html)/g)) expect(existsSync(new URL(`../site/${f}`, import.meta.url)), f).toBe(true);
  });
  it('в Info.plist — все языки игры', () => {
    const list = /CFBundleLocalizations<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(read('ios/App/App/Info.plist'))![1];
    expect([...list.matchAll(/<string>(.+?)<\/string>/g)].map((m) => m[1]).sort()).toEqual([...LANGS].sort());
  });
});
