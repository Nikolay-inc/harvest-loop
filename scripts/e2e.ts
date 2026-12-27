// npm run e2e [-- 1-30 | 5 7] — Playwright-бот: поднимает игру, проходит уровни на экране ботом «по плану» (или
// «терпеливым»), снимает ферму и уровни, падает при любой ошибке в консоли или непройденном уровне.
//   --skin=<модель>  вместе с --mid: поезда выбранной модели тракторов
//   --mid    только снимок середины уровня (бот играет 6 с) в e2e-out/mid-NNN.png
//   --undo   «Отменить ход» и «Начать заново»: после отмены экран такой же, как до выезда, и уровень проходится
//   --shots  только скриншоты уровней в docs/levels/NNN.webp (без прохождения; без номеров — первые 300)
// Браузер — установленный Google Chrome (playwright-core ничего не скачивает). Скриншоты проверки — e2e-out/ (не в git).
import { mkdirSync } from 'node:fs';
import { cpus } from 'node:os';
import { chromium, type Page } from 'playwright-core';
import sharp from 'sharp';
import { createServer } from 'vite';
import { botPatient, botPlan, sim } from '../src/core/bots';
import { LEVELS, levelData, loadAllLevels } from '../src/data/levels';
import { pad, parseRange } from './levelsIO';

const args = process.argv.slice(2).filter((a) => a !== '--');
const shotsOnly = args.includes('--shots');
await loadAllLevels();
const all = Object.keys(LEVELS).map(Number).sort((a, b) => a - b);
const wanted = args.some((a) => !a.startsWith('-')) ? parseRange(args, [1, 1]) : all.filter((L) => !shotsOnly || L <= 300);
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

/** Ходы с отменой прямо в сцене: что видно на экране до выезда и после отмены, должно совпасть. */
const undoRun = (page: Page, L: number) =>
  page.evaluate(async (L) => {
    const game = (window as any).game;
    const { rng } = await (0, eval)(`import('/src/core/bots.ts')`);
    game.loop.sleep();
    const s = game.scene.getScene('Level');
    let t = performance.now();
    (window as any).hlDelta = 1000 / 15;
    const step = (n: number) => { for (let k = 0; k < n; k++) s.sys.step((t += 1000 / 15), 1000 / 15); };
    const r = rng(L);
    // Экран по правилам обязан совпасть с логикой: грядки, стога, дольки, двор, груз под навесом, ходы, урожай.
    const look = () => JSON.stringify({
      crops: s.field.crops.map((row: any[]) => row.map((o) => (o ? 1 : 0)).join('')), hay: s.field.hay.map((row: any[]) => row.map((o) => (o ? 1 : 0)).join('')),
      cut: s.field.crops.flat().filter((o: any) => o?.getData('label')).map((o: any) => o.getData('label').text),
      yard: [...s.yardViews.keys()].sort(), shed: [...s.shedUnits.keys()], gate: !!s.gateArt, moves: s.hud.moves.text, shedText: s.hud.shed.text, road: s.hud.road.text,
      fill: [...s.G.yard.values(), ...s.G.ring, ...s.G.shed].map((q: any) => [q.id, s.fills(q).map((l: any) => [l.n, l.pumpkin ?? 0])]).sort(),
      left: s.G.left, stars: s.G.stars(), harvest: s.harvest.label?.text ?? s.delivered,
    });
    const bad: string[] = [];
    let checked = 0;
    for (let k = 0; k < 40 && s.G.status === 'play' && checked < 8; k++) {
      // Перед сравнением всё долетело: ждём, пока на дороге пусто.
      for (let q = 0; q < 60 && !s.G.idle() && s.G.status === 'play'; q++) step(5);
      step(30);
      if (s.G.status !== 'play') break;
      const was = look();
      const list = s.G.freeList().filter((q: any) => s.G.room(q));
      if (s.G.shed.length && (r() < 0.4 || !list.length)) s.G.launchShed(0);
      else if (list.length) s.G.launchTrain(list[Math.floor(r() * list.length)]);
      else break;
      step(4 + Math.floor(r() * 60));
      if (s.G.status !== 'play') break;
      s.undoMove();
      step(20);
      const now = look();
      if (now !== was) bad.push(`${was} → ${now}`);
      checked++;
      const again = s.G.freeList().filter((q: any) => s.G.room(q))[0];
      if (again) s.G.launchTrain(again);
    }
    return { checked, bad };
  }, L);

