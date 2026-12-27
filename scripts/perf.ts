// npm run perf — нагрузка на кадр: обращения к видеокарте (draw calls), время логики и вес первой загрузки.
// Настоящие кадры в секунду меряются только на телефоне; здесь — числа, по которым видно, что стало тяжелее.
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { shopItemsAt } from '../src/data/buildings';
import { emptySave, type SaveData } from '../src/state/save';
import { richSave } from './richSave';

/* eslint-disable @typescript-eslint/no-explicit-any */
const server = await createServer({ server: { port: 5195 }, logLevel: 'error' });
await server.listen();
const PORT = (server.httpServer!.address() as { port: number }).port;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
setTimeout(() => process.exit(1), 150_000).unref();
/** Слабый телефон: процессор медленнее в столько раз. */
const SLOWDOWN = 6;
/**
 * Развитая ферма на слабом профиле: карта едет под пальцем, кадры настоящие. Время кадра — работа процессора (логика и
 * отрисовка), кадров в секунду — сколько успевает показать.
 */
async function weak() {
  const all = (d: SaveData): SaveData => ({ ...d, level: 300, unlocksSeenLevel: 300, shopSeen: shopItemsAt(300), plots: d.plots.map(() => true) });
  const fast = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--enable-gpu', '--mute-audio'] });
  try {
    for (const [name, save, zoom] of [['развитая ферма', richSave(), 0.86], ['развитая, мельче всего', richSave(), 0.7], ['открыты все участки', all(richSave()), 0.7]] as const) {
      const ctx = await fast.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 });
      await ctx.addInitScript((s) => localStorage.setItem('harvest-loop.save', s), JSON.stringify({ ...save, flags: { ...save.flags, farm_tour: true } }));
      const page = await ctx.newPage();
      await page.goto(`http://localhost:${PORT}/?lang=ru&coach=off`);
      await page.waitForFunction(() => (window as any).game?.scene.isActive('Farm') && (window as any).game.scene.getScene('Farm').world, null, { timeout: 40_000 });
      await page.waitForTimeout(1500);
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });
      const r = await page.evaluate(async (zoom) => {
        const g = (window as any).game;
        const w = g.scene.getScene('Farm').world;
        w.zoomAt(540, 960, zoom);
        const old = g.step.bind(g);
        const ms: number[] = [];
        let k = 0;
        g.loop.callback = (t: number, d: number) => {
          const at = performance.now();
          w.pan(Math.sin(k / 40) * 22, Math.cos(k / 31) * 12);
          k++;
          old(t, d);
          ms.push(performance.now() - at);
        };
        const from = performance.now();
        await new Promise((ok) => setTimeout(ok, 6000));
        const span = performance.now() - from;
        ms.sort((a, b) => a - b);
        const count = (o: any): number => (o.list ?? []).reduce((n: number, c: any) => n + 1 + count(c), 0);
        return { fps: (ms.length * 1000) / span, mid: ms[ms.length >> 1], p95: ms[Math.floor(ms.length * 0.95)], shown: w.root.list.filter((o: any) => o.visible).length, objects: count(w.root) };
      }, zoom);
      console.log(`${name} (процессор ×${SLOWDOWN} медленнее): ${r.fps.toFixed(0)} кадров/с, кадр ${r.mid.toFixed(1)} мс, 95 % — до ${r.p95.toFixed(1)} мс, на экране ${r.shown} из ${r.objects} объектов`);
      await ctx.close();
    }
  } finally {
    await fast.close();
  }
}
const LIMIT = 60;
let bad = 0;
try {
  for (const [name, key, query] of [['ферма', 'Farm', ''], ['уровень 1', 'Level', '&level=1'], ['уровень 90', 'Level', '&level=90'], ['уровень 140', 'Level', '&level=140']]) {
    const ctx = await b.newContext({ viewport: { width: 375, height: 667 } });
    await ctx.addInitScript((s) => localStorage.setItem('harvest-loop.save', s), JSON.stringify({ ...emptySave(), level: 140, unlocksSeenLevel: 140, shopSeen: shopItemsAt(140) }));
    const page = await ctx.newPage();
    await page.goto(`http://localhost:${PORT}/?lang=ru&coach=off${query}`);
    await page.waitForFunction((k) => (window as any).game?.scene.isActive(k) && (window as any).game.scene.getScene(k).children.length > 5, key, { timeout: 40_000 });
    const r = await page.evaluate((key) => {
      const g = (window as any).game;
      g.loop.sleep();
      const gl = g.renderer.gl;
      let calls = 0;
      for (const f of ['drawArrays', 'drawElements']) {
        const old = gl[f].bind(gl);
        gl[f] = (...a: any[]) => (calls++, old(...a));
      }
      let now = performance.now();
      g.step((now += 16), 16);
      calls = 0;
      g.step((now += 16), 16);
      const s = g.scene.getScene(key);
      const t = performance.now();
      for (let i = 0; i < 200; i++) s.sys.step((now += 16), 16);
      return { calls, ms: (performance.now() - t) / 200, objects: s.children.length };
    }, key);
    if (r.calls > LIMIT) bad++;
    console.log(`${name}: обращений ${r.calls} (до ${LIMIT}), логика ${r.ms.toFixed(2)} мс, объектов ${r.objects}`);
    await ctx.close();
  }
  await weak();
} finally {
  await b.close();
  await server.close();
}
if (existsSync('dist')) {
  let raw = 0;
  let net = 0;
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else {
        raw += statSync(p).size;
        // Шрифты и языки берутся по мере надобности; картинки, код и стили — сразу.
        if (/\.(js|css|html)$/.test(f)) net += gzipSync(readFileSync(p)).length;
        else if (f.endsWith('.webp')) net += statSync(p).size;
      }
    }
  };
  walk('dist');
  console.log(`сборка ${(raw / 1e6).toFixed(1)} МБ, первая загрузка около ${(net / 1e6).toFixed(1)} МБ (4G, 10 Мбит/с: ${((net * 8) / 1e7).toFixed(1)} с)`);
}
process.exit(bad ? 1 : 0);
