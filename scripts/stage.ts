// Сцена для картинок и ролика сторов: игра в установленном Google Chrome, время — по команде, кадры рисует видеокарта
// или программная отрисовка. Используют store-shots.ts и promo.ts.
import { chromium, type Browser, type Page } from 'playwright-core';
import { createServer, type ViteDevServer } from 'vite';
import { botPatient, botPlan, sim } from '../src/core/bots';
import type { LevelData } from '../src/core/level';
import type { SaveData } from '../src/state/save';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Size {
  width: number;
  height: number;
  dpr: number;
}

export async function startStage(port: number): Promise<{ server: ViteDevServer; browser: Browser; url: string }> {
  const server = await createServer({ server: { port }, logLevel: 'error' });
  await server.listen();
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
  // Порт занят другой программой — Vite берёт следующий свободный.
  const real = (server.httpServer!.address() as { port: number }).port;
  return { server, browser, url: `http://localhost:${real}/` };
}

/** Открыть игру на английском с сохранением; сцена `scene` готова, дальше кадры только через `run`. */
export async function openGame(browser: Browser, url: string, size: Size, save: SaveData, query: string, scene: string, date?: Date): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.dpr, locale: 'en-US' });
  await ctx.addInitScript((s) => localStorage.setItem('harvest-loop.save', s), JSON.stringify(save));
  const page = await ctx.newPage();
  if (date) await page.clock.setFixedTime(date);
  page.on('pageerror', (e) => console.error('ошибка:', e.message));
  await page.goto(`${url}?lang=en&coach=off${query}`);
  await page.waitForFunction((k) => (window as any).game?.scene.isActive(k) && (window as any).game.scene.getScene(k).children.length > 5, scene, { timeout: 60_000 });
  await page.evaluate(() => {
    const w = window as any;
    w.game.loop.sleep();
    w.hlNow = performance.now();
    w.hlScene = () => ['Level', 'Market', 'Farm'].map((k) => w.game.scene.getScene(k)).find((s: any) => w.game.scene.isActive(s.sys.settings.key));
    /** Прокрутить на ms без отрисовки. */
    w.hlRun = (ms: number, each?: () => void) => {
      for (let k = 0; k < ms; k += 33) {
        w.game.scene.processQueue();
        const s = w.hlScene();
        s.tweens.getDelta = () => 33;
        each?.();
        s.sys.step((w.hlNow += 33), 33);
      }
    };
    w.hlDraw = () => w.game.step((w.hlNow += 1), 1);
  });
  return page;
}

export const run = (page: Page, ms: number) => page.evaluate((ms) => ((window as any).hlRun(ms), (window as any).hlDraw()), ms);

/** Бот, который выигрывает уровень: [порог, зерно]; порог 0 — «по плану». */
export function winner(data: LevelData): [number, number] {
  const all: [number, number][] = [[0, 1], ...[0.95, 0.8, 0.6, 0.4].flatMap((th) => [17, 34].map((q): [number, number] => [th, q]))];
  return all.find(([th, q]) => (th ? sim(data, botPatient, q, th) : sim(data, botPlan)).win) ?? all[0];
}

/** Поставить бота в уровень: `hlBot()` — один ход бота, зовётся на каждом шаге. */
export const addBot = (page: Page, plan: [number, number]) =>
  page.evaluate(async ([thr, seed]) => {
    const w = window as any;
    const { botPlan, botPatient, rng } = await (0, eval)(`import('/src/core/bots.ts')`);
    const s = w.game.scene.getScene('Level');
    const st = { i: 0, r: rng(seed), thr };
    w.hlBot = () => s.G.status === 'play' && (thr ? botPatient : botPlan)(s.G, s.lv.E, st);
  }, plan);
