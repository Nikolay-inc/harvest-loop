import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AudioEngine, PENDING_MS, RENEW_GAP, RETRY_MS, WATCH_MS, type EngineContext } from '../src/audio/engine';
import { BEATS, songEvents, SONGS, type Mood } from '../src/audio/music';
import { COMBINE_PITCH, SFX, sfx, sfxLog } from '../src/audio/sfx';
import { Ads, adTouched, setAdProvider, type AdProvider } from '../src/monetization/ads';
import { emptySave, SaveService } from '../src/state/save';

class Fake implements EngineContext {
  state = 'suspended';
  currentTime = 0;
  resumes = 0;
  closed = false;
  fns: (() => void)[] = [];
  resume() {
    this.resumes++;
    return Promise.resolve();
  }
  suspend() {
    this.set('suspended');
    return Promise.resolve();
  }
  close() {
    this.closed = true;
    this.state = 'closed';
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

describe('звук отправки', () => {
  it('подряд — не чаще раза в 80 мс, трактор и комбайн пишут launch, заблокированный — blocked', () => {
    let now = 1e6;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => now);
    sfxLog.length = 0;
    sfx('launch');
    now += 60;
    sfx('launch', COMBINE_PITCH);
    now += 30;
    sfx('launch', COMBINE_PITCH);
    sfx('blocked');
    expect(sfxLog).toEqual(['launch', 'launch', 'blocked']);
    clock.mockRestore();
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

describe('звук возвращается (iOS)', () => {
  /** Контекст, который resume() включает; `silent` — «играет», но часы стоят. */
  class Phone extends Fake {
    constructor(private now: () => number, public silent = false) {
      super();
      let from = 0;
      Object.defineProperty(this, 'currentTime', { get: () => (this.state === 'running' && !this.silent ? (this.now() - from) / 1000 : 0) });
      this.fns.push(() => this.state === 'running' && (from = this.now()));
    }
    override resume() {
      this.resumes++;
      this.set('running');
      return Promise.resolve();
    }
  }
  function phone(silent: (n: number) => boolean = () => false) {
    vi.useFakeTimers();
    const now = () => Date.now();
    const made: Phone[] = [];
    const running = vi.fn();
    const created = vi.fn();
    const e = new AudioEngine(() => (made.push(new Phone(now, silent(made.length))), made.at(-1)!), { running, created }, now, now);
    return { e, made, running, created };
  }

  it('прерван звонком — касание включает снова', () => {
    const { e, made } = phone();
    e.gesture();
    made[0].resume = () => Promise.reject(new Error('нет жеста'));
    made[0].set('interrupted');
    expect(e.acquire()).toBeNull();
    made[0].resume = Phone.prototype.resume;
    e.gesture();
    expect(made[0].state).toBe('running');
    expect(e.log.map((q) => q.what)).toContain('interrupted');
  });

  it('фон 5 секунд — контекст новый, старый закрыт, музыка заново', () => {
    const { e, made, running, created } = phone();
    e.gesture();
    vi.advanceTimersByTime(3000);
    e.hold('background');
    vi.advanceTimersByTime(5000);
    e.release('background');
    expect([made.length, made[0].closed, made[1].state]).toEqual([2, true, 'running']);
    expect(created).toHaveBeenCalledTimes(2);
    expect(running).toHaveBeenLastCalledWith(made[1]);
  });

  it('мигнул фоном — контекст прежний', () => {
    const { e, made } = phone();
    e.gesture();
    vi.advanceTimersByTime(3000);
    e.hold('background');
    vi.advanceTimersByTime(300);
    e.release('background');
    expect([made.length, made[0].state]).toEqual([1, 'running']);
  });

  it('«играет», но молчит — пересоздан', () => {
    const { e, made } = phone((n) => n === 0);
    e.gesture();
    vi.advanceTimersByTime(WATCH_MS + RENEW_GAP);
    expect([made.length, made[0].closed, made[1].state]).toEqual([2, true, 'running']);
    vi.advanceTimersByTime(20_000);
    expect(made).toHaveLength(2);
  });

  it('молчит всегда — не пересоздаёт без конца, но по касанию пробует', () => {
    const { e, made } = phone(() => true);
    e.gesture();
    vi.advanceTimersByTime(60_000);
    expect(made).toHaveLength(4);
    e.gesture();
    vi.advanceTimersByTime(WATCH_MS + 1);
    expect(made).toHaveLength(5);
  });

  it('сигнал системы — пересоздан, но не чаще раза в 2 секунды; в фоне ждёт возврата', () => {
    const { e, made } = phone();
    e.gesture();
    vi.advanceTimersByTime(RENEW_GAP);
    for (let k = 0; k < 5; k++) e.renew('reset');
    expect(made).toHaveLength(2);
    vi.advanceTimersByTime(RENEW_GAP);
    expect(made).toHaveLength(3);
    vi.advanceTimersByTime(3 * RENEW_GAP);
    expect(made).toHaveLength(3);
    e.hold('background');
    e.renew('reset');
    vi.advanceTimersByTime(500);
    expect(made).toHaveLength(3);
    e.release('background');
    vi.advanceTimersByTime(RENEW_GAP);
    expect(made).toHaveLength(4);
  });

  it('после окон согласия — пересоздан первым касанием', () => {
    const { e, made } = phone();
    e.gesture();
    vi.advanceTimersByTime(RENEW_GAP);
    e.renewOnTouch('dialog');
    expect(made).toHaveLength(1);
    e.gesture();
    expect([made.length, made[1].state]).toEqual([2, 'running']);
  });

  it('помнит последние 10 событий', () => {
    const { e } = phone();
    e.gesture();
    for (let k = 0; k < 30; k++) e.renewOnTouch('reset');
    expect(e.log).toHaveLength(10);
  });
});

describe('ролик всегда отпускает звук', () => {
  const release = vi.spyOn(AudioEngine.prototype, 'release');
  const hold = vi.spyOn(AudioEngine.prototype, 'hold');
  const provider = (showRewarded: AdProvider['showRewarded']): AdProvider => ({ rewardedLoaded: () => true, showRewarded, interstitialLoaded: () => true, showInterstitial: showRewarded });
  const held = () => {
    const h = hold.mock.calls.filter(([w]) => w === 'ad').length;
    return h - release.mock.calls.filter(([w]) => w === 'ad').length;
  };
  beforeEach(() => void SaveService.update((d) => void (d.shop.ads = emptySave().shop.ads)));
  afterEach(() => {
    setAdProvider(null);
    hold.mockClear();
    release.mockClear();
  });

  const paths: [string, () => Promise<boolean>, boolean][] = [
    ['досмотрен', async () => true, true],
    ['закрыт раньше или не загрузился', async () => false, false],
    ['ошибка SDK', () => Promise.reject(new Error('sdk')), false],
  ];
  for (const [name, run, want] of paths)
    it(name, async () => {
      setAdProvider(provider(run));
      expect(await Ads.showRewarded('gems')).toBe(want);
      expect(hold).toHaveBeenCalledWith('ad');
      expect(held()).toBe(0);
    });

  it('приложение свернули во время ролика: звук вернётся, когда нет ни фона, ни ролика', () => {
    vi.useFakeTimers();
    const c = new Fake();
    const e = new AudioEngine(() => c);
    e.gesture();
    e.hold('ad');
    e.hold('background');
    e.release('ad');
    expect(e.reasons).toEqual(['background']);
    e.release('background');
    expect(e.held).toBe(false);
  });

  it('SDK так и не ответил: игрок касается игры — звук и кнопки отпущены', async () => {
    setAdProvider(provider(() => new Promise(() => undefined)));
    const show = Ads.showRewarded('continue');
    await Promise.resolve();
    expect(held()).toBe(1);
    adTouched(Date.now() + 1000);
    await Promise.resolve();
    expect(held()).toBe(1);
    adTouched(Date.now() + 6000);
    expect(await show).toBe(false);
    expect(held()).toBe(0);
  });
});
