// Перенесено из Tinker Stack. Жизнь общего AudioContext: создание, пауза в фоне и на время рекламы, возобновление — без Phaser и без DOM,
// чтобы логику можно было проверить поддельным контекстом (tests/audioEngine.test.ts).
//
// Почему не просто suspend()/resume():
// - iOS (WKWebView) при сворачивании, звонке, Siri, рекламе рекламы переводит контекст в 'interrupted' (не 'suspended'),
//   а иногда закрывает его ('closed'). resume() вне жеста пользователя там может отклониться или вовсе не ответить —
//   звук молчит до перезапуска. Поэтому: resume() повторяем при каждом касании (жест разрешает звук), при смене
//   состояния ('statechange') и с короткими повторами после возврата; закрытый контекст создаём заново.
// - После фона, звонка или Siri WebKit может вернуть контекст в 'running', но без звука. Отличить это нельзя, поэтому
//   после паузы от STALE_MS и по сигналу системы (renew) контекст не продолжаем, а создаём заново. Если контекст
//   «играет», а его часы стоят (watch) — тоже.
// - Звук держат «причины» (hold): 'background' — приложение в фоне, 'ad' — идёт ролик. Пока есть хоть одна,
//   звука нет; вернулись из фона во время ролика — звук всё ещё молчит, ролик закончился в фоне — тоже.

export type HoldReason = 'background' | 'ad';

/** Что нужно движку от AudioContext (настоящий подходит как есть). */
export interface EngineContext {
  readonly state: string;
  readonly currentTime: number;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
  addEventListener(type: 'statechange', fn: () => void): void;
}

export interface EngineHooks<C extends EngineContext> {
  /** Новый контекст (первый или взамен закрытого): построить шину эффектов, сбросить граф музыки. */
  created?(c: C): void;
  /** Контекст снова играет и ничто не держит звук (можно запускать музыку). */
  running?(c: C): void;
  /** Внутри жеста пользователя, когда контекст не играет: «разблокировать» звук (iOS — тихий буфер). */
  unlock?(c: C): void;
}

/** Повторы resume() после возврата (мс): iOS иногда возвращает аудиосессию чуть позже события. */
export const RETRY_MS = [250, 1000, 2500];
/** Сколько после запроса resume() можно планировать звуки на ещё не запущенный контекст (они прозвучат чуть позже). */
export const PENDING_MS = 600;
/** Пауза (фон, ролик) от этой длины — контекст создаём заново. */
export const STALE_MS = 1000;
/** Заново — не чаще (мс). */
export const RENEW_GAP = 2000;
/** «Играет» — через WATCH_MS часы контекста должны уйти хотя бы на WATCH_MIN секунд. */
export const WATCH_MS = 500;
const WATCH_MIN = 0.2;
/** Столько раз подряд пересоздаём молчащий контекст сами; дальше — только по касанию. */
const MAX_DEAD = 3;
const LOG_SIZE = 10;

