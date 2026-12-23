// npm run e2e [-- 1-30 | 5 7] — Playwright-бот: поднимает игру, проходит уровни на экране ботом «по плану» (или
// «терпеливым»), снимает ферму и уровни, падает при любой ошибке в консоли или непройденном уровне.
//   --skin=<модель>  вместе с --mid: поезда выбранной модели тракторов
//   --mid    только снимок середины уровня (бот играет 6 с) в e2e-out/mid-NNN.png
//   --shots  только скриншоты уровней в docs/levels/NNN.webp (без прохождения)
// Браузер — установленный Google Chrome (playwright-core ничего не скачивает). Скриншоты проверки — e2e-out/ (не в git).
import { mkdirSync } from 'node:fs';
import { cpus } from 'node:os';
import { chromium, type Page } from 'playwright-core';
import sharp from 'sharp';
import { createServer } from 'vite';
import { botPatient, botPlan, sim } from '../src/core/bots';
import { LEVELS, levelData } from '../src/data/levels';
import { pad, parseRange } from './levelsIO';

const args = process.argv.slice(2).filter((a) => a !== '--');
const shotsOnly = args.includes('--shots');
const all = Object.keys(LEVELS).map(Number).sort((a, b) => a - b);
const wanted = args.some((a) => !a.startsWith('-')) ? parseRange(args, [1, 1]) : all;
const OUT = 'e2e-out';
const SIZES = [
  { width: 375, height: 667 },
  { width: 430, height: 932 },
];

const server = await createServer({ server: { port: 5199 }, logLevel: 'error' });
await server.listen();
/** Порт занят другой программой — Vite берёт следующий свободный. */
const PORT = (server.httpServer!.address() as { port: number }).port;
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
        // Дальше кадры — только по команде: программная отрисовка съедает почти всё время прогона.
        // Твины Phaser идут по настоящим часам — здесь они идут по шагам сцены (hlDelta), иначе бот их обгоняет.
        await page.evaluate(() => {
          const game = (window as any).game;
          game.loop.sleep();
          game.scene.getScene('Level').tweens.getDelta = () => (window as any).hlDelta ?? 16;
        });
      } else {
        await page.evaluate((level) => {
          const game = (window as any).game;
          game.scene.getScene('Level').scene.restart({ level });
          for (let i = 0; i < 3; i++) game.scene.update(performance.now(), 16);
        }, L);
        await page.waitForFunction((level) => (window as any).game.scene.getScene('Level').level === level && (window as any).game.scene.isActive('Level'), L);
      }
      await run(page, L, size);
    }
    await page?.context().close();
  }));
}
/** --skin=monster — модель тракторов для снимка --mid. */
const skin = args.find((a) => a.startsWith('--skin='))?.slice(7);
const errors: string[] = [];
let failed = 0;

async function open(query: string, size: (typeof SIZES)[number], save?: object): Promise<Page> {
  const ctx = await browser.newContext({ viewport: size, locale: 'ru-RU' });
  if (save) await ctx.addInitScript((s) => localStorage.setItem('harvest-loop.save', s), JSON.stringify(save));
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(`${query}: ${m.text()}`));
  page.on('pageerror', (e) => errors.push(`${query}: ${e.message}`));
  await page.goto(`http://localhost:${PORT}/?lang=ru&coach=off&${query}`, { timeout: 90_000 });
  return page;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const ready = (page: Page, scene: string) =>
  page.waitForFunction((k) => (window as any).game?.scene.isActive(k) && (window as any).game.scene.getScene(k).children.length > 5, scene, { timeout: 60_000 });

/** Прокрутить анимации на ms вперёд без отрисовки и нарисовать один кадр. */
const frames = (page: Page, ms = 400) =>
  page.evaluate((ms) => {
    const game = (window as any).game;
    const t = performance.now();
    (window as any).hlDelta = 33;
    for (let k = 0; k < ms; k += 33) game.scene.getScene('Level').sys.step(t + k, 33);
    game.step(t + ms, 16);
  }, ms);

