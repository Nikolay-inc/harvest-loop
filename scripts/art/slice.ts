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
export function keyOutBackground(img: Img, tol = 28): { img: Img; kind: BgKind } {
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
  return { img: { data, width: w, height: h }, kind: bg.length > 1 ? 'checker' : 'flat' };
}

/** Прозрачность листа: настоящая (больше 5 % пикселей прозрачны) — как есть, иначе фон убирается по краям. */
export function ensureAlpha(img: Img): { img: Img; kind: BgKind } {
  if (transparentShare(img) > 0.05) return { img, kind: 'alpha' };
  return keyOutBackground(img);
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
  const { width: w, height: h, data } = img;
  const solid = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) solid[p] = data[p * 4 + 3] >= A_SOLID ? 1 : 0;
  const r = Math.max(1, Math.round(Math.min(w, h) * (opts.mergeFrac ?? 0.012)));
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
  const minArea = median * (opts.speckFrac ?? 0.03);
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

/** Один масштаб на лист: наибольшая сторона самого крупного объекта становится `size` (не увеличиваем). */
export function sheetScale(objs: readonly Box[], size: number): number {
  const max = Math.max(...objs.map((o) => Math.max(o.w, o.h)));
  return max > 0 ? Math.min(1, size / max) : 1;
}
