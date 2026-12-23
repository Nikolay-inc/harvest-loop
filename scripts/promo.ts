// npm run promo — промо-ролик для сторов, 26 с, 1080×1920, 30 кадров/с, без звука → artifacts/store/promo.mp4.
// Кадры — настоящая игра по шагам 1/30 с (уровни проходит бот), подписи поверх; кодирует сам Chrome (WebCodecs, H.264).
import { mkdirSync, writeFileSync } from 'node:fs';
import { GAME_TITLE } from '../src/brand';
import { levelData } from '../src/data/levels';
import { emptySave } from '../src/state/save';
import { richSave } from './richSave';
import { openGame, startStage, winner } from './stage';

/* eslint-disable @typescript-eslint/no-explicit-any */
const save = richSave();
Object.assign(save, { farmerSeen: 99, coins: 2480, harvest: 316 });
save.daily = { ...emptySave().daily, day: '2027-01-02', streak: 3 };

/** Отрезки: сцена, длина в секундах, подпись. skip — секунды до начала съёмки. */
const CLIPS = [
  { scene: 'Level', data: { level: 30 }, plan: winner(levelData(30)), sec: 8, skip: 1.5, text: 'Send tractors around the field' },
  { scene: 'Farm', data: {}, sec: 6, skip: 1, text: 'Turn the harvest into a cozy farm' },
  { scene: 'Level', data: { level: 66 }, plan: winner(levelData(66)), sec: 5, skip: 3, text: 'New twists every 10 levels' },
  { scene: 'Market', data: { stage: 6 }, sec: 4, skip: 2, text: 'Load up at the Market' },
  { scene: 'Farm', data: {}, sec: 3, skip: 1, text: GAME_TITLE, end: true },
];

const { server, browser, url } = await startStage(5195);
try {
  const page = await openGame(browser, url, { width: 360, height: 640, dpr: 1 }, save, '', 'Farm', new Date(2027, 0, 2, 12));
  await page.evaluate(async () => {
    const w = window as any;
    const { Muxer, ArrayBufferTarget } = await (0, eval)(`import('/node_modules/mp4-muxer/build/mp4-muxer.mjs')`);
    const font = new FontFace('Shot', 'url(/node_modules/@fontsource/nunito/files/nunito-latin-900-normal.woff2)', { weight: '900' });
    document.fonts.add(await font.load());
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({ target, video: { codec: 'avc', width: 1080, height: 1920, frameRate: 30 }, fastStart: 'in-memory' });
    const enc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: (e) => (w.hlErr = String(e)) });
    enc.configure({ codec: 'avc1.640028', width: 1080, height: 1920, bitrate: 10_000_000, framerate: 30 });
    const cv = Object.assign(document.createElement('canvas'), { width: 1080, height: 1920 });
    const ctx = cv.getContext('2d')!;
    let n = 0;
    w.hlFrame = async (text: string, k: number, end: boolean) => {
      if (w.hlErr) throw new Error(w.hlErr);
      const game = w.game.canvas as HTMLCanvasElement;
      w.hlDraw();
      // Кадр по центру, без искажений.
      const s = Math.max(1080 / game.width, 1920 / game.height);
      ctx.drawImage(game, (1080 - game.width * s) / 2, (1920 - game.height * s) / 2, game.width * s, game.height * s);
      if (end) {
        ctx.fillStyle = `rgba(30,50,10,${Math.min(0.55, k * 2)})`;
        ctx.fillRect(0, 0, 1080, 1920);
      }
      const size = end ? 150 : 74;
      const y = end ? 860 : 1560;
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 6);
      ctx.translate(540, y);
      ctx.scale(0.85 + 0.15 * Math.min(1, k * 6), 0.85 + 0.15 * Math.min(1, k * 6));
      ctx.font = `900 ${size}px Shot`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      const lines = end ? ['Harvest', 'Loop'] : text.length > 24 ? split(text) : [text];
      lines.forEach((l, i) => {
        const ly = (i - (lines.length - 1) / 2) * size * 1.12;
        ctx.lineWidth = size * 0.26;
        ctx.strokeStyle = '#4a2e1b';
        ctx.strokeText(l, 0, ly);
        ctx.fillStyle = end ? '#ffd23f' : '#fffaf0';
        ctx.fillText(l, 0, ly);
      });
      ctx.restore();
      const f = new VideoFrame(cv, { timestamp: Math.round((n * 1e6) / 30), duration: Math.round(1e6 / 30) });
      enc.encode(f, { keyFrame: n % 60 === 0 });
      f.close();
      n++;
      while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 4));
    };
    function split(t: string) {
      const words = t.split(' ');
      let a = '';
      while (a.length + words[0].length < t.length / 2 + 2) a += (a ? ' ' : '') + words.shift();
      return [a, words.join(' ')];
    }
    w.hlDone = async () => {
      await enc.flush();
      muxer.finalize();
      const b = new Uint8Array(target.buffer);
      let s = '';
      for (let i = 0; i < b.length; i += 32_768) s += String.fromCharCode(...b.subarray(i, i + 32_768));
      return btoa(s);
    };
  });
  for (const clip of CLIPS) {
    await page.evaluate(async (c) => {
      const w = window as any;
      const g = w.game;
      w.hlScene().scene.start(c.scene, c.data);
      g.scene.processQueue();
      const s = g.scene.getScene(c.scene);
      let each: () => void = () => {};
      if (c.scene === 'Level') {
        const { botPlan, botPatient, rng } = await (0, eval)(`import('/src/core/bots.ts')`);
        const [thr, seed] = c.plan!;
        const st = { i: 0, r: rng(seed), thr };
        each = () => s.G.status === 'play' && (thr ? botPatient : botPlan)(s.G, s.lv.E, st);
      } else if (c.scene === 'Market') {
        let k = 0;
        each = () => ++k % 26 === 0 && s.G.freeDock() >= 0 && s.G.lanes.some((l: any) => l.length) && s.send(s.G.lanes.findIndex((l: any) => l.length && !s.G.docks.some((d: any) => d?.c === l[0].c)));
      }
      w.hlRun(c.skip * 1000, each);
      const frames = c.sec * 30;
      for (let i = 0; i < frames; i++) {
        if (c.scene === 'Farm' && !('end' in c && c.end)) {
          // Камера плывёт от двора к деревне.
          const p = i / frames;
          const e = p * p * (3 - 2 * p);
          s.world.centerOn(10.5, 6 + e * 11, s.view.x + s.view.w / 2, s.view.y + s.view.h / 2);
        }
        w.hlRun(33, each);
        await w.hlFrame(c.text, i / frames, !!('end' in c && c.end));
      }
    }, clip);
    console.log(`снято: ${clip.text}, ${clip.sec} с`);
  }
  const mp4 = Buffer.from(await page.evaluate(() => (window as any).hlDone()), 'base64');
  mkdirSync('artifacts/store', { recursive: true });
  writeFileSync('artifacts/store/promo.mp4', mp4);
  console.log(`✓ artifacts/store/promo.mp4: ${CLIPS.reduce((a, c) => a + c.sec, 0)} с, ${(mp4.length / 1e6).toFixed(1)} МБ`);
} finally {
  await browser.close();
  await server.close();
}
