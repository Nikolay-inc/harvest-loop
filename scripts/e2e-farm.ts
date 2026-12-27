// npm run e2e-farm — ферма мышью, как игрок: сбор грядок, посадка, покупка курятника, перетаскивание, склад, отмена,
// участок, районы; скриншоты — e2e-out/farm-*.png. Падает при ошибке в консоли или если сохранение не то, что ждали.
//   --items  только лист всех предметов каталога (картинки или рисунок кодом) → e2e-out/items.png
//   --skins  только 12 моделей тракторов → e2e-out/skins.png
import { copyFileSync, mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';
import sharp from 'sharp';
import { createServer } from 'vite';
import { solve, type MarketData } from '../src/core/market';
import { def, ITEM_TYPES, shopItemsAt } from '../src/data/buildings';
import { MAP_COLS, MAP_ROWS, PLOT_LEVELS } from '../src/farm/map';
import { xpFor } from '../src/farm/farm';
import { BARN, GOODS, PRICE, STALL, type Good } from '../src/data/goods';
import { dailyGood } from '../src/farm/chain';
import { dayKey } from '../src/data/quests';
import { TRACTOR_IDS } from '../src/data/tractors';
import { LANES, PASS } from '../src/data/pass';
import { emptySave, type SaveData } from '../src/state/save';
import { LANGS } from '../src/i18n';
import { richSave } from './richSave';

const OUT = 'e2e-out';
const SIZES = [
  { width: 375, height: 667 },
  { width: 430, height: 932 },
];
mkdirSync(OUT, { recursive: true });
mkdirSync('artifacts/e2e', { recursive: true });
const server = await createServer({ server: { port: 5198 }, logLevel: 'error' });
await server.listen();
/** Порт занят другой программой — Vite берёт следующий свободный. */
const PORT = (server.httpServer!.address() as { port: number }).port;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const errors: string[] = [];

/* eslint-disable @typescript-eslint/no-explicit-any */
async function open(size: (typeof SIZES)[number], save: SaveData, lang = 'ru', query = '&coach=off', date?: Date, chrome = browser, safe = ''): Promise<Page> {
  // Подарок за вход уже взят: окно не мешает остальным проверкам.
  if (!date) save = { ...save, daily: { ...save.daily, day: dayKey(Date.now()), streak: 1 } };
  // Карточка «Новое на ферме» и метки «NEW» — только в своей части (unlocks).
  if (!query.includes('&unlocks')) save = { ...save, unlocksSeenLevel: save.level, shopSeen: shopItemsAt(save.level) };
  const ctx = await chrome.newContext({ viewport: size, locale: 'ru-RU' });
  await ctx.addInitScript((s) => localStorage.setItem('harvest-loop.save', s), JSON.stringify(save));
  // Вырез и полоска «домой», CSS-точки: «верх,право,низ,лево» — тем же путём, что отступы Android.
  if (safe) await ctx.addInitScript((v) => { (window as any).AndroidInsets = { get: () => v }; }, safe);
  const page = await ctx.newPage();
  if (date) await page.clock.setFixedTime(date);
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await page.goto(`http://localhost:${PORT}/?lang=${lang}${query}${query.includes('rc=') ? '' : '&rc=build_time_mult:0'}`, { timeout: 90_000 });
  await page.waitForFunction(() => (window as any).game?.scene.isActive('Farm') && (window as any).game.scene.getScene('Farm').playBtn, null, { timeout: 60_000 });
  // Кадры — только по команде: программная отрисовка съедает почти всё время. Твины идут по шагам сцены.
  await page.evaluate(() => {
    const game = (window as any).game;
    game.loop.sleep();
    game.scene.getScene('Farm').tweens.getDelta = () => 33;
    (window as any).hlNow = performance.now();
  });
  await go(page, 400);
  return page;
}
/** Прокрутить сцену на ms вперёд без отрисовки. */
const go = (page: Page, ms: number) =>
  page.evaluate((ms) => {
    const w = window as any;
    for (let k = 0; k < ms; k += 33) w.game.scene.getScene('Farm').sys.step((w.hlNow += 33), 33);
  }, ms);
const state = (page: Page): Promise<SaveData> => page.evaluate(() => JSON.parse(JSON.stringify((window as any).game.scene.getScene('Farm').save)));
/** Точка экрана (CSS px) для клетки карты. */
const cell = (page: Page, x: number, y: number) =>
  page.evaluate(([x, y]) => {
    const g = (window as any).game;
    const s = g.scene.getScene('Farm');
    const p = s.world.toScreen(x * 132, y * 132);
    const cam = s.cameras.main;
    const k = g.canvas.getBoundingClientRect().width / g.scale.width;
    return { x: ((p.x - cam.worldView.x) * cam.zoom) * k, y: ((p.y - cam.worldView.y) * cam.zoom) * k };
  }, [x, y]);
/** Точка экрана для координат раскладки. */
const ui = (page: Page, find: string) =>
  page.evaluate((find) => {
    const g = (window as any).game;
    const s = g.scene.getScene('Farm');
    const o = (0, eval)(`(s) => ${find}`)(s);
    const m = o.getWorldTransformMatrix();
    const cam = s.cameras.main;
    const k = g.canvas.getBoundingClientRect().width / g.scale.width;
    return { x: (m.tx - cam.worldView.x) * cam.zoom * k, y: (m.ty - cam.worldView.y) * cam.zoom * k };
  }, find);
/** Верхний объект под пальцем Phaser ищет по последнему нарисованному кадру — рисуем его перед нажатием. */
const draw = (page: Page) => page.evaluate(() => (window as any).game.step(((window as any).hlNow += 16), 16));
const click = async (page: Page, p: { x: number; y: number }, wait = 450) => {
  await draw(page);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await go(page, 60);
  await page.mouse.up();
  await go(page, wait);
};
/** Кнопка по подписи — в открытом окне или на экране. */
const label = (page: Page, text: string) =>
  ui(page, `(() => { const hit = []; const walk = (o) => { if (o.visible === false) return; if (o.text === ${JSON.stringify(text)}) hit.push(o); (o.list || []).forEach(walk); }; s.children.list.forEach(walk); return hit[hit.length - 1].parentContainer; })()`);
const drag = async (page: Page, a: { x: number; y: number }, b: { x: number; y: number }, long = false) => {
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await go(page, 80);
  if (long) await go(page, 500);
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 5 });
  await page.mouse.move(b.x, b.y, { steps: 5 });
  await go(page, 120);
  await page.mouse.up();
  await go(page, 400);
};
/** Объект открытого окна по имени (setName). */
const named = (name: string) =>
  `(() => { let hit = null; const walk = (o) => { if (o.name === ${JSON.stringify(name)}) hit = o; (o.list || []).forEach(walk); }; s.children.list.forEach(walk); return hit; })()`;
/** Подписи окна, которые вышли за край экрана. */
const outside = () => {
  const s = (window as any).game.scene.getScene('Farm');
  const hit: string[] = [];
  const walk = (o: any, shown: boolean) => {
    if (!shown || o.visible === false || o === s.world.root) return;
    if (o.type === 'Text' && o.text.trim()) {
      const b = o.getBounds();
      if (b.left < s.view.x - 1 || b.right > s.view.x + s.view.w + 1) hit.push(o.text);
    }
    (o.list || []).forEach((c: any) => walk(c, shown));
  };
  s.children.list.forEach((o: any) => walk(o, true));
  return hit;
};
/** Подписи, которые заходят на рамку своей кнопки: до края должно оставаться хотя бы пятая часть её высоты. */
const onBorder = () => {
  const s = (window as any).game.scene.getScene('Farm');
  const hit: string[] = [];
  const walk = (o: any, btn: any) => {
    if (o.visible === false || o === s.world.root) return;
    const own = typeof o.setLabel === 'function' ? o : btn;
    if (o.type === 'Text' && own && o.text.trim()) {
      const [b, m] = [o.getBounds(), own.getWorldTransformMatrix()];
      const [half, pad] = [(own.width / 2) * m.scaleX, own.height * 0.2 * m.scaleX];
      if (b.left < m.tx - half + pad || b.right > m.tx + half - pad) hit.push(`${o.text} (${Math.round(b.left - m.tx + half)} / ${Math.round(m.tx + half - b.right)})`);
    }
    (o.list || []).forEach((c: any) => walk(c, own));
  };
  s.children.list.forEach((o: any) => walk(o, null));
  return hit;
};
/** Часть прогона: `-- basic`, `beds`, `rewards`, `land`, `map`, `edges`, `frames`, `scroll`, `truck`, `chest`, `unlocks`, `screens`, `developed`, `chain`, `progress`, `store`, `pass`, `daily`, `langs`, `fail`, `canvas`, `load`, `qps`; без имени — всё. */
const part = process.argv.slice(2).find((a) => !a.startsWith('--'));
const only = (name: string) => (part && part !== name ? [] : SIZES);
let checks = 0;
function expect(ok: boolean, what: string) {
  checks++;
  if (!ok) errors.push(`не выполнено: ${what}`);
  console.log(`${ok ? '✓' : '✗'} ${what}`);
}
const shot = async (page: Page, name: string) => {
  await draw(page);
  await page.screenshot({ path: `${OUT}/farm-${name}.png` });
};

/** Вся карта одной картинкой, новый игрок: стартовые участки открыты → docs/map-wide.png. */
async function wholeMap() {
  const page = await open({ width: 1800, height: 1130 }, { ...emptySave(), level: 1 });
  await page.evaluate(() => {
    const s = (window as any).game.scene.getScene('Farm');
    const W = s.world;
    const c = s.cameras.main.worldView;
    W.view = { x: c.x, y: c.y, w: c.width, h: c.height };
    for (const o of s.children.list) if (o !== W.root && o.depth > -40) o.setVisible(false);
    W.backdrop();
    const k = Math.min(c.width / (50 * 132), c.height / (30 * 132));
    W.set(c.x + c.width / 2 - 24 * 132 * k, c.y + c.height / 2 - 13 * 132 * k, k);
  });
  await draw(page);
  await sharp(await page.screenshot()).png({ palette: true, quality: 90 }).toFile('docs/map-wide.png');
  await page.context().close();
}

/**
 * Каждый предмет стоит внутри своих клеток. Рамку считаем по самим пикселям кадра: предмет рисуется на чёрном и на белом,
 * разница даёт прозрачность, мягкая тень (меньше 0,35) не в счёт. Заодно — раскадровка docs/footprints.png.
 */
async function footprints() {
  const page = await open({ width: 1000, height: 1100 }, { ...emptySave(), level: 300, farmerSeen: 99, buildings: [], plots: PLOT_LEVELS.map(() => true) });
  const types = ITEM_TYPES.filter((t) => !['path', 'fence'].includes(def(t).kind));
  await page.evaluate(() => {
    const s = (window as any).game.scene.getScene('Farm');
    s.enterBuild();
    s.world.zoomAt(540, 960, 1);
    s.world.centerOn(24, 6, 540, 960);
    // Раз в секунду ферма сверяется с сохранением — здесь предметы ставим сами.
    s.world.syncFor = s.world.sync.bind(s.world);
    s.world.sync = () => {};
  });
  await go(page, 500);
  const bad: string[] = [];
  const tiles: { png: Buffer; name: string }[] = [];
  for (const t of types) {
    const kind = def(t).kind;
    // Уровень 3 — постройка чуть крупнее и с флажками: клеток столько же.
    for (const lv of kind === 'deco' || kind === 'bed' ? [1] : [1, 3]) {
      const r = await page.evaluate(
        ({ t, lv, n }) => {
          const w = window as any;
          const [g, s] = [w.game, w.game.scene.getScene('Farm')];
          const W = s.world;
          W.syncFor({ ...s.save, buildings: [{ id: 'x1', type: t, x: 23, y: 6, lv, t0: 0 }] }, Date.now());
          const root = W.sprite('x1');
          const gl = g.renderer.gl as WebGLRenderingContext;
          const [bw, bh] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
          const was = new Map<any, boolean>();
          const hide = (o: any) => (was.set(o, o.visible), (o.visible = false));
          for (const o of s.children.list) if (o !== W.root) hide(o);
          for (const o of W.root.list) if (o !== root) hide(o);
          const back = s.add.rectangle(540, 960, 9000, 9000, 0).setDepth(-99);
          const snap = (c: number) => {
            back.setFillStyle(c, 1);
            g.step(w.hlNow, 0);
            const px = new Uint8Array(bw * bh * 4);
            gl.readPixels(0, 0, bw, bh, gl.RGBA, gl.UNSIGNED_BYTE, px);
            return px;
          };
          const [b, a] = [snap(0), snap(0xffffff)];
          back.destroy();
          for (const [o, v] of was) o.visible = v;
          let [x0, y0, x1, y1] = [bw, bh, -1, -1];
          for (let y = 0; y < bh; y++)
            for (let x = 0; x < bw; x++) {
              const i = (y * bw + x) * 4;
              if (255 - (a[i + 1] - b[i + 1]) < 90) continue;
              const top = bh - 1 - y;
              x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, top); y1 = Math.max(y1, top + 1);
            }
          const cam = s.cameras.main;
          const k = (bw / g.scale.width) * cam.zoom;
          const at = (cx: number, cy: number) => ((p: any) => ({ x: (p.x - cam.worldView.x) * k, y: (p.y - cam.worldView.y) * k }))(W.toScreen(cx * 132, cy * 132));
          const [c0, c1] = [at(23, 6), at(23 + n, 6 + n)];
          const side = c1.x - c0.x;
          // Подсветка клеток — для раскадровки.
          W.showCells(Array.from({ length: n * n }, (_, i) => ({ x: 23 + (i % n), y: 6 + Math.floor(i / n), ok: true })));
          return { left: (c0.x - x0) / side, right: (x1 - c1.x) / side, down: (y1 - c1.y) / side, high: (y1 - y0) / side, empty: x1 < 0 };
        },
        { t, lv, n: def(t).size },
      );
      const pc = (v: number) => `${Math.round(v * 1000) / 10} %`;
      if (r.empty || r.left > 0.03 || r.right > 0.03 || r.down > 0.03 || r.high > 2.06) bad.push(`${t} (ур. ${lv}): слева ${pc(r.left)}, справа ${pc(r.right)}, снизу ${pc(r.down)}, высота ${Math.round(r.high * 100) / 100}`);
      if (lv > 1) continue;
      // Плитка раскадровки: клетки с сеткой и запас сверху под высокое.
      const n = def(t).size;
      const [a, b] = [await cell(page, 22.5, 6 + n + 0.4 - (n + 1) * 1.25), await cell(page, 23 + n + 0.5, 6 + n + 0.4)];
      await draw(page);
      tiles.push({ png: await page.screenshot({ clip: { x: a.x, y: a.y, width: b.x - a.x, height: b.y - a.y } }), name: t });
    }
  }
  expect(bad.length === 0, `предметы внутри своих клеток: ${types.length} шт.${bad.length ? `\n  ${bad.join('\n  ')}` : ''}`);
  const [cw, ch, cols] = [200, 270, 6];
  const rows = Math.ceil(tiles.length / cols);
  const layers = await Promise.all(tiles.map(async ({ png }, i) => ({ input: await sharp(png).resize(cw - 8, ch - 30, { fit: 'cover', position: 'bottom' }).png().toBuffer(), left: (i % cols) * cw + 4, top: Math.floor(i / cols) * ch + 4 })));
  const names = tiles.map(({ name }, i) => `<text x="${(i % cols) * cw + cw / 2}" y="${Math.floor(i / cols) * ch + ch - 8}" text-anchor="middle">${name}</text>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${cw * cols}" height="${ch * rows}" font-family="Arial" font-size="16" fill="#3a2a18">${names}</svg>`;
  await sharp({ create: { width: cw * cols, height: ch * rows, channels: 3, background: '#fff6e4' } }).composite([...layers, { input: Buffer.from(svg), left: 0, top: 0 }]).png({ palette: true, quality: 90 }).toFile('docs/footprints.png');
  await page.context().close();
}

