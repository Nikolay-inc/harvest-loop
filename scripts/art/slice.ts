// Нарезка листов картинок (этап 1Б.1) — чистые функции над пикселями RGBA, без файлов: их проверяют тесты
// (tests/artSlice.test.ts), а файлы читает и пишет scripts/art.ts.
//
// Лист спрайтов из ChatGPT: объекты на прозрачном фоне, сеткой в заданном порядке. Если фон не прозрачный (залит
// цветом или нарисована «шахматка»), фон убирается по цвету краёв листа — с предупреждением: лучше попросить
// ChatGPT переделать. Объекты — связные области непрозрачных пикселей; части одного объекта, разделённые узкой
// щелью (искры, дым из трубы), склеиваются, мелкие соринки отбрасываются. Порядок — как читают: по рядам сверху
// вниз, в ряду слева направо.

export interface Img {
  data: Uint8Array; // RGBA, 4 байта на пиксель
  width: number;
  height: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Объект листа: рамка и номер области в карте `labels`. */
export interface Found extends Box {
  id: number;
  area: number;
}

export interface SheetOpts {
  /** Щель между частями одного объекта, доля короткой стороны листа. */
  mergeFrac?: number;
  /** Соринка: площадь меньше этой доли медианной площади объектов. */
  speckFrac?: number;
  /**
   * Сколько объектов должно быть (по таблице). Если при обычной щели объекты слиплись (их меньше), щель уменьшается;
   * если кусков больше — самый мелкий присоединяется к ближайшему соседу, пока не станет столько, сколько нужно.
   */
  expected?: number;
}

export type BgKind = 'alpha' | 'flat' | 'checker';

const A_SOLID = 24;

/** Сколько пикселей прозрачные: у настоящего PNG с альфа-каналом фон — ноль альфы. */
export function transparentShare(img: Img): number {
  let n = 0;
  const px = img.width * img.height;
  for (let i = 3; i < img.data.length; i += 4) if (img.data[i] < A_SOLID) n++;
  return n / px;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

const dist = (d: Uint8Array, i: number, c: Rgb) => Math.hypot(d[i] - c.r, d[i + 1] - c.g, d[i + 2] - c.b);

/**
 * Цвета фона по краю листа: один (залито) или два (нарисованная «шахматка»). Пиксели края округляются до 16 уровней,
 * берутся две самые частые группы; вторая считается, если её не меньше 20 % края.
 */
export function borderColors(img: Img): Rgb[] {
  const { width: w, height: h, data } = img;
  const counts = new Map<number, { n: number; r: number; g: number; b: number }>();
  const add = (x: number, y: number) => {
    const i = (y * w + x) * 4;
    const key = ((data[i] >> 4) << 8) | ((data[i + 1] >> 4) << 4) | (data[i + 2] >> 4);
    const c = counts.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    c.n++;
    c.r += data[i];
    c.g += data[i + 1];
    c.b += data[i + 2];
    counts.set(key, c);
  };
  for (let x = 0; x < w; x++) for (const y of [0, 1, 2, h - 3, h - 2, h - 1]) add(x, y);
  for (let y = 3; y < h - 3; y++) for (const x of [0, 1, 2, w - 3, w - 2, w - 1]) add(x, y);
  const total = [...counts.values()].reduce((s, c) => s + c.n, 0);
  const top = [...counts.values()].sort((a, b) => b.n - a.n);
  const mean = (c: { n: number; r: number; g: number; b: number }): Rgb => ({ r: c.r / c.n, g: c.g / c.n, b: c.b / c.n });
  const out = [mean(top[0])];
  if (top[1] && top[1].n >= total * 0.2) out.push(mean(top[1]));
  return out;
}

/**
 * Убрать непрозрачный фон: пиксели, близкие к цвету фона и связанные с краем листа, становятся прозрачными, на
 * границе объекта — мягкий переход по расстоянию цвета. Пиксели внутри объекта не трогаются (белые стрелки на белом
 * фоне так не пропадут, а вот дырки между ногами останутся залитыми — поэтому лучше настоящая прозрачность).
 */
export function keyOutBackground(img: Img, tol = 28, opts: WhiteOpts = {}): { img: Img; kind: BgKind } {
  const bg = borderColors(img);
  const { width: w, height: h } = img;
  const src = img.data;
  const data = new Uint8Array(src);
  const near = (p: number) => Math.min(...bg.map((c) => dist(src, p * 4, c)));
  const isBg = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (p: number) => {
    if (!isBg[p] && near(p) < tol) {
      isBg[p] = 1;
      stack.push(p);
    }
  };
  for (let x = 0; x < w; x++) {
    push(x);
    push((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    push(y * w);
    push(y * w + w - 1);
  }
  while (stack.length) {
    const p = stack.pop()!;
    const x = p % w;
    if (x > 0) push(p - 1);
    if (x < w - 1) push(p + 1);
    if (p >= w) push(p - w);
    if (p < w * (h - 1)) push(p + w);
  }
  for (let p = 0; p < w * h; p++) {
    if (isBg[p]) {
      data[p * 4 + 3] = 0;
      continue;
    }
    // Край объекта: сосед — фон. Полупрозрачность по близости к цвету фона.
    const x = p % w;
    const edge = (x > 0 && isBg[p - 1]) || (x < w - 1 && isBg[p + 1]) || (p >= w && isBg[p - w]) || (p < w * (h - 1) && isBg[p + w]);
    if (edge) data[p * 4 + 3] = Math.round(Math.min(1, Math.max(0, (near(p) - tol * 0.5) / tol)) * src[p * 4 + 3]);
  }
  if (bg.length === 1 && Math.min(bg[0].r, bg[0].g, bg[0].b) > 235) unmixWhite(data, src, isBg, w, h, opts);
  return { img: { data, width: w, height: h }, kind: bg.length > 1 ? 'checker' : 'flat' };
}

/** Лист на белом фоне: разбирать ли мягкие тени на земле и белые просветы внутри объектов. */
export interface WhiteOpts {
  shadow?: boolean;
  holes?: boolean;
  /** Просвет — белое пятно не меньше стольких px (обычно HOLE). */
  hole?: number;
  /** Объекты листа: тень — только ниже `ground` (иначе за неё сойдут белые цветы), в `solid` просветов не ищем. */
  zones?: readonly (Box & { ground: number; solid?: boolean })[];
  /** Тень на земле зеленоватая (под травой), а не тёплая. */
  green?: boolean;
  /** Своя ширина каймы: у светлой шерсти со светлым контуром широкая съела бы краску. */
  fringe?: number;
}

/** Ширина каймы, где краска смешана с белым фоном, px (мягкий край травы под постройкой). */
const FRINGE = 7;
/** Просвет внутри объекта (между стойками лавки): белое пятно не меньше стольких px. */
const HOLE = 500;
/** Кайма вокруг мелкого просвета уже: рядом сразу начинается сам предмет. */
const FRINGE_SMALL = 3;

/**
 * Белый фон: у края объекта краска смешана с белым — на траве это светлая кайма. Возвращаем пикселю каймы его цвет и
 * прозрачность («белое → прозрачное»), внутрь идём, пока не встретили непрозрачную краску: тёмный контур не пускает
 * дальше, поэтому белая шерсть и перья целы. С `shadow` так же разбирается мягкая тень на земле любой ширины.
 */
function unmixWhite(data: Uint8Array, src: Uint8Array, isBg: Uint8Array, w: number, h: number, { shadow, holes, hole = HOLE, zones, green, fringe = FRINGE }: WhiteOpts) {
  const white = (p: number) => Math.min(src[p * 4], src[p * 4 + 1], src[p * 4 + 2]) > 243;
  const mask = new Uint8Array(w * h);
  // Объект под пикселем: 0 — нет, иначе номер в zones + 1.
  const zone = new Uint8Array(w * h);
  zones?.forEach((z, i) => {
    for (let y = Math.max(0, z.y - 2); y < Math.min(h, z.y + z.h + 2); y++) zone.fill(i + 1, y * w + Math.max(0, z.x - 2), y * w + Math.min(w, z.x + z.w + 2));
  });
  const ground = (p: number) => !zone[p] || p / w >= zones![zone[p] - 1].ground;
  for (let p = 0; p < w * h; p++) mask[p] = holes && !isBg[p] && white(p) && !(zone[p] && zones![zone[p] - 1].solid) ? 1 : 0;
  const { labels, count } = label(mask, w, h);
  const area = new Int32Array(count + 1);
  for (let p = 0; p < w * h; p++) area[labels[p]]++;
  const seen = new Uint8Array(isBg);
  for (let p = 0; p < w * h; p++) {
    if (!labels[p] || area[labels[p]] < hole) continue;
    seen[p] = area[labels[p]] < HOLE ? 2 : 1;
    data[p * 4 + 3] = 0;
  }
  let ring: number[] = [];
  for (let p = 0; p < w * h; p++) if (seen[p]) ring.push(p);
  for (let step = 0; ring.length; step++) {
    const next: number[] = [];
    for (const p of ring) {
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q < 0 || q >= w * h || seen[q]) continue;
        const [r, g, b] = [src[q * 4], src[q * 4 + 1], src[q * 4 + 2]];
        const small = seen[p] === 2;
        const soft = shadow && !small && ground(q) && Math.min(r, g, b) > 125 && (green ? Math.max(r, g, b) - Math.min(r, g, b) < 50 : r >= g - 6 && g >= b - 6 && r - b < 75);
        if (step >= (small ? Math.min(fringe, FRINGE_SMALL) : fringe) && !soft) continue;
        const k = Math.min(1, soft ? ((255 - (r + g + b) / 3) / 255) * 1.15 : (1 - Math.min(r, g, b) / 255) * 1.12);
        seen[q] = seen[p];
        data[q * 4 + 3] = src[q * 4 + 3];
        // Непрозрачная краска — контур: дальше не идём (у животных он светлее, порог ниже).
        if (k >= (shadow && !soft ? 0.6 : 0.8)) continue;
        next.push(q);
        for (let c = 0; c < 3; c++) data[q * 4 + c] = Math.max(0, Math.min(255, Math.round(255 - (255 - src[q * 4 + c]) / Math.max(k, 0.02))));
        data[q * 4 + 3] = Math.round(k * 255);
      }
    }
    ring = next;
  }
}

/** Рамка непрозрачной части картинки в долях сторон [слева, сверху, справа, снизу]; мягкая тень не в счёт. */
export function opaqueBox({ data, width: w, height: h }: Img): [number, number, number, number] {
  let [l, t, r, b] = [w, h, 0, 0];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] < OPAQUE) continue;
      [l, t, r, b] = [Math.min(l, x), Math.min(t, y), Math.max(r, x + 1), Math.max(b, y + 1)];
    }
  const at = (v: number, side: number) => Math.round((v / side) * 1e4) / 1e4;
  return [at(l, w), at(t, h), at(r, w), at(b, h)];
}
/** Прозрачнее этого (альфа 0,35) — тень. */
const OPAQUE = 90;

