// npm run ios:strings — ios/App/App/InfoPlist.xcstrings: текст системного запроса отслеживания (ATT) на всех языках игры
// из src/i18n (ключ ATT_TEXT_KEY). Запускать после правки перевода; tests/sdk.test.ts сверяет файл с переводами.
import { readFileSync, writeFileSync } from 'node:fs';
import { LANGS } from '../src/i18n';
import { ATT_TEXT_KEY } from '../src/monetization/config';

const text = (lang: string) => (JSON.parse(readFileSync(`src/i18n/${lang}.json`, 'utf8')) as Record<string, string>)[ATT_TEXT_KEY];
const localizations = Object.fromEntries([...LANGS].sort().map((l) => [l, { stringUnit: { state: 'translated', value: text(l) } }]));
const file = { sourceLanguage: 'en', strings: { NSUserTrackingUsageDescription: { extractionState: 'manual', localizations } }, version: '1.0' };
writeFileSync('ios/App/App/InfoPlist.xcstrings', `${JSON.stringify(file, null, 2)}\n`);
console.log(`iOS: ${LANGS.length} языков в InfoPlist.xcstrings`);