try {
  if (shotsOnly) {
    mkdirSync('docs/levels', { recursive: true });
    await pool(wanted, [SIZES[0]], async (page, L) => {
      await frames(page);
      await sharp(await page.screenshot()).webp({ quality: 72 }).toFile(`docs/levels/${pad(L)}.webp`);
    });
    console.log(`Скриншоты уровней: ${wanted.length} → docs/levels/`);
  } else if (args.includes('--undo')) {
    mkdirSync(OUT, { recursive: true });
    await pool(wanted, SIZES, async (page, L, size) => {
      const r = await undoRun(page, L);
      const ok = r.checked > 1 && !r.bad.length;
      if (!ok) failed++;
      console.log(`L${L} ${size.width}×${size.height}: отмен ${r.checked}${r.bad.length ? `, не совпало: ${r.bad[0]}` : ''}`);
      const w = await play(page, L);
      if (!w.win) failed++;
    });
    // Кнопки — настоящей мышью.
    for (const size of SIZES) {
      const page = await open('level=12', size);
      await ready(page, 'Level');
      const at = (name: string) => page.evaluate((n) => {
        const s = (window as any).game.scene.getScene('Level');
        const find = (list: any[]): any => { for (const o of list) { if (o.name === n) return o; const q = o.list && find(o.list); if (q) return q; } return null; };
        const o = find(s.children.list);
        const m = o.getWorldTransformMatrix();
        const c = s.cameras.main;
        const k = s.game.canvas.getBoundingClientRect().width / s.scale.width;
        return { x: ((m.tx - c.worldView.x) * c.zoom + c.x) * k, y: ((m.ty - c.worldView.y) * c.zoom + c.y) * k };
      }, name);
      // Кнопка появляется вместе с окном: ждём её и конца анимации, а не время — машина бывает занята.
      const tap = async (name: string) => {
        await page.waitForFunction((n) => {
          const s = (window as any).game.scene.getScene('Level');
          const has = (list: any[]): boolean => list.some((o) => o.name === n || (o.list && has(o.list)));
          return s?.sys.isActive() && has(s.children.list);
        }, name, { timeout: 15000 });
        await page.waitForTimeout(500);
        const p = await at(name);
        await page.mouse.click(p.x, p.y);
        await page.waitForTimeout(700);
      };
      const used = () => page.evaluate(() => (window as any).game.scene.getScene('Level').G.used as number);
      await page.evaluate(() => { const s = (window as any).game.scene.getScene('Level'); s.G.launchTrain(s.G.freeList()[0]); });
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${OUT}/undo-before-${size.width}.png` });
      const one = await used();
      await tap('undo');
      const zero = await used();
      await page.screenshot({ path: `${OUT}/undo-after-${size.width}.png` });
      await page.evaluate(() => { const s = (window as any).game.scene.getScene('Level'); s.G.launchTrain(s.G.freeList()[0]); s.boosted = true; });
      await page.waitForTimeout(400);
      await tap('restart');
      await page.screenshot({ path: `${OUT}/restart-${size.width}.png` });
      await tap('restart_no');
      const kept = await used();
      await tap('restart');
      await tap('restart_yes');
      await page.waitForFunction(() => (window as any).game.scene.getScene('Level').G?.used === 0, null, { timeout: 15000 });
      const fresh = await used();
      const ok = one === 1 && zero === 0 && kept === 1 && fresh === 0;
      if (!ok) failed++;
      console.log(`${size.width}: кнопки — ${ok ? 'ок' : [one, zero, kept, fresh]}`);
      await page.context().close();
    }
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