/** Прозрачность листа: настоящая (больше 5 % пикселей прозрачны) — как есть, иначе фон убирается по краям. */
export function ensureAlpha(img: Img, opts: WhiteOpts = {}): { img: Img; kind: BgKind } {
  if (transparentShare(img) > 0.05) return { img, kind: 'alpha' };
  return keyOutBackground(img, 28, opts);
}

/** Расширить маску на r пикселей (квадратом): два прохода окном по строкам и столбцам. */
export function dilate(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r <= 0) return mask;
  const tmp = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let last = -Infinity;
    // Сначала слева направо помним последний «1», потом справа налево — ближайший справа.
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (mask[row + x]) last = x;
      if (x - last <= r) tmp[row + x] = 1;
    }
    last = Infinity;
    for (let x = w - 1; x >= 0; x--) {
      if (mask[row + x]) last = x;
      if (last - x <= r) tmp[row + x] = 1;
    }
  }
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let last = -Infinity;
    for (let y = 0; y < h; y++) {
      if (tmp[y * w + x]) last = y;
      if (y - last <= r) out[y * w + x] = 1;
    }
    last = Infinity;
    for (let y = h - 1; y >= 0; y--) {
      if (tmp[y * w + x]) last = y;
      if (last - y <= r) out[y * w + x] = 1;
    }
  }
  return out;
}

