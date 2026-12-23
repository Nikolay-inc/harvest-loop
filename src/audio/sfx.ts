// Звуки игры (этап 8.5) — синтез через WebAudio, без файлов: 22 коротких звука и к ним вибрация. Настройки —
// `settings.sound`, `settings.music`, `settings.vibration` (окно настроек). Контекст один на звуки и музыку, его
// жизнь (фон, звонок, реклама, первое касание) — engine.ts.

import { SaveService } from '../state/save';
import { AudioEngine, type HoldReason } from './engine';
import { buzz, type Buzz } from './haptics';
import { FarmBand, hz, type Mood } from './music';
import { restoreSession, setSessionType } from './session';

export const SFX = ['tap', 'pop', 'place', 'coin', 'harvest', 'full', 'launch', 'blocked', 'park', 'leave', 'tow', 'reveal', 'gate', 'error', 'win', 'lose', 'star', 'buy', 'upgrade', 'chest', 'plant', 'rattle'] as const;
export type Sfx = (typeof SFX)[number];

/** Последние звуки — для тестов и отладки. */
export const sfxLog: Sfx[] = [];

/** Одинаковые звуки чаще этого не повторяем (мс): пачка грядок не превращается в треск. */
const MIN_GAP = 45;
const GAP: Partial<Record<Sfx, number>> = { launch: 80 };
/** Мотор звучит столько (мс): новая отправка поверх ещё звучащей — тише, чтобы подряд не трещало. */
const LAUNCH_MS = 330;
const OVERLAP = 0.7;
/** Комбайн заводится на тон ниже трактора. */
export const COMBINE_PITCH = 0.85;
const BUZZ: Partial<Record<Sfx, Buzz>> = { launch: 'light', place: 'light', plant: 'light', full: 'light', blocked: 'error', error: 'error', win: 'win', chest: 'win', upgrade: 'medium', buy: 'medium', star: 'medium', tow: 'medium' };

const band = new FarmBand();
let bus: GainNode | null = null;
let noise: AudioBuffer | null = null;

const engine = new AudioEngine<AudioContext>(
  () => new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(),
  {
    created(c) {
      bus = c.createGain();
      bus.connect(c.destination);
      noise = null;
      band.stop(0);
    },
    running: () => syncMusic(),
    unlock(c) {
      // iOS: короткий тихий буфер внутри жеста «будит» звук после прерывания.
      const s = c.createBufferSource();
      s.buffer = c.createBuffer(1, 1, 22050);
      s.connect(c.destination);
      s.start(0);
    },
  },
);

/** Первое касание разрешает звук. Вызвать один раз при запуске, до первого касания. */
export function initAudio() {
  setSessionType();
  // На iOS жестом считается конец касания, а не pointerdown. Слушаем window с capture: до игры и HTML-окон.
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(e, () => engine.gesture(), { capture: true, passive: true });
  // Звонок, Siri или перезапуск медиаслужб закончились (AppDelegate.swift).
  window.addEventListener('hl-audio-reset', () => engine.renew('reset'));
}
/** Закрылись системные окна (согласие Google, ATT): вернуть сессию, а сам звук пересоздать при первом касании. */
export async function audioAfterDialog() {
  await restoreSession();
  engine.renewOnTouch('dialog');
}
/** Состояние звука строками — скрытый блок в настройках. */
export function audioReport(): string[] {
  const c = engine.context;
  const time = (at: number) => new Date(at).toTimeString().slice(0, 8);
  return [
    `state: ${c?.state ?? 'none'}, clock: ${c ? c.currentTime.toFixed(1) : '-'}`,
    `created: ${engine.created}, holds: ${engine.reasons.join(', ') || 'none'}`,
    `music: ${band.playing ? 'on' : 'off'}, sounds: ${sfxLog.length}`,
    ...engine.log.map((e) => `${time(e.at)}  ${e.what}`),
  ];
}
/** Звук молчит, пока есть причина: приложение в фоне, идёт ролик. */
export const holdAudio = (why: HoldReason) => {
  engine.hold(why);
};
export const releaseAudio = (why: HoldReason) => engine.release(why);

