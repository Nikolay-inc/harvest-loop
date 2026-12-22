// npm run e2e [-- 1-30 | 5 7] — Playwright-бот: поднимает игру, проходит уровни на экране ботом «по плану» (или
// «терпеливым»), снимает ферму и уровни, падает при любой ошибке в консоли или непройденном уровне.
//   --shots  только скриншоты уровней в docs/levels/NNN.webp (без прохождения)
// Браузер — установленный Google Chrome (playwright-core ничего не скачивает). Скриншоты проверки — e2e-out/ (не в git).
import { mkdirSync } from 'node:fs';
import { cpus } from 'node:os';
import { chromium, type Page } from 'playwright-core';
import sharp from 'sharp';
import { createServer } from 'vite';
import { LEVELS } from '../src/data/levels';
import { pad, parseRange } from './levelsIO';

const args = process.argv.slice(2).filter((a) => a !== '--');
const shotsOnly = args.includes('--shots');
const all = Object.keys(LEVELS).map(Number).sort((a, b) => a - b);
const wanted = args.some((a) => !a.startsWith('-')) ? parseRange(args, [1, 1]) : all;
const OUT = 'e2e-out';
const PORT = 5199;
const SIZES = [
  { width: 375, height: 667 },
  { width: 430, height: 932 },
];

const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
/**
 * Уровни — на нескольких страницах сразу (не больше 5 и половины ядер). Страница грузит игру один раз, дальше уровни
 * переключаются внутри игры — так быстрее всего. Размеры экрана чередуются по страницам.
 */
async function pool(items: number[], sizes: typeof SIZES, run: (page: Page, L: number, size: (typeof SIZES)[number]) => Promise<void>) {
  const queue = items.slice();
  const workers = Math.min(5, queue.length, Math.max(1, Math.floor(cpus().length / 2)));
  await Promise.all(Array.from({ length: workers }, async (_, w) => {
    const size = sizes[w % sizes.length];
    let page: Page | null = null;
    for (let L = queue.shift(); L !== undefined; L = queue.shift()) {
      if (!page) {
        page = await open(`level=${L}`, size);
        await ready(page, 'Level');
      } else {
        await page.evaluate((level) => {
          const game = (window as any).game;
          game.scene.getScene('Level').scene.restart({ level });
          game.loop.wake();
        }, L);
        await page.waitForFunction((level) => (window as any).game.scene.getScene('Level').level === level && (window as any).game.scene.isActive('Level'), L);
      }
      await page.waitForTimeout(350);
      await run(page, L, size);
    }
    await page?.context().close();
  }));
}
const errors: string[] = [];
let failed = 0;

async function open(query: string, size: (typeof SIZES)[number], save?: object): Promise<Page> {
  const ctx = await browser.newContext({ viewport: size, locale: 'ru-RU' });
  if (save) await ctx.addInitScript((s) => localStorage.setItem('harvest-loop.save', s), JSON.stringify(save));
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(`${query}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${query}: ${e.message}`));
  await page.goto(`http://localhost:${PORT}/?lang=ru&${query}`);
  return page;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const ready = (page: Page, scene: string) =>
  page.waitForFunction((k) => (window as any).game?.scene.isActive(k) && (window as any).game.scene.getScene(k).children.length > 5, scene, { timeout: 60_000 });

/** Пройти уровень ботом прямо в сцене: логика, события, анимации и окна — как у игрока, без отрисовки кадров. */
const play = (page: Page) =>
  page.evaluate(async () => {
    const game = (window as any).game;
    const { botPlan, botPatient, rng } = await (0, eval)(`import('/src/core/bots.ts')`); // через eval: иначе vite-node подменит import
    game.loop.sleep();
    const level = game.scene.getScene('Level').level;
    let t = performance.now();
    const step = (ms: number) => game.scene.getScene('Level').sys.step((t += ms), ms);
    const plans: [any, number, number?][] = [[botPlan, 1], ...[0.95, 0.8, 0.6, 0.4].flatMap((th) => [17, 34].map((q) => [botPatient, q, th] as [any, number, number]))];
    for (const [bot, seed, thr] of plans) {
      const s = game.scene.getScene('Level');
      const st = { i: 0, r: rng(seed), thr };
      for (let k = 0; k < 9000 && s.G.status === 'play'; k++) {
        bot(s.G, s.lv.E, st);
        step(1000 / 15);
      }
      for (let k = 0; k < 45; k++) step(1000 / 15);
      if (s.G.status === 'win') return { win: true, over: s.over, used: s.G.used, moves: s.G.MV, level };
      s.scene.restart({ level });
      game.scene.processQueue();
      game.scene.update(t, 16);
      for (let k = 0; k < 100 && game.scene.getScene('Level').G === s.G; k++) await new Promise((r) => setTimeout(r, 20));
    }
    return { win: false, over: false, used: 0, moves: 0, level };
  });

try {
  if (shotsOnly) {
    mkdirSync('docs/levels', { recursive: true });
    await pool(wanted, [SIZES[0]], async (page, L) => {
      await sharp(await page.screenshot()).webp({ quality: 72 }).toFile(`docs/levels/${pad(L)}.webp`);
    });
    console.log(`Скриншоты уровней: ${wanted.length} → docs/levels/`);
  } else {
    mkdirSync(OUT, { recursive: true });
    for (const size of SIZES) {
      const page = await open('', size);
      await ready(page, 'Farm');
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${OUT}/farm-${size.width}.png` });
      await page.context().close();
    }
    await pool(wanted, SIZES, async (page, L, size) => {
      await page.screenshot({ path: `${OUT}/level-${pad(L)}.png` });
      const r = await play(page);
      const ok = r.win && r.over && r.used <= (r.moves ?? Infinity);
      if (!ok) failed++;
      if (L === wanted[0]) {
        await page.evaluate(() => (window as any).game.loop.wake());
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${OUT}/win-${pad(L)}.png` });
      }
      console.log(`L${L} ${size.width}×${size.height}: ${ok ? `пройден за ${r.used}` : 'НЕ ПРОЙДЕН'}`);
    });
  }
} finally {
  await browser.close();
  await server.close();
}
for (const e of errors) console.error('консоль:', e);
console.log(`Ошибок в консоли: ${errors.length}, не пройдено: ${failed}`);
process.exit(errors.length || failed ? 1 : 0);