const THR = [0.95, 0.8, 0.6, 0.4];
/** Боты по порядку: [порог, зерно], порог 0 — «по плану». Первым — тот, кто выигрывает в расчёте без экрана. */
function plansFor(L: number): [number, number][] {
  const all: [number, number][] = [[0, 1], ...THR.flatMap((th) => [17, 34].map((q): [number, number] => [th, q]))];
  const data = levelData(L);
  const best = all.find(([th, q]) => (th ? sim(data, botPatient, q, th) : sim(data, botPlan)).win);
  return best ? [best, ...all.filter((p) => p !== best)] : all;
}

/** Пройти уровень ботом прямо в сцене: логика, события, анимации и окна — как у игрока, без отрисовки кадров. */
const play = (page: Page, L: number, seconds = 0) =>
  page.evaluate(async ({ plans, seconds }) => {
    const game = (window as any).game;
    const { botPlan, botPatient, rng } = await (0, eval)(`import('/src/core/bots.ts')`); // через eval: иначе vite-node подменит import
    game.loop.sleep();
    const level = game.scene.getScene('Level').level;
    let t = performance.now();
    (window as any).hlDelta = 1000 / 15;
    const step = (ms: number) => game.scene.getScene('Level').sys.step((t += ms), ms);
    for (const [thr, seed] of plans) {
      const bot = thr ? botPatient : botPlan;
      const s = game.scene.getScene('Level');
      const st = { i: 0, r: rng(seed), thr };
      for (let k = 0; k < 9000 && s.G.status === 'play'; k++) {
        bot(s.G, s.lv.E, st);
        step(1000 / 15);
        if (seconds && k > seconds * 15) return { win: false, over: false, used: s.G.used, moves: s.G.MV, level };
      }
      for (let k = 0; k < 45; k++) step(1000 / 15);
      if (s.G.status === 'win') return { win: true, over: s.over, used: s.G.used, moves: s.G.MV, level };
      s.scene.restart({ level });
      game.scene.processQueue();
      game.scene.update(t, 16);
      for (let k = 0; k < 100 && game.scene.getScene('Level').G === s.G; k++) await new Promise((r) => setTimeout(r, 20));
    }
    return { win: false, over: false, used: 0, moves: 0, level };
  }, { plans: plansFor(L), seconds });

try {
  if (shotsOnly) {
    mkdirSync('docs/levels', { recursive: true });
    await pool(wanted, [SIZES[0]], async (page, L) => {
      await frames(page);
      await sharp(await page.screenshot()).webp({ quality: 72 }).toFile(`docs/levels/${pad(L)}.webp`);
    });
    console.log(`Скриншоты уровней: ${wanted.length} → docs/levels/`);
  } else if (args.includes('--mid')) {
    mkdirSync(OUT, { recursive: true });
    await pool(wanted, [SIZES[0]], async (page, L) => {
      if (skin) {
        await page.evaluate(async ({ skin, L }) => {
          const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
          SaveService.update((d: any) => (d.tractorsOwned.push(skin), (d.tractorSkin = skin)));
          const game = (window as any).game;
          const s = game.scene.getScene('Level');
          const old = s.G;
          s.scene.restart({ level: L });
          for (let k = 0; k < 100 && s.G === old; k++) {
            game.scene.processQueue();
            await new Promise((r) => setTimeout(r, 20));
          }
        }, { skin, L });
      }
      await play(page, L, 6);
      await frames(page, 33);
      await page.screenshot({ path: `${OUT}/mid-${pad(L)}.png` });
    });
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
      const t0 = Date.now();
      const r = await play(page, L);
      const ms = Date.now() - t0;
      const ok = r.win && r.over && r.used <= (r.moves ?? Infinity);
      if (!ok) failed++;
      if (L === wanted[0]) {
        await frames(page, 900);
        await page.screenshot({ path: `${OUT}/win-${pad(L)}.png` });
      }
      console.log(`L${L} ${size.width}×${size.height}: ${ok ? `пройден за ${r.used}` : 'НЕ ПРОЙДЕН'} (${ms} мс)`);
    });
  }
} finally {
  await browser.close();
  await server.close();
}
for (const e of errors) console.error('консоль:', e);
console.log(`Ошибок в консоли: ${errors.length}, не пройдено: ${failed}`);
process.exit(errors.length || failed ? 1 : 0);