/** Связные области маски (4 соседа): карта номеров (0 — фон) и число областей. */
export function label(mask: Uint8Array, w: number, h: number): { labels: Int32Array; count: number } {
  const labels = new Int32Array(w * h);
  let count = 0;
  const stack: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || labels[s]) continue;
    count++;
    labels[s] = count;
    stack.push(s);
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w;
      const n = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w];
      for (const q of n) {
        if (q >= 0 && q < w * h && mask[q] && !labels[q]) {
          labels[q] = count;
          stack.push(q);
        }
      }
    }
  }
  return { labels, count };
}

/**
 * Объекты листа по порядку чтения. Части объекта ближе `mergeFrac` склеиваются (расширенная маска), рамка и
 * площадь — по настоящим непрозрачным пикселям; `labels` — номер объекта у каждого пикселя (0 — не объект).
 */
export function findObjects(img: Img, opts: SheetOpts = {}): { objects: Found[]; labels: Int32Array; specks: Found[] } {
  const base = opts.mergeFrac ?? 0.012;
  const n = opts.expected;
  let res = findAt(img, base, opts.speckFrac);
  if (!n) return res;
  // Слиплись соседи — щель меньше (до 1 px); лишние куски потом прилипают к ближайшему объекту.
  for (const f of [base / 2, base / 4, base / 8, 0]) {
    if (res.objects.length >= n) break;
    res = findAt(img, f, opts.speckFrac);
  }
  // Соседи касаются краями (трава под постройками): самый широкий объект делится по самому узкому месту.
  while (res.objects.length < n) {
    const cut = splitWidest(res.objects, res.labels, img.width);
    if (!cut) break;
    res = { ...res, objects: cut };
  }
  if (res.objects.length > n) res = { ...res, objects: mergeDown(res.objects, res.labels, n) };
  return res;
}

