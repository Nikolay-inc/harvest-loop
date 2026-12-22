// Музыка (этап 8.5): две петли по 8 тактов на WebAudio, без файлов. Ферма — бодрое «банджо» с насвистыванием,
// уровень — спокойная маримба, чтобы не мешать думать. Мелодия звучит через раз: петля не надоедает.
// Ноты — чистая функция `songEvents` (тест tests/audio.test.ts), проигрывание — `FarmBand` с планированием вперёд.

export type Mood = 'farm' | 'level';
export type Voice = 'pluck' | 'bass' | 'lead' | 'shaker';
export interface NoteEvent {
  /** Когда, в долях от начала петли. */
  at: number;
  voice: Voice;
  midi: number;
  /** Длина в долях. */
  len: number;
  vol: number;
}

interface Song {
  bpm: number;
  /** Аккорд на такт: бас и три ноты. */
  chords: [bass: number, a: number, b: number, c: number][];
  /** Перебор: восьмые такта — индекс ноты аккорда (0…2), −1 — пауза. */
  arp: number[];
  bass: number[];
  /** Мелодия: [доля от начала петли, нота, длина]. */
  lead: [number, number, number][];
  shaker: number[];
  pluckVol: number;
  leadVol: number;
}

export const BEATS = 32;

export const SONGS: Record<Mood, Song> = {
  farm: {
    bpm: 104,
    // C · G · Am · F · C · G · F · C
    chords: [[48, 64, 67, 72], [43, 62, 67, 71], [45, 64, 69, 72], [41, 65, 69, 72], [48, 64, 67, 72], [43, 62, 67, 71], [41, 65, 69, 72], [48, 64, 67, 72]],
    arp: [0, 2, 1, 2, 0, 2, 1, 2],
    bass: [0, 2],
    lead: [
      [0, 79, 1], [1, 76, 0.5], [1.5, 79, 0.5], [2, 84, 1.5], [4, 83, 1], [5, 79, 0.5], [5.5, 81, 0.5], [6, 79, 1.5],
      [8, 81, 1], [9, 76, 0.5], [9.5, 79, 0.5], [10, 81, 1.5], [12, 77, 0.5], [12.5, 79, 0.5], [13, 81, 1], [14, 79, 1.5],
      [16, 79, 1], [17, 76, 0.5], [17.5, 79, 0.5], [18, 84, 1.5], [20, 86, 1], [21, 83, 0.5], [21.5, 84, 0.5], [22, 83, 1.5],
      [24, 81, 0.5], [24.5, 84, 0.5], [25, 81, 1], [26, 79, 1], [27, 77, 1], [28, 76, 2.5],
    ],
    shaker: [1, 3],
    pluckVol: 0.05,
    leadVol: 0.028,
  },
  level: {
    bpm: 84,
    // G · Em · C · D · G · Em · Am · D
    chords: [[43, 62, 67, 71], [40, 64, 67, 71], [48, 64, 67, 72], [50, 62, 66, 69], [43, 62, 67, 71], [40, 64, 67, 71], [45, 64, 69, 72], [50, 62, 66, 69]],
    arp: [0, -1, 1, -1, 2, -1, 1, -1],
    bass: [0],
    lead: [
      [0, 83, 1.5], [2, 79, 1.5], [6, 76, 1], [7, 79, 1], [8, 84, 1.5], [10, 83, 1.5], [14, 81, 1.5],
      [16, 83, 1.5], [18, 86, 1.5], [22, 83, 1], [23, 79, 1], [24, 81, 1.5], [26, 84, 1.5], [30, 81, 1.5],
    ],
    shaker: [],
    pluckVol: 0.05,
    leadVol: 0.02,
  },
};

