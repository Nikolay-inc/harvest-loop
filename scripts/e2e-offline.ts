// npm run e2e-offline — собранная веб-версия без сети (сначала npm run build): игра открывается с сервера, докачивает
// всё в кэш (src/offline.ts, public/sw.js), сеть отключается — и она запускается снова, на ферме и на уровнях из дальних
// пачек. Заодно — вес основного файла и пачек уровней. Снимки — e2e-out/offline-*.png.
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { emptySave } from '../src/state/save';

if (!existsSync('dist/index.html')) throw new Error('нет dist/ — сначала npm run build');
const kb = (f: string) => Math.round(statSync(`dist/assets/${f}`).size / 1024);
const js = readdirSync('dist/assets').filter((f) => f.endsWith('.js'));
console.log(`основной файл: ${js.filter((f) => f.startsWith('index-')).map(kb).join(' + ')} КБ, пачки уровней: ${js.filter((f) => f.startsWith('pack-')).map(kb).join(', ')} КБ`);

mkdirSync('e2e-out', { recursive: true });
const server = await preview({ preview: { port: 4183 } });
const url = server.resolvedUrls!.local[0];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'] });
let errors = 0;
const check = (ok: boolean, what: string) => (console.log(`${ok ? '✓' : '✗'} ${what}`), ok || errors++);
try {
  const ctx = await b.newContext({ viewport: { width: 430, height: 932 } });
  const flags = Object.fromEntries(['tut_farm_intro', 'tut_move', 'farm_tour'].map((k) => [k, true]));
  // Уровень 640: его пачка нужна сразу, а 950-й — из той, что игрок ещё не открывал.
  await ctx.addInitScript((s) => localStorage.getItem('harvest-loop.save') ?? localStorage.setItem('harvest-loop.save', s), JSON.stringify({ ...emptySave(), level: 640, unlocksSeenLevel: 640, farmerSeen: 99, flags }));
  const page = await ctx.newPage();
  const bad: string[] = [];
  page.on('pageerror', (e) => bad.push(e.message));
  const from = Date.now();
  await page.goto(`${url}?lang=ru&coach=off`);
  // Докачка идёт через 20 с после запуска; ждём, пока в кэше окажутся все пачки и картинки.
  const inCache = () => page.evaluate(async () => {
    const keys = (await caches.keys()).length ? await (await caches.open((await caches.keys())[0])).keys() : [];
    const urls = keys.map((r) => r.url);
    return { packs: urls.filter((u) => /assets\/pack-/.test(u)).length, art: urls.filter((u) => u.includes('/art/')).length, main: urls.some((u) => /assets\/index-.*\.js/.test(u)), page: urls.some((u) => u.endsWith('/harvest-loop/')) };
  });
  const packs = js.filter((f) => f.startsWith('pack-')).length;
  let c = await inCache();
  while (Date.now() - from < 70_000 && !(c.packs === packs && c.main && c.page && c.art > 250)) {
    await page.waitForTimeout(1000);
    c = await inCache();
  }
  check(c.packs === packs && c.main && c.page && c.art > 250, `в кэше: пачек ${c.packs} из ${packs}, картинок ${c.art}, страница и основной файл`);
  // Сети нет совсем: сервер выключен.
  await ctx.setOffline(true);
  await new Promise((ok) => server.httpServer.close(ok) && (server.httpServer as { closeAllConnections?: () => void }).closeAllConnections?.());
  for (const [name, query] of [['farm', ''], ['640', '&level=640'], ['950', '&level=950']] as const) {
    bad.length = 0;
    await page.goto(`${url}?lang=ru&coach=off${query}`, { timeout: 15_000 });
    await page.waitForTimeout(6000);
    await page.screenshot({ path: `e2e-out/offline-${name}.png` });
    const drawn = await page.evaluate(() => !!document.querySelector('canvas') && navigator.serviceWorker.controller !== null);
    check(drawn && !bad.length, `без сети открывается: ${name}${bad.length ? ` — ${bad.join('; ')}` : ''}`);
  }
} finally {
  await b.close();
  server.httpServer.close();
}
process.exit(errors ? 1 : 0);
