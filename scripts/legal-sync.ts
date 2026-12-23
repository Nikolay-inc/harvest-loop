// npm run legal:sync — страницы site/*.html → сайт студии (репозиторий Nikolay-inc/nikolay-inc.github.io, папка
// legal/harvest-loop/ = LEGAL_URL в src/platform.ts). Только копирует в локальный клон (../nikolay-inc.github.io или
// `-- --site <путь>`): коммит и пуш в репозиторий сайта — руками.
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const arg = process.argv.indexOf('--site');
const site = resolve(arg > 0 ? process.argv[arg + 1] : '../nikolay-inc.github.io');
if (!existsSync(join(site, '.git'))) {
  console.error(`Нет клона сайта: ${site}\ngit clone https://github.com/Nikolay-inc/nikolay-inc.github.io.git ${site}`);
  process.exit(1);
}
const dir = join(site, 'legal', 'harvest-loop');
mkdirSync(dir, { recursive: true });
let changed = 0;
for (const [from, name] of [...readdirSync('site').map((f): [string, string] => [join('site', f), f]), ['public/favicon.png', 'favicon.png'] as [string, string]]) {
  const to = join(dir, name);
  if (existsSync(to) && readFileSync(to).equals(readFileSync(from))) continue;
  copyFileSync(from, to);
  changed++;
  console.log(`✎ ${name}`);
}
console.log(changed ? `Обновлено файлов: ${changed} в ${dir} — закоммитьте и запушьте репозиторий сайта.` : 'Сайт уже совпадает ✓');