/** Все ноты петли; round — который раз она звучит. */
export function songEvents(mood: Mood, round = 0): NoteEvent[] {
  const s = SONGS[mood];
  const out: NoteEvent[] = [];
  s.chords.forEach(([bass, ...notes], bar) => {
    const at = bar * 4;
    s.arp.forEach((n, i) => n >= 0 && out.push({ at: at + i / 2, voice: 'pluck', midi: notes[n], len: 0.9, vol: s.pluckVol * (i % 4 ? 0.75 : 1) }));
    s.bass.forEach((b, i) => out.push({ at: at + b, voice: 'bass', midi: bass + (i % 2 ? 7 : 0), len: 1.4, vol: 0.075 }));
    s.shaker.forEach((b) => out.push({ at: at + b, voice: 'shaker', midi: 0, len: 0.12, vol: 0.012 }));
  });
  if (round % 2 === 0) for (const [at, midi, len] of s.lead) out.push({ at, voice: 'lead', midi, len, vol: s.leadVol });
  return out.sort((a, b) => a.at - b.at);
}

export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

const LOOKAHEAD = 0.5;
const TICK = 160;

export class FarmBand {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private mood: Mood = 'farm';
  private list: NoteEvent[] = [];
  private i = 0;
  private round = 0;
  /** Время начала петли по часам контекста. */
  private t0 = 0;

  get playing() {
    return this.timer !== null;
  }

  start(ctx: AudioContext) {
    if (this.timer && this.ctx === ctx) return;
    this.stop(0);
    this.ctx = ctx;
    this.play();
  }

  /** Сменить петлю: старая затихает за полсекунды. */
  setMood(m: Mood) {
    if (m === this.mood) return;
    this.mood = m;
    if (!this.timer) return;
    this.stop(0.5);
    this.play();
  }

  stop(fade = 0.3) {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const { out, ctx } = this;
    this.out = null;
    if (!out || !ctx) return;
    out.gain.cancelScheduledValues(ctx.currentTime);
    out.gain.setValueAtTime(out.gain.value, ctx.currentTime);
    out.gain.linearRampToValueAtTime(0, ctx.currentTime + fade + 0.02);
    setTimeout(() => out.disconnect(), (fade + 0.2) * 1000);
  }

  private play() {
    const ctx = this.ctx!;
    this.out = ctx.createGain();
    this.out.gain.setValueAtTime(0, ctx.currentTime);
    this.out.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.2);
    this.out.connect(ctx.destination);
    this.round = 0;
    this.i = 0;
    this.list = songEvents(this.mood, 0);
    this.t0 = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.tick(), TICK);
    this.tick();
  }

  private tick() {
    const ctx = this.ctx!;
    if (ctx.state !== 'running') return;
    const beat = 60 / SONGS[this.mood].bpm;
    // Вкладка спала — не догоняем пропущенное пачкой, а начинаем петлю заново.
    if (this.t0 + (this.list[this.i]?.at ?? BEATS) * beat < ctx.currentTime - 1) {
      this.t0 = ctx.currentTime + 0.05;
      this.i = 0;
    }
    for (;;) {
      if (this.i >= this.list.length) {
        this.round++;
        this.t0 += BEATS * beat;
        this.i = 0;
        this.list = songEvents(this.mood, this.round);
      }
      const e = this.list[this.i];
      const at = this.t0 + e.at * beat;
      if (at > ctx.currentTime + LOOKAHEAD) return;
      this.note(e, Math.max(at, ctx.currentTime), e.len * beat);
      this.i++;
    }
  }

  private note(e: NoteEvent, t: number, dur: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.connect(this.out!);
    if (e.voice === 'shaker') {
      if (!this.noise) {
        this.noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 6000;
      g.gain.setValueAtTime(e.vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      src.connect(hp).connect(g);
      src.start(t);
      src.stop(t + 0.12);
      src.onended = () => g.disconnect();
      return;
    }
    const osc = ctx.createOscillator();
    osc.type = e.voice === 'lead' ? 'sine' : 'triangle';
    osc.frequency.value = hz(e.midi);
    const attack = e.voice === 'lead' ? 0.05 : 0.006;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(e.vol, t + attack);
    if (e.voice === 'lead') g.gain.setValueAtTime(e.vol, t + Math.max(attack, dur * 0.6));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    osc.connect(g);
    if (e.voice === 'lead') {
      // Лёгкое дрожание — как насвистывание.
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = 5.5;
      depth.gain.value = hz(e.midi) * 0.006;
      lfo.connect(depth).connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + dur + 0.1);
    }
    osc.start(t);
    osc.stop(t + dur + 0.1);
    osc.onended = () => g.disconnect();
  }
}
