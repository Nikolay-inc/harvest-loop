import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine, PENDING_MS, RETRY_MS, type EngineContext } from '../src/audio/engine';
import { BEATS, songEvents, SONGS, type Mood } from '../src/audio/music';
import { SFX, sfx, sfxLog } from '../src/audio/sfx';
import { SaveService } from '../src/state/save';

class Fake implements EngineContext {
  state = 'suspended';
  resumes = 0;
  fns: (() => void)[] = [];
  resume() {
    this.resumes++;
    return Promise.resolve();
  }
  suspend() {
    this.set('suspended');
    return Promise.resolve();
  }
  addEventListener(_: 'statechange', fn: () => void) {
    this.fns.push(fn);
  }
  set(s: string) {
    this.state = s;
    this.fns.forEach((f) => f());
  }
}

afterEach(() => vi.useRealTimers());

describe('музыка', () => {
  for (const mood of Object.keys(SONGS) as Mood[]) {
    it(`${mood}: петля на 8 тактов, ноты внутри неё и негромкие`, () => {
      const list = songEvents(mood);
      expect(SONGS[mood].chords.length * 4).toBe(BEATS);
      for (const e of list) {
        expect(e.at).toBeGreaterThanOrEqual(0);
        expect(e.at).toBeLessThan(BEATS);
        expect(e.vol).toBeLessThanOrEqual(0.08);
      }
      expect(list.map((e) => e.at)).toEqual(list.map((e) => e.at).sort((a, b) => a - b));
      expect(Math.min(...list.map((e) => e.at))).toBe(0);
    });
    it(`${mood}: мелодия — ноты одной тональности и через раз`, () => {
      const scale = mood === 'farm' ? [0, 2, 4, 5, 7, 9, 11] : [7, 9, 11, 0, 2, 4, 6];
      for (const e of songEvents(mood)) if (e.voice !== 'shaker') expect(scale, `${e.voice} ${e.midi}`).toContain(e.midi % 12);
      expect(songEvents(mood, 1).some((e) => e.voice === 'lead')).toBe(false);
      expect(songEvents(mood, 2).some((e) => e.voice === 'lead')).toBe(true);
    });
  }
});

describe('звуки', () => {
  it('их 22, без браузера не падают, выключенные не играют', () => {
    expect(new Set(SFX).size).toBe(22);
    SaveService.update((d) => void (d.settings.sound = false));
    sfx('win');
    expect(sfxLog).toHaveLength(0);
    SaveService.update((d) => void (d.settings.sound = true));
    for (const n of SFX.filter((q) => q !== 'win')) sfx(n);
    expect(sfxLog).toHaveLength(SFX.length - 1);
    sfx('tap');
    expect(sfxLog, 'повтор сразу — не звучит').toHaveLength(SFX.length - 1);
  });
});

describe('контекст звука', () => {
  it('фон и ролик держат звук вместе', () => {
    const c = new Fake();
    const running = vi.fn();
    const e = new AudioEngine(() => c, { running });
    e.gesture();
    c.set('running');
    expect(running).toHaveBeenCalledTimes(1);
    e.hold('background');
    e.hold('ad');
    expect(c.state).toBe('suspended');
    e.release('background');
    expect(e.acquire()).toBeNull();
    e.release('ad');
    c.set('running');
    expect(running).toHaveBeenCalledTimes(2);
    expect(e.acquire()).toBe(c);
  });
  it('после возврата повторяет resume; старый запрос звуки не копит', () => {
    vi.useFakeTimers();
    let now = 0;
    const c = new Fake();
    const e = new AudioEngine(() => c, {}, () => now);
    e.gesture();
    e.hold('background');
    const before = c.resumes;
    e.release('background');
    vi.advanceTimersByTime(RETRY_MS[RETRY_MS.length - 1] + 1);
    expect(c.resumes - before).toBe(1 + RETRY_MS.length);
    now += PENDING_MS + 1;
    expect(e.acquire()).toBe(c);
  });
  it('закрытый системой контекст создаётся заново', () => {
    const e = new AudioEngine(() => new Fake());
    e.ensure()!.set('closed');
    expect(e.created).toBe(2);
    expect(e.context!.state).toBe('suspended');
  });
});