export function setMusic(m: Mood) {
  band.setMood(m);
}
/** Включить или выключить музыку по настройке. */
export function syncMusic() {
  const c = engine.context;
  if (!SaveService.load().settings.music) return band.stop();
  if (c && c.state === 'running' && !engine.held) band.start(c);
}

export function tone(c: AudioContext, f: number, dur: number, vol: number, delay = 0, type: OscillatorType = 'triangle', to?: number) {
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus!);
  o.start(t);
  o.stop(t + dur + 0.05);
  o.onended = () => g.disconnect();
}

/** Шум через полосу: стук, шорох, пыхтение. */
export function knock(c: AudioContext, f: number, dur: number, vol: number, delay = 0, q = 3, filter: BiquadFilterType = 'bandpass') {
  if (!noise) {
    noise = c.createBuffer(1, c.sampleRate * 0.6, c.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = c.currentTime + delay;
  const s = c.createBufferSource();
  s.buffer = noise;
  const b = c.createBiquadFilter();
  b.type = filter;
  b.frequency.value = f;
  b.Q.value = q;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(b).connect(g).connect(bus!);
  s.start(t);
  s.stop(t + dur + 0.02);
  s.onended = () => g.disconnect();
}

/** Мягкая нота с плавным ходом высоты: атака медленнее, чем у tone, и длинный хвост без щелчка. */
function glide(c: AudioContext, type: OscillatorType, from: number, to: number, vol: number) {
  const t = c.currentTime;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, t);
  o.frequency.exponentialRampToValueAtTime(to, t + 0.25);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.setValueAtTime(vol, t + 0.14);
  g.gain.exponentialRampToValueAtTime(0.0001, t + LAUNCH_MS / 1000);
  o.connect(g).connect(bus!);
  o.start(t);
  o.stop(t + LAUNCH_MS / 1000 + 0.02);
  o.onended = () => g.disconnect();
}

/** «Мягко завёлся и поехал»: высота плавно идёт вверх, под ней три лёгких «пых». */
export function launchSound(c: AudioContext, pitch = 1, vol = 1) {
  glide(c, 'triangle', 90 * pitch, 150 * pitch, 0.055 * vol);
  // Октавой выше: самый низ динамик телефона почти не играет.
  glide(c, 'sine', 180 * pitch, 300 * pitch, 0.026 * vol);
  [0, 0.08, 0.15].forEach((d, i) => knock(c, 800 * pitch, 0.07, (0.13 - i * 0.025) * vol, d, 0.7, 'lowpass'));
}

/** Пентатоника до мажор — в ладу с обеими петлями. */
const PENTA = [72, 74, 76, 79, 81, 84, 86, 88];
/** Сбор подряд — нота выше; пауза — снова снизу. */
let combo = 0;

const PLAY: Record<Sfx, (c: AudioContext, pitch: number, vol: number) => void> = {
  tap: (c) => knock(c, 1800, 0.035, 0.22),
  pop: (c) => tone(c, 420, 0.09, 0.1, 0, 'sine', 760),
  place: (c) => (knock(c, 700, 0.08, 0.4), tone(c, 180, 0.1, 0.12, 0, 'sine', 120)),
  // Щелчок семечка о землю.
  plant: (c) => (knock(c, 1300, 0.05, 0.4, 0, 5), tone(c, 300, 0.07, 0.09, 0.01, 'sine', 190)),
  coin: (c) => (tone(c, hz(88), 0.09, 0.07), tone(c, hz(93), 0.22, 0.07, 0.06)),
  harvest: (c) => (tone(c, hz(PENTA[Math.min(combo, PENTA.length - 1)]), 0.13, 0.09), knock(c, 2600, 0.04, 0.12)),
  full: (c) => [76, 79, 84].forEach((n, i) => tone(c, hz(n), 0.2, 0.09, i * 0.05)),
  launch: launchSound,
  blocked: (c) => (tone(c, 233, 0.12, 0.05, 0, 'square'), tone(c, 196, 0.16, 0.05, 0.13, 'square')),
  park: (c) => (knock(c, 420, 0.1, 0.35), tone(c, 330, 0.18, 0.08, 0.02, 'triangle', 247)),
  leave: (c) => (tone(c, hz(79), 0.12, 0.06, 0, 'square'), tone(c, hz(79), 0.18, 0.06, 0.16, 'square')),
  tow: (c) => ([0, 0.07, 0.14, 0.21].forEach((d) => knock(c, 2400, 0.04, 0.25, d, 7)), tone(c, 160, 0.35, 0.1, 0.05, 'triangle', 420)),
  reveal: (c) => (knock(c, 3200, 0.22, 0.2, 0, 0.8), tone(c, hz(81), 0.2, 0.07, 0.1)),
  gate: (c) => (knock(c, 1500, 0.05, 0.3, 0, 8), tone(c, 392, 0.3, 0.08, 0.05, 'triangle', 784)),
  error: (c) => (knock(c, 300, 0.09, 0.4, 0, 2), tone(c, 150, 0.14, 0.05, 0, 'square')),
  win: (c) => ([72, 76, 79, 84].forEach((n, i) => tone(c, hz(n), 0.32, 0.12, i * 0.1)), [76, 79, 88].forEach((n) => tone(c, hz(n), 0.7, 0.06, 0.45))),
  lose: (c) => [67, 64, 60].forEach((n, i) => tone(c, hz(n), 0.32, 0.1, i * 0.2, 'triangle', hz(n) * 0.96)),
  star: (c) => (tone(c, hz(84), 0.3, 0.11), tone(c, hz(91), 0.4, 0.06, 0.05), knock(c, 5000, 0.05, 0.1)),
  buy: (c) => (knock(c, 3000, 0.05, 0.2, 0, 8), tone(c, hz(83), 0.1, 0.08, 0.04), tone(c, hz(88), 0.3, 0.09, 0.12)),
  upgrade: (c) => ([0, 0.12].forEach((d) => knock(c, 900, 0.06, 0.4, d, 6)), [72, 79, 84].forEach((n, i) => tone(c, hz(n), 0.25, 0.09, 0.24 + i * 0.07))),
  // Содержимое сундука бьётся о крышку.
  rattle: (c) => (knock(c, 620, 0.06, 0.32, 0, 4), knock(c, 1900, 0.04, 0.14, 0.03, 7)),
  chest: (c) => (knock(c, 500, 0.12, 0.35), [67, 72, 76, 79, 84, 88].forEach((n, i) => tone(c, hz(n), 0.3, 0.08, 0.1 + i * 0.06))),
};

const last = new Map<Sfx, number>();

/** pitch — выше или ниже обычного (пока слышит только launch). */
export function sfx(name: Sfx, pitch = 1) {
  const now = typeof performance === 'undefined' ? 0 : performance.now();
  const before = last.get(name) ?? -Infinity;
  if (now - before < (GAP[name] ?? MIN_GAP)) return;
  last.set(name, now);
  if (name === 'harvest') combo = now - before < 700 ? combo + 1 : 0;
  const kind = BUZZ[name];
  if (kind) buzz(kind);
  if (!SaveService.load().settings.sound) return;
  sfxLog.push(name);
  if (sfxLog.length > 50) sfxLog.shift();
  const c = typeof window === 'undefined' ? null : engine.acquire();
  if (c && bus) PLAY[name](c, pitch, name === 'launch' && now - before < LAUNCH_MS ? OVERLAP : 1);
}

/** Контекст для страницы прослушивания (src/dev/soundsPage.ts). */
export const soundContext = () => engine.acquire();
