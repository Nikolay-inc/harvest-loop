// npm run perf — нагрузка на кадр: обращения к видеокарте (draw calls), время логики и вес первой загрузки.
// Настоящие кадры в секунду меряются только на телефоне; здесь — числа, по которым видно, что стало тяжелее.
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';
import { shopItemsAt } from '../src/data/buildings';
import { emptySave } from '../src/state/save';

/* eslint-disable @typescript-eslint/no-explicit-any */
const server = await createServer({ server: { port: 5195 }, logLevel: 'error' });
await server.listen();
const PORT = (server.httpServer!.address() as { port: number }).port;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
setTimeout(() => process.exit(1), 80_000).unref();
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