/**
 * Разделить самый широкий объект (не уже 1,5 медианной ширины) по столбцу в средней трети, где меньше всего его
 * пикселей. Нечего делить или перемычка толстая (больше 12 % высоты) — null.
 */
export function splitWidest(objs: readonly Found[], labels: Int32Array, width: number): Found[] | null {
  const ws = objs.map((o) => o.w).sort((a, b) => a - b);
  const o = objs.reduce((a, b) => (b.w > a.w ? b : a));
  if (o.w < ws[Math.floor((ws.length - 1) / 2)] * 1.5) return null;
  const col = (x: number) => {
    let c = 0;
    for (let y = o.y; y < o.y + o.h; y++) if (labels[y * width + x] === o.id) c++;
    return c;
  };
  let at = 0;
  let best = Infinity;
  for (let x = Math.round(o.x + o.w / 3); x < o.x + (o.w * 2) / 3; x++) {
    const c = col(x);
    if (c < best) [best, at] = [c, x];
  }
  if (best > o.h * 0.12) return null;
  const id = Math.max(...objs.map((q) => q.id)) + 1;
  const part = (from: number, to: number, own: number): Found => {
    const b = { x0: Infinity, y0: Infinity, x1: -1, y1: -1, area: 0 };
    for (let y = o.y; y < o.y + o.h; y++) {
      for (let x = from; x < to; x++) {
        if (labels[y * width + x] !== o.id) continue;
        labels[y * width + x] = own;
        b.area++;
        b.x0 = Math.min(b.x0, x);
        b.x1 = Math.max(b.x1, x);
        b.y0 = Math.min(b.y0, y);
        b.y1 = Math.max(b.y1, y);
      }
    }
    return { id: own, x: b.x0, y: b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1, area: b.area };
  };
  const right = part(at, o.x + o.w, id);
  const left = part(o.x, at, o.id);
  return readingOrder([...objs.filter((q) => q !== o), left, right]);
}

/** Зазор между рамками (0, если пересекаются). */
function gap(a: Box, b: Box): number {
  const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
  return Math.hypot(dx, dy);
}

