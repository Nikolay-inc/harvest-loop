// npm run e2e-ftue — первый вход как у новичка (задание 12): чистая установка, бот нажимает и тянет только туда, куда
// показывает пёс. Проверяет маршрут (уровень 1 → 2 → ферма), порядок шагов «Знакомства с фермой» и «Как двигать
// постройки», что до конца урока нет посторонних окон и кнопок и что застрять нельзя. Каждый шаг — снимок
// e2e-out/ftue/NN-<шаг>-<размер>-<язык>.png, из них же раскадровка docs/ftue-storyboard.png (en, 430).
import { mkdirSync, rmSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';
import sharp from 'sharp';
import { createServer } from 'vite';
import { emptySave, type SaveData } from '../src/state/save';

const OUT = 'e2e-out/ftue';
const SIZES = process.env.DBG ? [{ width: 430, height: 932 }] : [{ width: 375, height: 667 }, { width: 430, height: 932 }];
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const server = await createServer({ server: { port: 5195 }, logLevel: 'error' });
await server.listen();
const PORT = (server.httpServer!.address() as { port: number }).port;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
const errors: string[] = [];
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
type Step = { id: string; name: string; x: number; y: number; path: { x: number; y: number }[]; tap: boolean };

/** Игра на странице запущена: дальше время идёт по команде, без отрисовки. */
async function wake(page: Page) {
  await page.waitForFunction(() => ['Level', 'Farm'].some((k) => (window as any).game?.scene.isActive(k) && (window as any).game.scene.getScene(k).children.length > 5), undefined, { timeout: 60_000 });
  await page.evaluate(() => {
    const w = window as any;
    w.game.loop.sleep();
    w.hlNow = performance.now();
    w.hlScene = () => ['Level', 'Farm'].map((k) => w.game.scene.getScene(k)).find((s: any) => w.game.scene.isActive(s.sys.settings.key));
    w.hlGo = (ms: number) => {
      for (let k = 0; k < ms; k += 33) {
        w.game.scene.processQueue();
        const s = w.hlScene();
        s.tweens.getDelta = () => 33;
        s.sys.step((w.hlNow += 33), 33);
      }
      w.game.scene.processQueue();
    };
    w.hlDraw = () => w.game.step((w.hlNow += 16), 16);
    /** Точка сцены → CSS px. */
    w.hlCss = (x: number, y: number) => {
      const cam = w.hlScene().cameras.main;
      const k = w.game.canvas.getBoundingClientRect().width / w.game.scale.width;
      return { x: (x - cam.worldView.x) * cam.zoom * k, y: (y - cam.worldView.y) * cam.zoom * k };
    };
    w.hlFind = (name: string) => {
      let hit: any = null;
      const walk = (o: any) => (o.name === name ? (hit = o) : o.list?.forEach(walk));
      w.hlScene().children.list.forEach(walk);
      return hit;
    };
  });
}
/** Чистая установка (save не задан) или своё сохранение; при перезапуске прогресс остаётся. */
async function open(size: (typeof SIZES)[number], lang: string, save?: SaveData): Promise<Page> {
  const ctx = await browser.newContext({ viewport: size, locale: lang === 'ru' ? 'ru-RU' : 'en-US' });
  if (save) await ctx.addInitScript((s) => localStorage.getItem('harvest-loop.save') ?? localStorage.setItem('harvest-loop.save', s), JSON.stringify(save));
  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.stack ?? e.message));
  await page.goto(`http://localhost:${PORT}/?lang=${lang}`, { timeout: 90_000 });
  await wake(page);
  return page;
}
async function reopen(page: Page) {
  await page.reload({ timeout: 90_000 });
  await wake(page);
}
const go = (page: Page, ms: number) => page.evaluate((ms) => (window as any).hlGo(ms), ms);
const state = (page: Page): Promise<SaveData> => page.evaluate(() => JSON.parse(localStorage.getItem('harvest-loop.save')!));
const where = (page: Page) => page.evaluate(() => ((s) => `${s.sys.settings.key}${s.level ?? ''}`)((window as any).hlScene()) as string);
const has = (page: Page, name: string) => page.evaluate((n) => !!(window as any).hlFind(n), name);

