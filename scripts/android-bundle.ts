// npm run android:bundle — подписанный AAB для Google Play: тесты типов → веб-часть (режим app) → cap sync android →
// gradlew bundleRelease. versionCode — число коммитов, versionName — package.json (android/app/build.gradle). Подпись —
// upload key из android/keystore.properties (не в git). Готовый файл — artifacts/android/. Флаг --apk — ещё и APK,
// --store — боевая реклама, для выпуска в магазин.
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { androidEnv } from './android-env';

const { env, missing } = androidEnv();
const props = existsSync('android/keystore.properties') ? readFileSync('android/keystore.properties', 'utf8') : '';
const key = /^storeFile=(.+)$/m.exec(props)?.[1]?.trim() ?? '';
if (!key || !existsSync(`android/${key}`)) missing.push('upload key: android/keystore.properties и файл из storeFile — как создать, см. docs/release-checklist.md');
if (!existsSync('android/app/google-services.json')) missing.push('android/app/google-services.json — без него нет статистики и настроек с сервера (docs/release-checklist.md)');
if (missing.length) {
  console.error(`Не хватает:\n- ${missing.join('\n- ')}`);
  process.exit(1);
}
// vite-node ставит NODE_ENV=development, и веб-часть собралась бы для разработки: с кнопкой «DEV: win».
// Без --store — сборка для тестировщиков: реклама тестовая (src/monetization/config.ts → testAds).
const store = process.argv.includes('--store');
const run = (cmd: string, cwd = '.') => execSync(cmd, { stdio: 'inherit', cwd, env: { ...env, NODE_ENV: 'production', VITE_ADMOB_TEST: store ? '0' : '1' } });
if (execSync('git status --porcelain').toString().trim()) console.warn('Есть незакоммиченные правки: номер сборки — число коммитов, закоммитьте перед загрузкой в Play.');
const version = (JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }).version;
const build = execSync('git rev-list --count HEAD').toString().trim();
run('npm run build:app');
const dev = readdirSync('dist/assets').filter((f) => f.endsWith('.js') && /DEV: win|Old launch/.test(readFileSync(`dist/assets/${f}`, 'utf8')));
if (dev.length) {
  console.error(`В сборку попало то, что только для разработки: ${dev.join(', ')}`);
  process.exit(1);
}
run('npx cap sync android');
const apk = process.argv.includes('--apk');
run(`./gradlew --no-daemon bundleRelease${apk ? ' assembleRelease' : ''}`, 'android');
mkdirSync('artifacts/android', { recursive: true });
const out = `artifacts/android/harvest-loop-${version}-${build}${store ? '-store' : '-test'}`;
copyFileSync('android/app/build/outputs/bundle/release/app-release.aab', `${out}.aab`);
if (apk) copyFileSync('android/app/build/outputs/apk/release/app-release.apk', `${out}.apk`);
console.log(`\n✓ ${out}.aab (versionCode ${build}, versionName ${version}). Реклама: ${store ? 'БОЕВАЯ — только для выпуска в магазин' : 'тестовая — для тестировщиков'}`);