/** Самый мелкий объект присоединяется к ближайшему по рамке, пока объектов больше n. `labels` переписываются. */
export function mergeDown(objs: readonly Found[], labels: Int32Array, n: number): Found[] {
  const list = objs.map((o) => ({ ...o }));
  const remap = new Map<number, number>();
  while (list.length > n) {
    let si = 0;
    for (let i = 1; i < list.length; i++) if (list[i].area < list[si].area) si = i;
    const small = list[si];
    let ti = -1;
    let best = Infinity;
    for (let i = 0; i < list.length; i++) {
      if (i === si) continue;
      const d = gap(small, list[i]);
      if (d < best) {
        best = d;
        ti = i;
      }
    }
    const t = list[ti];
    const x0 = Math.min(t.x, small.x);
    const y0 = Math.min(t.y, small.y);
    const x1 = Math.max(t.x + t.w, small.x + small.w);
    const y1 = Math.max(t.y + t.h, small.y + small.h);
    Object.assign(t, { x: x0, y: y0, w: x1 - x0, h: y1 - y0, area: t.area + small.area });
    remap.set(small.id, t.id);
    for (const [k, v] of remap) if (v === small.id) remap.set(k, t.id);
    list.splice(si, 1);
  }
  if (remap.size) for (let p = 0; p < labels.length; p++) {
    const to = remap.get(labels[p]);
    if (to !== undefined) labels[p] = to;
  }
  return readingOrder(list);
}

function findAt(img: Img, mergeFrac: number, speckFrac?: number): { objects: Found[]; labels: Int32Array; specks: Found[] } {
  const { width: w, height: h, data } = img;
  const solid = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) solid[p] = data[p * 4 + 3] >= A_SOLID ? 1 : 0;
  const r = Math.max(1, Math.round(Math.min(w, h) * mergeFrac));
  const { labels: grown, count } = label(dilate(solid, w, h, r), w, h);
  const boxes = Array.from({ length: count + 1 }, (_, id) => ({ id, x0: Infinity, y0: Infinity, x1: -1, y1: -1, area: 0 }));
  const labels = new Int32Array(w * h);
  for (let p = 0; p < w * h; p++) {
    if (!solid[p]) continue;
    const id = grown[p];
    labels[p] = id;
    const b = boxes[id];
    const x = p % w;
    const y = (p - x) / w;
    b.area++;
    if (x < b.x0) b.x0 = x;
    if (x > b.x1) b.x1 = x;
    if (y < b.y0) b.y0 = y;
    if (y > b.y1) b.y1 = y;
  }
  const all: Found[] = boxes
    .filter((b) => b.area > 0)
    .map((b) => ({ id: b.id, x: b.x0, y: b.y0, w: b.x1 - b.x0 + 1, h: b.y1 - b.y0 + 1, area: b.area }));
  const areas = all.map((o) => o.area).sort((a, b) => a - b);
  const median = areas.length ? areas[Math.floor(areas.length / 2)] : 0;
  const minArea = median * (speckFrac ?? 0.03);
  const objects = all.filter((o) => o.area >= minArea);
  const specks = all.filter((o) => o.area < minArea);
  if (specks.length) {
    const drop = new Set(specks.map((s) => s.id));
    for (let p = 0; p < w * h; p++) if (drop.has(labels[p])) labels[p] = 0;
  }
  return { objects: readingOrder(objects), labels, specks };
}

/**
 * Порядок чтения: объекты по центру сверху вниз; новый ряд — когда центр ниже середины предыдущего ряда больше чем
 * на половину средней высоты объектов ряда. В ряду — слева направо.
 */
export function readingOrder<T extends Box>(objs: readonly T[]): T[] {
  return groupRows(objs).flat();
}

/** Ряды объектов (как в readingOrder): сверху вниз, в ряду слева направо. */
export function groupRows<T extends Box>(objs: readonly T[]): T[][] {
  const cy = (o: Box) => o.y + o.h / 2;
  const sorted = [...objs].sort((a, b) => cy(a) - cy(b));
  const rows: T[][] = [];
  for (const o of sorted) {
    const row = rows[rows.length - 1];
    if (row) {
      const mid = row.reduce((s, r) => s + cy(r), 0) / row.length;
      const hh = row.reduce((s, r) => s + r.h, 0) / row.length;
      if (cy(o) - mid <= Math.max(hh, o.h) * 0.5) {
        row.push(o);
        continue;
      }
    }
    rows.push([o]);
  }
  return rows.map((row) => row.sort((a, b) => a.x + a.w / 2 - (b.x + b.w / 2)));
}