const step = (page: Page): Promise<Step | null> =>
  page.evaluate(() => {
    const w = window as any;
    const c = w.hlScene().coach?.step;
    if (!c) return null;
    const css = w.hlCss;
    const mid = w.hlScene().cameras.main.midPoint;
    const h = c.tap ? { x: mid.x, y: mid.y, w: 0, h: 0 } : c.hole();
    return { id: c.id, name: w.hlScene().coach.name, tap: !!c.tap, path: (c.path?.() ?? []).map((q: any) => css(q.x, q.y)), ...css(h.x + h.w / 2, h.y + h.h / 2) };
  });

/** Дождаться шага и дать ему встать на место; null — за wait мс не появился. */
async function next(page: Page, wait = 8000): Promise<Step | null> {
  for (let k = 0; k < wait; k += 200) {
    if (await step(page)) {
      await go(page, 700);
      const s = await step(page);
      if (s) return s;
    }
    await go(page, 200);
  }
  return null;
}
/** Сделать то, что просит шаг: тап или жест по точкам. */
async function perform(page: Page, s: Step, to?: { x: number; y: number }) {
  await page.evaluate(() => (window as any).hlDraw());
  const [from, ...way] = s.path.length ? s.path : [s];
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await go(page, 60);
  for (const q of to ? [to] : way) {
    await page.mouse.move(q.x, q.y, { steps: 8 });
    await go(page, 60);
  }
  await page.mouse.up();
  await go(page, 350);
}
async function press(page: Page, name: string) {
  const p = await page.evaluate((n) => {
    const w = window as any;
    w.hlDraw();
    const o = w.hlFind(n);
    if (!o) return null;
    const m = o.getWorldTransformMatrix();
    return w.hlCss(m.tx, m.ty);
  }, name);
  if (!p) return void errors.push(`нет кнопки ${name}`);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await go(page, 60);
  await page.mouse.up();
  await go(page, 600);
}
const esc = async (page: Page) => {
  await page.keyboard.press('Escape');
  await page.evaluate(() => (window as any).hlDraw());
  await go(page, 900);
};
/** Стройка и куры ждут настоящих минут: сдвигаем конец. */
const finish = (page: Page, what: 'build' | 'jobs') =>
  page.evaluate(async (what) => {
    const { SaveService } = await (0, eval)(`import('/src/state/save.ts')`);
    SaveService.update((d: any) => d.buildings.filter((b: any) => b.type === 'coop').forEach((b: any) => (what === 'build' ? b.build && (b.build.end = 1) : b.jobs?.forEach((j: any) => (j.end = 1)))));
  }, what);

/** Пройти уровень: пёс говорит — слушаемся, молчит — ходит бот. */
async function win(page: Page) {
  for (let guard = 0; guard < 400; guard++) {
    if (await page.evaluate(() => (window as any).hlScene().over)) break;
    const s = await step(page);
    if (s) {
      await go(page, 500);
      const q = await step(page);
      if (q) await perform(page, q);
      continue;
    }
    await page.evaluate(async () => {
      const w = window as any;
      const { botPlan, rng } = await (0, eval)(`import('/src/core/bots.ts')`);
      const s = w.hlScene();
      w.hlBot = w.hlBot?.s === s && w.hlBot.G === s.G ? w.hlBot : { s, G: s.G, st: { i: 0, r: rng(1), thr: 0 } };
      for (let k = 0; k < 20 && s.G.status === 'play' && !s.coach?.active; k++) {
        botPlan(s.G, s.lv.E, w.hlBot.st);
        w.hlGo(66);
      }
      // Игра кончилась или пёс вот-вот заговорит — просто ждём.
      w.hlGo(s.G.status === 'play' ? 66 : 400);
    });
  }
  await go(page, 1800);
}

/** Что лишнее на экране: окна (кроме allow), временные кнопки, облачко пса; и помещается ли подсказка. */
const foreign = (page: Page) =>
  page.evaluate(async () => {
    const w = window as any;
    const s = w.hlScene();
    const { openWindows } = await (0, eval)(`import('/src/backNav.ts')`);
    const bad: string[] = [];
    for (const n of ['pass_btn', 'offer_btn', 'daily', 'market', 'gift', 'login_take', 'offer', 'chest_open']) if (w.hlFind(n)) bad.push(n);
    if (s.dogOut) bad.push('пёс зовёт на уровень');
    if (s.rewarding) bad.push('окно награды');
    const v = s.view;
    const talk = w.hlFind('coach_talk');
    if (talk && v) {
      const b = talk.getBounds();
      if (b.x < v.x - 2 || b.right > v.x + v.w + 2 || b.y < v.y - 2 || b.bottom > v.y + v.h + 2) bad.push('подсказка не помещается');
      const h = s.coach.step?.hole?.();
      if (h && b.y < h.y + h.h && b.bottom > h.y) bad.push('подсказка закрывает подсвеченное');
    }
    return { bad, windows: (openWindows() - (s.mode === 'build' ? 1 : 0)) as number };
  });

