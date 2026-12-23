// Название игры меняется одной командой (npm run brand): нигде не осталось прежнего, всюду — нынешнее.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BRAND_FILES } from '../scripts/brandFiles';
import { GAME_NAME, GAME_TITLE } from '../src/brand';

const read = (f: string) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

describe('название игры', () => {
  it.each(BRAND_FILES)('%s', (f) => {
    expect(read(f)).toContain(GAME_TITLE);
    expect(read(f)).not.toMatch(/Harvest Loop/);
  });
  it('влезает в лимиты: 30 знаков в сторах, 12 под иконкой', () => {
    expect(GAME_NAME.length).toBeLessThanOrEqual(30);
    expect(GAME_TITLE.length).toBeLessThanOrEqual(12);
  });
  it('страница и Capacitor берут его из brand.ts', () => {
    expect(read('index.html')).toContain('%GAME_NAME%');
    expect(read('capacitor.config.ts')).toContain('appName: GAME_TITLE');
  });
});