/** Вырезать объект с полями pad: чужие пиксели в рамке становятся прозрачными. */
export function cropObject(img: Img, labels: Int32Array, o: Found, pad = 4): Img {
  const x0 = Math.max(0, o.x - pad);
  const y0 = Math.max(0, o.y - pad);
  const x1 = Math.min(img.width, o.x + o.w + pad);
  const y1 = Math.min(img.height, o.y + o.h + pad);
  const w = x1 - x0;
  const h = y1 - y0;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = (y + y0) * img.width + (x + x0);
      const q = (y * w + x) * 4;
      // Свои пиксели и полупрозрачная кайма рядом с ними (у кромки альфа < порога, номера нет).
      const own = labels[p] === o.id || (labels[p] === 0 && img.data[p * 4 + 3] > 0 && nearOwn(labels, img.width, img.height, p, o.id));
      if (!own) continue;
      data.set(img.data.subarray(p * 4, p * 4 + 4), q);
    }
  }
  return { data, width: w, height: h };
}

function nearOwn(labels: Int32Array, w: number, h: number, p: number, id: number): boolean {
  const x = p % w;
  const y = (p - x) / w;
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx;
      const yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < w && yy < h && labels[yy * w + xx] === id) return true;
    }
  }
  return false;
}

/**
 * Срезать траву под объектом (машина ездит по дороге): зелёное снимается только снаружи — от краёв рамки, поэтому
 * отсветы в стёклах целы; из остатка берётся самый крупный кусок без нитей травы тоньше 5 px.
 */