const INTRO = ['farm', 'harvest', 'coins', 'rank', 'cozy', 'shop', 'buy', 'drag', 'place', 'site', 'feed', 'wait', 'rush', 'rush_go', 'rush_yes', 'collect', 'play'];
const IN_WINDOW = ['buy', 'rush_go', 'rush_yes'];
const MOVE = ['build', 'move', 'move_done'];
const shots: { file: string; name: string }[] = [];

async function newbie(size: (typeof SIZES)[number], lang: string) {
  const tag = `${size.width}-${lang}`;
  let n = 0;
  const shot = async (page: Page, name: string) => {
    const file = `${OUT}/${String(++n).padStart(2, '0')}-${name}-${tag}.png`;
    await page.evaluate(() => (window as any).hlDraw());
    await page.screenshot({ path: file });
    if (tag === '430-en') shots.push({ file, name });
  };
  const page = await open(size, lang);
  expect((await where(page)) === 'Level1', `${tag}: чистая установка открывает 1-й уровень (${await where(page)})`);
  await next(page);
  await shot(page, 'level1');
  await win(page);
  await shot(page, 'win1');
  expect((await has(page, 'win_next')) && !(await has(page, 'win_farm')), `${tag}: после 1-го уровня — только «Дальше»`);
  await press(page, 'win_next');
  expect((await where(page)) === 'Level2', `${tag}: «Дальше» ведёт на 2-й уровень (${await where(page)})`);
  await next(page);
  await shot(page, 'level2');
  await win(page);
  await shot(page, 'win2');
  expect((await has(page, 'win_farm')) && (await has(page, 'win_why')) && !(await has(page, 'win_next')), `${tag}: после 2-го — «На ферму» и почему`);
  await press(page, 'win_farm');
  expect((await where(page)) === 'Farm', `${tag}: со 2-го уровня — на ферму`);

  const lesson = async (want: string[], from: number, name: string) => {
    const seen: string[] = [];
    for (const id of want) {
      const s = await next(page);
      if (!s) break;
      seen.push(s.id);
      const f = await foreign(page);
      const extra = name === 'farm_intro' ? f.windows - (IN_WINDOW.includes(s.id) ? 1 : 0) : 0;
      if (f.bad.length || extra > 0) expect(false, `${tag}: шаг ${s.id} — ${[...f.bad, ...(extra > 0 ? ['лишнее окно'] : [])].join(', ')}`);
      await shot(page, `${name === 'farm_intro' ? 'farm' : 'move'}-${s.id}`);
      if (s.id !== id) break;
      await perform(page, s);
      if (id === 'site') await finish(page, 'build');
      if (id === want.at(-1)) break;
      await go(page, 1200);
      const after = await step(page);
      if (after?.id === s.id) {
        expect(false, `${tag}: шаг ${s.id} не исчез после действия`);
        break;
      }
    }
    expect(seen.join() === want.slice(from).join(), `${tag}: ${name} — ${seen.join(' → ')}`);
  };
  await lesson(INTRO, 0, 'farm_intro');
  const after = await state(page);
  expect(after.flags.tut_farm_intro === true && (await where(page)) === 'Level3', `${tag}: знакомство пройдено, дальше 3-й уровень`);
  expect(after.farmerSeen > 1 && (after.barn.egg ?? 0) > 0 && after.gems === 0, `${tag}: уровень фермера показан в уроке, яйца в амбаре, клевер потрачен`);

  await win(page);
  await press(page, 'win_farm');
  // Новый уровень фермера — обычное окно с сундуком: закрываем его, как игрок.
  // Перед уроком — облёт карты: один раз, сам возвращается к дому.
  let tour = false;
  for (let k = 0; k < 16 && !(await step(page)); k++) {
    await go(page, 900);
    if (await page.evaluate(() => (window as any).hlScene().touring)) {
      if (!tour) await page.evaluate(() => (window as any).hlDraw()), await page.screenshot({ path: `e2e-out/ftue/tour-${size.width}-${lang}.png` });
      tour = true;
      continue;
    }
    if (await page.evaluate(() => (window as any).hlScene().rewarding)) await page.mouse.click(size.width / 2, size.height / 2), await go(page, 600);
    for (const b of ['take', 'chest_take', 'reward_take']) if (await has(page, b)) await press(page, b);
  }
  expect(tour && (await state(page)).flags.farm_tour === true, `${tag}: первый приход на ферму после знакомства — облёт карты`);
  const was = (await state(page)).buildings.find((b) => b.type === 'coop')!;
  await lesson(MOVE, 0, 'move');
  await go(page, 500);
  const now = await state(page);
  const coop = now.buildings.find((b) => b.type === 'coop')!;
  expect(now.flags.tut_move === true && (coop.x !== was.x || coop.y !== was.y), `${tag}: курятник переставлен с ${was.x}:${was.y} на ${coop.x}:${coop.y}, урок засчитан`);
  expect(!Object.keys(now.flags).some((k) => k.startsWith('met_')), `${tag}: в заход с перестановкой другого нового нет`);
  await page.context().close();
}

