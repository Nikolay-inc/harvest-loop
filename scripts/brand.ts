// npm run brand -- "Название" "Подзаголовок" — сменить название игры: src/brand.ts и файлы, которые не умеют его
// импортировать (список — BRAND_FILES, проверяет tests/brand.test.ts). Без аргументов — показать нынешнее.
import { readFileSync, writeFileSync } from 'node:fs';
import { GAME_NAME, GAME_SUBTITLE, GAME_TITLE } from '../src/brand';
import { BRAND_FILES } from './brandFiles';

const [title, subtitle] = process.argv.slice(2).filter((a) => a !== '--');
if (!title || !subtitle) console.log(`Сейчас: ${GAME_NAME}\nСменить: npm run brand -- "Название" "Подзаголовок"`);
else {
  for (const f of ['src/brand.ts', ...BRAND_FILES]) {
    const was = readFileSync(f, 'utf8');
    const now = (f === 'src/brand.ts' ? was.replace(`'${GAME_SUBTITLE}'`, `'${subtitle}'`) : was.split(GAME_NAME).join(`${title}: ${subtitle}`)).split(GAME_TITLE).join(title);
    if (now === was) continue;
    writeFileSync(f, now);
    console.log(`✎ ${f}`);
  }
  console.log('Проверьте руками: app_subtitle в src/i18n/*.json, подзаголовок и ключевые слова в docs/store/, затем npx cap sync.');
}
