// npm run store-shots [-- iphone67] — скриншоты для сторов: 6 кадров с английской подписью для каждого устройства →
// artifacts/store/<устройство>/N.png. Кадры — настоящая игра, подпись и рамка — страница в том же браузере (шрифт игры).
import { mkdirSync } from 'node:fs';
import type { Page } from 'playwright-core';
import { DAILY, fromJson, levelData } from '../src/data/levels';
import { dailyIndex } from '../src/data/daily';
import { emptySave } from '../src/state/save';
import { richSave } from './richSave';
import { addBot, openGame, run, startStage, winner, type Size } from './stage';

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Размеры, которые принимают сторы. */
const DEVICES: Record<string, Size> = {
  iphone63: { width: 402, height: 874, dpr: 3 }, // 1206×2622 — этот размер App Store требует
  iphone67: { width: 430, height: 932, dpr: 3 }, // 1290×2796
  iphone65: { width: 414, height: 896, dpr: 3 }, // 1242×2688
  ipad129: { width: 1024, height: 1366, dpr: 2 }, // 2048×2732
  android: { width: 360, height: 640, dpr: 3 }, // 1080×1920
};
const wanted = process.argv.slice(2).filter((a) => a in DEVICES);
const SATURDAY = new Date(2027, 0, 2, 12);

const { server, browser, url } = await startStage(5196);

/** Уровень в разгаре: бот играет seconds секунд. */
async function level(size: Size, query: string, data: Parameters<typeof winner>[0], seconds: number): Promise<Page> {
  const save = richSave();
  save.tractorSkin = 'classic';
  const page = await openGame(browser, url, size, save, query, 'Level', SATURDAY);
  await addBot(page, winner(data));
  await page.evaluate((s) => (window as any).hlRun(s * 1000, (window as any).hlBot), seconds);
  await run(page, 33);
  return page;
}
const farm = () => {
  const save = richSave();
  Object.assign(save, { farmerSeen: 99, coins: 2480, harvest: 316 });
  save.daily = { ...emptySave().daily, day: '2027-01-02', streak: 3 };
  return save;
};

const SHOTS: { text: string; make: (size: Size) => Promise<Page> }[] = [
  { text: 'Send tractors around the field!', make: (s) => level(s, '&level=30', levelData(30), 7) },
  {
    text: 'Grow a cozy farm of your own',
    make: async (s) => {
      const page = await openGame(browser, url, s, farm(), '', 'Farm', SATURDAY);
      await run(page, 1200);
      // Чуть дальше и так, чтобы дом, амбар, курятник и мельница были в кадре.
      await page.evaluate(() => {
        const { world, view } = (window as any).game.scene.getScene('Farm');
        world.zoomAt(view.x + view.w / 2, view.y + view.h / 2, world.scale * 0.8);
        world.centerOn(25.5, 8.4, view.x + view.w / 2, view.y + view.h * 0.5);
      });
      await run(page, 300);
      return page;
    },
  },
  { text: 'New twists every 10 levels', make: (s) => level(s, '&level=66', levelData(66), 5) },
  {
    text: 'A new picture every day',
    make: async (s) => {
      const page = await openGame(browser, url, s, farm(), '', 'Farm', SATURDAY);
      await page.evaluate(() => {
        const g = (window as any).game;
        g.scene.getScene('Farm').scene.start('Level', { daily: '2027-01-02' });
        g.scene.processQueue();
      });
      await addBot(page, winner(fromJson(DAILY[dailyIndex('2027-01-02')])));
      await page.evaluate(() => (window as any).hlRun(1100, (window as any).hlBot));
      await run(page, 33);
      return page;
    },
  },
  {
    text: 'Collect tractors you love',
    make: async (s) => {
      const page = await openGame(browser, url, s, farm(), '', 'Farm', SATURDAY);
      await run(page, 900);
      await page.evaluate(() => {
        const f = (window as any).game.scene.getScene('Farm');
        f.garageBtn.emit('pointerdown', { x: 0, y: 0 });
        f.garageBtn.emit('pointerup', { x: 0, y: 0 });
      });
      await run(page, 1200);
      return page;
    },
  },
  {
    text: 'Load up at the Market',
    make: async (s) => {
      const page = await openGame(browser, url, s, farm(), '', 'Farm', SATURDAY);
      await page.evaluate(() => {
        const w = window as any;
        w.game.scene.getScene('Farm').scene.start('Market', { stage: 6 });
        w.game.scene.processQueue();
        const m = w.game.scene.getScene('Market');
        let k = 0;
        w.hlRun(5000, () => ++k % 26 === 0 && m.G.freeDock() >= 0 && m.G.lanes.some((l: any) => l.length) && m.send(m.G.lanes.findIndex((l: any) => l.length && !m.G.docks.some((d: any) => d?.c === l[0].c))));
      });
      await run(page, 33);
      return page;
    },
  },
];

/** Подпись сверху, кадр игры ниже — с рамкой и скруглением, низ уходит за край. */
async function frame(size: Size, png: Buffer, text: string, path: string) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.dpr });
  const page = await ctx.newPage();
  await page.goto(`${url}favicon.png`);
  const top = Math.round(size.height * 0.17);
  const w = Math.round(size.width * 0.86);
  await page.evaluate(
    async ({ top, w, text, img, big }) => {
      const font = new FontFace('Shot', `url(/node_modules/@fontsource/nunito/files/nunito-latin-900-normal.woff2)`, { weight: '900' });
      await font.load();
      const root = document.documentElement;
      const html = document.implementation.createHTMLDocument('');
      html.body.innerHTML = `<div style="position:fixed;inset:0;background:radial-gradient(circle at 50% 0,#ffe08a,#8ccf3f 62%);overflow:hidden;text-align:center">
        <div style="height:${top}px;display:flex;align-items:center;justify-content:center;padding:0 5%;font:900 ${big}px/1.12 Shot;color:#fffaf0;-webkit-text-stroke:${big / 5}px #4a2e1b;paint-order:stroke fill;text-wrap:balance">${text}</div>
        <img style="width:${w}px;border:${Math.round(w * 0.018)}px solid #8a5a2b;border-radius:${Math.round(w * 0.07)}px;box-shadow:0 12px 40px #0005;box-sizing:border-box" src="${img}"></div>`;
      // Страница открыта как SVG — заменяем корень на HTML.
      document.replaceChild(document.adoptNode(html.documentElement), root);
      document.fonts.add(font);
      await document.querySelector('img')!.decode();
    },
    { top, w, text, img: `data:image/png;base64,${png.toString('base64')}`, big: Math.round(Math.min(size.width * 0.088, size.height * 0.055)) },
  );
  await page.screenshot({ path });
  await ctx.close();
}

try {
  for (const [name, size] of Object.entries(DEVICES)) {
    if (wanted.length && !wanted.includes(name)) continue;
    mkdirSync(`artifacts/store/${name}`, { recursive: true });
    for (const [i, s] of SHOTS.entries()) {
      const page = await s.make(size);
      const png = await page.screenshot();
      await page.context().close();
      await frame(size, png, s.text, `artifacts/store/${name}/${i + 1}.png`);
    }
    console.log(`✓ ${name}: ${size.width * size.dpr}×${size.height * size.dpr}, ${SHOTS.length} шт.`);
  }
} finally {
  await browser.close();
  await server.close();
}