/** Застрять нельзя: закрыть окно, отменить, бросить на занятое место, перезапустить игру — урок идёт дальше с нужного шага. */
async function stubborn(size: (typeof SIZES)[number], lang: string) {
  const tag = `${size.width}-${lang} упрямый`;
  const save = { ...emptySave(), level: 3, stars: { 1: 3, 2: 3 }, harvest: 180, farmerXp: 60, flags: { tut_l1: true, tut_shed: true } } as SaveData;
  const page = await open(size, lang, save);
  /** Идти за псом до шага id (не выполняя его). */
  const until = async (id: string) => {
    for (let k = 0; k < 25; k++) {
      const s = await next(page);
      if (!s || s.id === id) return s;
      await perform(page, s);
      if (s.id === 'site') await finish(page, 'build');
    }
    return null;
  };
  const now = async (want: string, what: string) => ((id) => expect(id === want, `${tag}: ${what} → ${id}`))((await next(page))?.id ?? 'нет шага');
  expect((await where(page)) === 'Farm', `${tag}: закрыл игру на победе 2-го уровня — дальше ферма`);
  await until('coins');
  await reopen(page);
  await now('coins', 'перезапуск посреди рассказа');
  await until('buy');
  await esc(page);
  await now('shop', 'закрыл магазин');
  await until('drag');
  await esc(page);
  await now('shop', 'отменил покупку');
  const s = (await until('drag'))!;
  // Бросить на дом: место занято — встаёт на ближайшее свободное.
  const house = await page.evaluate(() => ((w) => ((p) => w.hlCss(p.x, p.y))(w.hlScene().world.toScreen(23 * 132, 7 * 132)))(window as any));
  await perform(page, s, house);
  await now('place', 'бросил на занятое место');
  await until('place');
  await reopen(page);
  await now('shop', 'перезапуск с курятником в руке');
  await until('site');
  await reopen(page);
  await now('site', 'перезапуск на стройке');
  await until('rush_go');
  await esc(page);
  await now('rush', 'закрыл окно курятника');
  await until('rush_yes');
  await esc(page);
  await now('rush', 'передумал ускорять');
  await reopen(page);
  await now('rush', 'перезапуск, пока куры едят');
  await finish(page, 'jobs');
  await now('collect', 'дождался без клевера');
  await until('play');
  await reopen(page);
  await now('play', 'перезапуск после сбора');
  await perform(page, (await until('play'))!);
  expect((await where(page)) === 'Level3' && (await state(page)).flags.tut_farm_intro === true, `${tag}: знакомство всё равно пройдено`);
  await page.context().close();
  // Перестановка: вышел из стройки, не сдвинув, — снова молоток.
  const second = await open(size, lang, { ...save, level: 4, farmerSeen: 99, flags: { ...save.flags, tut_farm_intro: true, tut_moves: true, tut_stars: true } });
  await ((id) => expect(id === 'build', `${tag}: второй заход → ${id}`))((await next(second))?.id);
  await perform(second, (await next(second))!);
  await ((id) => expect(id === 'move', `${tag}: стройка включена → ${id}`))((await next(second))?.id);
  await esc(second);
  await ((id) => expect(id === 'build', `${tag}: вышел, не сдвинув → ${id}`))((await next(second))?.id);
  await reopen(second);
  await ((id) => expect(id === 'build', `${tag}: перезапуск → ${id}`))((await next(second))?.id);
  await second.context().close();
  // Тесный двор: тянет не туда, куда ведёт рука, а куда попало, — постройка всё равно встаёт; только тапает — урок отпускает.
  const wild: [string, number, number, number][] = [['на две клетки вверх', 0, -2, 0], ['влево на грядки', -3, 0, 0], ['меньше чем на полклетки', 0, -0.4, 0], ['взялся за пустую клетку рядом', 0, 1, -2.1], ['просто тапает', 0, 0, 0]];
  const yard = { ...save, level: 4, farmerSeen: 99, flags: { ...save.flags, tut_farm_intro: true, tut_moves: true, tut_stars: true } };
  yard.buildings = [...yard.buildings, { id: 'b1', type: 'coop', x: 24, y: 9, lv: 1, t0: 0 }];
  for (const [what, dx, dy, off] of wild) {
    const p = await open(size, lang, yard);
    await perform(p, (await next(p))!);
    const m = (await next(p))!;
    const cell = await cellPx(p);
    const from = { x: m.path[0].x, y: m.path[0].y + off * cell };
    for (let k = 0; k < (dx || dy ? 1 : 4); k++) await perform(p, { ...m, path: [from, { x: from.x + dx * cell, y: from.y + dy * cell }] });
    const b = (await state(p)).buildings.find((q) => q.id === 'b1')!;
    const after = await next(p, 1500);
    if (dx || dy) expect(m.id === 'move' && after?.id === 'move_done' && (b.x !== 24 || b.y !== 9), `${tag}: ${what} → ${after?.id}, курятник ${b.x}:${b.y}`);
    else expect(!after && (await state(p)).flags.tut_move === true, `${tag}: ${what} → затемнения нет, играет дальше (${after?.id ?? 'урока нет'})`);
    await p.context().close();
  }
}
/** Клетка фермы в CSS px. */
const cellPx = (page: Page) => page.evaluate(() => ((w) => w.hlCss(132 * w.hlScene().world.scale, 0).x - w.hlCss(0, 0).x)(window as any) as number);