export function cutGrass(img: Img): Img {
  const { width: w, height: h } = img;
  const data = new Uint8Array(img.data);
  const loose = (p: number) => {
    const [r, g, b, a] = data.subarray(p * 4, p * 4 + 4);
    return a < 128 || (g > r - 12 && g > b + 22);
  };
  const out0 = new Uint8Array(w * h);
  const queue: number[] = [];
  const add = (p: number) => void (!out0[p] && loose(p) && ((out0[p] = 1), queue.push(p)));
  for (let x = 0; x < w; x++) (add(x), add((h - 1) * w + x));
  for (let y = 0; y < h; y++) (add(y * w), add(y * w + w - 1));
  for (let p = queue.pop(); p !== undefined; p = queue.pop()) {
    if (p % w) add(p - 1);
    if (p % w < w - 1) add(p + 1);
    if (p >= w) add(p - w);
    if (p < w * (h - 1)) add(p + w);
  }
  // Сжать на 2 px, взять крупнейший кусок и вернуть размер — но не дальше прежних границ.
  const thin = dilate(out0, w, h, 2).map((v) => 1 - v) as Uint8Array;
  const core = label(thin, w, h);
  const size = new Array<number>(core.count + 1).fill(0);
  for (const l of core.labels) if (l) size[l]++;
  const best = size.indexOf(Math.max(...size.slice(1)));
  const back = dilate(core.labels.reduce((m, l, p) => ((m[p] = l === best ? 1 : 0), m), new Uint8Array(w * h)), w, h, 2);
  const main = 1;
  const labels = back.map((v, p) => (v && !out0[p] ? 1 : 0));
  let [x0, y0, x1, y1] = [w, h, 0, 0];
  for (let p = 0; p < w * h; p++) {
    if (labels[p] !== main) {
      data[p * 4 + 3] = 0;
      continue;
    }
    [x0, x1] = [Math.min(x0, p % w), Math.max(x1, p % w)];
    [y0, y1] = [Math.min(y0, Math.floor(p / w)), Math.max(y1, Math.floor(p / w))];
  }
  const out = new Uint8Array((x1 - x0 + 1) * (y1 - y0 + 1) * 4);
  for (let y = y0; y <= y1; y++) out.set(data.subarray((y * w + x0) * 4, (y * w + x1 + 1) * 4), (y - y0) * (x1 - x0 + 1) * 4);
  return { data: out, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/**
 * Убрать нарисованные линии земли: полоски не толще `thick` px и длиннее `long` px — и их продолжение под лапами
 * (на `reach` px в стороны). Сами предметы толще — их не трогает.
 */
export function cutLines(img: Img, thick = 8, long = 24, reach = 90): Img {
  const { width: w, height: h } = img;
  const data = img.data.slice();
  const thin = new Uint8Array(w * h);
  for (let x = 0; x < w; x++)
    for (let y = 0; y < h; y++) {
      let e = y;
      while (e < h && img.data[(e * w + x) * 4 + 3] > 0) e++;
      if (e > y && e - y <= thick) for (let k = y; k < e; k++) thin[k * w + x] = 1;
      y = e;
    }
  // Полоска целиком: тонкие столбики, стоящие рядом.
  const { labels, count } = label(thin, w, h);
  const lines = Array.from({ length: count + 1 }, () => ({ l: w, r: -1, t: h, b: -1 }));
  for (let p = 0; p < labels.length; p++) {
    if (!labels[p]) continue;
    const [o, x, y] = [lines[labels[p]], p % w, Math.floor(p / w)];
    [o.l, o.r, o.t, o.b] = [Math.min(o.l, x), Math.max(o.r, x), Math.min(o.t, y), Math.max(o.b, y)];
  }
  for (const o of lines) {
    if (o.r - o.l < long || o.b - o.t > thick) continue;
    for (let y = o.t; y <= Math.min(h - 1, o.b + 3); y++) for (let x = Math.max(0, o.l - reach); x <= Math.min(w - 1, o.r + reach); x++) data[(y * w + x) * 4 + 3] = 0;
  }
  return { data, width: w, height: h };
}

/** Кадры одного движения — в одинаковых рамках: нижний край непрозрачного у всех на нижней кромке, середина тела — посередине. */
export function alignFrames(frames: readonly Img[]): Img[] {
  const at = frames.map((f) => {
    const [l, t, r, b] = opaqueBox(f);
    let [sum, n] = [0, 0];
    for (let p = 0; p < f.width * f.height; p++) if (f.data[p * 4 + 3] >= OPAQUE) (sum += p % f.width), n++;
    return { mid: Math.round(sum / n), l: Math.round(l * f.width), t: Math.round(t * f.height), r: Math.round(r * f.width), b: Math.round(b * f.height) };
  });
  const half = Math.max(...at.map((a) => Math.max(a.mid - a.l, a.r - a.mid))) + 2;
  const h = Math.max(...at.map((a) => a.b - a.t)) + 2;
  return frames.map((f, i) => {
    const data = new Uint8Array(half * 2 * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < half * 2; x++) {
        const [fx, fy] = [x + at[i].mid - half, y + at[i].b - h];
        if (fx < 0 || fy < 0 || fx >= f.width) continue;
        const p = (fy * f.width + fx) * 4;
        data.set(f.data.subarray(p, p + 4), (y * half * 2 + x) * 4);
      }
    return { data, width: half * 2, height: h };
  });
}

/** Один масштаб на лист: наибольшая сторона самого крупного объекта становится `size` (не увеличиваем). */
export function sheetScale(objs: readonly Box[], size: number): number {
  const max = Math.max(...objs.map((o) => Math.max(o.w, o.h)));
  return max > 0 ? Math.min(1, size / max) : 1;
}

// ── Текстуры-плитки ────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Шов плитки: насколько противоположные края отличаются друг от друга по сравнению с соседними рядами внутри.
 * Около 1 — плитка стыкуется незаметно; больше ~1,6 — на стыке будет видна полоса.
 */
export function seamScore(img: Img): number {
  const { width: w, height: h, data } = img;
  const px = (x: number, y: number, c: number) => data[(y * w + x) * 4 + c];
  const rowDiff = (y0: number, y1: number) => {
    let s = 0;
    for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) s += Math.abs(px(x, y0, c) - px(x, y1, c));
    return s / (w * 3);
  };
  const colDiff = (x0: number, x1: number) => {
    let s = 0;
    for (let y = 0; y < h; y++) for (let c = 0; c < 3; c++) s += Math.abs(px(x0, y, c) - px(x1, y, c));
    return s / (h * 3);
  };
  let inner = 0;
  const probes = [0.25, 0.5, 0.75];
  for (const f of probes) {
    const y = Math.floor(h * f);
    const x = Math.floor(w * f);
    inner += rowDiff(y, y + 1) + colDiff(x, x + 1);
  }
  inner = Math.max(1, inner / (probes.length * 2));
  const edge = (rowDiff(0, h - 1) + colDiff(0, w - 1)) / 2;
  return edge / inner;
}

/** Зеркальная укладка: плитка 2×2 из исходной и её отражений — стыкуется сама с собой без шва. */
export function mirrorTile(img: Img): Img {
  const { width: w, height: h, data } = img;
  const out = new Uint8Array(w * 2 * h * 2 * 4);
  for (let y = 0; y < h * 2; y++) {
    const sy = y < h ? y : h * 2 - 1 - y;
    for (let x = 0; x < w * 2; x++) {
      const sx = x < w ? x : w * 2 - 1 - x;
      out.set(data.subarray((sy * w + sx) * 4, (sy * w + sx) * 4 + 4), (y * w * 2 + x) * 4);
    }
  }
  return { data: out, width: w * 2, height: h * 2 };
}

// ── Свечение на белом ─────────────────────────────────────────────────────────

/** Светлее этого по самому тёмному каналу — сияние, искры или бумага; контур предмета темнее и держит границу. */
const GLOW_MIN = 118;
/** Белый просвет внутри предмета не меньше стольких px. */
const GLOW_HOLE = 260;

/**
 * Предмет в сиянии на белом листе. Всё светлое снаружи контура пересчитывается из «цвет поверх белого» в цвет с
 * прозрачностью, поэтому сияние ложится на любой фон. mode 'drop' — сияние, искры и тень убрать совсем (мелкие значки).
 * holes — белые просветы внутри (под ручкой корзины) тоже фон.
 */
export function cutGlow(img: Img, mode: 'keep' | 'drop', holes = false): Img {
  const { width: w, height: h } = img;
  const src = img.data;
  const out = new Uint8Array(src);
  const n = w * h;
  const low = (i: number) => Math.min(src[i * 4], src[i * 4 + 1], src[i * 4 + 2]);
  const bg = new Uint8Array(n);
  const stack: number[] = [];
  const seed = (i: number) => {
    if (bg[i] || low(i) < GLOW_MIN) return;
    bg[i] = 1;
    stack.push(i);
  };
  const flood = () => {
    for (let i = stack.pop(); i !== undefined; i = stack.pop()) {
      const x = i % w;
      if (x > 0) seed(i - 1);
      if (x < w - 1) seed(i + 1);
      if (i >= w) seed(i - w);
      if (i < n - w) seed(i + w);
    }
  };
  for (let x = 0; x < w; x++) (seed(x), seed(n - w + x));
  for (let y = 0; y < h; y++) (seed(y * w), seed(y * w + w - 1));
  flood();
  if (holes) {
    const white = new Uint8Array(n);
    for (let i = 0; i < n; i++) white[i] = !bg[i] && low(i) > 238 ? 1 : 0;
    const { labels, count } = label(white, w, h);
    const size = new Uint32Array(count + 1);
    for (let i = 0; i < n; i++) size[labels[i]]++;
    for (let i = 0; i < n; i++) if (labels[i] && size[labels[i]] >= GLOW_HOLE) seed(i);
    flood();
  }
  // Сглаженный край контура — тоже смесь с белым.
  const edge = dilate(bg, w, h, 2);
  for (let i = 0; i < n; i++) {
    if (!edge[i]) continue;
    const a = 1 - low(i) / 255;
    if (bg[i] && (mode === 'drop' || a < 0.035)) {
      out[i * 4 + 3] = 0;
      continue;
    }
    if (!bg[i] && a > 0.75) continue;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.max(0, Math.min(255, Math.round((src[i * 4 + c] - 255 * (1 - a)) / a)));
    out[i * 4 + 3] = Math.round(a * 255);
  }
  return { data: out, width: w, height: h };
}

/** Обрезать прозрачные поля. */
export function trim(img: Img, min = 10): Img {
  const { width: w, height: h, data } = img;
  let [x0, y0, x1, y1] = [w, h, -1, -1];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > min) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  if (x1 < 0) return img;
  const [cw, ch] = [x1 - x0 + 1, y1 - y0 + 1];
  const out = new Uint8Array(cw * ch * 4);
  for (let y = 0; y < ch; y++) out.set(data.subarray(((y + y0) * w + x0) * 4, ((y + y0) * w + x0 + cw) * 4), y * cw * 4);
  return { data: out, width: cw, height: ch };
}
