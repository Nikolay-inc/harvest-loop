// Физика прокрутки, как в iOS: палец ведёт список один в один, за краем — туже (резинка), после отпускания — инерция,
// от края — упругий возврат. Без Phaser — тест tests/scroll.test.ts, список на экране — scrollList.ts.

/** Дальше этого палец уже ведёт список, а не нажимает (≈10 px экрана в точках раскладки). */
export const TAP_SLOP = 28;
/** Замедление инерции за миллисекунду. */
const FRICTION = 0.998;
/** Палец постоял перед отпусканием — броска нет, мс. */
const REST = 80;

/** Насколько список уходит за край, если палец ушёл на over: чем дальше, тем туже. */
export const rubber = (over: number, view: number) => (1 - 1 / ((over * 0.55) / view + 1)) * view;

export class Scroller {
  pos = 0;
  /** Скорость, точек за мс. */
  v = 0;
  /** Палец сдвинулся дальше TAP_SLOP. */
  moved = false;
  private max = 0;
  private view = 1;
  private from: { y: number; raw: number } | null = null;
  private track: { y: number; at: number }[] = [];

  /** Высота видимой части и всего содержимого. */
  resize(view: number, content: number) {
    this.view = view;
    this.max = Math.max(0, content - view);
    if (!this.from) this.pos = Math.min(Math.max(this.pos, 0), this.max);
  }
  get end() {
    return this.max;
  }
  get held() {
    return !!this.from;
  }
  /** Ещё едет сам или возвращается от края. */
  get rolling() {
    return !this.from && (this.v !== 0 || this.pos < 0 || this.pos > this.max);
  }

  /** Палец лёг: едущий список останавливается. true — нажатие только остановило список, карточку не трогаем. */
  down(y: number, at: number): boolean {
    const caught = Math.abs(this.v) > 0.15;
    // Продолжаем с того места за краем, где список сейчас.
    const over = this.pos < 0 ? -this.pos : Math.max(0, this.pos - this.max);
    const back = over ? (this.view * over) / (0.55 * Math.max(1, this.view - over)) : 0;
    this.from = { y, raw: this.pos < 0 ? -back : Math.min(this.pos, this.max) + back };
    this.v = 0;
    this.moved = false;
    this.track = [{ y, at }];
    return caught;
  }
  move(y: number, at: number) {
    if (!this.from) return;
    if (!this.moved) {
      if (Math.abs(y - this.from.y) < TAP_SLOP) return;
      // Список трогается с места плавно, без прыжка на TAP_SLOP.
      this.moved = true;
      this.from.y = y;
    }
    const raw = this.from.raw + this.from.y - y;
    this.pos = raw < 0 ? -rubber(-raw, this.view) : raw > this.max ? this.max + rubber(raw - this.max, this.view) : raw;
    this.track.push({ y, at });
    while (this.track.length > 2 && at - this.track[0].at > REST) this.track.shift();
  }
  up(at: number) {
    if (!this.from) return;
    this.from = null;
    const [a, b] = [this.track[0], this.track[this.track.length - 1]];
    if (this.moved && at - b.at < REST && b.at > a.at) this.v = Math.max(-8, Math.min(8, (a.y - b.y) / (b.at - a.at)));
  }
  /** Колесо мыши. */
  wheel(dy: number) {
    this.v = 0;
    this.pos = Math.min(Math.max(this.pos + dy, 0), this.max);
  }
  step(ms: number) {
    if (this.from || !this.rolling) return;
    this.pos += this.v * ms;
    const edge = this.pos < 0 ? 0 : this.pos > this.max ? this.max : null;
    if (edge === null) this.v *= FRICTION ** ms;
    else {
      // За краем: бросок гаснет, список тянет обратно.
      this.v *= Math.exp(-ms / 45);
      this.pos = edge + (this.pos - edge) * Math.exp(-ms / 110);
      if (Math.abs(this.pos - edge) < 0.5 && Math.abs(this.v) < 0.05) (this.pos = edge), (this.v = 0);
    }
    if (Math.abs(this.v) < 0.02) this.v = 0;
  }
}