export class AudioEngine<C extends EngineContext> {
  private ctx: C | null = null;
  private holds = new Set<HoldReason>();
  private lastKick = -Infinity;
  private timers: ReturnType<typeof setTimeout>[] = [];
  /** Хук running уже вызван для текущего «включения» (statechange и промис resume() приходят оба). */
  private announced = false;
  /** Сколько раз контекст создавали (для теста и отладки). */
  created = 0;
  /** Последние события звука со временем — для отладочного блока в настройках. */
  readonly log: { at: number; what: string }[] = [];
  /** Контексту больше не верим: пересоздать при первой возможности. */
  private stale = false;
  private madeAt = -Infinity;
  /** С какого времени звук держат (настоящие часы: счётчик страницы во сне телефона может стоять). */
  private heldAt = 0;
  private dead = 0;
  private renewTimer: ReturnType<typeof setTimeout> | null = null;
  private watchTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private make: () => C,
    private hooks: EngineHooks<C> = {},
    private now: () => number = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
    private wall: () => number = () => Date.now(),
  ) {}

  private note(what: string) {
    this.log.push({ at: this.wall(), what });
    if (this.log.length > LOG_SIZE) this.log.shift();
  }

  get context(): C | null {
    return this.ctx;
  }

  get held(): boolean {
    return this.holds.size > 0;
  }

  isHeld(reason: HoldReason) {
    return this.holds.has(reason);
  }

  get reasons(): HoldReason[] {
    return [...this.holds];
  }

  /**
   * Контекст для нового звука или null (звук держат, контекст не создать, он прерван или закрыт).
   * Заодно пытается его продолжить. Пока resume() в пути (PENDING_MS), звук планировать можно: прозвучит с
   * задержкой; дольше — нельзя, иначе после долгого «зависшего» resume все накопленные звуки грянут разом.
   */
  acquire(): C | null {
    if (this.held) return null;
    const c = this.ensure();
    if (!c) return null;
    if (c.state === 'running') return c;
    this.kick();
    return c.state === 'suspended' && this.now() - this.lastKick < PENDING_MS ? c : null;
  }

  /** Контекст для музыки (создаёт при необходимости, без проверки, играет ли он). */
  ensure(): C | null {
    return this.ctx && this.ctx.state !== 'closed' ? this.ctx : this.build();
  }

  private build(): C | null {
    try {
      const c = this.make();
      this.ctx = c;
      this.created++;
      this.madeAt = this.now();
      this.stale = false;
      this.announced = false;
      this.note('created');
      c.addEventListener('statechange', () => this.onState(c));
      this.hooks.created?.(c);
      return c;
    } catch {
      this.note('failed');
      return null;
    }
  }

  /** Контексту нельзя верить. Пересоздать его сейчас; звук держат или создавали только что — как только станет можно. */
  renew(why: string) {
    this.note(why);
    this.stale = true;
    this.refresh();
  }

  /** Пересоздать при следующем касании (окна согласия: внутри жеста звук включается надёжнее). */
  renewOnTouch(why: string) {
    this.note(why);
    this.stale = true;
  }

  /** true — контекст только что создан заново и уже запускается. */
  private refresh(): boolean {
    if (!this.stale || this.held || !this.ctx) return false;
    const wait = this.madeAt + RENEW_GAP - this.now();
    if (wait > 0) {
      this.renewTimer ??= setTimeout(() => {
        this.renewTimer = null;
        this.refresh();
      }, wait);
      return false;
    }
    const old = this.ctx;
    if (!this.build()) return false;
    if (old.state !== 'closed') void old.close().catch(() => undefined);
    this.start();
    return true;
  }

  /** Запустить контекст: сразу и с повторами. */
  private start() {
    this.kick();
    this.clearRetries();
    for (const ms of RETRY_MS) this.timers.push(setTimeout(() => this.retry(), ms));
  }

  /** Контекст «играет» — проверить, что его часы идут; стоят — создать заново. */
  private watch() {
    const c = this.ctx;
    if (!c || this.watchTimer || c.state !== 'running') return;
    const from = c.currentTime;
    this.watchTimer = setTimeout(() => {
      this.watchTimer = null;
      if (c !== this.ctx || this.held || c.state !== 'running') return;
      if (c.currentTime - from >= WATCH_MIN) this.dead = 0;
      else if (++this.dead <= MAX_DEAD) this.renew('silent');
    }, WATCH_MS);
  }

  /** Касание или клавиша: жест пользователя — лучшее время продолжить (и единственное надёжное на iOS). */
  gesture() {
    if (this.held) return;
    this.dead = 0;
    this.refresh();
    const c = this.ensure();
    if (!c) return;
    if (c.state === 'running') return this.watch();
    try {
      this.hooks.unlock?.(c);
    } catch {
      /* тихий буфер — не обязателен */
    }
    this.kick();
  }

  /** Держать звук выключенным по причине reason (фон, реклама). */
  hold(reason: HoldReason) {
    if (!this.held) this.heldAt = this.wall();
    this.holds.add(reason);
    this.announced = false;
    this.clearRetries();
    const c = this.ctx;
    if (c && c.state === 'running') void c.suspend().catch(() => undefined);
  }

  /** Причина ушла; если других нет — продолжаем (сразу и с повторами). */
  release(reason: HoldReason) {
    if (!this.holds.delete(reason) || this.held) return;
    if (!this.ctx) return;
    // Часы могли перевести назад — тогда длину паузы не знаем и контексту не верим.
    const away = this.wall() - this.heldAt;
    if (away >= STALE_MS || away < 0) this.stale = true;
    if (this.refresh()) return;
    const c = this.ensure();
    if (!c) return;
    if (c.state === 'running') return this.play(c);
    this.start();
  }

  private play(c: C) {
    this.announced = true;
    this.clearRetries();
    this.note('running');
    this.hooks.running?.(c);
    this.watch();
  }

  private retry() {
    if (this.held) return;
    const c = this.ctx;
    if (!c || c.state === 'running') return;
    if (c.state === 'closed') this.ensure();
    this.kick();
  }

  private clearRetries() {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
  }

  /** resume() без ожидания: промис на iOS может не ответить никогда — следующее касание попробует снова. */
  private kick() {
    const c = this.ctx;
    if (!c || this.held || c.state === 'running' || c.state === 'closed') return;
    this.lastKick = this.now();
    this.note('resume');
    try {
      void c.resume().then(
        () => c.state === 'running' && this.onState(c),
        () => undefined,
      );
    } catch {
      /* старый WebKit может бросить синхронно */
    }
  }

  private onState(c: C) {
    if (c !== this.ctx) return;
    if (c.state !== 'running') {
      this.announced = false;
      if (c.state !== 'suspended') this.note(c.state);
    }
    if (c.state === 'running') {
      // Пока держим (фон, реклама), система могла сама включить контекст — выключаем обратно.
      if (this.held) void c.suspend().catch(() => undefined);
      else if (!this.announced) this.play(c);
    } else if (c.state === 'closed') {
      // Закрыт системой: новый создаём сразу (он начнёт в 'suspended'), продолжим при касании.
      if (!this.held) this.ensure();
    } else if (!this.held && c.state === 'interrupted') this.kick();
  }
}
