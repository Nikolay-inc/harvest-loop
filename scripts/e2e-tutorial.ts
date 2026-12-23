// npm run e2e-tutorial — обучение как у новичка: бот нажимает только туда, куда показывает пёс (или в любое место, если
// это рассказ), а когда шага нет — уровень доигрывает бот. Проверяет порядок шагов, снимает каждый в
// e2e-out/tut-<шаг>-<ширина>.png, падает при ошибке в консоли или если обучение застряло.
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';
import { createServer } from 'vite';
import { TRACTOR_IDS } from '../src/data/tractors';
import { dayKey } from '../src/data/quests';
import { emptySave, type SaveData } from '../src/state/save';

const OUT = 'e2e-out';
const SIZES = [
  { width: 375, height: 667 },
  { width: 430, height: 932 },
];
mkdirSync(OUT, { recursive: true });
const server = await createServer({ server: { port: 5197 }, logLevel: 'error' });
await server.listen();
/** Порт занят другой программой — Vite берёт следующий свободный. */
const PORT = (server.httpServer!.address() as { port: number }).port;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const errors: string[] = [];
// Прогон — около минуты (отрисовка на видеокарте: программная на загруженной машине не укладывалась); 5 минут — значит, завис.
setTimeout(() => {
  console.error('ошибка: прогон завис');
  process.exit(1);
}, 300_000).unref();
let checks = 0;
function expect(ok: boolean, what: string) {
  checks++;
  if (!ok) errors.push(`не выполнено: ${what}`);
  console.log(`${ok ? '✓' : '✗'} ${what}`);
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function open(size: (typeof SIZES)[number], save: SaveData, query: string, scene: string, lang = 'ru', date?: Date): Promise<Page> {
  const ctx = await browser.newContext({ viewport: size, locale: 'ru-RU' });
  await ctx.addInitScript((s) => localStorage.getItem('harvest-loop.save') ?? localStorage.setItem('harvest-loop.save', s), JSON.stringify(save));
  const page = await ctx.newPage();
  if (date) await page.clock.setFixedTime(date);
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await page.goto(`http://localhost:${PORT}/?lang=${lang}${query}`, { timeout: 90_000 });
  await page.waitForFunction((k) => (window as any).game?.scene.isActive(k) && (window as any).game.scene.getScene(k).children.length > 5, scene, { timeout: 60_000 });
  await page.evaluate(() => {
    const w = window as any;
    w.game.loop.sleep();
    w.hlNow = performance.now();
    // Активная сцена, шаг без отрисовки, кадр.
    w.hlScene = () => ['Level', 'Market', 'Farm'].map((k) => w.game.scene.getScene(k)).find((s: any) => w.game.scene.isActive(s.sys.settings.key));
    w.hlGo = (ms: number) => {
      for (let k = 0; k < ms; k += 33) {
        w.game.scene.processQueue();
        const s = w.hlScene();
        s.tweens.getDelta = () => 33;
        s.sys.step((w.hlNow += 33), 33);
      }
    };
    w.hlDraw = () => w.game.step((w.hlNow += 16), 16);
  });
  return page;
}
const go = (page: Page, ms: number) => page.evaluate((ms) => (window as any).hlGo(ms), ms);

/** Шаг обучения на экране: куда нажать (CSS px). */
const step = (page: Page) =>
  page.evaluate(() => {
    const w = window as any;
    const s = w.hlScene();
    const c = s.coach?.step;
    if (!c) return null;
    const cam = s.cameras.main;
    const k = w.game.canvas.getBoundingClientRect().width / w.game.scale.width;
    const h = c.tap ? { x: 540 - 10, y: s.cameras.main.midPoint.y, w: 20, h: 20 } : c.hole();
    const path = (c.path?.() ?? []).map((q: any) => ({ x: (q.x - cam.worldView.x) * cam.zoom * k, y: (q.y - cam.worldView.y) * cam.zoom * k }));
    return { path: path as { x: number; y: number }[], id: c.id as string, name: s.coach.name as string, x: (h.x + h.w / 2 - cam.worldView.x) * cam.zoom * k, y: (h.y + h.h / 2 - cam.worldView.y) * cam.zoom * k };
  });

/** Идти за псом: вернуть шаги по порядку. Останавливается, когда шагов нет idle мс игрового времени. */
async function follow(page: Page, tag: string, idle: number, until?: string): Promise<string[]> {
  const ids: string[] = [];
  for (let quiet = 0, guard = 0; quiet < idle && guard < 400; guard++) {
    const s = await step(page);
    if (!s) {
      await go(page, 200);
      quiet += 200;
      continue;
    }
    quiet = 0;
    if (ids[ids.length - 1] === s.id && ids.length > 3 && ids.slice(-4).every((q) => q === s.id)) {
      errors.push(`${tag}: обучение застряло на «${s.id}»`);
      break;
    }
    await go(page, 700);
    const p = (await step(page)) ?? s;
    await page.evaluate(() => (window as any).hlDraw());
    if (!ids.includes(p.id)) await page.screenshot({ path: `${OUT}/tut-${p.id}-${tag}.png` });
    ids.push(p.id);
    if (process.env.DBG) console.log(tag, p.id, Math.round(p.x), Math.round(p.y));
    const [from, ...way] = p.path.length ? p.path : [p];
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await go(page, 60);
    for (const q of way) {
      await page.mouse.move(q.x, q.y, { steps: 6 });
      await go(page, 60);
    }
    await page.mouse.up();
    await go(page, 350);
    if (p.id === until) break;
  }
  return ids;
}
const state = (page: Page): Promise<SaveData> => page.evaluate(() => JSON.parse(localStorage.getItem('harvest-loop.save')!));
const now = new Date();
const today = dayKey(now.getTime());
const done = (n: number, over: Partial<SaveData> = {}): SaveData => ({ ...emptySave(), level: n, stars: Object.fromEntries(Array.from({ length: n - 1 }, (_, i) => [i + 1, 3])), farmerSeen: 9, tractorsOwned: ['classic', 'retro'], daily: { ...emptySave().daily, day: today, streak: 1, level: today }, ...over });
const flags = (...names: string[]) => Object.fromEntries(names.map((n) => [`tut_${n}`, true]));
/** Выпускать со двора поезда, которым собирать нечего, пока пёс не заговорит или уровень не кончится: кто-то да встанет под навес. */
const rush = (page: Page, seconds: number) =>
  page.evaluate((seconds) => {
    const w = window as any;
    const s = w.hlScene();
    for (let k = 0; k < seconds * 5 && s.G.status === 'play' && !s.coach?.active; k++) {
      const ex = s.G.exCount();
      const tr = s.G.freeList().sort((a: any, b: any) => s.G.seen(a, ex) - s.G.seen(b, ex))[0];
      if (tr) s.G.launchTrain(tr);
      w.hlGo(200);
    }
  }, seconds);
/** Часть прогона: `-- levels`, `-- farm` или `-- daily`. */
const part = process.argv.slice(2).find((a) => a !== '--');
const only = <T>(name: string, list: T[]) => (part && part !== name ? [] : list);

try {
  await Promise.all([
    ...only('levels', SIZES).map(async (size) => {
      const w = String(size.width);
      const page = await open(size, emptySave(), '&level=1', 'Level');
      const ids = await follow(page, w, 9000);
      expect(/^tap,edge,slots,blocked(,free)+$/.test(ids.join()), `${w}: уровень 1 — ${ids}`);
      expect((await state(page)).flags.tut_l1, `${w}: обучение 1-го уровня пройдено`);
      await page.context().close();
      const l2 = await open(size, done(2, { flags: flags('l1') }), '&level=2', 'Level');
      const what = await follow(l2, w, 200, 'shed_what');
      await l2.evaluate(() => (window as any).hlGo(300));
      await rush(l2, 120);
      const two = [...what, ...(await follow(l2, w, 1500))];
      expect(two.join() === 'shed_what,shed,long,shed_full', `${w}: навес — ${two}`);
      await l2.context().close();
    }),
    ...only('levels', SIZES).map(async (size) => {
      const w = String(size.width);
      for (const [L, want] of [[3, 'moves,stars'], [4, 'tow,tow_pick'], [11, 'mech_weed'], [51, 'mech_gate']] as const) {
        const page = await open(size, done(L, { flags: { tut_stars: L > 3, mech_weed: L > 11, mech_tarp: L > 21, mech_pumpkin: true, mech_multi: true } }), `&level=${L}`, 'Level');
        const ids = await follow(page, w, 1200);
        expect(ids.join() === want, `${w}: уровень ${L} — ${ids}`);
        await page.context().close();
      }
    }),
    ...only('levels', SIZES).map(async (size) => {
      // Кнопки «Отменить ход» и «Начать заново»: пёс ждёт первого выезда.
      const w = String(size.width);
      const page = await open(size, done(5, { flags: { tut_stars: true, tut_shed: true } }), '&level=5', 'Level', size.width === 375 ? 'qps' : 'ru');
      const none = await follow(page, w, 200);
      await page.evaluate(() => (window as any).hlGo(300));
      await rush(page, 20);
      const ids = await follow(page, w, 600);
      expect(!none.length && ids.join() === 'undo,restart', `${w}: отмена хода — ${none}|${ids}`);
      await page.context().close();
    }),
    ...only('farm', SIZES).map(async (size) => {
      const w = String(size.width);
      const page = await open(size, done(2, { flags: flags('l1'), harvest: 156, barn: { wheat: 6 } }), '', 'Farm');
      const site = await follow(page, w, 3000, 'site');
      // Первый курятник строится 15 секунд: сдвигаем конец стройки.
      await page.evaluate(async () => {
        const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
        SaveService.update((d: any) => d.buildings.filter((b: any) => b.build).forEach((b: any) => (b.build.end = 1)));
      });
      const ids = [...site, ...(await follow(page, w, 3000, 'wait'))];
      expect(ids.join() === 'shop,buy,place,site,feed,wait', `${w}: ферма, покупка — ${ids}`);
      // Полминуты до первых монет: сдвигаем начало цикла.
      await page.evaluate(async () => {
        const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
        SaveService.update((d: any) => d.buildings.filter((b: any) => b.type === 'coop').forEach((b: any) => (b.jobs[0].end = 1)));
      });
      const rest = await follow(page, w, 3000, 'play');
      expect(rest.join() === 'collect,play', `${w}: ферма, сбор — ${rest}`);
      await page.context().close();
      const more = await open(size, done(8, { flags: flags('shop'), coins: 400 }), '', 'Farm');
      const list = await follow(more, w, 3000);
      expect(list[0] === 'chest' && list[1] === 'open', `${w}: сундук — ${list}`);
      await more.context().close();
      const tips = await open(size, done(5, { flags: flags('shop', 'chest'), coins: 400, barn: {} }), '', 'Farm');
      const t1 = await follow(tips, w, 3000);
      expect(t1.join() === 'beds,sickle,plant,sow', `${w}: за заход — не больше двух: ${t1}`);
      await tips.context().close();
      const late = await open(size, done(6, { flags: flags('shop', 'chest', 'sickle', 'plant', 'quests', 'sell', 'orders'), coins: 400 }), '', 'Farm', size.width === 375 ? 'qps' : 'ru');
      const t2 = await follow(late, w, 3000);
      expect(t2.join() === 'garage,boosters,plot', `${w}: гараж и участок — ${t2}`);
      await late.context().close();
      // Уют — когда его набралось.
      const cozy = done(9, { flags: flags('shop', 'chest', 'sickle', 'plant', 'quests', 'sell', 'orders', 'garage', 'build', 'levels', 'pass', 'pass_tasks'), coins: 0 });
      cozy.orders.done = 20;
      const title = await open(size, cozy, '', 'Farm', size.width === 375 ? 'qps' : 'ru');
      const t0 = await follow(title, w, 3000);
      expect(t0.includes('cozy'), `${w}: уют — ${t0}`);
      await title.context().close();
      // Лавка и первый заказ, потом первая мельница.
      const trade = await open(size, done(6, { flags: flags('shop', 'chest', 'sickle', 'plant', 'quests'), coins: 0, barn: { cabbage: 14, wheat: 14 } }), '', 'Farm');
      const t3 = await follow(trade, w, 3000);
      const after = await state(trade);
      expect(t3.join() === 'orders,order_send,stall,sell', `${w}: лавка и заказ — ${t3}`);
      expect(after.coins > 0 && after.orders.done === 1, `${w}: продано и выполнен первый заказ`);
      await trade.context().close();
      const mill = done(8, { flags: flags('shop', 'chest', 'sickle', 'plant', 'quests', 'sell', 'orders', 'garage', 'plot', 'levels', 'pass', 'pass_tasks'), coins: 0, barn: { wheat: 4 } });
      mill.buildings.push({ id: 'b1', type: 'mill', x: 9, y: 9, lv: 1, t0: 0 });
      const make = await open(size, mill, '', 'Farm', size.width === 375 ? 'qps' : 'ru');
      const t4 = await follow(make, w, 3000, 'recipe');
      expect(t4.join() === 'craft,recipe' && (await state(make)).buildings.at(-1)!.jobs?.[0].g === 'flour', `${w}: первый рецепт — ${t4}`);
      await make.keyboard.press('Escape');
      const t5 = await follow(make, w, 3000);
      expect(t5.join() === 'build,road', `${w}: стройка и дорога — ${t5}`);
      await make.context().close();
      // «Ярмарка»: кнопка, ступени, золотая дорожка; второй раз не повторяется.
      const known = flags('shop', 'chest', 'sickle', 'plant', 'quests', 'sell', 'orders', 'garage', 'plot', 'build', 'craft', 'title', 'road', 'levels');
      const fair = await open(size, done(8, { flags: known, coins: 0 }), '', 'Farm', size.width === 375 ? 'qps' : 'ru');
      const t6 = await follow(fair, w, 3000);
      expect(t6.join() === 'pass,pass_row,pass_gold,pass_tasks,pass_task' && (await state(fair)).flags.tut_pass_tasks === true, `${w}: ярмарка — ${t6}`);
      await fair.context().close();
      // Список всех уровней — рядом с кнопкой уровня.
      const all = await open(size, done(7, { flags: { ...known, tut_levels: false, ...flags('pass', 'pass_tasks') }, coins: 0 }), '', 'Farm', size.width === 375 ? 'qps' : 'ru');
      const t8 = await follow(all, w, 3000);
      expect(t8.join() === 'levels', `${w}: все уровни — ${t8}`);
      await all.context().close();
      // Прежний урок уже был — только про задания.
      const again = await open(size, done(8, { flags: { ...known, ...flags('pass') }, coins: 0 }), '', 'Farm');
      const t7 = await follow(again, w, 3000);
      expect(t7.join() === 'pass,pass_tasks,pass_task', `${w}: ярмарка, только задания — ${t7}`);
      await again.context().close();
    }),
    // Вход, уровень дня и «Рынок» — в субботу события; потом сама мини-игра.
    ...only('daily', SIZES).map(async (size) => {
      const w = String(size.width);
      const date = new Date(2027, 0, 2, 12);
      const save = done(20, { flags: flags('shop', 'chest', 'sickle', 'plant', 'quests', 'garage', 'plot', 'build', 'sell', 'orders', 'title', 'levels', 'pass', 'pass_tasks'), chests: 9, farmerSeen: 99, tractorsOwned: [...TRACTOR_IDS] });
      save.daily = { ...emptySave().daily, day: '2027-01-01', streak: 1 };
      save.buildings.push({ id: 'b1', type: 'market', x: 9, y: 17, lv: 1, t0: 0 });
      const page = await open(size, save, '', 'Farm', size.width === 375 ? 'qps' : 'ru', date);
      const ids = await follow(page, w, 3000);
      expect(ids.join() === 'login', `${w}: вход — ${ids}`);
      expect((await state(page)).daily.streak === 2, `${w}: награда за вход взята по подсказке`);
      await page.context().close();
      const next = await open(size, { ...save, flags: { ...save.flags, tut_login: true }, daily: { ...save.daily, day: '2027-01-02' } }, '', 'Farm', 'ru', date);
      const two = await follow(next, w, 3000);
      expect(two.join() === 'daily,market_farm', `${w}: уровень дня и рынок — ${two}`);
      await next.evaluate(() => {
        const g = (window as any).game;
        g.scene.getScene('Farm').scene.start('Market', { stage: 1 });
        g.scene.processQueue();
      });
      const play = await follow(next, w, 2500);
      expect(play.join() === 'belt,send,full', `${w}: мини-игра — ${play}`);
      await next.context().close();
    }),
  ]);
} catch (e) {
  errors.push((e as Error).stack ?? String(e));
} finally {
  await browser.close();
  await server.close();
}
for (const e of errors) console.error('ошибка:', e);
console.log(`Проверок: ${checks}, ошибок: ${errors.length}`);
process.exit(errors.length ? 1 : 0);