async function storyboard() {
  const [w, cols, gap] = [270, 6, 14];
  const h = Math.round((w * 932) / 430);
  const [cw, ch] = [w + gap, h + 46];
  const layers = await Promise.all(shots.map(async ({ file }, i) => ({ input: await sharp(file).resize(w, h).png().toBuffer(), left: (i % cols) * cw + gap / 2, top: Math.floor(i / cols) * ch + 38 })));
  const names = shots.map(({ name }, i) => `<text x="${(i % cols) * cw + gap / 2 + 4}" y="${Math.floor(i / cols) * ch + 27}">${i + 1}. ${name}</text>`).join('');
  const [W, H] = [cw * cols, ch * Math.ceil(shots.length / cols)];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="Arial" font-weight="bold" font-size="20" fill="#3a2a18">${names}</svg>`;
  await sharp({ create: { width: W, height: H, channels: 3, background: '#fff6e4' } }).composite([...layers, { input: Buffer.from(svg), left: 0, top: 0 }]).png({ palette: true, quality: 85 }).toFile('docs/ftue-storyboard.png');
}

/** Часть прогона: `-- route` (маршрут и уроки) или `-- stuck`. */
const part = process.argv.slice(2).find((a) => a !== '--');
const guard = (p: Promise<void>) => p.catch((e: Error) => void errors.push(e.stack ?? String(e)));
try {
  await Promise.all([
    ...(part === 'stuck' ? [] : SIZES.flatMap((s) => ['en', 'ru'].map((l) => guard(newbie(s, l))))),
    ...(part === 'route' ? [] : [guard(stubborn(SIZES[0], 'ru')), guard(stubborn(SIZES.at(-1)!, 'en'))]),
  ]);
  if (part !== 'stuck' && !errors.length) await storyboard();
} finally {
  await browser.close();
  await server.close();
}
for (const e of errors) console.error('ошибка:', e);
console.log(`Проверок: ${checks}, ошибок: ${errors.length}`);
process.exit(errors.length ? 1 : 0);