try {
  if (process.argv.includes('--skins')) {
    // Все модели тракторов: крупно, каждая с прицепом.
    const page = await open({ width: 1200, height: 1000 }, emptySave(), 'ru', process.argv.includes('--code') ? '&art=code&coach=off' : '&coach=off');
    await page.evaluate(async (ids) => {
      const s = (window as any).game.scene.getScene('Farm');
      const { addSkin } = await (0, eval)(`import('/src/ui/tractorSkins.ts')`);
      const v = s.view;
      const o = s.add.container(0, 0).setDepth(99999);
      o.add(s.add.rectangle(v.x + v.w / 2, v.y + v.h / 2, v.w, v.h, 0xd8c49a));
      const crops = ['carrot', 'cabbage', 'wheat', 'tomato', 'eggplant', 'blueberry'];
      const k = v.w / 6;
      ids.forEach((id: string, i: number) => {
        const [x, y] = [v.x + k * ((i % 6) + 0.5), v.y + v.h * (i < 6 ? 0.13 : 0.63)];
        o.add(addSkin(s, id, crops[i % 6], 'trailer', k * 0.95).setPosition(x, y + k * 1.05));
        o.add(addSkin(s, id, crops[i % 6], 'tractor', k * 0.95).setPosition(x, y));
        o.add(s.add.text(x, y + k * 1.65, id, { fontSize: '34px', color: '#000' }).setOrigin(0.5));
      });
    }, TRACTOR_IDS);
    await page.evaluate(() => (window as any).game.step(performance.now(), 16));
    await page.screenshot({ path: `${OUT}/skins.png` });
  } else if (process.argv.includes('--items')) {
    for (const mode of process.argv.includes('--code') ? ['code'] : ['art']) {
      const page = await open({ width: 1000, height: 1100 }, emptySave(), 'ru', mode === 'code' ? '&art=code&coach=off' : '&coach=off');
      await page.evaluate(async (types) => {
        const s = (window as any).game.scene.getScene('Farm');
        const { addItemImage } = await (0, eval)(`import('/src/ui/itemArt.ts')`);
        const v = s.view;
        const o = s.add.container(0, 0).setDepth(99999);
        o.add(s.add.rectangle(v.x + v.w / 2, v.y + v.h / 2, v.w, v.h, 0x8cc84b));
        const cols = 11;
        const k = v.w / cols;
        types.forEach((t: string, i: number) => {
          const [x, y] = [v.x + k * ((i % cols) + 0.5), v.y + k * 1.05 * (Math.floor(i / cols) + 0.55)];
          o.add(addItemImage(s, x, y, t, k * 0.86));
          o.add(s.add.text(x, y + k * 0.42, t, { fontSize: '20px', color: '#000' }).setOrigin(0.5));
        });
      }, ITEM_TYPES);
      await page.evaluate(() => (window as any).game.step(performance.now(), 16));
      await page.screenshot({ path: `${OUT}/items-${mode}.png` });
      // Товары и растения.
      await page.evaluate(async (goods) => {
        const s = (window as any).game.scene.getScene('Farm');
        const { addGood } = await (0, eval)(`import('/src/ui/goodArt.ts')`);
        const v = s.view;
        const o = s.add.container(0, 0).setDepth(999999);
        o.add(s.add.rectangle(v.x + v.w / 2, v.y + v.h / 2, v.w, v.h, 0xfff6e4));
        const k = v.w / 9;
        goods.forEach((g: string, i: number) => {
          const [x, y] = [v.x + k * ((i % 9) + 0.5), v.y + k * 1.1 * (Math.floor(i / 9) + 0.6)];
          o.add(addGood(s, x, y, g, k * 0.7));
          o.add(s.add.text(x, y + k * 0.45, g, { fontSize: '20px', color: '#000' }).setOrigin(0.5));
        });
      }, GOODS);
      await page.evaluate(() => (window as any).game.step(performance.now(), 16));
      await page.screenshot({ path: `${OUT}/goods-${mode}.png` });
    }
  } else {
    // Сценарии независимы — идут одновременно.
    const basic = only('basic').map(async (size) => {
      const w = size.width;
      const page = await open(size, { ...emptySave(), harvest: def('coop').price });
      await shot(page, `start-${w}`);
      expect(await page.evaluate(() => { const W = (window as any).game.scene.getScene('Farm').world; const list = W.save.buildings.filter((b: any) => /path$/.test(b.type)); return list.some((b: any) => b.y === 11) && list.every((b: any) => !!W.sprites.get(b.id).mouth === (b.y === 11)); }), `${w}: дорожка плавно входит в главную дорогу`);
      // Сбор созревшей грядки и посадка.
      await click(page, await cell(page, 21.5, 8.5));
      await shot(page, `sickle-${w}`);
      await click(page, await ui(page, 's.bubble.list[3]'), 1300);
      let d = await state(page);
      expect(d.barn.carrot === 2 && !d.buildings.find((b) => b.x === 21 && b.y === 8)!.crop, `${w}: грядка собрана`);
      expect(await page.evaluate(() => { const s = (window as any).game.scene.getScene('Farm'); return s.bubble?.tool === 'sickle' && s.bubble.bed !== s.save.buildings.find((b: any) => b.x === 21 && b.y === 8).id; }), `${w}: серп перескочил к соседней спелой`);
      await click(page, await cell(page, 21.5, 8.5));
      await shot(page, `seeds-${w}`);
      await click(page, await ui(page, named('seed_cabbage')));
      d = await state(page);
      expect(d.buildings.find((b) => b.x === 21 && b.y === 8)!.crop === 'cabbage', `${w}: капуста посажена`);
      // Курятник из магазина.
      await click(page, await label(page, 'Уровень 1').then(() => ui(page, `s.children.list.find((o) => o.type === 'Container' && o.x === 108 && o.depth === 10000)`)));
      await shot(page, `shop-${w}`);
      await click(page, await ui(page, named('buy_coop')), 700);
      await shot(page, `ghost-${w}`);
      await click(page, await label(page, 'Поставить'), 700);
      d = await state(page);
      const coop = d.buildings.find((b) => b.type === 'coop')!;
      expect(!!coop && d.harvest === 0, `${w}: курятник куплен и поставлен`);
      expect(await page.evaluate(() => (window as any).game.scene.getScene('Farm').mode === 'play'), `${w}: стройка закончилась сама`);
      // Долгое нажатие на яблоню и перенос.
      await page.evaluate(() => (window as any).game.scene.getScene('Farm').world.centerOn(24.8, 9.3, 540, 960));
      await go(page, 150);
      await drag(page, await cell(page, 26.5, 6.6), await cell(page, 25.5, 11.6), true);
      d = await state(page);
      expect(d.buildings.find((b) => b.id === 's4')!.y === 11, `${w}: яблоня перенесена долгим нажатием`);
      await shot(page, `build-${w}`);
      // Отмена, склад.
      await click(page, await ui(page, 's.tools.undo'));
      expect((await state(page)).buildings.find((b) => b.id === 's4')!.y === 6, `${w}: перенос отменён`);
      await click(page, await ui(page, 's.tools.store'));
      expect((await state(page)).inventory.length === 1, `${w}: яблоня на складе`);
      await click(page, await ui(page, 's.tools.undo'));
      expect((await state(page)).inventory.length === 0, `${w}: и обратно`);
      // Амбар на клетку вправо: мешают яблоня и клумба — краснеют все клетки и сам амбар. Обратно — снова зелёные.
      const paint = () => page.evaluate(() => { const v = (window as any).game.scene.getScene('Farm').world; return { cells: v.cells.commandBuffer.includes(0xf0483e), top: v.blocked.commandBuffer.length > 0, held: !!v.reddened }; });
      const [a, b] = [await cell(page, 25, 7.4), await cell(page, 26, 7.4)];
      await page.mouse.move(a.x, a.y);
      await page.mouse.down();
      await go(page, 600);
      await page.mouse.move(b.x, b.y, { steps: 6 });
      await go(page, 150);
      await shot(page, `blocked-${w}`);
      const red = await paint();
      await page.mouse.move(a.x, a.y, { steps: 6 });
      await go(page, 150);
      const green = await paint();
      await page.mouse.move(b.x, b.y, { steps: 6 });
      await page.mouse.up();
      await go(page, 400);
      const after = await paint();
      expect(red.cells && red.top && red.held && [green, after].every((q) => !q.cells && !q.top && !q.held), `${w}: ставить нельзя — клетки красные: ${JSON.stringify([red, green, after])}`);
      expect((await state(page)).buildings.find((q) => q.id === 's2')!.x === 24, `${w}: амбар вернулся на место`);
      // Настройки: выключить музыку. Возврат с победой: урожай летит в амбар, куры гуляют.
      await page.evaluate(() => (window as any).game.scene.getScene('Farm').scene.restart({ gain: 40 }));
      await page.evaluate(() => (window as any).game.scene.processQueue());
      await go(page, 1000);
      await shot(page, `barn-${w}`);
      await go(page, 1500);
      await click(page, await ui(page, "s.children.getByName('gear')"));
      await click(page, await ui(page, "s.named('set_music')"));
      await shot(page, `settings-${w}`);
      expect(!(await state(page)).settings.music && (await state(page)).settings.sound, `${w}: музыка выключена в настройках`);
      // Справка открывается из настроек.
      await click(page, await ui(page, "s.named('set_help')"));
      await go(page, 400);
      expect(await page.evaluate(() => !!(window as any).game.scene.getScene('Farm').children.getByName('help')), `${w}: справка открыта`);
      await shot(page, `help-${w}`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      // Панель дома.
      await click(page, await cell(page, 23, 7.3));
      await shot(page, `house-${w}`);
      await page.keyboard.press('Escape');
      await page.context().close();
    });
    const developed = only('developed').map(async (size) => {
      const w = size.width;
      const rich = await open(size, richSave());
      await shot(rich, `rich-${w}`);
      const plots = (await state(rich)).plots.filter(Boolean).length;
      await rich.evaluate(() => (window as any).game.scene.getScene('Farm').world.centerOn(25.5, 16, 540, 960));
      await go(rich, 150);
      await shot(rich, `village-${w}`);
      await rich.evaluate(() => (window as any).game.scene.getScene('Farm').world.centerOn(26.5, 7.5, 540, 960));
      await go(rich, 2600);
      await shot(rich, `herd-${w}`);
      await rich.evaluate(() => (window as any).game.scene.getScene('Farm').world.centerOn(29.5, 16, 540, 960));
      await go(rich, 150);
      await click(rich, await cell(rich, 31.5, 15.5));
      await shot(rich, `plot-${w}`);
      await rich.keyboard.press('Escape');
      await go(rich, 300);
      await rich.evaluate(() => (window as any).game.scene.getScene('Farm').world.centerOn(29.5, 7, 540, 960));
      await go(rich, 150);
      await shot(rich, `town-${w}`);
      await rich.evaluate(() => (window as any).game.scene.getScene('Farm').openPlot(74));
      expect((await state(rich)).plots.filter(Boolean).length === plots + 1, `${w}: участок открыт`);
      // Дым из труб — у обоих домов.
      await rich.evaluate(() => (window as any).game.scene.getScene('Farm').world.centerOn(22, 3.6, 540, 900));
      await go(rich, 2600);
      await shot(rich, `smoke-${w}`);
      // Дорога: грузовик проезжает, постройка без дорожки получает значок в стройке.
      await rich.evaluate(() => {
        const s = (window as any).game.scene.getScene('Farm');
        s.world.centerOn(25.5, 9, 540, 900);
        s.world.drive({ type: 'orders', x: 25, y: 11 }, () => {});
      });
      await go(rich, 6000);
      await rich.evaluate(async () => {
        const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
        SaveService.update((d: any) => (d.buildings = d.buildings.filter((b: any) => !(b.type === 'path' && b.y === 8 && b.x > 25))));
        (window as any).game.scene.getScene('Farm').enterBuild();
      });
      await go(rich, 500);
      await shot(rich, `roadless-${w}`);
      expect(await rich.evaluate(() => !!(window as any).game.scene.getScene('Farm').roadHint), `${w}: подсказка про подъезд`);
      await rich.evaluate(() => (window as any).game.scene.getScene('Farm').exitBuild());
      await go(rich, 500);
      // Окно постройки без дороги говорит об этом и сразу даёт дорожку в руку.
      const roadless = await rich.evaluate(async () => {
        const F = await (0, eval)(`import('/src/farm/farm.ts')`);
        const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
        const b = F.roadless(SaveService.load())[0];
        const s = (window as any).game.scene.getScene('Farm');
        s.world.centerOn(b.x + 1, b.y + 1, 540, 900);
        SaveService.update((d: any) => void delete d.buildings.find((q: any) => q.id === b.id).jobs);
        SaveService.update((d: any) => void (d.barn = {}));
        s.refresh();
        return [b.x, b.y];
      });
      await click(rich, await cell(rich, roadless[0] + 1, roadless[1] + 1), 500);
      await shot(rich, `noroad-${w}`);
      await click(rich, await ui(rich, "s.named('road_no')"));
      await shot(rich, `laypath-${w}`);
      expect(await rich.evaluate(() => (window as any).game.scene.getScene('Farm').ghost?.type === 'path'), `${w}: из окна без дороги — дорожка в руке`);
      await rich.evaluate(() => (window as any).game.scene.getScene('Farm').endGhost());
      await go(rich, 400);
      // Мельница: собрать, потом панель.
      await rich.evaluate(() => (window as any).game.scene.getScene('Farm').world.centerOn(25.5, 8, 540, 900));
      await click(rich, await cell(rich, 28, 10), 1300);
      await click(rich, await cell(rich, 28, 10));
      await shot(rich, `mill-${w}`);
      await rich.keyboard.press('Escape');
      await go(rich, 300);
      await rich.mouse.move(w / 2, size.height / 2);
      for (let i = 0; i < 8; i++) await rich.mouse.wheel(0, 100);
      await go(rich, 200);
      await shot(rich, `far-${w}`);
      await rich.context().close();
    });
    // Земля: дикие участки и таблички, покупка участка.
    const land = only('land').map(async (size) => {
      const w = size.width;
      const save: SaveData = { ...emptySave(), level: 7, coins: 500, farmerSeen: 9 };
      const page = await open(size, save);
      await go(page, 900);
      await shot(page, `land-${w}`);
      const signs = () =>
        page.evaluate(() => {
          const out: { text: string; x: number; y: number }[] = [];
          for (const b of (window as any).game.scene.getScene('Farm').world.signs) {
            const walk = (o: any) => (typeof o.text === 'string' && o.text && out.push({ text: o.text, x: b.x, y: b.y }), (o.list || []).forEach(walk));
            walk(b);
          }
          return out;
        });
      const list = await signs();
      expect(list.length > 0 && list.every((s) => /^\d+$/.test(s.text)), `${w}: на табличках только цена: ${list.map((s) => s.text)}`);
      // Две одинаковые таблички рядом (ближе участка с небольшим) — ошибка.
      const near = list.filter((a) => list.some((b) => a !== b && a.text === b.text && Math.hypot(a.x - b.x, a.y - b.y) < 90 * 3.2));
      expect(near.length === 0, `${w}: рядом нет одинаковых табличек`);
      const text = await page.evaluate(() => { const all: string[] = []; const walk = (o: any) => (o.text && all.push(o.text), (o.list || []).forEach(walk)); (window as any).game.scene.getScene('Farm').children.list.forEach(walk); return all; });
      expect(!text.includes('Хутор') && text.includes('Уровень 7'), `${w}: званий нет, кнопка уровня на месте`);
      // Закрытый по уровню: табличек нет, тап — подсказка у пальца и никакого окна.
      await page.evaluate(() => (window as any).game.scene.getScene('Farm').world.centerOn(20, 9.5, 540, 960));
      await go(page, 150);
      await click(page, await cell(page, 19.5, 10.5), 300);
      await shot(page, `land-tip-${w}`);
      const tip = await page.evaluate(() => { const s = (window as any).game.scene.getScene('Farm'); const c = s.children.getByName('tip'); return c && { text: c.list.find((o: any) => o.type === 'Text')?.text, in: c.x - c.width / 2 >= s.view.x && c.x + c.width / 2 <= s.view.x + s.view.w }; });
      expect(tip?.text === 'с 12-го уровня' && tip.in, `${w}: тап по закрытому участку — ${tip?.text}`);
      await go(page, 1500);
      // Подсказка держится за свой участок: тянем карту — едет вместе с ним, через секунду её нет.
      const tipPos = () =>
        page.evaluate(() => {
          const s = (window as any).game.scene.getScene('Farm');
          const c = s.children.getByName('tip');
          return { map: { x: s.world.root.x, y: s.world.root.y }, view: s.view.x, tip: c && { x: c.x, y: c.y, w: c.width / 2 } };
        });
      const at = await cell(page, 19.5, 10.5);
      const px = w / 1080;
      await click(page, at, 200);
      const was = await tipPos();
      await page.mouse.down();
      for (let i = 1; i <= 5; i++) {
        await page.mouse.move(at.x + 40 * i * px, at.y + 20 * i * px);
        await go(page, 33);
      }
      const now = await tipPos();
      const [mx, my] = [now.map.x - was.map.x, now.map.y - was.map.y];
      expect(mx > 120 && my > 50, `${w}: карта поехала за пальцем: ${Math.round(mx)}, ${Math.round(my)}`);
      expect(was.tip && now.tip && Math.abs(now.tip.x - was.tip.x - mx) < 3 && Math.abs(now.tip.y - was.tip.y - my) < 3, `${w}: подсказка едет вместе с участком`);
      await shot(page, `land-tip-drag-${w}`);
      await page.mouse.up();
      await go(page, 750);
      expect(!(await tipPos()).tip, `${w}: через секунду подсказки нет`);
      // Участок ушёл за край — подсказка уходит с ним, к краю не прилипает.
      await page.evaluate(() => (window as any).game.scene.getScene('Farm').world.centerOn(20, 9.5, 540, 960));
      await go(page, 150);
      await click(page, await cell(page, 19.5, 10.5), 100);
      await page.evaluate(() => { const s = (window as any).game.scene.getScene('Farm'); s.world.pan(-1300, 0); });
      await go(page, 33);
      const gone = await page.evaluate(() => { const s = (window as any).game.scene.getScene('Farm'); const c = s.children.getByName('tip'); const v = s.view; const p = s.tipAt && s.world.toScreen(s.tipAt.at.x, s.tipAt.at.y); return c && { off: p.x - v.x, tip: c.x - v.x - s.tipAt.w }; });
      expect(gone && gone.off < 0 && Math.abs(gone.off - gone.tip) < 3, `${w}: участок за краем — подсказка ушла с ним: ${JSON.stringify(gone)}`);
      await go(page, 1500);
      // Участок к востоку от дома продаётся со 2-го уровня.
      await page.evaluate(() => (window as any).game.scene.getScene('Farm').world.centerOn(27, 7.5, 540, 960));
      await go(page, 150);
      await click(page, await cell(page, 28.5, 7.5));
      await shot(page, `land-buy-${w}`);
      await click(page, await label(page, '300'), 260);
      await shot(page, `land-clear-${w}`);
      await go(page, 1500);
      const d = await state(page);
      expect(d.plots[41] && d.coins === 200, `${w}: участок куплен за 300`);
      expect(await page.evaluate(() => !(window as any).game.scene.getScene('Farm').world.wild.has(41)), `${w}: деревья с участка исчезли`);
      // Вся карта издалека.
      await go(page, 2500);
      await page.mouse.move(w / 2, size.height / 2);
      for (let i = 0; i < 8; i++) await page.mouse.wheel(0, 100);
      await go(page, 300);
      await shot(page, `land-far-${w}`);
      await page.context().close();
    });
    // Широкая карта: облёт новичку один раз, тап — пропустить, мосты, дальние участки, вся карта целиком.
    const map = only('map').map(async (size) => {
      const w = size.width;
      const known = { tut_farm_intro: true, tut_moves: true, tut_stars: true };
      const newbie: SaveData = { ...emptySave(), level: 4, farmerSeen: 99, flags: known };
      const look = (page: Page) => page.evaluate(() => { const s = (window as any).game.scene.getScene('Farm'); return { on: s.touring, scale: s.world.scale, x: s.world.root.x, y: s.world.root.y, coach: s.coach?.name ?? '', flag: !!s.save.flags.farm_tour }; });
      const page = await open(size, newbie, 'ru', '');
      const home = await page.evaluate(() => { const s = (window as any).game.scene.getScene('Farm'); return { x: s.world.root.x, y: s.world.root.y }; });
      const path: { ms: number; scale: number; x: number; y: number }[] = [];
      let lesson = '';
      for (let ms = 0, on = false; ms < 12_000; ms += 33) {
        const q = await look(page);
        if (q.on) path.push({ ms, scale: q.scale, x: q.x, y: q.y });
        if (q.on && q.coach) lesson = q.coach;
        if (on && !q.on) break;
        on = q.on;
        if (path.length === 15) await shot(page, `map-tour-start-${w}`);
        if (path.length === 62) await shot(page, `map-tour-all-${w}`);
        await go(page, 33);
      }
      const far = Math.min(...path.map((q) => q.scale));
      const whole = await page.evaluate(() => { const v = (window as any).game.scene.getScene('Farm').view; return v.w / (48 * 132); });
      expect(far <= whole && far > whole * 0.8, `${w}: облёт показывает карту целиком: масштаб ${far.toFixed(3)}`);
      const hold = path.filter((q) => q.scale < far * 1.02).length * 33;
      const all = path.length * 33;
      expect(hold > 950 && hold < 1500 && all > 3400 && all < 4100, `${w}: облёт ${all} мс, из них пауза ${hold} мс`);
      const jump = Math.max(...path.slice(1).map((q, i) => Math.max(q.scale / path[i].scale, path[i].scale / q.scale)));
      expect(jump < 1.12, `${w}: карта отъезжает плавно: за кадр не больше ${Math.round((jump - 1) * 100)} %`);
      const end = await look(page);
      expect(Math.hypot(end.x - home.x, end.y - home.y) < 2 && Math.abs(end.scale - 0.86) < 0.001 && end.flag, `${w}: после облёта карта снова у дома`);
      expect(!lesson, `${w}: урок ждёт конца облёта`);
      for (let k = 0; k < 40 && !(await look(page)).coach; k++) await go(page, 200);
      expect((await look(page)).coach === 'move', `${w}: дальше — урок перестановки`);
      const seen = await state(page);
      await page.context().close();
      // Второй раз облёта нет.
      const again = await open(size, { ...seen, flags: { ...seen.flags, tut_move: true } }, 'ru', '');
      let twice = false;
      for (let k = 0; k < 40; k++) { await go(again, 100); twice ||= (await look(again)).on; }
      expect(!twice, `${w}: второй раз облёта нет`);
      await again.context().close();
      // Тап посреди облёта — сразу домой.
      const skip = await open(size, { ...newbie, flags: { ...known, tut_move: true } }, 'ru', '');
      for (let k = 0; k < 60 && !((q) => q.on && q.scale < 0.4)(await look(skip)); k++) await go(skip, 100);
      const mid = await look(skip);
      await click(skip, { x: w / 2, y: size.height * 0.4 }, 100);
      const back = await look(skip);
      expect(mid.on && mid.scale < 0.4 && !back.on && Math.abs(back.scale - 0.86) < 0.001 && back.flag, `${w}: тап пропускает облёт`);
      expect(!(await skip.evaluate(() => (window as any).game.scene.getScene('Farm').children.getByName('tour'))), `${w}: после облёта экран снова нажимается`);
      await skip.context().close();
      // Развитая ферма: дальние края, мосты.
      const rich = await open(size, richSave());
      for (const [name, x, y] of [['west', 3, 9], ['bridge-west', 7.5, 13], ['bridge-east', 40.5, 13], ['east', 45, 20], ['south', 24, 24], ['north', 10, 2]] as const) {
        await rich.evaluate(([x, y]) => { const W = (window as any).game.scene.getScene('Farm').world; W.scale = 0.7; W.centerOn(x, y, 540, 960); }, [x, y]);
        await go(rich, 200);
        await shot(rich, `map-${name}-${w}`);
        copyFileSync(`${OUT}/farm-map-${name}-${w}.png`, `artifacts/e2e/map-${name}-${w}.png`);
      }
      const shown = await rich.evaluate(() => { const W = (window as any).game.scene.getScene('Farm').world; return { all: W.chunks.length, on: W.chunks.filter((c: any) => c.root.visible).length }; });
      expect(shown.on > 0 && shown.on < shown.all / 3, `${w}: рисуется только видимое: ${shown.on} кусков из ${shown.all}`);
      for (const n of ['tour-start', 'tour-all']) copyFileSync(`${OUT}/farm-map-${n}-${w}.png`, `artifacts/e2e/map-${n}-${w}.png`);
      await rich.context().close();
    });
    if (only('map').length) map.push(wholeMap());
    // Края карты: прокрутили до упора — постройки, пузыри и таблички целиком между шапкой, колонками кнопок и низом.
    const EDGES = [
      { width: 375, height: 667, safe: '0,0,0,0' },
      { width: 393, height: 852, safe: '59,0,34,0' },
      { width: 1024, height: 1366, safe: '24,0,20,0' },
    ];
    const edges = (only('edges').length ? EDGES : []).map(async ({ safe, ...size }) => {
      const w = size.width;
      const d: SaveData = { ...emptySave(), level: 960, coins: 5000, farmerSeen: 999, barn: { wheat: 20, grass: 20 } } as SaveData;
      d.plots = PLOT_LEVELS.map(() => true);
      d.buildings = d.buildings.filter((b) => ['house', 'barn', 'stall', 'orders'].includes(b.type));
      const [right, low] = [MAP_COLS, MAP_ROWS];
      const add = (id: string, type: string, x: number, y: number, more = {}) => d.buildings.push({ id, type, x, y, lv: 1, t0: 0, ...more });
      const done = (g: string) => ({ jobs: [{ g, n: 2, end: 1 }] });
      for (const [side, y] of [['top', 0], ['low', low - 2]] as const) {
        add(`${side}-coop`, 'coop', 21, y);
        add(`${side}-cow`, 'cowshed', 23, y, done('milk'));
        add(`${side}-mill`, 'mill', 25, y, { lv: 5, ...done('flour') });
        for (let i = 0; i < 3; i++) add(`${side}-bed${i}`, 'bed', 27 + i, side === 'top' ? 0 : low - 1, { crop: 'wheat', t0: 1 });
      }
      add('low-site', 'sheepfold', 19, low - 2, { build: { from: Date.now(), end: Date.now() + 3_600_000 } });
      add('left-coop', 'coop', 0, 9);
      add('right-coop', 'coop', right - 2, 9);
      add('left-bed', 'bed', 0, 7, { crop: 'wheat', t0: 1 });
      add('right-bed', 'bed', right - 1, 7, { crop: 'wheat', t0: 1 });
      const page = await open(size, d, 'ru', '&coach=off&rc=build_time_mult:1', undefined, browser, safe);
      /** Рамки на экране, точки раскладки: всё, что стоит у края (ids), и панели. */
      const look = (ids: string[]) =>
        page.evaluate((ids) => {
          const s = (window as any).game.scene.getScene('Farm');
          const W = s.world;
          const box = (o: any) => ((b) => ({ x0: b.left, y0: b.top, x1: b.right, y1: b.bottom }))(o.getBounds());
          const all = (list: any[]) => list.map(box).reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }));
          const things = ids.map((id) => {
            const c = W.bubbles.get(id);
            // Пузырь — от верхней точки покачивания до хвостика; прозрачные поля его картинки не в счёт.
            const p0 = W.bubblePoint(id);
            const bubble = p0 && { x0: p0.x - p0.r, y0: p0.y - p0.r - 10 * W.scale, x1: p0.x + p0.r, y1: p0.y + p0.r + 20 * W.scale };
            const site = W.sites.get(id);
            const b = s.save.buildings.find((q: any) => q.id === id);
            const n = b.type === 'bed' ? 1 : 2;
            const [p, q] = [W.toScreen(b.x * 132, b.y * 132), W.toScreen((b.x + n) * 132, (b.y + n) * 132)];
            return { id, bubble, seen: !!c?.visible, site: site && box(site.root), cells: { x0: p.x, y0: p.y, x1: q.x, y1: q.y } };
          });
          const top = all([...Object.values(s.counters), s.rank.left, s.rank.bar, s.rank.stars, s.rank.chest]);
          const low = all([s.playBtn, s.levelsBtn]);
          const round = [s.shopBtn, s.garageBtn, s.questBtn, s.buildBtn, s.gearBtn].map(box);
          return { things, top, low, round, view: { y0: s.view.safeTop }, scale: W.scale };
        }, ids);
      type Rect = { x0: number; y0: number; x1: number; y1: number };
      const hits = (a: Rect, b: Rect) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
      /** Масштаб, середина по клетке и прокрутка до упора — той же функцией, что палец. */
      const push = (scale: number, x: number, y: number, dx: number, dy: number) =>
        page.evaluate(([scale, x, y, dx, dy]) => {
          const W = (window as any).game.scene.getScene('Farm').world;
          W.zoomAt(540, 960, scale);
          W.centerOn(x, y, 540, 960);
          for (let i = 0; i < 40; i++) W.pan(dx * 500, dy * 500);
        }, [scale, x, y, dx, dy]);
      for (const [name, scale] of [['min', 0.7], ['mid', 1], ['max', 1.4]] as const) {
        for (const [side, dy] of [['top', 1], ['bottom', -1]] as const) {
          const key = side === 'top' ? 'top' : 'low';
          const ids = ['coop', 'cow', 'mill', 'bed0', 'bed1', 'bed2'].map((q) => `${key}-${q}`).concat(side === 'top' ? [] : ['low-site']);
          await push(scale, 25, side === 'top' ? 0 : low, 0, dy);
          await go(page, 66);
          const q = await look(ids);
          const bad = q.things.filter((o) => (o.bubble && (hits(o.bubble, q.top) || hits(o.bubble, q.low))) || (o.site && hits(o.site, q.low)) || hits(o.cells, q.top) || hits(o.cells, q.low));
          const bubbles = q.things.filter((o) => o.bubble);
          expect(bubbles.length === 6 && bubbles.every((o) => o.seen) && !bad.length, `${w}, ${name}, ${side}: 6 пузырей целиком между панелями: ${JSON.stringify(bad)}`);
          if (side === 'top') {
            const gap = Math.min(...bubbles.map((o) => o.bubble!.y0)) - q.top.y1;
            expect(gap >= 0 && gap < 160, `${w}, ${name}: от шапки до верхнего пузыря ${Math.round(gap)} — рядом, но не под ней`);
          }
          await shot(page, `edge-${side}-${name}-${w}`);
          copyFileSync(`${OUT}/farm-edge-${side}-${name}-${w}.png`, `artifacts/e2e/farm-edge-${side}-${name}-${w}.png`);
        }
        for (const [side, x, dx] of [['left', 0, 1], ['right', right, -1]] as const) {
          await push(scale, x, 9, dx, 0);
          await go(page, 66);
          const q = await look([`${side}-coop`, `${side}-bed`]);
          const bad = q.things.filter((o) => q.round.some((r) => hits(o.cells, r) || (o.bubble && hits(o.bubble, r))));
          expect(!bad.length && q.things.every((o) => o.seen), `${w}, ${name}, ${side}: боковые кнопки ничего не закрывают: ${JSON.stringify(bad)}`);
        }
      }
      // Тап по пузырю у самого края — то же, что тап по постройке.
      const tapBubble = async (id: string) => {
        // Постройка — посередине, вверх — до упора: пузырь не за боковой кнопкой.
        await push(1, d.buildings.find((b) => b.id === id)!.x + 1, 0, 0, 1);
        await go(page, 66);
        const at = await ui(page, `s.world.bubbles.get(${JSON.stringify(id)}).list[0]`);
        await click(page, at, 700);
        await shot(page, `edge-tap-${id}-${w}`);
        return state(page);
      };
      let q = await tapBubble('top-coop');
      expect(!!q.buildings.find((b) => b.id === 'top-coop')!.jobs?.length, `${w}: тап по пузырю курятника покормил кур`);
      q = await tapBubble('top-cow');
      expect((q.barn.milk ?? 0) === 2, `${w}: тап по пузырю коровника собрал молоко (${q.barn.milk ?? 0})`);
      await go(page, 1500);
      await tapBubble('top-bed1');
      expect(await page.evaluate(() => (window as any).game.scene.getScene('Farm').bubble?.bed === 'top-bed1'), `${w}: тап по пузырю грядки открыл серп`);
      // Низ меняется: инструменты стройки и пёс выше кнопки «Уровень» — нижний ряд виден и над ними.
      const lowest = (hud: string) =>
        page.evaluate((hud) => {
          const s = (window as any).game.scene.getScene('Farm');
          const list = (0, eval)(`(s) => ${hud}`)(s).filter(Boolean).map((o: any) => o.getBounds().top);
          return { map: s.world.toScreen(0, s.world.content.y1).y, hud: Math.min(...list) };
        }, hud);
      await page.evaluate(() => { const s = (window as any).game.scene.getScene('Farm'); s.closeBubble(); s.enterBuild(); });
      await push(1, 25, low, 0, -1);
      await go(page, 300);
      const tools = await lowest('[s.buildUi, s.roadHint]');
      expect(tools.map <= tools.hud, `${w}: в стройке нижний ряд над инструментами: ${Math.round(tools.map)} ≤ ${Math.round(tools.hud)}`);
      await shot(page, `edge-build-${w}`);
      await page.evaluate(() => { const s = (window as any).game.scene.getScene('Farm'); s.exitBuild(); s.dogWait = 0; s.settled = true; s.invite(); });
      await go(page, 600);
      await push(1, 25, low, 0, -1);
      const dog = await lowest('[s.dogOut && s.dog]');
      expect(dog.map <= dog.hud + 1 && dog.hud < 1e6, `${w}: пёс не закрывает нижний ряд: ${Math.round(dog.map)} ≤ ${Math.round(dog.hud)}`);
      await shot(page, `edge-dog-${w}`);
      await page.context().close();
    });
    // Постройки стоят внутри своих клеток: ферма как у игрока, обычный вид и стройка.
    const foot = only('footprints').map(async (size) => {
      const page = await open(size, richSave());
      await page.evaluate(() => (window as any).game.scene.getScene('Farm').world.centerOn(26, 7, 540, 960));
      await go(page, 300);
      await shot(page, `foot-play-${size.width}`);
      await page.evaluate(() => (window as any).game.scene.getScene('Farm').enterBuild());
      await go(page, 400);
      await shot(page, `foot-build-${size.width}`);
      await page.context().close();
    });
    if (only('footprints').length) foot.push(footprints());
    // Рамки не мерцают: 120 кадров подряд одинаковы до пикселя, где бы ни кончился буфер вершин.
    const frames = only('frames').length ? (['panel', 'window', 'kit'] as const).map(async (what) => {
      const page = await open(SIZES[0], { ...richSave(), settings: { ...emptySave().settings, reduceMotion: true } });
      await go(page, 1500);
      /** Сколько кадров из 120 отличаются от первого. sweep — сдвигать конец буфера на треугольник за кадр; иначе живёт карта под заслонкой. */
      const flicker = (sweep: boolean) =>
        page.evaluate((sweep) => {
          const w = window as any;
          const g = w.game;
          const gl = g.renderer.gl as WebGLRenderingContext;
          const s = g.scene.getScene('Farm');
          const pipe = g.renderer.pipelines.MULTI_PIPELINE;
          const full = pipe.vertexCapacity;
          s.tweens.getDelta = () => 0;
          const cover = s.add.rectangle(540, 960, 6000, 6000, 0x6fae3a).setDepth(-20);
          // Карта под заслонкой не видна: в режиме сдвига её можно не рисовать.
          if (sweep) s.world.root.visible = false;
          const [W, H] = [gl.drawingBufferWidth, gl.drawingBufferHeight];
          const now = new Uint8Array(W * H * 4);
          let first: Uint8Array | null = null;
          let bad = 0;
          let most = 0;
          for (let k = 0; k <= 120; k++) {
            if (sweep && k) pipe.vertexCapacity = 240 + 3 * k;
            if (!sweep) s.world.pan(k % 40 < 20 ? 3 : -3, 0);
            g.step(w.hlNow, 0);
            gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, now);
            if (!first) {
              first = now.slice();
              continue;
            }
            let diff = 0;
            for (let i = 0; i < now.length; i += 4) if (now[i] !== first[i] || now[i + 1] !== first[i + 1] || now[i + 2] !== first[i + 2]) if (Math.abs(now[i] - first[i]) + Math.abs(now[i + 1] - first[i + 1]) + Math.abs(now[i + 2] - first[i + 2]) > 24) diff++;
            if (diff > 20) bad++;
            most = Math.max(most, diff);
          }
          pipe.vertexCapacity = full;
          cover.destroy();
          s.world.root.visible = true;
          s.tweens.getDelta = () => 33;
          return { bad, most };
        }, sweep);
      const steady = async (what: string, sweeps = [true]) => {
        for (const sweep of sweeps) {
          const r = await flicker(sweep);
          expect(r.bad === 0, `${what}, ${sweep ? 'граница буфера идёт по рамкам' : 'карта живёт под плашками'}: кадров с пропажей ${r.bad} из 120 (до ${r.most} точек)`);
        }
      };
      if (what === 'panel') await steady('верхняя панель и кнопки', [true, false]);
      if (what === 'window') {
      await click(page, await ui(page, "s.children.getByName('gear')"));
      await go(page, 600);
      await steady('открытое окно');
      }
      if (what === 'kit') {
      // Все 9-slice кита разом: кнопки, панели, плашки, лента, полосы.
      await page.evaluate(async () => {
        const kit = await (0, eval)(`import('/src/ui/kit.ts')`);
        const s = (window as any).game.scene.getScene('Farm');
        const box = s.add.container(540, 300).setDepth(30000);
        ['green', 'orange', 'cream'].forEach((kind, i) => box.add(kit.addButton(s, 0, i * 150, 'Abc', () => {}, { kind })));
        box.add([kit.addPanel(s, -260, 620, 460, 320, 'wood'), kit.addPanel(s, 260, 620, 460, 320, 'cream'), kit.addPlaque(s, 0, 860, 400, 90), kit.addCounter(s, -200, 980, 'coin', 1234), kit.addRibbon(s, 0, 1120, 700, 'Abc'), kit.addProgressBar(s, 0, 1250, 600, 60, 0.6), kit.addProgressBar(s, 0, 1340, 600, 60, 0.1)]);
      });
      await shot(page, 'frames-kit');
      await steady('все рамки кита');
      }
      await page.context().close();
    }) : [];
    // Прокачка: награды фермера и модели за звёзды сами, потом сундук, уровни, задания, гараж.
    const progress = only('progress').map(async (size) => {
      const w = size.width;
      const save: SaveData = { ...emptySave(), level: 24, coins: 1000, farmerXp: 1250 };
      for (let i = 1; i <= 23; i++) save.stars[i] = ((i % 3) + 1) as 1 | 2 | 3;
      const day = new Date();
      save.quests = {
        day: `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`,
        list: [{ id: 'carrot', goal: 36, progress: 36, claimed: false }, { id: 'perfect', goal: 1, progress: 1, claimed: true }, { id: 'spare', goal: 5, progress: 2, claimed: false }],
        chestClaimed: false,
      };
      const page = await open(size, save);
      await go(page, 3600);
      await shot(page, `farmer-up-${w}`);
      await click(page, await label(page, 'Забрать'), 800);
      await shot(page, `tractor-new-${w}`);
      await click(page, await label(page, 'Забрать'), 800);
      await click(page, await label(page, 'Забрать'), 800);
      let d = await state(page);
      expect(d.farmerSeen === 11 && d.tractorsOwned.includes('retro') && d.tractorsOwned.includes('crawler'), `${w}: награды фермера и модели за звёзды`);
      await shot(page, `rank-${w}`);
      await click(page, await ui(page, 's.rank.stars.parentContainer'));
      await shot(page, `stars-${w}`);
      const before = d.coins;
      await click(page, await label(page, 'Открыть'), 3200);
      await shot(page, `chest-${w}`);
      d = await state(page);
      expect(d.chests === 1 && d.coins > before, `${w}: сундук за звёзды открыт`);
      await click(page, await label(page, 'Забрать'), 600);
      await click(page, await ui(page, 's.rank.level.parentContainer'));
      await shot(page, `farmer-${w}`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      await click(page, await ui(page, 's.questBtn'));
      await shot(page, `quests-${w}`);
      await click(page, await ui(page, `(() => { let b; const walk = (o) => { if (/^Забрать \\+/.test(o.text || '')) b = o; (o.list || []).forEach(walk); }; s.children.list.forEach(walk); return b.parentContainer; })()`), 600);
      expect((await state(page)).quests.list[0].claimed, `${w}: награда за задание забрана`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      await page.evaluate(() => (window as any).game.scene.getScene('Farm').garage());
      await go(page, 500);
      await shot(page, `garage-${w}`);
      await click(page, await label(page, 'Гусеничный'));
      expect((await state(page)).tractorSkin === 'crawler', `${w}: трактор выбран`);
      await click(page, await label(page, 'Малыш'), 600);
      await shot(page, `buy-tractor-${w}`);
      await click(page, await label(page, '600'), 700);
      expect((await state(page)).tractorSkin === 'mini', `${w}: трактор куплен`);
      await page.context().close();
    });
    // Все уровни: плитка в три колонки, закрытый не пускает, пройденный открывается ещё раз.
    // Новые растения, загоны и рецепты: пузырь на разных уровнях целиком на экране, закрытых — не больше двух.
    const fresh = only('new').map(async (size) => {
      const w = size.width;
      for (const [L, open_, shut] of [[14, 6, 2], [45, 11, 2], [150, 17, 2], [300, 24, 0]] as const) {
        const save: SaveData = { ...emptySave(), level: L, harvest: 5000, coins: 5000, gems: 60, farmerSeen: 99, flags: { first_coop: true }, barn: Object.fromEntries(GOODS.map((g, i) => [g, i < 30 ? 3 : 1])) };
        save.plots = save.plots.map(() => true);
        save.buildings = save.buildings.filter((b) => b.type !== 'bed');
        for (const [i, [x, y]] of [[24, 9], [15, 0], [32, 5], [24, 17]].entries()) save.buildings.push({ id: `b${i + 1}`, type: 'bed', x, y, lv: 1, t0: 0 });
        if (L === 300) (['cucumber', 'tea', 'cotton', 'cocoa', 'watermelon', 'coffee', 'pineapple', 'grass', 'oats'] as const).forEach((crop, i) => save.buildings.push({ id: `b${20 + i}`, type: 'bed', x: 25 + (i % 5), y: 9 + Math.floor(i / 5), lv: 1, t0: 0, crop }));
        const page = await open(size, save);
        for (const id of ['b1', 'b2', 'b3', 'b4']) {
          const r = await page.evaluate((id) => {
            const s = (window as any).game.scene.getScene('Farm');
            const b = s.save.buildings.find((q: any) => q.id === id);
            s.world.centerOn(b.x + 0.5, b.y + 0.5, 540, 1000);
            return null;
          }, id);
          void r;
          await go(page, 300);
          const b = (await state(page)).buildings.find((q) => q.id === id)!;
          await click(page, await cell(page, b.x + 0.5, b.y + 0.5), 500);
          const got = await page.evaluate(() => {
            const s = (window as any).game.scene.getScene('Farm');
            const cells = s.bubble?.list.flatMap((o: any) => o.list ?? []).filter((o: any) => /^seed_/.test(o.name)) ?? [];
            const q = s.bubble?.rect();
            const open = cells.filter((o: any) => o.list.some((c: any) => c.name === 'in_barn')).length;
            return { open, shut: cells.length - open, fit: !!q && q.x >= s.view.x && q.x + q.w <= s.view.x + s.view.w && q.y >= s.view.y && q.y + q.h <= s.view.y + s.view.h, scale: s.bubble?.scale };
          });
          expect(got.open === open_ && got.shut === shut && got.fit, `${w}, уровень ${L}, ${id}: в пузыре ${got.open} открытых и ${got.shut} закрытых, на экране целиком (масштаб ${got.scale?.toFixed(2)})`);
          if (id === 'b1' || L === 300) await shot(page, `new-seeds-${L}-${id}-${w}`);
          await page.evaluate(() => (window as any).game.scene.getScene('Farm').closeBubble?.());
          await go(page, 200);
        }
        if (L === 300) {
          // Все новые постройки разом — и окна загона, ресторана, магазин.
          await page.evaluate(async (types) => {
            const s = (window as any).game.scene.getScene('Farm');
            const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
            const F = await (0, eval)(`import('/src/farm/farm.ts')`);
            SaveService.update((d: any) => {
              d.harvest = d.coins = 99999;
              for (const t of types) {
                const at = F.findSpot(d, t, 9, 5);
                if (at) F.buy(d, t, at.x, at.y, Date.now());
              }
            });
            SaveService.update((d: any) => d.buildings.forEach((b: any) => ['teahouse', 'alpacas'].includes(b.type) && (b.lv = 5)));
            s.world.centerOn(24, 5, 540, 900);
          }, ['pigsty', 'apiary', 'duckpond', 'goatshed', 'rabbitry', 'fishpond', 'snackbar', 'oilmill', 'jamhouse', 'juicebar', 'icecream', 'tailor', 'restaurant', 'florist', 'school', 'observatory', 'ferris',
            'orchard', 'teahouse', 'alpacas', 'candleshop', 'chocolatery', 'museum', 'ostriches', 'toyshop', 'theatre', 'balloons', 'birdbath', 'flowerbike', 'sundial', 'hammock', 'telescope', 'gramophone', 'dovecote', 'treehouse', 'goldhen']);
          await go(page, 2500);
          const d = await state(page);
          expect(['duckpond', 'restaurant', 'ferris', 'florist', 'orchard', 'balloons', 'goldhen'].every((t) => d.buildings.some((b) => b.type === t && !b.build)), `${w}: новые постройки стоят`);
          await shot(page, `new-farm-${w}`);
          for (const [i, x, y] of [[1, 24, 2], [2, 18, 9], [3, 29, 23], [4, 18, 23], [5, 30, 9]] as const) {
            await page.evaluate(([x, y]) => (window as any).game.scene.getScene('Farm').world.centerOn(x, y, 540, 960), [x, y] as const);
            await go(page, 300);
            await shot(page, `new-farm${i}-${w}`);
          }
          for (const t of ['goatshed', 'pigsty', 'apiary', 'snackbar', 'restaurant', 'teahouse', 'alpacas'] as const) {
            const id = d.buildings.find((b) => b.type === t)!.id;
            await page.evaluate(({ id, t }) => {
              const s = (window as any).game.scene.getScene('Farm');
              const tap = () => s.tapItem(s.save.buildings.find((b: any) => b.id === id));
              tap();
              // Первое нажатие на загон кормит, второе — открывает окно.
              if (['alpacas', 'pigsty', 'apiary'].includes(t)) tap();
            }, { id, t });
            await go(page, 700);
            await shot(page, `new-${t}-${w}`);
            await page.keyboard.press('Escape');
            await go(page, 400);
          }
          await page.evaluate(() => (window as any).game.scene.getScene('Farm').barn('barn'));
          await go(page, 700);
          await shot(page, `new-barn-${w}`);
        }
        await page.context().close();
      }
    });
    // Стройка по времени: котлован, окно, ролик и клевер; улучшение, пока постройка работает.
    const building = only('build').map(async (size) => {
      const w = size.width;
      const save: SaveData = { ...emptySave(), level: 14, harvest: 2000, coins: 5000, gems: 60, barn: { wheat: 12, grass: 6 }, flags: { first_coop: true }, farmerSeen: 99 };
      save.plots = save.plots.map(() => true);
      const now = Date.now();
      save.buildings.push({ id: 'b1', type: 'cowshed', x: 24, y: 9, lv: 1, t0: 0 });
      const page = await open(size, save, 'ru', '&coach=off&ads=fake&rc=build_time_mult:1');
      const find = async (type: string) => (await state(page)).buildings.find((b) => b.type === type)!;
      const at = (b: { x: number; y: number }) => cell(page, b.x + 1, b.y + 1);
      await page.evaluate(() => (window as any).game.scene.getScene('Farm').startGhost('mill'));
      await go(page, 400);
      await click(page, await label(page, 'Поставить'), 700);
      if ((await state(page)).buildings.some((b) => b.type === 'mill')) await page.evaluate(() => (window as any).game.scene.getScene('Farm').exitBuild());
      await go(page, 1200);
      let mill = await find('mill');
      expect(!!mill?.build && mill.build.end - now >= 60 * 60_000, `${w}: мельница строится час`);
      await shot(page, `build-map-${w}`);
      await click(page, await at(mill), 700);
      await shot(page, `build-site-${w}`);
      expect(await page.evaluate(() => !!(window as any).game.scene.getScene('Farm').children.list.find((o: any) => o.name === 'site')), `${w}: тап по стройке — её окно`);
      const had = (await state(page)).gems;
      await click(page, await ui(page, named('gem_build')), 700);
      await shot(page, `build-rush-${w}`);
      await click(page, await ui(page, named('rush_yes')), 1200);
      mill = await find('mill');
      expect(!mill.build && (await state(page)).gems === had - 6, `${w}: достроена за 6 клевера`);
      await shot(page, `build-done-${w}`);
      // Улучшение коровника: идёт стройка, а коров можно кормить; ролик сокращает на час — хватает до конца.
      await click(page, await at(await find('cowshed')), 700);
      await page.evaluate(async () => {
        const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
        SaveService.update((d: any) => delete d.barn.grass);
      });
      await page.keyboard.press('Escape');
      await go(page, 500);
      const cow = await find('cowshed');
      await page.evaluate((id) => (window as any).game.scene.getScene('Farm').upgrade(id), cow.id);
      await go(page, 1200);
      expect((await find('cowshed')).build?.up === true && (await find('cowshed')).lv === 1, `${w}: коровник улучшается и пока прежнего уровня`);
      await shot(page, `build-up-${w}`);
      await click(page, await at(cow), 700);
      await shot(page, `build-up-win-${w}`);
      await click(page, await ui(page, named('ad_build')), 1500);
      expect((await find('cowshed')).lv === 2, `${w}: ролик закончил улучшение`);
      // Дом и амбар улучшаются: окна с отсчётом.
      for (const type of ['house', 'barn']) {
        const b = await find(type);
        await page.evaluate((id) => (window as any).game.scene.getScene('Farm').upgrade(id), b.id);
        await go(page, 1200);
        await click(page, await at(b), 700);
        await shot(page, `build-${type}-${w}`);
        await page.keyboard.press('Escape');
        await go(page, 500);
      }
      await click(page, await ui(page, `s.children.list.find((o) => o.type === 'Container' && o.x === 108 && o.depth === 10000)`), 700);
      await shot(page, `build-shop-${w}`);
      await page.context().close();
    });
    const levels = only('levels').map(async (size) => {
      const w = size.width;
      const save: SaveData = { ...emptySave(), level: 24, farmerSeen: 99, tractorsOwned: [...TRACTOR_IDS] };
      for (let i = 1; i <= 23; i++) save.stars[i] = ((i % 3) + 1) as 1 | 2 | 3;
      const page = await open(size, save);
      await go(page, 600);
      await shot(page, `levels-button-${w}`);
      // Карта — слева от кнопки уровня, не вплотную и целиком на экране, какой бы длинной ни была подпись.
      for (const label of ['', 'Уровень 300', 'Мակարդակ 300', 'Poziom 1000']) {
        const at = await page.evaluate((label) => {
          const s = (window as any).game.scene.getScene('Farm');
          if (label) (s.playBtn.setLabel(label), s.placePlay());
          const at = { gap: s.playBtn.x - s.playBtn.width / 2 - (s.levelsBtn.x + 68), left: s.levelsBtn.x - 68, right: s.playBtn.x + s.playBtn.width / 2 };
          (s.playBtn.setLabel('Уровень 24'), s.placePlay());
          return at;
        }, label);
        expect(at.gap >= 36 && at.left >= 20 && at.right <= 1060, `${w}: карта слева от кнопки, зазор ${Math.round(at.gap)} (${label || 'как есть'}: ${Math.round(at.left)}–${Math.round(at.right)})`);
      }
      await click(page, await ui(page, 's.levelsBtn'));
      await shot(page, `levels-${w}`);
      expect((await page.evaluate(outside)).length === 0, `${w}: подписи списка уровней в пределах экрана`);
      const tile = (n: number) => ui(page, named(`level_${n}`));
      const [a, b, c, d] = [await tile(22), await tile(23), await tile(24), await tile(25)];
      expect(a.y === b.y && b.y === c.y && d.y > c.y && a.x < b.x && b.x < c.x, `${w}: три уровня в ряд`);
      await click(page, d, 300);
      expect(await page.evaluate(() => (window as any).game.scene.isActive('Farm')), `${w}: закрытый уровень не открывается`);
      await click(page, b, 60);
      await page.evaluate(() => (window as any).game.step(((window as any).hlNow += 16), 16));
      const at = await page.evaluate(() => { const g = (window as any).game; return g.scene.isActive('Level') ? g.scene.getScene('Level').level : 0; });
      expect(at === 23, `${w}: пройденный уровень открыт ещё раз — ${at}`);
      await page.context().close();
      // Почти у конца готовых уровней: список открывается на текущем и доходит до 1000-го, «+1» к постройке — в магазине и в карточке.
      const far: SaveData = { ...richSave(), level: 995, unlocksSeenLevel: 988, farmerSeen: 999, tractorsOwned: [...TRACTOR_IDS] };
      for (let i = 1; i < 995; i++) far.stars[i] = ((i % 3) + 1) as 1 | 2 | 3;
      const end = await open(size, far, 'ru', '&coach=off&unlocks');
      await go(end, 1500);
      await shot(end, `levels-far-news-${w}`);
      expect(await end.evaluate(`(() => { const s = window.game.scene.getScene('Farm'); return !!${named('unlocks')}; })()`), `${w}: после 300-го есть новинки фермы`);
      await end.keyboard.press('Escape');
      await go(end, 500);
      await click(end, await ui(end, 's.levelsBtn'));
      await shot(end, `levels-far-${w}`);
      const [here, last] = [await ui(end, named('level_995')), await ui(end, named('level_1000'))];
      expect(here.y > 0 && here.y < size.height && last.y > here.y, `${w}: список открылся на 995-м, 1000-й ниже`);
      expect((await end.evaluate(outside)).length === 0, `${w}: четырёхзначный номер в пределах экрана`);
      await end.context().close();
    });
    // Грядки жестом: 10 пустых — 5 морковью, 5 капустой, потом все 10 одним серпом; полный амбар останавливает серп.
    const beds = only('beds').map(async (size) => {
      const w = size.width;
      const save = { ...emptySave(), level: 5, barn: {} };
      save.buildings = save.buildings.filter((b) => b.type !== 'bed' && b.type !== 'rock' && b.type !== 'path');
      for (let i = 0; i < 10; i++) save.buildings.push({ id: `g${i}`, type: 'bed', x: 25 + (i % 5), y: 8 + Math.floor(i / 5), lv: 1, t0: 0 });
      save.buildings = save.buildings.filter((b) => b.id.startsWith('g') || !(b.x >= 9 && b.y >= 7 && b.y <= 9));
      for (const p of save.plots.keys()) if (p < 64) save.plots[p] = true;
      const page = await open(size, save);
      const row = (y: number) => [25, 26, 27, 28, 29].map((x) => cell(page, x + 0.5, y + 0.5));
      const swipe = async (grip: string, points: { x: number; y: number }[], name = '') => {
        await draw(page);
        const a = await ui(page, grip);
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await go(page, 60);
        for (const [i, q] of points.entries()) {
          await page.mouse.move(q.x, q.y, { steps: 4 });
          await go(page, 60);
          if (name && i === 2) await shot(page, name);
        }
        await page.mouse.up();
        await go(page, 300);
      };
      const cam = () => page.evaluate(() => { const r = (window as any).game.scene.getScene('Farm').world.root; return [Math.round(r.x), Math.round(r.y)].join(); });
      await click(page, await cell(page, 27.5, 8.5));
      await shot(page, `bubble-${w}`);
      // У края экрана карта едет сама; потом грядки — в середину.
      let before = await cam();
      const grip = await ui(page, named('seed_carrot'));
      await page.mouse.move(grip.x, grip.y);
      await page.mouse.down();
      // Пока жест не дошёл до своей грядки, карта стоит; дошёл — у края экрана едет.
      await page.mouse.move(w - 8, grip.y, { steps: 6 });
      await go(page, 500);
      expect((await cam()) === before, `${w}: до своей грядки карта не едет`);
      const own = await cell(page, 27.5, 8.5);
      await page.mouse.move(own.x, own.y, { steps: 6 });
      await page.mouse.move(w - 8, own.y, { steps: 6 });
      await go(page, 500);
      await page.mouse.up();
      expect((await cam()) !== before, `${w}: у края карта едет за жестом`);
      await page.evaluate(async () => {
        const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
        SaveService.update((d: any) => d.buildings.forEach((b: any) => b.type === 'bed' && (delete b.crop, delete b.grow)));
        (window as any).game.scene.getScene('Farm').world.centerOn(27.5, 9, 540, 960);
      });
      await go(page, 300);
      await click(page, await cell(page, 25.5, 8.5));
      before = await cam();
      await swipe(named('seed_carrot'), await Promise.all(row(8)), `sow-${w}`);
      let crops = (await state(page)).buildings.filter((b) => b.type === 'bed').map((b) => b.crop ?? '-');
      expect(crops.slice(0, 5).every((c) => c === 'carrot') && crops.slice(5).every((c) => c === '-'), `${w}: пять грядок засеяны морковью: ${crops}`);
      expect((await cam()) === before, `${w}: карта под жестом не сдвинулась`);
      await click(page, await cell(page, 25.5, 9.5));
      await swipe(named('seed_cabbage'), await Promise.all(row(9)));
      crops = (await state(page)).buildings.filter((b) => b.type === 'bed').map((b) => b.crop ?? '-');
      expect(crops.slice(5).every((c) => c === 'cabbage') && crops[0] === 'carrot', `${w}: ещё пять — капустой: ${crops}`);
      expect((await state(page)).settings.lastCrop === 'cabbage', `${w}: последняя культура запомнилась`);
      // Растущие стоят неподвижно, спелые «дышат».
      const breathing = () => page.evaluate(() => { const s = (window as any).game.scene.getScene('Farm'); return [...s.world.sprites.values()].filter((q: any) => q.plants?.length === 4 && q.plants.every((o: any) => s.tweens.getTweensOf(o).length)).length; });
      expect(await page.evaluate(() => [...(window as any).game.scene.getScene('Farm').world.sprites.values()].some((q: any) => q.plants)), `${w}: на грядках стоят растения`);
      expect((await breathing()) === 0, `${w}: растущие культуры не пульсируют`);
      const ripen = (barn: object) =>
        page.evaluate(async (barn) => {
          const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
          SaveService.update((d: any) => {
            d.barn = barn;
            d.buildings.forEach((b: any) => b.type === 'bed' && ((b.t0 = 1), (b.crop ??= 'carrot')));
          });
        }, barn);
      await ripen({});
      await go(page, 1100);
      expect((await breathing()) === 10, `${w}: спелые культуры пульсируют`);
      await shot(page, `ripe-${w}`);
      await click(page, await cell(page, 25.5, 8.5));
      await swipe(named('sickle'), [...(await Promise.all(row(8))), ...(await Promise.all(row(9))).reverse()], `reap-${w}`);
      let d = await state(page);
      expect(d.barn.carrot === 10 && d.barn.cabbage === 10 && d.buildings.every((b) => !b.crop), `${w}: десять грядок собраны одним жестом`);
      // Осталось место на две грядки: третью серп не берёт.
      await go(page, 1500);
      await ripen({ wheat: BARN.base - 4 });
      await go(page, 1100);
      await click(page, await cell(page, 25.5, 8.5));
      await swipe(named('sickle'), await Promise.all(row(8)));
      await shot(page, `reap-full-${w}`);
      d = await state(page);
      expect(d.barn.carrot === 4 && d.buildings.filter((b) => b.crop).length === 8, `${w}: амбар заполнился — серп остановился`);
      await page.context().close();
    });
    // Задача 25: пузырь висит над соседними грядками — жест начинается только со своей.
    const armed = only('beds').map(async (size) => {
      const w = size.width;
      const save = { ...emptySave(), level: 5, barn: {} };
      save.buildings = save.buildings.filter((b) => b.type !== 'bed');
      for (let i = 0; i < 16; i++) save.buildings.push({ id: `q${i}`, type: 'bed', x: 33 + (i % 4), y: 8 + Math.floor(i / 4), lv: 1, t0: 0 });
      for (const p of save.plots.keys()) if (p < 64) save.plots[p] = true;
      const page = await open(size, save);
      await page.evaluate(() => ((s) => s.world.centerOn(35, 8.5, 540, s.view.y + 440))((window as any).game.scene.getScene('Farm')));
      await go(page, 300);
      const look = () =>
        page.evaluate(() => {
          const s = (window as any).game.scene.getScene('Farm');
          const own = s.save.buildings.find((b: any) => b.id === s.bubble?.bed);
          const q = s.bubble?.rect();
          return { bed: s.bubble?.bed ?? null, shown: !!s.bubble?.visible, aim: !!s.world.aimed, below: !!q && q.y > s.world.toScreen(0, (own.y + 1) * 132).y };
        });
      const beds = async () => (await state(page)).buildings.filter((b) => b.type === 'bed').map((b) => (b.crop ? '1' : '0')).join('');
      const pic = async (name: string) => (await shot(page, `armed-${name}-${w}`), copyFileSync(`${OUT}/farm-armed-${name}-${w}.png`, `artifacts/e2e/plant-armed-${name}-${w}.png`));
      const at = (x: number, y: number) => cell(page, 33.5 + x, 8.5 + y);
      const to = async (x: number, y: number) => {
        const q = await at(x, y);
        await page.mouse.move(q.x, q.y, { steps: 5 });
        await go(page, 60);
      };
      const take = async (what: string) => {
        await draw(page);
        const a = await ui(page, named(what));
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        await go(page, 60);
      };
      for (const [kind, tool, before, own, after] of [
        ['sow', 'seed_carrot', '0000000000000000', '0100000000000000', '1111000000000000'],
        ['reap', 'sickle', '1111111111111111', '1011111111111111', '0000111111111111'],
      ] as const) {
        if (kind === 'reap') {
          await page.evaluate(async () => {
            const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
            SaveService.update((d: any) => d.buildings.forEach((b: any) => b.type === 'bed' && ((b.t0 = 1), (b.crop ??= 'carrot'))));
          });
          await go(page, 1100);
        }
        await click(page, await at(1, 0));
        const start = await look();
        expect(start.bed === 'q1' && start.shown && start.below, `${w} ${kind}: пузырь у своей грядки, под ней — другие`);
        await pic(`${kind}-bubble`);
        // Отпустили по дороге: ничего не тронуто, пузырь на месте.
        await take(tool);
        for (const [x, y] of [[3, 3], [0, 2], [3, 1]]) await to(x, y);
        const way = await look();
        expect(way.aim && !way.shown && (await beds()) === before, `${w} ${kind}: по дороге к своей грядке соседние не тронуты, она подсвечена`);
        await pic(`${kind}-way`);
        await page.mouse.up();
        await go(page, 300);
        const back = await look();
        expect(back.bed === 'q1' && back.shown && !back.aim && (await beds()) === before, `${w} ${kind}: отпустили раньше — ничего не тронуто, пузырь снова на месте`);
        await pic(`${kind}-back`);
        // Второй раз — через соседние до своей, потом весь ряд и назад.
        await take(tool);
        for (const [x, y] of [[2, 3], [2, 1], [1, 1]]) await to(x, y);
        expect((await beds()) === before, `${w} ${kind}: через соседние — всё ещё не тронуты`);
        await to(1, 0);
        const on = await look();
        expect(!on.aim && (await beds()) === own, `${w} ${kind}: дошёл до своей — тронута только она, подсветка погасла`);
        await to(0, 0);
        await to(3, 0);
        await pic(`${kind}-row`);
        await page.mouse.up();
        await go(page, 300);
        expect((await beds()) === after && !(await look()).bed, `${w} ${kind}: дальше — весь ряд, пузырь закрылся: ${await beds()}`);
      }
      await page.context().close();
    });
    // Строка наград во всех окнах: число справа от своей картинки, следующая картинка — после числа.
    const rewards = only('rewards').map(async (size) => {
      const w = size.width;
      const quests = { day: dayKey(Date.now()), list: [{ id: 'win', goal: 3, progress: 1, claimed: false }, { id: 'carrot', goal: 40, progress: 12, claimed: false }, { id: 'perfect', goal: 2, progress: 2, claimed: false }], chestClaimed: false };
      const page = await open(size, { ...emptySave(), level: 34, coins: 900, farmerXp: 900, quests, barn: { wheat: 9, egg: 4, milk: 3, bread: 2 } });
      /** Наезды и вылеты за экран в строках наград сцены. */
      const bad = (scene: string) =>
        page.evaluate((scene) => {
          const s = (window as any).game.scene.getScene(scene);
          const out: string[] = [];
          let rows = 0;
          const view = s.cameras.main.worldView;
          const walk = (o: any) => {
            if (o.name === 'reward_row') {
              rows++;
              const at = o.slots.map((q: any) => ({ pic: q.box.list[0].getBounds?.(), text: q.label?.getBounds() }));
              at.forEach((q: any, i: number) => {
                const name = o.slots[i].label?.text ?? '?';
                if (q.pic && q.text && q.text.left < q.pic.right - 1) out.push(`${name}: число на картинке`);
                const end = (q.text ?? q.pic)?.right ?? 0;
                if (end > view.right - 20) out.push(`${name}: за экраном`);
                const next = at[i + 1];
                if (next?.pic && Math.abs(o.slots[i].box.y - o.slots[i + 1].box.y) < 1 && next.pic.left < end - 1) out.push(`${name}: под соседней картинкой`);
              });
            }
            (o.list || []).forEach(walk);
          };
          s.children.list.forEach(walk);
          return { rows, out };
        }, scene);
      const look = async (name: string, code: string, min = 1) => {
        await page.evaluate(`(async () => { const s = window.game.scene.getScene('Farm'); const m = await import('/src/ui/progressWindows.ts'); const fw = await import('/src/ui/farmWindows.ts'); const dw = await import('/src/ui/dailyWindows.ts'); const cs = await import('/src/ui/chestScene.ts'); void (${code}); })()`);
        await go(page, 3000);
        await shot(page, `gain-${name}-${w}`);
        const r = await bad('Farm');
        expect(r.rows >= min && !r.out.length, `${w}: строка наград, ${name} (${r.rows}) ${r.out.join('; ')}`);
        await page.evaluate(`import('/src/backNav.ts').then((m) => void m.popBack())`);
        await go(page, 500);
      };
      await look('chest', `cs.openChest(s, 'Сундук', { coins: 1240, boosters: ['tow', 'tow', 'shed', 'turn'], item: 'fountain' })`);
      await look('coins', `m.openReward(s, 'Награда', { coins: 60, boosters: [] })`);
      await look('quests', `m.openQuests(s, () => 5 * 3600_000, () => {})`, 2);
      await look('farmer', `m.openFarmer(s, s.save)`);
      await look('orders', `s.orders(s.save.buildings.find((b) => b.type === 'orders'))`, 4);
      await look('login', `dw.openLogin(s, s.save, '2026-12-31', () => {})`, 7);
      await look('shop', `s.shop('build')`, 2);
      const win = async (name: string, full: object, used: number) => {
        await page.evaluate(
          async ([full, used]) => {
            const w = window as any;
            const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
            SaveService.update((d: any) => Object.assign(d, { level: 34, barn: { wheat: used } }));
            const was = ['Farm', 'Level'].map((k) => w.game.scene.getScene(k)).find((s: any) => w.game.scene.isActive(s.sys.settings.key));
            was.scene.start('Level', { level: 34 });
            w.game.scene.processQueue();
            const s = w.game.scene.getScene('Level');
            s.tweens.getDelta = () => 33;
            s.full = full;
            s.showWin();
            for (let k = 0; k < 1800; k += 33) s.sys.step((w.hlNow += 33), 33);
          },
          [full, used] as const,
        );
        await shot(page, `win-${name}-${w}`);
        const r = await bad('Level');
        expect(r.rows === 2 && !r.out.length, `${w}: окно победы, ${name} ${r.out.join('; ')}`);
      };
      await win('barn', { carrot: 4, wheat: 3, tomato: 1 }, 10);
      await win('many', { carrot: 1, wheat: 1, tomato: 1, eggplant: 1, blueberry: 1, cabbage: 1 }, 10);
      await win('over', { wheat: 3, tomato: 1, blueberry: 2 }, BARN.base - 1);
      expect((await state(page)).barn.wheat! >= BARN.base, `${w}: награда легла сверх вместимости`);
      await page.context().close();
    });
    // Цепочки: корм, сбор в амбар, продажа, рецепт, заказ с грузовиком, полный амбар.
    const chain = only('chain').map(async (size) => {
      const w = size.width;
      const page = await open(size, richSave());
      const see = (x: number, y: number) => page.evaluate(([x, y]) => (window as any).game.scene.getScene('Farm').world.centerOn(x, y, 540, 960), [x, y]);
      const of = (d: SaveData, type: string) => d.buildings.find((b) => b.type === type)!;
      await see(25.5, 6);
      await go(page, 1500);
      await shot(page, `chain-${w}`);
      // Овцы голодны: один тап — корм из амбара.
      await click(page, await cell(page, 25, 5), 300);
      await shot(page, `feed-${w}`);
      let d = await state(page);
      expect(of(d, 'sheepfold').jobs?.[0].n === 2 && d.barn.grass === 4, `${w}: овцы накормлены одним тапом`);
      await click(page, await cell(page, 28, 4), 200);
      await shot(page, `milk-${w}`);
      d = await state(page);
      expect(d.barn.milk === 11 && !of(d, 'cowshed').jobs, `${w}: молоко в амбаре`);
      await go(page, 1200);
      await click(page, await cell(page, 28, 7));
      await shot(page, `pen-${w}`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      // Кормить нечем: над загоном — корм с восклицательным знаком, а не пустота.
      const barn = await page.evaluate(async () => {
        const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
        const s = (window as any).game.scene.getScene('Farm');
        const was = { ...SaveService.load().barn };
        SaveService.update((q: any) => void ((q.barn = {}), (q.harvest = 128)));
        s.refresh();
        return was;
      });
      await go(page, 400);
      const lack = await page.evaluate(() => [...(window as any).game.scene.getScene('Farm').world.bubbles.values()].filter((c: any) => String(c.getData('sig')).endsWith(':2')).length);
      expect(lack > 0, `${w}: голодные животные без корма отмечены (${lack})`);
      await shot(page, `hungry-${w}`);
      await click(page, await cell(page, 28, 4));
      await shot(page, `short-${w}`);
      await page.keyboard.press('Escape');
      await page.evaluate(async (b) => {
        const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
        SaveService.update((q: any) => void (q.barn = b));
        (window as any).game.scene.getScene('Farm').refresh();
      }, barn);
      await go(page, 400);
      // Мельница: готовая мука — в амбар, потом рецепт в свободное место очереди.
      await click(page, await cell(page, 28, 10), 1300);
      await click(page, await cell(page, 28, 10));
      const flour = (await state(page)).barn.flour!;
      await click(page, await ui(page, "s.named('craft_flour')"));
      await shot(page, `craft-${w}`);
      d = await state(page);
      expect(flour === 5 && of(d, 'mill').jobs!.length === 2 && d.barn.wheat === 7, `${w}: рецепт в очереди`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      // Лавка: продать яйца.
      const cash = d.coins;
      await click(page, await cell(page, 22, 11));
      await shot(page, `stall-${w}`);
      const seen = (names: string[]) => page.evaluate((names) => names.filter((n) => (window as any).game.scene.getScene('Farm').named(n)), names);
      const day = dayKey(Date.now());
      const best = dailyGood(d, day)!;
      const cost = (g: Good) => Math.round(PRICE[g] * (g === best ? STALL.mult : 1));
      expect((await seen(['day_good', `sell_${best}`, 'upgrade', 'build_row', 'to_stall'])).join() === `day_good,sell_${best}`, `${w}: лавка — продажа и товар дня (${best}), улучшения амбара нет`);
      await click(page, await ui(page, "s.named('sell1_egg')"));
      await click(page, await ui(page, "s.named('sell_milk')"));
      const milk = d.barn.milk!;
      const egg = d.barn.egg!;
      d = await state(page);
      expect(milk > 1 && d.coins === cash + cost('egg') + milk * cost('milk') && d.barn.egg === egg - 1 && !d.barn.milk, `${w}: яйцо и всё молоко проданы, ${best} — дороже`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      // Амбар строится: в лавке об этом ни слова, а в амбаре — таймер и ни одной кнопки продажи.
      await page.evaluate(async () => {
        const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
        SaveService.update((q: any) => (q.buildings.find((b: any) => b.type === 'barn').build = { from: Date.now(), end: Date.now() + 28 * 60_000, up: true }));
      });
      await click(page, await cell(page, 22, 11));
      await shot(page, `stall-building-${w}`);
      expect(!(await seen(['upgrade', 'build_row'])).length && !!(await seen(['stall_barn'])).length, `${w}: амбар строится — в лавке стройки нет`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      await page.evaluate(() => (window as any).game.scene.getScene('Farm').barn('barn'));
      await go(page, 700);
      await shot(page, `barn-building-${w}`);
      const sales = GOODS.flatMap((g) => [`sell_${g}`, `sell1_${g}`]);
      expect((await seen(['build_row', 'to_stall', ...sales])).join() === 'build_row,to_stall', `${w}: в амбаре — стройка, продажи нет`);
      await click(page, await ui(page, "s.named('to_stall')"), 900);
      expect((await seen(['stall_barn', 'build_row'])).join() === 'stall_barn', `${w}: «Продать в лавке» открывает лавку`);
      await page.keyboard.press('Escape');
      await page.evaluate(async () => {
        const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
        SaveService.update((q: any) => delete q.buildings.find((b: any) => b.type === 'barn').build);
      });
      await go(page, 400);
      await page.keyboard.press('Escape');
      await go(page, 400);
      // Доска: выполнить, выбросить.
      await see(25.5, 9);
      await go(page, 100);
      await click(page, await cell(page, 26.5, 11.5));
      await shot(page, `orders-${w}`);
      // Таймер идёт каждую секунду, стоит на месте и не перерисовывает окно.
      const timer = () =>
        page.evaluate(() => {
          const s = (window as any).game.scene.getScene('Farm');
          let hit: any;
          const walk = (o: any) => (/\d+м \d\dс/.test(o.text ?? '') && (hit ??= o), (o.list || []).forEach(walk));
          s.children.list.forEach(walk);
          const old = (window as any).hlTimer;
          (window as any).hlTimer = hit;
          return { text: hit?.text as string, x: hit?.x as number, same: old === hit };
        });
      const t1 = await timer();
      await page.waitForTimeout(1100);
      await go(page, 300);
      const t2 = await timer();
      expect(!!t1.text && t1.text !== t2.text && t1.x === t2.x && t2.same, `${w}: таймер заказа идёт: «${t1.text}» → «${t2.text}»`);
      const coins = d.coins;
      await click(page, await ui(page, "s.named('order_send')"), 1500);
      for (let k = 0; k < 12 && !(await page.evaluate(() => (window as any).game.scene.getScene('Farm').children.list.some((o: any) => o.texture?.key === 'art:goods/crate'))); k++) await go(page, 300);
      await go(page, 260);
      await shot(page, `truck-${w}`);
      d = await state(page);
      expect(d.coins >= coins + 27 && d.orders.done === 13 && d.barn.wheat === 2, `${w}: заказ выполнен`);
      await go(page, 6000);
      expect(await page.evaluate(() => { const s = (window as any).game.scene.getScene('Farm'); return !s.flying && !s.truckBusy; }), `${w}: грузовик уехал, монеты долетели`);
      await click(page, await cell(page, 26.5, 11.5));
      await click(page, await ui(page, '(() => { let b; const walk = (o) => { if (o.name === "order_wait") b = o; (o.list || []).forEach(walk); }; s.children.list.forEach(walk); const l = b.parentContainer.list; return l[l.indexOf(b) + 1]; })()'));
      await shot(page, `orders2-${w}`);
      expect((await state(page)).orders.list.filter((o) => !o.want.length).length === 3, `${w}: заказ выброшен`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      // Магазин показывает «вход → выход».
      await click(page, await ui(page, 's.shopBtn'));
      await shot(page, `shop-chain-${w}`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      // Полный амбар: сбор не идёт, тап открывает амбар.
      await page.evaluate(async () => {
        const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
        SaveService.update((d: any) => {
          d.barn = { carrot: 200, egg: 50, milk: 10 };
          d.buildings.find((b: any) => b.type === 'cowshed').jobs = [{ g: 'milk', n: 3, end: 1 }];
        });
      });
      await see(25.5, 6);
      await go(page, 1100);
      await shot(page, `full-${w}`);
      await click(page, await cell(page, 28, 4), 1200);
      await shot(page, `full-barn-${w}`);
      expect(of(await state(page), 'cowshed').jobs!.length === 1 && (await page.evaluate(outside)).length === 0, `${w}: амбар полон — ничего не пропало`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      // После 3-го уровня — места без потолка, окно не закрывается; на третье не хватает.
      await page.evaluate(async () => {
        const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
        SaveService.update((d: any) => {
          d.coins = 1300;
          d.barn = { carrot: 34, cabbage: 27, wheat: 15, tomato: 35, eggplant: 32, blueberry: 36, egg: 35, milk: 11, flour: 6 };
          d.buildings.find((b: any) => b.type === 'barn').lv = 3;
        });
        (window as any).game.scene.getScene('Farm').barn('barn');
      });
      await go(page, 700);
      await shot(page, `barn-coins-${w}`);
      for (let i = 0; i < 2; i++) await click(page, await ui(page, "s.named('upgrade')"), 500);
      await shot(page, `barn-coins-after-${w}`);
      d = await state(page);
      expect(of(d, 'barn').lv === 5 && d.coins === 50, `${w}: амбар расширен дважды за монеты (${of(d, 'barn').lv}, ${d.coins})`);
      await click(page, await ui(page, "s.named('upgrade')"), 400);
      expect(of(await state(page), 'barn').lv === 5, `${w}: монет не хватает — кнопка не нажимается`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      await shot(page, `barn-coins-map-${w}`);
      await page.context().close();
    });
    await Promise.all([...basic, ...land, ...map, ...edges, ...foot, ...frames, ...beds, ...armed, ...rewards, ...developed, ...chain, ...progress, ...levels, ...building, ...fresh]);
    // Покупки и ролики — на заглушках: деньги не списываются.
    // ── Списки с прокруткой: магазин, амбар, гараж, звёзды, языки ──
    const scroll = only('scroll').map(async (size) => {
      const w = size.width;
      const goods = Object.fromEntries(['wheat', 'carrot', 'cabbage', 'tomato', 'eggplant', 'blueberry', 'egg', 'milk', 'wool', 'truffle', 'honey', 'flour', 'bread'].map((g) => [g, 5]));
      const stars = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [i + 1, 3]));
      const page = await open(size, { ...emptySave(), level: 61, coins: 9000, harvest: 9000, barn: goods, stars } as any);
      const f = `window.game.scene.getScene('Farm')`;
      const pos = () => page.evaluate((q) => (0, eval)(`(s) => ${q}`)((window as any).game.scene.getScene('Farm')).pos, named('list')) as Promise<number>;
      const run = (code: string) => page.evaluate(`void ${f}.${code}`).then(() => go(page, 600));
      const near = (p: { x: number; y: number }, dy: number) => ({ x: p.x, y: p.y + dy });
      const flick = async (dy: number, hold = false) => {
        const a = { x: w * 0.3, y: size.height * (dy < 0 ? 0.68 : 0.42) };
        await draw(page);
        await page.mouse.move(a.x, a.y);
        await page.mouse.down();
        for (let i = 1; i <= 6; i++) {
          await page.mouse.move(a.x, a.y + (dy * i) / 6);
          await go(page, 16);
        }
        if (hold) return;
        await page.mouse.up();
      };
      const owned = async () => (await state(page)).buildings.length;
      const ghost = () => page.evaluate(`!!${f}.ghost`) as Promise<boolean>;

      await run(`shop('build')`);
      await shot(page, `scroll-shop-${w}`);
      const arrows = await page.evaluate(() => {
        const hit: string[] = [];
        const walk = (o: any) => (/^\d+\/\d+$/.test(o.text ?? '') && o.parentContainer?.list?.length === 3 && hit.push(o.text), (o.list || []).forEach(walk));
        (window as any).game.scene.getScene('Farm').children.list.filter((o: any) => o.depth === 20000).forEach(walk);
        return hit;
      });
      expect(!arrows.length, `${w}: страниц и стрелок в магазине нет`);
      await flick(-150);
      const thrown = await pos();
      await go(page, 100);
      const rolling = await pos();
      await go(page, 2500);
      const rest = await pos();
      expect(thrown > 0 && rolling > thrown && rest > rolling, `${w}: список едет за пальцем и дальше по инерции (${[thrown, rolling, rest].map(Math.round)})`);
      expect(!(await ghost()), `${w}: свайп по карточкам — не покупка`);
      await shot(page, `scroll-shop-mid-${w}`);
      // За краем — резинка и возврат.
      await page.evaluate((q) => (0, eval)(`(s) => ${q}`)((window as any).game.scene.getScene('Farm')).scrollTo(0), named('list'));
      await flick(150, true);
      const inner = `${named('list')}.list[0].list[0].y`;
      const pulled = await page.evaluate((q) => (0, eval)(`(s) => ${q}`)((window as any).game.scene.getScene('Farm')), inner);
      await shot(page, `scroll-shop-edge-${w}`);
      await page.mouse.up();
      await go(page, 1500);
      const back = await page.evaluate((q) => (0, eval)(`(s) => ${q}`)((window as any).game.scene.getScene('Farm')), inner);
      expect(pulled > back + 40 && (await pos()) === 0, `${w}: у края пружинит (${Math.round(pulled)} → ${Math.round(back)})`);
      // Карточка, уехавшая под вкладки, не нажимается.
      await run('named("list").scrollTo(330)');
      const hidden = await ui(page, `(() => { const l = ${named('list')}; const c = l.list[0].list.find((o) => o.visible); return c; })()`);
      const tabs = await label(page, 'Декор');
      expect(hidden.y < tabs.y + 60, `${w}: верхняя карточка частью под вкладками`);
      await click(page, { x: w * 0.27, y: tabs.y + (w > 400 ? 26 : 24) }, 500);
      expect(!(await ghost()), `${w}: под вкладками ничего не нажалось`);
      // Покупка и возврат — то же место; другая вкладка — с начала.
      await run('named("list").reveal("mill")');
      const at = await pos();
      const n = await owned();
      const buy = await ui(page, named('buy_mill'));
      await click(page, near(buy, 0), 700);
      expect(await ghost(), `${w}: тап по карточке после прокрутки — покупка`);
      await page.evaluate(`${f}.exitBuild?.()`);
      await go(page, 400);
      await run('shop()');
      expect(at > 0 && Math.abs((await pos()) - at) < 2, `${w}: вернулись в магазин на то же место (${Math.round(at)})`);
      expect((await owned()) === n, `${w}: без «Поставить» ничего не куплено`);
      await click(page, await label(page, 'Декор'), 500);
      expect((await pos()) === 0, `${w}: новая вкладка — с начала`);
      await shot(page, `scroll-deco-${w}`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      // Лавка: продаём из нижнего ряда.
      await page.evaluate(`import('/src/ui/farmWindows.ts').then((m) => void m.openStall(${f}, { sell: (g, n) => (window.hlSold = [g, n]), move() {} }))`);
      await go(page, 600);
      await shot(page, `scroll-barn-${w}`);
      await flick(-150);
      await go(page, 2500);
      await click(page, await ui(page, named('sell_bread')), 400);
      expect(String(await page.evaluate('window.hlSold')) === 'bread,5', `${w}: лавка — товар из нижнего ряда продаётся`);
      await shot(page, `scroll-barn-end-${w}`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      for (const [name, open] of [['levels', 'levels()'], ['garage', 'garage()']]) {
        await run(open);
        const from = await pos();
        await shot(page, `scroll-${name}-${w}`);
        await flick(name === 'levels' ? 150 : -150);
        await go(page, 2500);
        expect((await pos()) !== from, `${w}: ${name} — список едет`);
        await shot(page, `scroll-${name}-2-${w}`);
        await page.keyboard.press('Escape');
        await go(page, 400);
      }
      await page.context().close();
    });
    await Promise.all(scroll);
    if (part === 'scroll') throw 0;
    // ── Грузовик: по дороге и дорожкам, со спрайтом по направлению ──
    const truck = only('truck').map(async (size) => {
      const w = size.width;
      const lane = [[23, 11], [23, 10], [23, 9], [24, 9], [25, 9]].map(([x, y], i) => ({ id: `b${i + 1}`, type: 'path', x, y, lv: 1, t0: 0 }));
      const page = await open(size, { ...emptySave(), level: 12, buildings: [...lane, { id: 's9', type: 'orders', x: 24, y: 8, lv: 1, t0: 0 }] } as any);
      for (const full of [false, true]) {
        const name = full ? 'все виды' : 'только сбоку';
        const out = await page.evaluate(
          async (full) => {
            const g = (window as any).game;
            const s = g.scene.getScene('Farm');
            const W = s.world;
            W.centerOn(24.5, 10, 540, 960);
            // Без видов спереди и сзади грузовик не сворачивает с главной дороги.
            const views = W.truckViews;
            if (!full) W.truckViews = () => null;
            const { driveable } = await (0, eval)(`import('/src/farm/route.ts')`);
            const { artBox } = await (0, eval)(`import('/src/ui/art.ts')`);
            const ok = driveable(s.save, full);
            const rnd = Math.random;
            Math.random = () => 0.1; // слева направо
            const load: { go?: () => void } = {};
            const before = new Set(W.root.list);
            W.drive({ type: 'orders', x: 24, y: 8 }, (_at: unknown, done: () => void) => (load.go = done));
            Math.random = rnd;
            const c = W.root.list.find((o: any) => !before.has(o) && o.type === 'Container');
            const img = c.list[1].list[0];
            const side = img.texture.key;
            const r = { size: {} as Record<string, number>, sway: 0, off: 0, grass: 0, jump: 0, jerk: 0, looks: [] as string[], min: 1, wrong: 0, stop: [] as number[], puffs: 0, gone: false };
            let [x, y, v] = [c.x, c.y, NaN];
            // Шаги без отрисовки: проверяется езда, а не картинка.
            const step = () => s.sys.step(((window as any).hlNow += 16), 16);
            for (let k = 0; k < 3000 && c.active; k++) {
              step();
              if (!c.active) break;
              const [dx, dy] = [c.x - x, c.y - y];
              const cell = { x: Math.round(c.x / 132 - 0.5), y: Math.round(c.y / 132 - 0.86) };
              if (!ok(cell)) r.grass++;
              const now = Math.hypot(dx, dy);
              r.jump = Math.max(r.jump, now);
              if (!Number.isNaN(v)) r.jerk = Math.max(r.jerk, Math.abs(now - v));
              const flat = img.texture.key === side;
              const look = flat ? (c.list[1].scaleX > 0 ? 'right' : 'left') : img.texture.key.split('_').pop();
              // Колёса стоят на дороге, качается только кузов; размер — по непрозрачной части.
              const [bl, , br, bb] = artBox(img.texture.key.slice(4));
              r.size[look] = Math.round((br - bl) * img.displayWidth);
              r.off = Math.max(r.off, Math.abs(img.y + (bb - img.originY) * img.displayHeight));
              r.sway = Math.max(r.sway, -c.list[1].list[1].y);
              if (look !== r.looks[r.looks.length - 1]) r.looks.push(look);
              const squash = Math.abs(c.list[1].scaleX);
              r.min = Math.min(r.min, squash);
              // Рисунок совпадает с ходом (кроме доворота).
              const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
              if (now > 0.5 && squash === 1 && look !== dir) r.wrong++;
              r.puffs = Math.max(r.puffs, W.root.list.filter((o: any) => o.type === 'Arc' && o.fillColor === 0xe9d3a6).length);
              if (load.go) {
                r.stop = [cell.x, cell.y];
                load.go();
                load.go = undefined;
              }
              [x, y, v] = [c.x, c.y, now];
            }
            r.gone = !c.active;
            W.truckViews = views;
            return r;
          },
          full,
        );
        expect(out.gone && !out.grass, `${w}: ${name} — на траву не съехал и уехал`);
        expect(out.jump < 7 && out.jerk < 1, `${w}: ${name} — без прыжков (шаг до ${out.jump.toFixed(1)}, рывок до ${out.jerk.toFixed(2)})`);
        expect(!out.wrong && out.looks.join() === (full ? 'right,up,right,left,down,right' : 'right'), `${w}: ${name} — рисунок по ходу: ${out.looks}`);
        expect(out.stop.join() === (full ? '24,9' : '24,12'), `${w}: ${name} — встал у доски: ${out.stop}`);
        expect(out.puffs > 2, `${w}: ${name} — пыль при старте`);
        expect(out.off < 0.5 && out.sway > 0.5 && out.sway <= 2, `${w}: ${name} — колёса на дороге, кузов качается до ${out.sway.toFixed(1)}`);
        if (full) expect(out.size.right === out.size.left && out.size.up === out.size.down && out.size.right > 170 && out.size.right < 220 && out.size.up < 80, `${w}: размер на поворотах один: ${JSON.stringify(out.size)}`);
        if (full) expect(out.min > 0.8 && out.min < 0.88, `${w}: доворот сжимает кузов до ${out.min.toFixed(2)}`);
      }
      // Снимки: грузовик в каждую сторону — кадр посреди прямого отрезка.
      const near = async (name: string) => {
        const at = await page.evaluate(() => {
          const w = window as any;
          const s = w.game.scene.getScene('Farm');
          const p = s.world.toScreen(w.hlCar.x, w.hlCar.y);
          const cam = s.cameras.main;
          const box = w.game.canvas.getBoundingClientRect();
          return { x: box.x + ((p.x - cam.worldView.x) / cam.worldView.width) * box.width, y: box.y + ((p.y - cam.worldView.y) / cam.worldView.height) * box.height };
        });
        await shot(page, name);
        const file = `${OUT}/farm-${name}-near.png`;
        await page.screenshot({ path: file, clip: { x: Math.max(0, Math.min(w - 220, at.x - 110)), y: at.y - 130, width: 220, height: 190 } });
        if (w === 430) copyFileSync(file, `artifacts/e2e/${name.replace(/-\d+$/, '')}.png`);
      };
      await page.evaluate(() => {
        const w = window as any;
        const W = w.game.scene.getScene('Farm').world;
        const rnd = Math.random;
        Math.random = () => 0.1;
        const before = new Set(W.root.list);
        W.drive({ type: 'orders', x: 24, y: 8 }, (_a: unknown, done: () => void) => done());
        Math.random = rnd;
        w.hlCar = W.root.list.find((o: any) => !before.has(o) && o.type === 'Container');
      });
      for (const dir of ['right', 'up', 'left', 'down'])  {
        const seen = await page.evaluate((dir) => {
          const w = window as any;
          const s = w.game.scene.getScene('Farm');
          const cab = w.hlCar.list[1];
          for (let k = 0, n = 0; k < 2500 && w.hlCar.active; k++) {
            s.sys.step((w.hlNow += 16), 16);
            const key = cab.list[0].texture.key.split('_').pop();
            const p = s.world.toScreen(w.hlCar.x, w.hlCar.y);
            n = (key === 'right' ? (cab.scaleX > 0 ? 'right' : 'left') : key) === dir && Math.abs(cab.scaleX) === 1 && p.x > 200 && p.x < 880 ? n + 1 : 0;
            if (n > 14) return true;
          }
          return false;
        }, dir);
        expect(seen, `${w}: грузовик едет: ${dir}`);
        if (seen) await near(`truck-${dir}-${w}`);
      }
      // Пёс бежит на лапах: кадры меняются, картинка не подпрыгивает и не наклоняется.
      for (const left of [false, true]) {
        const dog = await page.evaluate((left) => {
          const w = window as any;
          const s = w.game.scene.getScene('Farm');
          s.world.root.list.filter((o: any) => o === w.hlCar).forEach((o: any) => o.destroy());
          const rnd = Math.random;
          Math.random = () => (left ? 0.1 : 0.9);
          s.world.stroll();
          Math.random = rnd;
          const c = (w.hlCar = s.world.root.list.find((o: any) => o.name === 'dog_run'));
          const pic = c.list[1];
          const [y, x0, keys] = [c.y, c.x, new Set<string>()];
          let hop = 0;
          for (let k = 0; k < 1200; k++) {
            s.sys.step((w.hlNow += 16), 16);
            keys.add(pic.texture.key);
            hop = Math.max(hop, Math.abs(c.y - y) + Math.abs(pic.y) + Math.abs(pic.angle));
            const p = s.world.toScreen(c.x, c.y);
            if (p.x > 480 && p.x < 600) break;
          }
          return { keys: keys.size, hop, ok: pic.originY === 1 && pic.flipX === left && (left ? c.x < x0 : c.x > x0) };
        }, left);
        expect(dog.keys === 4 && !dog.hop && dog.ok, `${w}: пёс бежит ${left ? 'влево' : 'вправо'}: кадров ${dog.keys}, прыжков ${dog.hop}`);
        await near(`dog-run-${left ? 'left' : 'right'}-${w}`);
        const gone = await page.evaluate(() => { const w = window as any; for (let k = 0; k < 2600 && w.hlCar.active; k++) w.game.scene.getScene('Farm').sys.step((w.hlNow += 16), 16); return !w.hlCar.active; });
        expect(gone, `${w}: пёс убежал`);
      }
      // Нет кадров бега — вместо пса едет грузовик.
      const swap = await page.evaluate(() => {
        const s = (window as any).game.scene.getScene('Farm');
        const has = s.textures.exists;
        s.textures.exists = (k: string) => !k.startsWith('art:dog/run') && has.call(s.textures, k);
        const n = s.world.root.list.length;
        s.world.stroll();
        delete s.textures.exists;
        return s.world.root.list.length === n + 1 && !s.world.root.list.some((o: any) => o.name === 'dog_run');
      });
      expect(swap, `${w}: без кадров бега пса нет — едет грузовик`);
      await page.context().close();
    });
    await Promise.all(truck);
    if (part === 'truck') throw 0;
    // ── Точки «доступно»: горят там, где игрок может что-то сделать, и гаснут ──
    const dots = only('dots').map(async (size) => {
      const w = size.width;
      const f = `window.game.scene.getScene('Farm')`;
      const has = (page: Page, host: string) => page.evaluate(`!!${host}.getByName('dot')`) as Promise<boolean>;
      const inWin = (page: Page, name: string) =>
        page.evaluate((name) => { let hit = null as any; const walk = (o: any) => { if (o.name === name) hit = o; (o.list || []).forEach(walk); }; (window as any).game.scene.getScene('Farm').children.list.forEach(walk); return !!hit?.getByName('dot'); }, name);
      /** Точки, которые край списка срезает хотя бы на пике пульсации (радиус 27 × 1,14). */
      const cut = (page: Page) =>
        page.evaluate(() => {
          const s = (window as any).game.scene.getScene('Farm');
          let list = null as any;
          const find = (o: any) => { if (o.name === 'list') list = o; (o.list || []).forEach(find); };
          s.children.list.forEach(find);
          const m = list.getWorldTransformMatrix();
          const zone = list.list[3];
          let n = 0;
          const walk = (o: any) => {
            if (o.name === 'dot') {
              const q = o.getWorldTransformMatrix();
              const p = m.applyInverse(q.tx, q.ty);
              if (p.y < 31 || Math.abs(p.x) > zone.width / 2 - 31) n++;
            }
            (o.list || []).forEach(walk);
          };
          walk(list);
          return n;
        });
      const count = (page: Page) =>
        page.evaluate(() => { let n = 0; const walk = (o: any) => { if (o.name === 'dot') n++; (o.list || []).forEach(walk); }; walk((window as any).game.scene.getScene('Farm').children.getByName('list') ?? (() => { let l = null as any; const find = (o: any) => { if (o.name === 'list') l = o; (o.list || []).forEach(find); }; (window as any).game.scene.getScene('Farm').children.list.forEach(find); return l; })()); return n; });

      // Пусто в карманах — ни одной точки.
      const none = await open(size, { ...emptySave(), coins: 0, harvest: 0 } as SaveData);
      expect(!(await has(none, `${f}.shopBtn`)) && !(await has(none, `${f}.garageBtn`)) && (await none.evaluate(`${f}.world.upDot === null && ${f}.world.signs.every((s) => !s.getByName('dot'))`)), `${w}: без денег точек нет`);
      await none.context().close();

      const page = await open(size, { ...emptySave(), level: 12, coins: 700, harvest: 400, buildings: [...emptySave().buildings, { id: 'b1', type: 'coop', x: 24, y: 9, lv: 1, t0: 0 }], inventory: [{ type: 'fountain', lv: 1 }], flags: { ...emptySave().flags, stock_new: true } } as SaveData);
      await go(page, 900);
      await shot(page, `dots-${w}`);
      expect((await has(page, `${f}.shopBtn`)) && (await has(page, `${f}.garageBtn`)), `${w}: точки на магазине и гараже`);
      const size1 = (await page.evaluate(`${f}.shopBtn.getBounds().width`)) as number;
      expect(size1 > 80 && size1 < 260, `${w}: точка не портит границы кнопки (обучение подсвечивает её): ${Math.round(size1)}`);
      expect((await page.evaluate(`!!${f}.world.upDot && ${f}.world.signs.some((s) => s.getByName('dot'))`)) as boolean, `${w}: на карте — улучшение и участок на продажу`);
      expect((await page.evaluate(`!!${f}.extra.get('daily')?.getByName('dot')`)) as boolean, `${w}: точка на «Уровне дня»`);
      await page.evaluate(`${f}.shop('build')`);
      await go(page, 900);
      await shot(page, `dots-shop-${w}`);
      expect((await inWin(page, 'tab_build')) && !(await inWin(page, 'tab_deco')) && (await inWin(page, 'tab_stock')) && (await count(page)) === 1, `${w}: точки на вкладках и на одной карточке`);
      expect((await cut(page)) === 0, `${w}: в магазине точки не срезаны краем списка`);
      expect((await page.evaluate(() => { let hit = false; const walk = (o: any) => { if (o.name === 'buy_bed') hit = true; (o.list || []).forEach(walk); }; (window as any).game.scene.getScene('Farm').children.list.forEach(walk); return hit; })) as boolean, `${w}: грядка — в «Постройках»`);
      await click(page, await label(page, 'Склад'), 500);
      expect(!(await inWin(page, 'tab_stock')) && !(await state(page)).flags.stock_new, `${w}: склад открыли — точка погасла`);
      await shot(page, `dots-stock-${w}`);
      await page.keyboard.press('Escape');
      await go(page, 500);
      await page.evaluate(`${f}.garage()`);
      await go(page, 900);
      await shot(page, `dots-garage-${w}`);
      expect((await count(page)) === 1, `${w}: в гараже — у модели, на которую хватает монет`);
      expect((await cut(page)) === 0, `${w}: в гараже точка не срезана краем списка`);
      // Посмотрел модель и не купил: точка гаснет и на карточке, и на кнопке; хватило на следующую — горит снова.
      const money = (n: number) => page.evaluate(async (n) => { const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`); SaveService.update((q: any) => (q.coins = n)); }, n);
      await click(page, await ui(page, "s.named('tractor_mini')"), 900);
      await shot(page, `dots-preview-${w}`);
      await page.keyboard.press('Escape');
      await go(page, 500);
      expect(!(await has(page, `${f}.garageBtn`)) && !(await state(page)).tractorsOwned.includes('mini'), `${w}: модель посмотрел и не купил — точка гаража погасла`);
      await money(1500);
      await go(page, 300);
      expect(await has(page, `${f}.garageBtn`), `${w}: хватило на другую модель — точка горит снова`);
      await page.evaluate(`${f}.garage()`);
      await go(page, 900);
      await shot(page, `dots-garage-seen-${w}`);
      expect((await count(page)) === 1, `${w}: в гараже точка только у непросмотренной модели`);
      await page.keyboard.press('Escape');
      await go(page, 500);
      // Магазин: пролистал все постройки — точка гаснет; декор её и не зажигал.
      await page.evaluate(`${f}.shop('build')`);
      await go(page, 900);
      await page.evaluate(async () => {
        let l = null as any;
        const find = (o: any) => { if (o.name === 'list') l = o; (o.list || []).forEach(find); };
        (window as any).game.scene.getScene('Farm').children.list.forEach(find);
        for (let y = 0; y < 9000; y += 250) l.scrollTo(y);
      });
      await page.keyboard.press('Escape');
      await go(page, 500);
      expect(!(await has(page, `${f}.shopBtn`)), `${w}: постройки пролистал — точка магазина погасла`);
      // Карта: посмотрел цену участка и улучшение.
      const up = (await page.evaluate(`(() => { const s = ${f}; const d = s.save; const b = d.buildings.filter((q) => ['house', 'barn'].includes(q.type)); s.tapItem(b[0]); return b[0].id; })()`)) as string;
      await go(page, 700);
      await page.keyboard.press('Escape');
      await go(page, 400);
      expect(Object.keys((await state(page)).flags).some((k) => k.startsWith(`seen_up_${up}_`)), `${w}: улучшение посмотрел — отмечено`);
      const plot = await page.evaluate(async (f) => {
        const { plotCalls } = await (0, eval)(`import('/src/farm/alerts.ts')`);
        const { plotCell } = await (0, eval)(`import('/src/farm/map.ts')`);
        const s = (0, eval)(f);
        const c = plotCell(s.save.plots.findIndex((_: boolean, p: number) => plotCalls(s.save, p)));
        s.world.centerOn(c.x + 1.5, c.y + 1.5, 540, 960);
        return { x: c.x + 1.5, y: c.y + 1.5 };
      }, f);
      await go(page, 200);
      await click(page, await cell(page, plot.x, plot.y), 700);
      await shot(page, `dots-plot-${w}`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      expect((await page.evaluate(`${f}.world.signs.length > 0 && ${f}.world.signs.every((s) => !s.getByName('dot'))`)) as boolean, `${w}: цену участка посмотрел — таблички без точек`);
      await shot(page, `dots-seen-${w}`);
      // Деньги кончились — всё гаснет само.
      await page.evaluate(async () => { const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`); SaveService.update((q: any) => (q.coins = q.harvest = 0)); });
      await go(page, 400);
      expect(!(await has(page, `${f}.shopBtn`)) && !(await has(page, `${f}.garageBtn`)), `${w}: потратил — точки погасли`);
      await page.context().close();
    });
    await Promise.all(dots);
    if (part === 'dots') throw 0;
    // Что открылось: прошёл уровень — карточка на ферме, «В магазин» ведёт к новинке; уровень фермера — грядки и новинки.
    if (!part || part === 'unlocks') mkdirSync('artifacts/e2e', { recursive: true });
    const pic = async (page: Page, name: string) => {
      await draw(page);
      await page.screenshot({ path: `artifacts/e2e/unlocks-${name}.png` });
    };
    const has = (page: Page, name: string) => page.evaluate(`((s) => !!${named(name)})(game.scene.getScene('Farm'))`) as Promise<boolean>;
    const texts = (page: Page, name: string) =>
      page.evaluate(`((s) => { const out = []; const walk = (o) => { if (o.type === 'Text') out.push(o.text); (o.list || []).forEach(walk); }; const o = ${named(name)}; if (o) walk(o); return out.join(' | '); })(game.scene.getScene('Farm'))`) as Promise<string>;
    const sent = (page: Page, name: string) =>
      page.evaluate(async (name) => (await (0, eval)(`import('/src/analytics/index.ts')`)).recentEvents().filter((e: any) => e.name === name).map((e: any) => e.params), name) as Promise<Record<string, unknown>[]>;
    const opened = only('unlocks').map(async (size) => {
      const w = size.width;
      const base: SaveData = { ...emptySave(), level: 5, farmerSeen: 99, coins: 400, harvest: 400, unlocksSeenLevel: 5, shopSeen: shopItemsAt(5) };
      const page = await open(size, base, 'ru', '&coach=off&unlocks');
      expect(!(await has(page, 'unlocks')), `${w}: открывать нечего — карточки нет`);
      // Пройти 5-й: открывается 6-й — коровник, помидор и заказы.
      await page.evaluate(() => {
        const w = window as any;
        w.game.scene.getScene('Farm').scene.start('Level', { level: 5 });
        w.game.scene.processQueue();
        const s = w.game.scene.getScene('Level');
        s.tweens.getDelta = () => 33;
        const run = (ms: number) => { for (let k = 0; k < ms && w.game.scene.isActive('Level'); k += 33) (s.sys.step((w.hlNow += 33), 33), w.game.scene.processQueue()); };
        run(300);
        s.showWin();
        run(3000);
        s.toFarm();
        run(1500);
        w.game.scene.processQueue();
        w.game.scene.getScene('Farm').tweens.getDelta = () => 33;
      });
      await go(page, 2500);
      const card = await texts(page, 'unlocks');
      let d = await state(page);
      expect(d.level === 6 && ['Новое на ферме', 'Коровник', 'Помидор', 'Доска заказов', 'Можно купить', 'Можно посадить'].every((x) => card.includes(x)), `${w}: после 5-го уровня карточка: ${card}`);
      expect(d.unlocksSeenLevel === 6, `${w}: показанное записано в сохранение`);
      expect((await page.evaluate(outside)).length === 0, `${w}: подписи карточки на экране`);
      await pic(page, `card-${w}`);
      await click(page, await ui(page, named('unlock_shop')), 1200);
      const focus = (await page.evaluate(`((s) => { const o = ${named('shop_focus')}; const k = ${named('buy_cowshed')}; return !!o && !!k && o.parentContainer === k.parentContainer; })(game.scene.getScene('Farm'))`)) as boolean;
      d = await state(page);
      expect(focus && (await has(page, 'shop_new')) && d.shopSeen.includes('cowshed') && !d.shopSeen.includes('bench'), `${w}: «В магазин» — вкладка построек, коровник подсвечен, на нём «NEW»`);
      await pic(page, `shop-${w}`);
      const dot = (name: string) => page.evaluate(`((s) => !!${named(name)}.getByName('dot'))(game.scene.getScene('Farm'))`) as Promise<boolean>;
      expect(await dot('tab_deco'), `${w}: на вкладке украшений — точка: там новинки ещё не смотрели`);
      await click(page, await ui(page, named('tab_deco')), 700);
      expect(!(await dot('tab_deco')) && (await has(page, 'shop_new')) && (await state(page)).shopSeen.includes('bench'), `${w}: открыл вкладку — точка погасла, метки пока видны`);
      await pic(page, `shop-deco-${w}`);
      const [shown, went] = [await sent(page, 'unlock_shown'), await sent(page, 'unlock_to_shop')];
      expect(shown.length === 1 && shown[0].source === 'level' && String(shown[0].ids).startsWith('cowshed,tomato,orders') && went[0]?.id === 'cowshed', `${w}: аналитика: ${JSON.stringify([...shown, ...went])}`);
      const after = await state(page);
      await page.context().close();
      // Зашёл снова — ни карточки, ни меток.
      const again = await open(size, after, 'ru', '&coach=off&unlocks');
      await go(again, 1500);
      expect(!(await has(again, 'unlocks')), `${w}: повторный заход карточку не показывает`);
      await again.evaluate(`game.scene.getScene('Farm').shop('build')`);
      await go(again, 900);
      expect(!(await has(again, 'shop_new')), `${w}: просмотренное больше не «NEW»`);
      await again.context().close();
      // Уровень фермера: предел грядок и всё, что открылось с прошлого раза; отдельной карточки потом нет.
      const up = async (over: Partial<SaveData>, name: string) => {
        const p = await open(size, { ...base, ...over }, 'ru', '&coach=off&unlocks');
        await go(p, 1500);
        const text = await texts(p, 'farmer_news');
        expect((await p.evaluate(outside)).length === 0, `${w}: окно фермера (${name}) в экране`);
        await pic(p, `farmer-${name}-${w}`);
        await click(p, { x: size.width / 2, y: size.height / 2 }, 1500);
        await pic(p, `farmer-${name}-open-${w}`);
        await click(p, await ui(p, named('chest_take')), 2500);
        const card = await has(p, 'unlocks');
        await p.context().close();
        return { text, card };
      };
      const beds = await up({ farmerSeen: 3, farmerXp: xpFor(4), level: 9, unlocksSeenLevel: 5 }, 'beds');
      expect(beds.text.includes('Открылось') && beds.text.includes('+1 грядка (теперь можно 7)') && beds.text.includes('Коровник') && !beds.card, `${w}: фермер 4: ${beds.text}`);
      const next = await up({ farmerSeen: 2, farmerXp: xpFor(3), level: 8, unlocksSeenLevel: 8 }, 'next');
      expect(next.text === 'На уровне 9: Мельница' && !next.card, `${w}: фермер 3 без открытий: ${next.text}`);
      // Уроки ещё идут — молчим и копим.
      const novice = await open(size, { ...base, level: 4, unlocksSeenLevel: 1, flags: { tut_farm_intro: true } }, 'ru', '&unlocks');
      await go(novice, 1500);
      expect(!(await has(novice, 'unlocks')) && (await state(novice)).unlocksSeenLevel === 1, `${w}: до конца урока карточка ждёт`);
      await novice.context().close();
    });
    await Promise.all(opened);
    if (part === 'unlocks') throw 0;
    // ── Экраны 16:9 и узкие: стартовая ферма между колонками кнопок, таймер под набором, пёс-приглашение ──
    const screens = only('screens').length ? [{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 1080, height: 1920 }].map(async (size) => {
      const w = size.width;
      const f = `window.game.scene.getScene('Farm')`;
      const page = await open(size, { ...emptySave(), level: 16, coins: 300, farmerSeen: 9 }, 'ru', '&coach=off&store=fake');
      await go(page, 1200);
      await page.keyboard.press('Escape');
      await go(page, 500);
      await shot(page, `screens-${w}`);
      const hit = await page.evaluate(() => {
        const s = (window as any).game.scene.getScene('Farm');
        const zones = s.covered();
        return s.save.buildings.filter((b: any) => b.id.startsWith('s')).filter((b: any) => {
          const n = b.type === 'house' || b.type === 'barn' ? 2 : 1;
          const [p, q] = [s.world.toScreen(b.x * 132, b.y * 132), s.world.toScreen((b.x + n) * 132, (b.y + n) * 132)];
          return zones.some((z: any) => p.x < z.x + z.w && q.x > z.x && p.y < z.y + z.h && q.y > z.y);
        }).map((b: any) => b.type);
      });
      expect(hit.length === 0, `${w}×${size.height}: кнопки не закрывают стартовую ферму${hit.length ? `: ${hit}` : ''}`);
      const clash = await page.evaluate(() => {
        const s = (window as any).game.scene.getScene('Farm');
        const clock = s.gift.list.find((o: any) => o.list?.some((q: any) => q.type === 'Text') || o.type === 'Text').getBounds();
        const dot = s.extra.get('daily').getByName('dot').getBounds();
        return { clock: clock.bottom, dot: dot.top - 12 };
      });
      expect(clash.clock <= clash.dot, `${w}: таймер набора выше точки «Уровня дня»: ${Math.round(clash.clock)} и ${Math.round(clash.dot)}`);
      const all = await page.evaluate(() => { const out: string[] = []; const walk = (o: any) => (o.text && out.push(o.text), (o.list || []).forEach(walk)); (window as any).game.scene.getScene('Farm').children.list.forEach(walk); return out.join('|'); });
      expect(!/сборка/.test(all), `${w}: номера сборки на ферме нет`);
      // Пёс: сначала его нет, через минуту выглядывает, сам уходит, по тапу — уровень.
      expect((await page.evaluate(`!${f}.dog.visible && !${f}.dogOut`)) as boolean, `${w}: пёс спрятан`);
      // Крестик окна и круглые кнопки: 44×44 pt — палец в 21 pt от центра ещё попадает.
      const k = w / 1080;
      const far = w > 500 ? 60 * k : 21;
      await page.evaluate(`void ${f}.shop('build')`);
      await go(page, 600);
      const close = await page.evaluate(() => { let hit = null as any; const walk = (o: any) => { if (o.name === 'close') hit = o; (o.list || []).forEach(walk); }; const s = (window as any).game.scene.getScene('Farm'); s.children.list.forEach(walk); const m = hit.getWorldTransformMatrix(); const cam = s.cameras.main; const g = (window as any).game; const q = g.canvas.getBoundingClientRect().width / g.scale.width; return { x: (m.tx - cam.worldView.x) * cam.zoom * q, y: (m.ty - cam.worldView.y) * cam.zoom * q }; });
      await click(page, { x: close.x - far, y: close.y + far }, 600);
      expect(await page.evaluate(() => { let n = 0; const walk = (o: any) => { if (o.name === 'close') n++; (o.list || []).forEach(walk); }; (window as any).game.scene.getScene('Farm').children.list.forEach(walk); return n === 0; }), `${w}: крестик ловит палец рядом с ним`);
      await go(page, 62_000);
      await shot(page, `invite-${w}`);
      expect((await page.evaluate(`${f}.dogOut && Math.abs(${f}.dog.y - ${f}.dogY) < 2`)) as boolean, `${w}: через минуту пёс зовёт играть`);
      await go(page, 10_000);
      expect((await page.evaluate(`!${f}.dogOut && !${f}.dog.visible`)) as boolean, `${w}: не ответили — ушёл`);
      await page.evaluate(`void (${f}.dogWait = 1)`);
      await go(page, 1800);
      const say = await ui(page, "s.dog.getByName('dog_say')");
      await draw(page);
      await page.mouse.click(say.x, say.y);
      await page.evaluate(() => { for (let k = 0; k < 5; k++) (window as any).game.step(((window as any).hlNow += 16), 16); });
      expect(await page.evaluate(() => (window as any).game.scene.isActive('Level')), `${w}: тап по облачку — уровень`);
      await page.context().close();
    }) : [];
    await Promise.all(screens);
    if (part === 'screens') throw 0;
    // ── Сундук: одна непрерывная сцена, тап ускоряет, награды улетают в счётчики ──
    const chest = only('chest').map(async (size) => {
      const w = size.width;
      const f = `window.game.scene.getScene('Farm')`;
      const save = { ...emptySave(), level: 24, coins: 100 } as SaveData;
      const prize = `{ coins: 120, boosters: ['tow', 'shed'], item: 'fountain' }`;
      /** Выдать и показать, как игра. */
      const give = (page: Page) =>
        page.evaluate(`(async () => { const s = ${f}; const { SaveService } = await import('/src/state/save.ts'); const { grant } = await import('/src/data/chests.ts'); const r = ${prize}; SaveService.update((d) => grant(d, r)); s.reward('Сундук', r, { chest: true }); })()`);
      /** Кадры по 16 мс: где сундук и сколько наград на месте. */
      const run = (page: Page, ms: number) =>
        page.evaluate((ms) => {
          const W = window as any;
          const s = W.game.scene.getScene('Farm');
          const root = s.children.getByName('chest_scene');
          const stage = root.list[2];
          const box = stage.list[3];
          const row = root.list[3].list[1];
          const out: { y: number; a: number; sx: number; n: number; done: boolean }[] = [];
          for (let k = 0; k < ms; k += 16) {
            s.sys.step((W.hlNow += 16), 16);
            out.push({ y: box.y, a: box.angle, sx: box.scaleX, n: row.slots.filter((q: any) => q.label?.visible !== false && q.box.visible).length, done: root.list[4].visible });
          }
          return out;
        }, ms);
      const smooth = (list: { y: number; a: number; sx: number }[], k = 1) => list.every((q, i) => !i || (Math.abs(q.y - list[i - 1].y) < 110 * k && Math.abs(q.a - list[i - 1].a) < 8 * k && Math.abs(q.sx - list[i - 1].sx) < 0.12 * k));
      const shown = (page: Page) => page.evaluate(`${f}.counters.coins.list.map((o) => o.text).find((t) => t)`) as Promise<string>;

      const page = await open(size, save);
      await page.evaluate(() => ((window as any).game.scene.getScene('Farm').tweens.getDelta = () => 16));
      await give(page);
      expect((await shown(page)) === '100', `${w}: монеты сундука ещё не в счётчике`);
      const all: Awaited<ReturnType<typeof run>> = [];
      let even = true;
      for (const [name, ms] of [['fall', 288], ['land', 192], ['shake', 832], ['open', 224], ['loot', 480], ['end', 1000]] as const) {
        const part = await run(page, ms);
        // Снимок рисует лишний кадр, поэтому плавность — внутри отрезка.
        even &&= smooth(part);
        all.push(...part);
        await shot(page, `chest-${name}-${w}`);
      }
      const len = (all.findIndex((q) => q.done) + 1) * 16;
      expect(even, `${w}: сундук движется без рывков`);
      expect(len > 2200 && len < 2900 && all[all.length - 1].n === 4, `${w}: сцена ${len} мс, награды на месте`);
      const d = await state(page);
      expect(d.coins === 220 && d.inventory.length === 1, `${w}: награда выдана`);
      await click(page, await ui(page, named('chest_take')), 100);
      await go(page, 260);
      await shot(page, `chest-take-${w}`);
      await go(page, 1800);
      expect((await shown(page)) === '220' && !(await page.evaluate(`!!${f}.children.getByName('chest_scene')`)), `${w}: «Забрать» — монеты долетели в счётчик`);

      // Тап посреди тряски: до конца — за 0,3 с, без обрыва.
      await give(page);
      const a = await run(page, 900);
      await draw(page);
      await page.mouse.click(w / 2, size.height * 0.15);
      const b = await run(page, 480);
      const left = (b.findIndex((q) => q.done) + 1) * 16;
      expect(left > 200 && left <= 352 && smooth([a[a.length - 1], ...b], 7), `${w}: тап ускорил до конца за ${left} мс`);
      expect(b[b.length - 1].n === 4, `${w}: после ускорения все награды на месте`);
      await page.keyboard.press('Escape');
      await go(page, 3000);
      expect((await shown(page)) === '340', `${w}: «Назад» тоже забирает`);
      await page.context().close();

      // «Уменьшить движение»: коротко, без тряски и лучей.
      const calm = await open(size, { ...save, settings: { ...save.settings, reduceMotion: true } });
      await give(calm);
      const c = await run(calm, 600);
      expect(c.every((q) => q.a === 0 && q.sx === 1) && c.findIndex((q) => q.done) * 16 < 450, `${w}: «Уменьшить движение» — без тряски, коротко`);
      await shot(calm, `chest-calm-${w}`);
      await click(calm, await ui(calm, named('chest_take')), 400);
      expect((await shown(calm)) === '220', `${w}: «Уменьшить движение» — награда в счётчике`);
      await calm.context().close();
    });
    await Promise.all(chest);
    if (part === 'chest') throw 0;
    const store = only('store').map(async (size) => {
      const w = size.width;
      const save: SaveData = { ...emptySave(), level: 16, coins: 300, farmerSeen: 9 };
      save.buildings.push({ id: 'b1', type: 'coop', x: 24, y: 9, lv: 1, t0: 0, jobs: [{ g: 'egg', n: 3, end: Date.now() + 1_200_000 }] });
      const page = await open(size, save, 'ru', '&coach=off&store=fake&ads=fake');
      await go(page, 1200);
      await shot(page, `starter-${w}`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      await click(page, await ui(page, "s.children.getByName('gems')"));
      await shot(page, `store-${w}`);
      await click(page, await ui(page, "s.named('iap_gems_s')"), 700);
      await shot(page, `bought-${w}`);
      expect((await state(page)).gems === 60, `${w}: горсть клевера куплена`);
      await click(page, await label(page, 'Забрать'), 600);
      // Клевер за ролик — раз в день; «Заработай на Ярмарке» закрывает магазин и открывает её.
      await click(page, await ui(page, "s.children.getByName('gems')"));
      for (let i = 0; i < 2; i++) await click(page, await ui(page, "s.named('ad_gems')"), 300);
      expect((await state(page)).gems === 61, `${w}: клевер за ролик — раз в день`);
      await shot(page, `store-video-${w}`);
      // Реклама запущена, но роликов нет (игру ещё не проверил AdMob): серой кнопки быть не должно.
      const dry = await open(size, save, 'ru', '&coach=off&store=fake&ads=empty');
      await go(dry, 1200);
      await dry.keyboard.press('Escape');
      await go(dry, 400);
      await click(dry, await ui(dry, "s.children.getByName('gems')"));
      expect(await dry.evaluate(() => ((s) => !!s.named('store') && !s.named('ad_gems') && !!s.named('store_fair'))((window as any).game.scene.getScene('Farm'))), `${w}: роликов нет — строки с роликом нет`);
      await shot(dry, `store-no-video-${w}`);
      await dry.context().close();
      await click(page, await ui(page, "s.named('store_fair')"), 700);
      expect(await page.evaluate(() => ((s) => !!s.named('pass') && !s.named('store'))((window as any).game.scene.getScene('Farm'))), `${w}: из магазина — на Ярмарку`);
      await page.keyboard.press('Escape');
      await go(page, 500);
      await click(page, await cell(page, 25, 10), 500);
      await shot(page, `hurry-${w}`);
      await click(page, await ui(page, "s.named('ad_hurry')"), 600);
      expect((await state(page)).buildings.find((b) => b.id === 'b1')!.jobs![0].end <= Date.now(), `${w}: курятник готов за ролик`);
      await click(page, await ui(page, "s.children.getByName('gift')"));
      await click(page, await ui(page, "s.named('iap_starter')"), 700);
      const d = await state(page);
      expect(d.shop.starter && d.tractorsOwned.includes('red') && d.coins === 1300 && d.gems === 211, `${w}: стартовый набор выдан`);
      await click(page, await label(page, 'Забрать'), 600);
      expect(await page.evaluate(() => !(window as any).game.scene.getScene('Farm').children.getByName('gift')), `${w}: кнопка набора исчезла`);
      await page.evaluate(() => (window as any).game.scene.getScene('Farm').garage());
      await go(page, 500);
      // Особые модели — в конце списка.
      await page.evaluate((q) => (0, eval)(`(s) => ${q}`)((window as any).game.scene.getScene('Farm')).scrollTo(1e6), named('list'));
      await go(page, 100);
      await shot(page, `garage2-${w}`);
      // Победа: ×2 урожая за ролик.
      await page.evaluate(() => {
        const w = window as any;
        w.game.scene.getScene('Farm').scene.start('Level', { level: 16 });
        w.game.scene.processQueue();
        const s = w.game.scene.getScene('Level');
        s.tweens.getDelta = () => 33;
        w.hlLevel = (ms: number) => {
          for (let k = 0; k < ms; k += 33) s.sys.step((w.hlNow += 33), 33);
        };
        s.full = { carrot: 4, wheat: 3, tomato: 1 };
        s.showWin();
        w.hlLevel(1500);
      });
      await shot(page, `win-ad-${w}`);
      const h = (await state(page)).harvest;
      await page.evaluate(() => {
        const w = window as any;
        let b: any;
        const walk = (o: any) => (o.name === 'ad_double' && (b = o), (o.list || []).forEach(walk));
        w.game.scene.getScene('Level').children.list.forEach(walk);
        b.emit('pointerdown');
        b.emit('pointerup');
      });
      await page.waitForTimeout(100);
      await page.evaluate(() => (window as any).hlLevel(900));
      await shot(page, `win-ad2-${w}`);
      expect((await state(page)).harvest > h, `${w}: урожай удвоен за ролик`);
      await page.context().close();
    });
    await Promise.all(store);
    if (part === 'store') throw 0;
    // ── Персональные предложения ──
    const deals = only('offer').map(async (size) => {
      const w = size.width;
      const day = (n: number) => dayKey(Date.now() - n * 86_400_000);
      const base = (over: Partial<SaveData['offer']>, more: Partial<SaveData> = {}): SaveData => {
        const s: SaveData = { ...emptySave(), level: 24, coins: 300, gems: 20, farmerSeen: 99, chests: 9, boosters: { tow: 3, shed: 2, turn: 0 }, ...more };
        s.shop.starterUntil = 1;
        s.daily.day = day(0);
        Object.assign(s.offer, { firstDay: day(20), lastDay: day(1) }, over);
        return s;
      };
      const has = (page: Page, name: string) => page.evaluate((n) => !!((s) => s.named(n) ?? s.children.getByName(n))((window as any).game.scene.getScene('Farm')), name);
      const page = await open(size, base({}), 'ru', '&coach=off&store=fake');
      await go(page, 3500);
      expect(await has(page, 'offer'), `${w}: предложение открылось само`);
      await shot(page, `offer-s-${w}`);
      const shown = (await state(page)).offer;
      expect(shown.key === 'offer_s' && shown.reward!.gems === 100 && shown.expiresAt - shown.shownAt === 7_200_000, `${w}: набор для того, кто не платил, на два часа`);
      await click(page, await ui(page, "s.named('offer_later')"), 600);
      await go(page, 4000);
      expect(!(await has(page, 'offer')) && (await has(page, 'offer_btn')), `${w}: закрыли — осталась только кнопка с таймером`);
      await shot(page, `offer-farm-${w}`);
      await click(page, await ui(page, "s.children.getByName('offer_btn')"), 700);
      await click(page, await ui(page, "s.named('iap_offer')"), 900);
      await shot(page, `offer-bought-${w}`);
      const d = await state(page);
      expect(d.gems === 120 && d.coins === 800 && d.boosters.tow + d.boosters.shed === 8 && !d.offer.key && d.offer.spent === 99, `${w}: выдано то, что показано`);
      await click(page, await label(page, 'Забрать'), 1500);
      expect(!(await has(page, 'offer_btn')), `${w}: куплено — кнопки нет`);
      await page.context().close();
      // Кто платил больше — большой набор с украшением; вернулся после перерыва — другой заголовок; длинный язык.
      const big = await open(size, base({ spent: 900 }, { boosters: { tow: 1, shed: 0, turn: 0 } }), 'ru', '&coach=off&store=fake');
      await go(big, 3500);
      expect((await state(big)).offer.reward?.item === 'giftstall', `${w}: в большом наборе украшение`);
      await shot(big, `offer-l-${w}`);
      await click(big, await ui(big, "s.named('iap_offer')"), 900);
      await shot(big, `offer-l-bought-${w}`);
      await big.context().close();
      const back = await open(size, base({ spent: 900, lastDay: day(5) }), 'hu', '&coach=off&store=fake');
      await go(back, 3500);
      expect((await state(back)).offer.segment === 'back', `${w}: вернулся после перерыва`);
      await shot(back, `offer-back-${w}`);
      await back.context().close();
      // Время вышло, пока окно открыто: закрывается и окно, и кнопка. Запас 40 с — на медленную машину; ждать их
      // незачем, часы страницы переводим вперёд. Без магазина предложений нет.
      const late = await open(size, base({ key: 'offer_m', segment: 'small', reward: { coins: 1500, gems: 300, boosters: ['tow', 'shed'] }, shownAt: Date.now() - 7_160_000, expiresAt: Date.now() + 40_000, lastDay: day(0), lastAutoShowDay: day(0), seen: Date.now() }), 'ru', '&coach=off&store=fake');
      await go(late, 1500);
      expect(!(await has(late, 'offer')), `${w}: второй раз само не открывается`);
      await click(late, await ui(late, "s.children.getByName('offer_btn')"), 700);
      await shot(late, `offer-m-${w}`);
      await late.evaluate(() => {
        const real = Date.now.bind(Date);
        Date.now = () => real() + 41_000;
      });
      await go(late, 2500);
      expect(!(await has(late, 'offer')) && !(await has(late, 'offer_btn')) && (await state(late)).offer.dismissStreak === 1, `${w}: время вышло — предложение снято`);
      await late.context().close();
      const web = await open(size, base({}), 'ru', '&coach=off');
      await go(web, 3500);
      expect(!(await has(web, 'offer')) && !(await state(web)).offer.key, `${w}: без магазина предложений нет`);
      await web.context().close();
    });
    await Promise.all(deals);
    if (part === 'offer') throw 0;
    // ── «Ярмарка» и клевер ──
    const fair = only('pass').map(async (size) => {
      const w = size.width;
      const save: SaveData = { ...emptySave(), level: 24, coins: 300, gems: 330, farmerSeen: 99, chests: 9 };
      save.stars = Object.fromEntries(Array.from({ length: 23 }, (_, i) => [i + 1, 2]));
      save.tractorsOwned = [...TRACTOR_IDS];
      save.pass = { ...save.pass, season: 1, start: dayKey(Date.now()), points: 11 * PASS.perTier + 70, seen: Date.now() - 1000 };
      save.buildings.push({ id: 'b1', type: 'coop', x: 24, y: 9, lv: 1, t0: 0, jobs: [{ g: 'egg', n: 3, end: Date.now() + 1_150_000 }] });
      const page = await open(size, save);
      await go(page, 1500);
      await page.evaluate(() => (window as any).game.scene.getScene('Farm').world.centerOn(25, 10, 540, 960));
      await shot(page, `pass-farm-${w}`);
      const tap = async (name: string, wait = 600) => click(page, await ui(page, named(name)), wait);
      await tap('pass_btn');
      await shot(page, `pass-${w}`);
      expect((await state(page)).pass.tasks.length === 6, `${w}: шесть заданий недели`);
      const reveal = (key: string) => page.evaluate(([q, key]) => (0, eval)(`(s) => ${q}`)((window as any).game.scene.getScene('Farm')).reveal(key), [named('list'), key]);
      await reveal('tier_1');
      await go(page, 100);
      await tap('pass_free_1');
      expect((await state(page)).coins === 300 + LANES.free[0].coins!, `${w}: награда первой ступени`);
      await click(page, await label(page, 'Забрать'), 600);
      // Лента едет за пальцем вбок.
      const pos = () => page.evaluate((q) => (0, eval)(`(s) => ${q}`)((window as any).game.scene.getScene('Farm')).pos, named('list')) as Promise<number>;
      const [a, from] = [await ui(page, named('list')), await pos()];
      const y = a.y + 60;
      await drag(page, { x: a.x + 100, y }, { x: a.x - 100, y });
      expect((await pos()) > from + 100, `${w}: лента прокручивается вбок`);
      await tap('pass_tab_tasks');
      await shot(page, `pass-tasks-${w}`);
      await tap('pass_tab_rewards');
      await tap('pass_gold');
      await shot(page, `pass-gold-${w}`);
      await tap('gold_yes');
      const rich = await state(page);
      expect(rich.pass.premium && rich.gems === 330 - PASS.price, `${w}: золотая дорожка открыта за клевер`);
      await reveal('tier_5');
      await go(page, 100);
      await shot(page, `pass-open-${w}`);
      await tap('pass_paid_5', 5000);
      await shot(page, `pass-chest-${w}`);
      await tap('chest_take', 1500);
      // Сундуки открываются по одному, остальное — последним окном.
      const pic = (name: string) => draw(page).then(() => page.screenshot({ path: `artifacts/e2e/pass-all-${name}-${w}.png` }));
      const there = (name: string) => page.evaluate((q) => !!(0, eval)(`(s) => ${q}`)((window as any).game.scene.getScene('Farm')), named(name));
      await tap('pass_all', 700);
      for (const n of [1, 2]) {
        expect((await there('chest_scene')) && !(await there('fair_rest')), `${w}: «Забрать всё» — открывается сундук ${n}`);
        await pic(`chest${n}`);
        await go(page, 5000);
        await pic(`chest${n}-open`);
        await tap('chest_take', 1500);
      }
      expect(!(await there('chest_scene')) && (await there('fair_rest')), `${w}: после сундуков — остальные награды`);
      await pic('rest');
      const all = await state(page);
      expect(all.pass.free.length === 11 && all.pass.paid.length === 11, `${w}: «Забрать всё» — обе дорожки до 11-й ступени`);
      expect(all.inventory.some((q) => q.type === 'scarecrow_gold'), `${w}: золотое пугало на складе`);
      expect((await page.evaluate(outside)).length === 0, `${w}: подписи наград не вылезают`);
      await click(page, await label(page, 'Забрать'), 600);
      await shot(page, `pass-done-${w}`);
      // Забирать нечего — кнопка ведёт к заданиям недели.
      await tap('pass_earn');
      const first = (await state(page)).pass.tasks[0].id;
      expect(await page.evaluate((id) => !!(window as any).game.scene.getScene('Farm').named(`week_${id}`), first), `${w}: «Заработать очки» открывает задания недели`);
      await page.keyboard.press('Escape');
      await go(page, 500);
      // Ускорение за клевер — с подтверждением.
      const was = (await state(page)).gems;
      await click(page, await cell(page, 25, 10), 600);
      await shot(page, `rush-item-${w}`);
      await tap('gem_rush');
      expect((await state(page)).gems === was, `${w}: до подтверждения клевер не тратится`);
      await shot(page, `rush-${w}`);
      await tap('rush_yes');
      const fast = await state(page);
      expect(fast.gems === was - 2 && fast.buildings.find((b) => b.id === 'b1')!.jobs![0].end <= Date.now(), `${w}: курятник готов за 2 клевера`);
      // Украшения сезона — в магазине.
      await page.evaluate(() => (window as any).game.scene.getScene('Farm').shop('deco'));
      await go(page, 500);
      await shot(page, `pass-shop-${w}`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      await page.evaluate(() => (window as any).game.scene.getScene('Farm').stars());
      await go(page, 500);
      await shot(page, `pass-stars-${w}`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      // Сайт: покупок нет — магазин рассказывает про клевер и ведёт на «Ярмарку».
      await click(page, await ui(page, "s.children.getByName('gems')"), 600);
      await shot(page, `gem-info-${w}`);
      await tap('store_fair');
      expect(await page.evaluate(() => !!(window as any).game.scene.getScene('Farm').named('pass_tab_tasks')), `${w}: плюс у клевера → магазин → Ярмарка`);
      await page.keyboard.press('Escape');
      await go(page, 400);
      // Бустер на уровне: монеты и клевер рядом.
      await page.evaluate(() => {
        const w = window as any;
        w.game.scene.getScene('Farm').scene.start('Level', { level: 24 });
        w.game.scene.processQueue();
        const s = w.game.scene.getScene('Level');
        s.tweens.getDelta = () => 33;
        s.buyWindow('tow');
        for (let k = 0; k < 600; k += 33) s.sys.step((w.hlNow += 33), 33);
      });
      await shot(page, `booster-gems-${w}`);
      await page.evaluate(() => {
        const w = window as any;
        const s = w.game.scene.getScene('Level');
        const all: any[] = [];
        const walk = (o: any) => (all.push(o), (o.list || []).forEach(walk));
        s.children.list.forEach(walk);
        const b = all.find((o) => o.name === 'buy_gem');
        b.emit('pointerdown');
        b.emit('pointerup');
        for (let k = 0; k < 400; k += 33) s.sys.step((w.hlNow += 33), 33);
        s.showWin();
        for (let k = 0; k < 1800; k += 33) s.sys.step((w.hlNow += 33), 33);
      });
      await shot(page, `win-pass-${w}`);
      const won = await state(page);
      expect(won.gems === fast.gems - 8 && won.pass.points > fast.pass.points, `${w}: буксир за 8 клевера, за победу — очки ярмарки`);
      await page.context().close();

      // Конец сезона: за два дня — отсчёт и напоминание, после — невзятое приходит само.
      const old = (days: number): SaveData => ({ ...save, pass: { ...save.pass, start: dayKey(Date.now() - days * 86_400_000), points: 3 * PASS.perTier, seen: Date.now() - 60_000 } });
      const late = await open(size, old(26));
      await go(late, 2600);
      expect(await late.evaluate(() => (window as any).game.scene.getScene('Farm').toast?.alpha === 1), `${w}: «Ярмарка скоро закроется» — плашка видна целиком`);
      await shot(late, `pass-late-${w}`);
      expect((await state(late)).flags.pass_end_1 === true, `${w}: напомнили о конце ярмарки`);
      await late.context().close();
      const over = await open(size, old(28));
      await go(over, 1500);
      await shot(over, `pass-over-${w}`);
      const next = await state(over);
      expect(next.pass.season === 2 && next.pass.points === 0 && next.coins === 300 + LANES.free[0].coins!, `${w}: новый сезон, невзятое выдано`);
      await over.context().close();
    });
    await Promise.all(fair);
    if (part === 'pass') throw 0;
    // ── Окна закрывает крестик ──
    const modals = only('modals').map(async (size) => {
      const w = size.width;
      const save: SaveData = { ...emptySave(), level: 60, coins: 300, farmerSeen: 99, chests: 9 };
      save.pass = { ...save.pass, season: 1, start: dayKey(Date.now()), points: 3 * PASS.perTier, seen: Date.now() - 1000 };
      const page = await open(size, save);
      const farm = <T>(p: Page, code: string) => p.evaluate((c) => (0, eval)(`(s) => ${c}`)((window as any).game.scene.getScene('Farm')), code) as Promise<T>;
      const opened = (p: Page) => farm<boolean>(p, `!!${named('close')}`);
      /** Мимо окна: снизу по центру. */
      const out = { x: size.width / 2, y: size.height - 6 };
      const windows = [['shop', `s.shop('build')`], ['pass', 's.openFair()'], ['levels', 's.levels()']] as const;
      const show = async (p: Page, code: string) => {
        await farm(p, `void ${code}`);
        await go(p, 700);
      };
      /** Палец лёг на список и поднялся за краем окна. */
      const swipe = async (p: Page) => {
        const l = await ui(p, named('list'));
        await draw(p);
        await p.mouse.move(l.x, l.y + 60);
        await p.mouse.down();
        await go(p, 60);
        const held = await farm<boolean>(p, `${named('list')}.busy`);
        await p.mouse.move(out.x, out.y, { steps: 6 });
        await go(p, 100);
        await p.mouse.up();
        await go(p, 400);
        expect(held, `${w}: палец взялся за список`);
      };
      for (const [name, code] of windows) {
        await show(page, code);
        await swipe(page);
        expect(await opened(page), `${w}: ${name} — прокрутка с отпусканием за краем не закрывает`);
        await click(page, out, 600);
        expect(await opened(page), `${w}: ${name} — тап по затемнению не закрывает`);
        await click(page, await ui(page, named('close')), 600);
        expect(!(await opened(page)), `${w}: ${name} — крестик закрывает`);
      }
      // Окно входа — HTML, правило то же.
      const auth = async (p: Page) => {
        await p.evaluate(`import('/src/ui/AuthDialog.ts').then((m) => void m.openAuthDialog('login'))`);
        const html = () => p.locator('.hl-auth').count();
        const box = (await p.locator('.hl-auth h2, .hl-auth p').first().boundingBox())!;
        await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await p.mouse.down();
        await p.mouse.move(out.x, out.y, { steps: 5 });
        await p.mouse.up();
        const swiped = await html();
        await p.mouse.click(out.x, out.y);
        return [swiped, await html()];
      };
      expect((await auth(page)).join() === '1,1', `${w}: окно входа — ни свайп, ни тап мимо не закрывают`);
      await page.locator('.hl-auth__close').click();
      expect((await page.locator('.hl-auth').count()) === 0, `${w}: окно входа — крестик закрывает`);
      // «Назад» на уровне закрывает окно бустера, а не уводит на ферму.
      const back = await page.evaluate(() => {
        const g = (window as any).game;
        g.scene.getScene('Farm').scene.start('Level', { level: 24 });
        g.scene.processQueue();
        const s = g.scene.getScene('Level');
        const run = (ms: number) => { for (let k = 0; k < ms; k += 33) s.sys.step(((window as any).hlNow += 33), 33); };
        const windows = () => s.children.list.filter((o: any) => o.content && o.close).length;
        s.tweens.getDelta = () => 33;
        s.buyWindow('tow');
        run(500);
        const was = windows();
        s.input.keyboard.emit('keydown-ESC');
        run(500);
        g.scene.processQueue();
        return [was, windows(), g.scene.isActive('Level')].join();
      });
      expect(back === '1,0,true', `${w}: «Назад» закрывает окно бустера, уровень остаётся (${back})`);
      await page.context().close();
      // Настройка с сервера: закрывает честный тап снаружи, и только он.
      const tapOut = await open(size, save, 'ru', '&coach=off&rc=build_time_mult:0,modal_tap_outside:1');
      for (const [name, code] of windows) {
        await show(tapOut, code);
        await swipe(tapOut);
        expect(await opened(tapOut), `${w}: ${name}, настройка включена — свайп изнутри наружу не закрывает`);
        await go(tapOut, 1500);
        await drag(tapOut, { x: out.x - 60, y: out.y }, { x: out.x + 60, y: out.y });
        expect(await opened(tapOut), `${w}: ${name}, настройка включена — сдвиг по затемнению не закрывает`);
        if (name !== 'pass') {
          // Список брошен и едет.
          const l = await ui(tapOut, named('list'));
          await draw(tapOut);
          await tapOut.mouse.move(l.x, l.y + 200);
          await tapOut.mouse.down();
          for (const y of [160, 110, 50]) {
            await tapOut.mouse.move(l.x, l.y + y);
            await go(tapOut, 16);
          }
          await tapOut.mouse.up();
          await go(tapOut, 33);
          const busy = await farm<boolean>(tapOut, `${named('list')}.busy`);
          await click(tapOut, out, 300);
          expect(busy && (await opened(tapOut)), `${w}: ${name}, настройка включена — пока список едет, тап не закрывает (${busy}, ${await opened(tapOut)})`);
          await go(tapOut, 5000);
        }
        await click(tapOut, out, 600);
        expect(!(await opened(tapOut)), `${w}: ${name}, настройка включена — тап снаружи закрывает`);
      }
      expect((await auth(tapOut)).join() === '1,0', `${w}: окно входа, настройка включена — закрывает только тап`);
      await tapOut.context().close();
    });
    await Promise.all(modals);
    if (part === 'modals') throw 0;
    // Сервер картинок отвечает 503: временный сбой не заметен, постоянный — вся игра кодом, без падения.
    if (!part || part === 'load') {
      await Promise.all([2, Infinity].map(async (fails) => {
        const ctx = await browser.newContext({ viewport: SIZES[0], locale: 'ru-RU' });
        const page = await ctx.newPage();
        page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
        const asked: Record<string, number> = {};
        // Одна картинка заставки и две из остальных.
        await page.route(/art\/(tiles\/bed_a|crops\/carrot|ui\/ribbon)\.webp/, (r) => {
          const url = r.request().url();
          asked[url] = (asked[url] ?? 0) + 1;
          return asked[url] <= fails ? r.fulfill({ status: 503, body: '' }) : r.continue();
        });
        await page.goto(`http://localhost:${PORT}/?lang=ru&coach=off`, { timeout: 90_000 });
        await page.waitForFunction(() => (window as any).game?.scene.isActive('Farm') && (window as any).game.scene.getScene('Farm').playBtn, null, { timeout: 60_000 });
        const mode = await page.evaluate(async () => (await (0, eval)(`import('/src/ui/art.ts')`)).artMode().mode);
        const name = fails === 2 ? 'два ответа 503 — картинки на месте' : 'картинок нет совсем — графика кодом';
        expect(Object.keys(asked).length === 3 && mode === (fails === 2 ? 'art' : 'code'), `загрузка: ${name}`);
        await page.screenshot({ path: `${OUT}/farm-load-${fails === 2 ? 'retry' : 'lost'}.png` });
        await ctx.close();
      }));
      if (part === 'load') throw 0;
    }
    // Браузер без WebGL: плашки, кнопки и окна на месте; отнятый контекст WebGL — картинка возвращается прежней.
    if (!part || part === 'canvas') {
      const plain = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-webgl', '--disable-webgl2', '--disable-3d-apis'] });
      await Promise.all(SIZES.map(async (size) => {
        const w = size.width;
        const page = await open(size, { ...emptySave(), level: 5, coins: 500 }, 'ru', '&coach=off', undefined, plain);
        expect((await page.evaluate(() => (window as any).game.renderer.type)) === 1, `${w}: без WebGL игра рисует через Canvas`);
        /** 9-slice экрана: сколько их и у каких на холсте почти ничего не нарисовано. */
        const lost = (scene: string) =>
          page.evaluate((scene) => {
            const g = (window as any).game;
            const s = g.scene.getScene(scene);
            const all: any[] = [];
            const walk = (o: any) => {
              if (o.visible === false || o.alpha === 0) return;
              if (o.type === 'NineSlice') all.push(o);
              (o.list || []).forEach(walk);
            };
            s.children.list.forEach(walk);
            const snap = () => {
              g.step(((window as any).hlNow += 1), 1);
              return g.canvas.getContext('2d').getImageData(0, 0, g.canvas.width, g.canvas.height).data;
            };
            const on = snap();
            all.forEach((o) => (o.visible = false));
            const off = snap();
            all.forEach((o) => (o.visible = true));
            snap();
            const cam = s.cameras.main;
            const W = g.canvas.width;
            const bad = all.filter((o) => {
              const b = o.getBounds();
              let [n, hit] = [0, 0];
              for (let i = 0; i < 400; i++) {
                const x = Math.round((b.x + b.width * (0.06 + 0.88 * ((i % 20) / 19)) - cam.worldView.x) * cam.zoom);
                const y = Math.round((b.y + b.height * (0.1 + 0.8 * (Math.floor(i / 20) / 19)) - cam.worldView.y) * cam.zoom);
                if (x < 0 || y < 0 || x >= W || y >= g.canvas.height) continue;
                n++;
                const k = (y * W + x) * 4;
                if (Math.abs(on[k] - off[k]) + Math.abs(on[k + 1] - off[k + 1]) + Math.abs(on[k + 2] - off[k + 2]) > 12) hit++;
              }
              // Плашку закрывают карточки и подписи, поэтому порог низкий: у непорисованной совпало бы всё.
              return n > 40 && hit < n * 0.05;
            });
            return { all: all.length, bad: bad.map((o) => o.texture.key) };
          }, scene);
        const check = async (scene: string, what: string, name: string) => {
          const r = await lost(scene);
          await page.screenshot({ path: `${OUT}/farm-canvas-${name}-${w}.png` });
          expect(r.all > 2 && !r.bad.length, `${w}: без WebGL — ${what}: рамок ${r.all}, пропало ${r.bad.length} ${r.bad.join(', ')}`);
        };
        await check('Farm', 'ферма', 'farm');
        await page.evaluate(() => (window as any).game.scene.getScene('Farm').shop('build'));
        await go(page, 700);
        await check('Farm', 'магазин', 'shop');
        await page.evaluate(() => {
          const g = (window as any).game;
          g.scene.getScene('Farm').scene.start('Level', { level: 5 });
          g.scene.processQueue();
        });
        await check('Level', 'уровень', 'level');
        await page.context().close();
      }));
      await plain.close();

      const page = await open(SIZES[0], { ...emptySave(), level: 5, coins: 500 });
      const pic = async () => {
        await draw(page);
        return page.evaluate(() => {
          const g = (window as any).game;
          const c = document.createElement('canvas');
          [c.width, c.height] = [g.canvas.width, g.canvas.height];
          const ctx = c.getContext('2d')!;
          // Кадр читаем сразу после отрисовки, пока буфер не очищен.
          g.step((window as any).hlNow, 0);
          ctx.drawImage(g.canvas, 0, 0);
          return Array.from(ctx.getImageData(0, 0, c.width, 420).data.filter((_, i) => i % 40 < 3));
        });
      };
      const was = await pic();
      await page.evaluate(() => {
        const w = window as any;
        w.hlLose = w.game.renderer.gl.getExtension('WEBGL_lose_context');
        w.hlLose.loseContext();
      });
      await page.waitForTimeout(300);
      const mid = await page.evaluate(() => (window as any).game.renderer.contextLost);
      await page.evaluate(() => (window as any).hlLose.restoreContext());
      await page.waitForTimeout(500);
      await page.evaluate(() => (window as any).game.loop.sleep());
      const now = await pic();
      await shot(page, 'webgl-back');
      const same = was.filter((v, i) => Math.abs(v - now[i]) < 24).length / was.length;
      expect(mid && was.some((v) => v > 0) && same > 0.97, `контекст WebGL отняли и вернули: шапка совпала на ${Math.round(same * 100)}%`);
      // Не вернули — через 4 с страница открывается заново.
      await page.evaluate(() => ((window as any).hlOld = 1));
      await page.evaluate(() => (window as any).game.renderer.gl.getExtension('WEBGL_lose_context').loseContext());
      const again = await page.waitForFunction(() => !(window as any).hlOld && (window as any).game?.scene?.isActive?.('Farm'), null, { timeout: 30_000 }).then(() => true, () => false);
      expect(again, 'контекст не вернулся — игра открылась заново');
      await page.context().close();
    }
    // Проигрыш и продолжение: доиграть после «+N ходов» — одна звезда и никакого бонуса за ходы.
    const fail = only('fail').map(async (size) => {
      const w = size.width;
      const page = await open(size, { ...emptySave(), level: 13, coins: 5000 });
      await page.evaluate(async () => {
        const w = window as any;
        const { botRandom, rng } = await (0, eval)(`import('/src/core/bots.ts')`);
        w.game.scene.getScene('Farm').scene.start('Level', { level: 13 });
        w.game.scene.processQueue();
        const s = w.game.scene.getScene('Level');
        s.tweens.getDelta = () => 33;
        w.hlLevel = (ms: number) => {
          for (let k = 0; k < ms; k += 33) s.sys.step((w.hlNow += 33), 33);
        };
        const bot = { i: 0, r: rng(1) };
        /** Играть случайно, пока уровень не встанет. */
        w.hlPlay = (r?: any) => {
          if (r) bot.r = r;
          for (let k = 0; k < 9000 && s.G.status === 'play'; k++) {
            botRandom(s.G, s.lv.E, bot);
            w.hlLevel(66);
          }
          w.hlLevel(1800);
          return { status: s.G.status, why: s.G.why, used: s.G.used, moves: s.G.MV, continues: s.G.continues };
        };
        w.hlTap = (name: string) => {
          let b: any;
          const walk = (o: any) => (o.name === name && (b = o), (o.list || []).forEach(walk));
          s.children.list.forEach(walk);
          b?.emit('pointerdown');
          b?.emit('pointerup');
          w.hlLevel(400);
          return !!b;
        };
      });
      // Звёзды под счётчиком ходов гаснут по мере трат: 3 до лучшего решения, потом 2 и 1; тап — точные числа.
      const live = await page.evaluate(() => {
        const s = (window as any).game.scene.getScene('Level');
        const { best, moves } = s.lv;
        const at = [best, best + 1, moves].map((n) => ((s.G.used = n), (window as any).hlLevel(700), s.starRow.filter((q: any) => q.list[1].alpha > 0.5).length));
        s.G.used = 0;
        return at;
      });
      expect(live.join() === '3,2,1', `${w}: звёзды по ходу уровня — ${live}`);
      await page.evaluate(() => ((window as any).game.scene.getScene('Level').scene.restart({ level: 13 }), (window as any).game.scene.processQueue()));
      await page.evaluate(() => ((window as any).hlLevel(100), (window as any).hlTap('moves_info')));
      await shot(page, `stars-rule-${w}`);
      const seen = new Set<string>();
      for (let i = 0; i < 30; i++) {
        const r = await page.evaluate(() => (window as any).hlPlay());
        if (r.status === 'win') break;
        if (!seen.has(r.why)) await shot(page, `fail-${r.why}-${w}`);
        seen.add(r.why);
        const before = await page.evaluate(() => ({ used: (window as any).game.scene.getScene('Level').G.used }));
        const ok = await page.evaluate(() => (window as any).hlTap('continue_coins'));
        const after = await page.evaluate(() => ({ used: (window as any).game.scene.getScene('Level').G.used, status: (window as any).game.scene.getScene('Level').G.status }));
        if (!ok || after.status !== 'play' || after.used !== before.used) {
          expect(false, `${w}: продолжение за монеты (${r.why})`);
          break;
        }
      }
      await shot(page, `fail-win-${w}`);
      const end = await page.evaluate(() => {
        const s = (window as any).game.scene.getScene('Level');
        let why = '';
        const walk = (o: any) => (o.name === 'win_stars' && (why = o.text), (o.list || []).forEach(walk));
        s.children.list.forEach(walk);
        return { status: s.G.status, continues: s.G.continues, spare: s.G.spareMoves(), lit: s.starsNow, why };
      });
      const save = await page.evaluate(() => JSON.parse(localStorage.getItem('harvest-loop.save')!));
      expect(seen.has('moves') && end.status === 'win', `${w}: проиграл по ходам, продолжил (${end.continues}) и прошёл`);
      expect(end.lit === 1 && !!end.why, `${w}: окно победы объясняет звёзды — «${end.why}»`);
      expect(save.stars[13] === 1 && end.spare === 0, `${w}: после продолжения — ${save.stars[13]}★, ходов в бонус ${end.spare}`);
      // Переполнился навес, а «Навес +2» есть: первой кнопкой — он, монеты не тратятся; потом цена этапа и вдвое больше.
      const jam = await page.evaluate(async () => {
        const w = window as any;
        const s = w.game.scene.getScene('Level');
        const { rng } = await (0, eval)(`import('/src/core/bots.ts')`);
        const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
        SaveService.update((d: any) => ((d.boosters.shed = 2), (d.coins = 5000)));
        for (let k = 1; k < 40; k++) {
          s.scene.restart({ level: 45 });
          w.game.scene.processQueue();
          w.hlLevel(100);
          if (w.hlPlay(rng(k)).why === 'shed') return true;
        }
        return false;
      });
      await shot(page, `fail-booster-${w}`);
      const state = () => page.evaluate(() => {
        const s = (window as any).game.scene.getScene('Level');
        const d = JSON.parse(localStorage.getItem('harvest-loop.save')!);
        return { status: s.G.status, coins: d.coins, shed: d.boosters.shed };
      });
      const tapped = await page.evaluate(() => (window as any).hlTap('continue_booster'));
      const a = await state();
      expect(jam && tapped && a.status === 'play' && a.coins === 5000 && a.shed === 1, `${w}: навес переполнен — «Навес +2» из запаса, монеты целы (${a.coins})`);
      const spent: number[] = [];
      for (let k = 0; k < 2; k++) {
        const was = (await state()).coins;
        const r = await page.evaluate(() => (window as any).hlPlay());
        if (r.status === 'win') break;
        if (!k) await shot(page, `fail-second-${w}`);
        const again = await page.evaluate(() => (window as any).hlTap('continue_booster'));
        expect(!again, `${w}: второй раз за уровень бустер в окне не предлагается`);
        await page.evaluate(() => (window as any).hlTap('continue_coins'));
        spent.push(was - (await state()).coins);
      }
      expect(spent.every((n, k) => n === 90 * (k + 1)), `${w}: цена продолжений на 45-м уровне: ${spent.join(', ') || 'прошёл без них'}`);
      await page.context().close();
    });
    await Promise.all(fail);
    // Вход, уровень дня и «Рынок» — в субботу события.
    const daily = only('daily').map(async (size) => {
      const w = size.width;
      const now = new Date(2027, 0, 2, 12);
      const save: SaveData = { ...emptySave(), level: 52, coins: 300, farmerSeen: 12 };
      for (let i = 1; i <= 51; i++) save.stars[i] = 2;
      save.chests = 5;
      save.plots.fill(true);
      save.tractorsOwned.push('retro', 'crawler', 'electro');
      save.buildings.push({ id: 'b1', type: 'market', x: 24, y: 17, lv: 1, t0: 0 });
      Object.assign(save.daily, { day: '2027-01-01', streak: 3 });
      const page = await open(size, save, 'ru', '&coach=off', now);
      await go(page, 1200);
      await shot(page, `login-${w}`);
      await click(page, await ui(page, "s.named('login_take')"), 700);
      await shot(page, `login-got-${w}`);
      let d = await state(page);
      expect(d.daily.streak === 4 && d.boosters.shed === save.boosters.shed + 1, `${w}: награда 4-го дня`);
      await click(page, await label(page, 'Забрать'), 1300);
      await shot(page, `extra-${w}`);
      await click(page, await ui(page, "s.children.getByName('market')"));
      await shot(page, `market-${w}`);
      await click(page, await ui(page, "s.named('market_play')"), 0);
      const M = "window.game.scene.getScene('Market')";
      await page.evaluate(() => (window as any).game.scene.processQueue());
      await page.waitForFunction(`!!(${M}.G && ${M}.helpBtn)`, null, { timeout: 5000 });
      await page.evaluate(() => {
        const w = window as any;
        const s = w.game.scene.getScene('Market');
        s.tweens.getDelta = () => 33;
        w.hlM = (ms: number) => {
          for (let k = 0; k < ms; k += 33) w.game.scene.getScene('Market').sys.step((w.hlNow += 33), 33);
        };
        w.hlM(1200);
      });
      await shot(page, `belt-${w}`);
      // Решение — из решателя; грузовики отправляются тапом, как у игрока.
      const path = solve((await page.evaluate(() => (window as any).game.scene.getScene('Market').G.data)) as MarketData)!;
      const won = await page.evaluate((path) => {
        const w = window as any;
        const s = w.game.scene.getScene('Market');
        for (let i = 0; i < 400 && s.G.state === 'play'; i++) {
          if (path.length && s.G.freeDock() >= 0) s.send(path.shift()!);
          w.hlM(400);
          if (i === 8) return 'mid';
        }
        return s.G.state;
      }, path.slice());
      expect(won === 'mid' || won === 'win', `${w}: рынок идёт`);
      await shot(page, `belt2-${w}`);
      const end = await page.evaluate((path) => {
        const w = window as any;
        const s = w.game.scene.getScene('Market');
        // Дальше — с начала того же этапа: решение целиком.
        s.scene.restart({ stage: 1 });
        w.game.scene.processQueue();
        w.hlM(300);
        for (let i = 0; i < 600 && s.G.state === 'play'; i++) {
          if (path.length && s.G.freeDock() >= 0) s.send(path.shift()!);
          w.hlM(300);
        }
        w.hlM(3000);
        return s.G.state;
      }, path.slice());
      await shot(page, `market-win-${w}`);
      expect(end === 'win' && (await state(page)).market.stage === 1, `${w}: этап рынка пройден`);
      const jam = await page.evaluate(() => {
        const w = window as any;
        const s = w.game.scene.getScene('Market');
        s.scene.restart({ stage: 15 });
        w.game.scene.processQueue();
        w.hlM(300);
        for (let i = 0; i < 400 && s.G.state === 'play'; i++) {
          for (let k = 0; k < s.G.lanes.length; k++) if (s.G.freeDock() >= 0) s.send(k);
          w.hlM(300);
        }
        w.hlM(2500);
        return s.G.state;
      });
      await shot(page, `market-jam-${w}`);
      expect(jam === 'jam', `${w}: затор показан`);
      // Уровень дня: победа — звезда к сундуку, номер уровня прежний.
      await page.evaluate(() => {
        const w = window as any;
        w.game.scene.getScene('Market').scene.start('Level', { daily: '2027-01-02' });
        w.game.scene.processQueue();
        const s = w.game.scene.getScene('Level');
        s.tweens.getDelta = () => 33;
        w.hlLevel = (ms: number) => {
          for (let k = 0; k < ms; k += 33) s.sys.step((w.hlNow += 33), 33);
        };
        w.hlLevel(600);
      });
      await shot(page, `daily-${w}`);
      await page.evaluate(() => {
        const w = window as any;
        w.game.scene.getScene('Level').showWin();
        w.hlLevel(1800);
      });
      await shot(page, `daily-win-${w}`);
      d = await state(page);
      expect(d.daily.stars === 1 && d.level === 52 && d.daily.level === '2027-01-02', `${w}: уровень дня засчитан`);
      await page.context().close();
    });
    await Promise.all(daily);
    // Языки: выбрать каждый в настройках, открыть окна; подпись не выходит за экран, выбор сохраняется.
    const halves = [LANGS.filter((_, i) => i % 2 === 0), LANGS.filter((_, i) => i % 2 === 1)];
    const langs = only('langs').flatMap((size) => halves.map(async (list) => {
      const w = size.width;
      // Кнопки с ценой: улучшение за тысячи, «готово сейчас» у загона и у стройки.
      const at = Date.now();
      const priced = [
        { id: 'p1', type: 'cottage', x: 24, y: 9, lv: 2, t0: 0 },
        { id: 'p2', type: 'apiary', x: 26, y: 9, lv: 2, t0: 0, jobs: [{ g: 'honey' as const, n: 2, end: at + 40 * 3_600_000 }] },
        { id: 'p3', type: 'townhall', x: 24, y: 6, lv: 1, t0: 0, build: { from: at, end: at + 40 * 3_600_000 } },
        { id: 'p4', type: 'cheese', x: 26, y: 6, lv: 2, t0: 0 },
      ];
      const page = await open(size, { ...emptySave(), buildings: [...emptySave().buildings, ...priced], level: 72, coins: 500, flags: Object.fromEntries(['weed', 'tarp', 'pumpkin', 'multi', 'gate', 'hay', 'turns', 'combine'].map((m) => [`mech_${m}`, true])) });
      const f = `window.game.scene.getScene('Farm')`;
      const settings = `import('/src/ui/settingsWindow.ts').then((m) => void m.openSettings(${f}))`;
      const news = (what: string) => `import('/src/ui/unlockWindow.ts').then(async (m) => { const [s, u, w] = [${f}, await import('/src/farm/unlocks.ts'), await import('/src/ui/farmWindows.ts')]; ${what}; })`;
      for (const lang of list) {
        await page.evaluate(settings);
        await go(page, 500);
        if (lang === LANGS[0]) await shot(page, `lang-settings-${w}`);
        await click(page, await ui(page, named('set_language')), 600);
        if (lang === LANGS[0]) await shot(page, `lang-list-${w}`);
        await draw(page);
        await page.evaluate(([q, lang]) => (0, eval)(`(s) => ${q}`)((window as any).game.scene.getScene('Farm')).reveal(lang), [named('list'), lang]);
        await draw(page);
        const at = await ui(page, named(`lang_${lang}`));
        await page.mouse.click(at.x, at.y);
        await page.waitForFunction((l) => (window as any).game.scene.getScene('Farm').save.settings.lang === l, lang, { timeout: 20_000 });
        await page.evaluate(() => (window as any).game.step(((window as any).hlNow += 16), 16));
        await page.waitForFunction(() => (window as any).game.scene.isActive('Farm') && (window as any).game.scene.getScene('Farm').playBtn?.active, null, { timeout: 20_000 });
        await page.evaluate(() => void ((window as any).game.scene.getScene('Farm').tweens.getDelta = () => 33));
        await go(page, 400);
        const bad: string[] = [];
        for (const [name, open] of [['settings', settings], ['help', `import('/src/ui/helpWindow.ts').then((m) => void m.openHelp(${f}))`], ['shop', `${f}.shop('deco')`], ['quests', `${f}.quests()`], ['garage', `${f}.garage()`], ['barn', `${f}.barn('barn')`], ['stall', `${f}.barn('stall')`], ['unlocks', news('m.openUnlocks(s, u.unlocksBetween(5, 9), () => {})')], ['farmer', news('w.openWindow(s, { w: 940, h: 800 }).content.add(m.addFarmerNews(s, u.farmerUnlocks(1, 4), u.unlocksBetween(5, 9), 9).box)')], ...priced.map((b) => [`price-${b.type}`, `${f}.tapItem(${f}.save.buildings.find((b) => b.id === '${b.id}'))`])]) {
          await page.evaluate(open.startsWith('import') ? open : `void ${open}`);
          await go(page, 500);
          bad.push(...(await page.evaluate(outside)), ...(await page.evaluate(onBorder)).map((t) => `на рамке: ${t}`));
          if (w === SIZES[0].width) await shot(page, `lang-${name}-${lang}`);
          await page.keyboard.press('Escape');
          await go(page, 400);
        }
        expect(!bad.length, `${w}: ${lang} — подписи в пределах экрана${bad.length ? `: ${bad.join(' | ')}` : ''}`);
      }
      await page.context().close();
    }));
    await Promise.all(langs);
    if (part && part !== 'qps') throw 0;
    const q = await open(SIZES[0], { ...emptySave(), level: 12 }, 'qps');
    await q.evaluate(() => (window as any).game.scene.getScene('Farm').shop('deco'));
    await go(q, 500);
    await shot(q, 'qps-shop');
    for (const w of ['quests', 'garage', 'stars']) {
      await q.keyboard.press('Escape');
      await go(q, 400);
      await q.evaluate((w) => (window as any).game.scene.getScene('Farm')[w](), w);
      await go(q, 500);
      await shot(q, `qps-${w}`);
    }
  }
} catch (e) {
  if (e !== 0) errors.push((e as Error).message);
} finally {
  await browser.close();
  await server.close();
}
for (const e of errors) console.error('ошибка:', e);
console.log(`Проверок: ${checks}, ошибок: ${errors.length}`);
process.exit(errors.length ? 1 : 0);
