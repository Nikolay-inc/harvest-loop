// Нарезка листов (этап 1Б.1, scripts/art/slice.ts) на синтетических листах: порядок объектов, склейка частей,
// соринки, фон без прозрачности и «шахматка», один масштаб на лист.

import { describe, expect, it } from 'vitest';
import { alignFrames, cropObject, cutGlow, cutGrass, cutLines, ensureAlpha, findObjects, groupRows, mirrorTile, opaqueBox, readingOrder, seamScore, sheetScale, transparentShare, trim, type Img } from '../scripts/art/slice';

type RGBA = [number, number, number, number];

function sheet(w: number, h: number, bg: RGBA | 'checker' = [0, 0, 0, 0]): Img {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c: RGBA = bg === 'checker' ? (((x >> 4) + (y >> 4)) % 2 ? [255, 255, 255, 255] : [204, 204, 204, 255]) : bg;
      data.set(c, (y * w + x) * 4);
    }
  }
  return { data, width: w, height: h };
}

function rect(img: Img, x: number, y: number, w: number, h: number, c: RGBA) {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) img.data.set(c, (yy * img.width + xx) * 4);
}

function disc(img: Img, cx: number, cy: number, r: number, c: RGBA) {
  for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) img.data.set(c, (y * img.width + x) * 4);
}

/** Цвет объекта — его номер в красном канале: по нему проверяем порядок. */
const tag = (i: number): RGBA => [10 + i * 20, 120, 60, 255];
const idOf = (img: Img, labels: Int32Array, id: number) => {
  const p = labels.indexOf(id);
  return (img.data[p * 4] - 10) / 20;
};

describe('нарезка листа', () => {
  it('3×3 с разными размерами и сдвигами — порядок чтения', () => {
    const img = sheet(600, 600);
    const jitter = [0, 12, -10, 8, -14, 0, 10, -6, 4];
    for (let i = 0; i < 9; i++) {
      const r = 30 + (i % 3) * 15;
      disc(img, 100 + (i % 3) * 200 + jitter[i], 100 + Math.floor(i / 3) * 200 - jitter[i], r, tag(i));
    }
    const { objects, labels } = findObjects(img);
    expect(objects.map((o) => idOf(img, labels, o.id))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('13 элементов в 4 колонки: ряды 4+4+4+1, широкие кнопки и мелкие звёзды', () => {
    const img = sheet(1200, 900);
    for (let i = 0; i < 13; i++) {
      const cx = 150 + (i % 4) * 300;
      const cy = 110 + Math.floor(i / 4) * 220;
      if (i < 3) rect(img, cx - 120, cy - 40, 240, 80, tag(i));
      else disc(img, cx, cy, 25 + (i % 5) * 10, tag(i));
    }
    const { objects, labels } = findObjects(img);
    expect(objects.map((o) => idOf(img, labels, o.id))).toEqual([...Array(13).keys()]);
    expect(groupRows(objects).map((r) => r.length)).toEqual([4, 4, 4, 1]);
  });

  it('отдельные части объекта склеиваются, соринки отбрасываются', () => {
    const img = sheet(600, 300);
    disc(img, 150, 150, 60, tag(0));
    disc(img, 150, 78, 4, tag(0)); // искра в 8 px над объектом
    disc(img, 450, 150, 60, tag(1));
    rect(img, 300, 280, 2, 2, tag(5)); // соринка
    const { objects, specks } = findObjects(img);
    expect(objects).toHaveLength(2);
    expect(objects[0].y).toBeLessThanOrEqual(74);
    expect(specks).toHaveLength(1);
  });

  it('объекты, слипшиеся вплотную, — один объект (лист надо переделать)', () => {
    const img = sheet(600, 300);
    rect(img, 100, 100, 200, 100, tag(0));
    rect(img, 300, 100, 200, 100, tag(1));
    expect(findObjects(img).objects).toHaveLength(1);
  });

  it('близкие соседи при известном числе — расходятся, отколотые куски прилипают к своему', () => {
    const img = sheet(600, 300);
    rect(img, 60, 100, 200, 100, tag(0));
    rect(img, 266, 100, 200, 100, tag(1)); // щель 6 px — меньше обычной
    disc(img, 160, 78, 16, tag(0)); // дым над первым, отдельным куском
    expect(findObjects(img).objects).toHaveLength(1);
    const { objects, labels } = findObjects(img, { expected: 2 });
    expect(objects).toHaveLength(2);
    expect(objects.map((o) => idOf(img, labels, o.id))).toEqual([0, 1]);
    expect(objects[0].y).toBeLessThanOrEqual(62);
  });

  it('вырезка не захватывает соседа', () => {
    const img = sheet(400, 200);
    rect(img, 40, 40, 140, 120, tag(0));
    disc(img, 300, 100, 60, tag(1));
    const { objects, labels } = findObjects(img);
    const cut = cropObject(img, labels, objects[0], 80);
    for (let p = 0; p < cut.width * cut.height; p++) {
      if (cut.data[p * 4 + 3]) expect(cut.data[p * 4]).toBe(tag(0)[0]);
    }
    expect(cut.width).toBe(140 + 40 + 80); // слева упёрлись в край листа
  });
});

describe('фон', () => {
  it('настоящая прозрачность — как есть', () => {
    const img = sheet(200, 200);
    disc(img, 100, 100, 50, tag(0));
    expect(transparentShare(img)).toBeGreaterThan(0.5);
    expect(ensureAlpha(img).kind).toBe('alpha');
  });

  it('залитый белым — фон убирается по краям, белое внутри объекта остаётся', () => {
    const img = sheet(400, 200, [255, 255, 255, 255]);
    // Белая стрелка в коричневом контуре: белое внутри не связано с краем листа.
    rect(img, 40, 40, 120, 120, [74, 46, 27, 255]);
    rect(img, 50, 50, 100, 100, [255, 255, 255, 255]);
    disc(img, 300, 100, 50, tag(1));
    const { img: out, kind } = ensureAlpha(img);
    expect(kind).toBe('flat');
    const a = (x: number, y: number) => out.data[(y * 400 + x) * 4 + 3];
    expect(a(5, 5)).toBe(0);
    expect(a(100, 100)).toBe(255);
    expect(findObjects(out).objects).toHaveLength(2);
  });

  it('нарисованная «шахматка» — распознаётся и убирается', () => {
    const img = sheet(480, 240, 'checker');
    disc(img, 120, 120, 60, tag(0));
    disc(img, 360, 120, 60, tag(1));
    const { img: out, kind } = ensureAlpha(img);
    expect(kind).toBe('checker');
    expect(findObjects(out).objects).toHaveLength(2);
  });
});

describe('масштаб', () => {
  it('один на лист: крупнейший объект — в размер, остальные пропорционально, без увеличения', () => {
    const objs = [
      { x: 0, y: 0, w: 320, h: 160 },
      { x: 0, y: 0, w: 160, h: 160 },
    ];
    expect(sheetScale(objs, 160)).toBe(0.5);
    expect(sheetScale(objs, 1000)).toBe(1);
  });

  it('порядок чтения не зависит от исходного порядка', () => {
    const objs = [
      { x: 300, y: 10, w: 50, h: 50 },
      { x: 10, y: 200, w: 50, h: 50 },
      { x: 10, y: 20, w: 50, h: 50 },
    ];
    expect(readingOrder(objs)).toEqual([objs[2], objs[0], objs[1]]);
  });
});

describe('плитка', () => {
  const grad = (w: number, h: number): Img => {
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([x * 2, y * 2, 100, 255], (y * w + x) * 4);
    return { data, width: w, height: h };
  };

  it('плавный перелив от края к краю — шов заметен; зеркальная укладка его убирает', () => {
    const img = grad(100, 100);
    expect(seamScore(img)).toBeGreaterThan(10);
    const m = mirrorTile(img);
    expect([m.width, m.height]).toEqual([200, 200]);
    expect(seamScore(m)).toBeLessThan(1.6);
  });
});

describe('лист на белом фоне', () => {
  /** Белый лист w×h, на нём — прямоугольники [x, y, w, h, r, g, b]. */
  const sheet = (w: number, h: number, rects: number[][]): Img => {
    const data = new Uint8Array(w * h * 4).fill(255);
    for (const [x0, y0, rw, rh, r, g, b] of rects) for (let y = y0; y < y0 + rh; y++) for (let x = x0; x < x0 + rw; x++) data.set([r, g, b, 255], (y * w + x) * 4);
    return { data, width: w, height: h };
  };
  const at = (img: Img, x: number, y: number) => [...img.data.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 4)];

  it('белое внутри тёмного контура остаётся, тень на земле становится полупрозрачной', () => {
    const img = ensureAlpha(sheet(100, 100, [[20, 20, 50, 50, 70, 40, 20], [24, 24, 42, 42, 250, 246, 236], [70, 50, 20, 20, 220, 200, 180]]), { shadow: true }).img;
    expect(at(img, 45, 45)).toEqual([250, 246, 236, 255]);
    expect(at(img, 5, 5)[3]).toBe(0);
    const [r, g, b, a] = at(img, 80, 60);
    expect(a).toBeGreaterThan(20);
    expect(a).toBeLessThan(120);
    // Тень темнее, чем была на белом: на траве она не светится.
    expect(Math.max(r, g, b)).toBeLessThan(180);
  });

  it('просвет внутри объекта прозрачен только с holes', () => {
    const rects = [[10, 10, 80, 80, 70, 40, 20], [30, 30, 40, 40, 255, 255, 255]];
    expect(at(ensureAlpha(sheet(100, 100, rects)).img, 50, 50)[3]).toBe(255);
    expect(at(ensureAlpha(sheet(100, 100, rects), { holes: true }).img, 50, 50)[3]).toBe(0);
  });

  it('мелкий просвет — по порогу hole, а в solid белое — краска', () => {
    const img = () => sheet(100, 100, [[10, 10, 80, 80, 70, 40, 20], [45, 45, 10, 10, 252, 252, 250]]);
    const zone = { x: 10, y: 10, w: 80, h: 80, ground: 70 };
    expect(at(ensureAlpha(img(), { holes: true }).img, 50, 50)[3]).toBe(255);
    expect(at(ensureAlpha(img(), { holes: true, hole: 60, zones: [zone] }).img, 50, 50)[3]).toBe(0);
    expect(at(ensureAlpha(img(), { holes: true, hole: 60, zones: [{ ...zone, solid: true }] }).img, 50, 50)[3]).toBe(255);
  });

  it('тень — только у земли: светлый лепесток наверху цел', () => {
    const img = sheet(100, 100, [[20, 20, 50, 60, 70, 40, 20], [70, 20, 20, 20, 235, 230, 215], [70, 60, 20, 20, 235, 230, 215]]);
    const cut = ensureAlpha(img, { shadow: true, zones: [{ x: 20, y: 20, w: 70, h: 60, ground: 56 }] }).img;
    expect(at(cut, 78, 30)).toEqual([235, 230, 215, 255]);
    expect(at(cut, 78, 70)[3]).toBeLessThan(120);
  });

  it('соседи, которые касаются краями, делятся по узкому месту', () => {
    const img = sheet(300, 100, [[10, 10, 60, 60, 70, 40, 20], [70, 40, 8, 4, 70, 40, 20], [78, 10, 60, 60, 70, 40, 20], [180, 10, 60, 60, 70, 40, 20]]);
    expect(findObjects(ensureAlpha(img).img, { expected: 3 }).objects.map((o) => o.w > 55 && o.w < 72)).toEqual([true, true, true]);
  });
});

describe('трава под машиной', () => {
  it('зелёное и оторвавшиеся цветы срезаны, машина цела', () => {
    const img = sheet(60, 40);
    rect(img, 0, 25, 60, 15, [110, 180, 60, 255]);
    rect(img, 4, 30, 4, 4, [255, 255, 255, 255]);
    rect(img, 15, 5, 30, 25, [220, 50, 40, 255]);
    const cut = cutGrass(img);
    expect([cut.width, cut.height]).toEqual([30, 25]);
    expect([...cut.data.subarray(0, 4)]).toEqual([220, 50, 40, 255]);
  });
});

describe('предмет в сиянии на белом листе', () => {
  const make = () => {
    const img = sheet(80, 80, [255, 255, 255, 255]);
    disc(img, 40, 40, 26, [255, 250, 190, 255]); // сияние
    disc(img, 40, 40, 16, [70, 40, 20, 255]); // контур
    disc(img, 40, 40, 13, [60, 170, 60, 255]);
    disc(img, 40, 40, 9, [255, 255, 255, 255]); // просвет (под ручкой корзины) — 250 с лишним точек
    return img;
  };
  const at = (img: Img, x: number, y: number) => [...img.data.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 4)];
  it('drop — остаётся только предмет, keep — сияние полупрозрачное и без белёсой каймы', () => {
    const drop = cutGlow(make(), 'drop');
    expect([at(drop, 2, 2)[3], at(drop, 40, 18)[3], at(drop, 40, 29)[3]]).toEqual([0, 0, 255]);
    const [r, g, b, a] = at(cutGlow(make(), 'keep'), 40, 18);
    expect(a).toBeGreaterThan(20);
    expect(a).toBeLessThan(120);
    // На белом получается прежний цвет.
    expect(Math.round((b * a) / 255 + 255 - a)).toBeCloseTo(190, -1);
    expect(r).toBeGreaterThan(b);
    expect(g).toBeGreaterThan(b);
  });
  it('белый просвет внутри убирается только с holes', () => {
    const img = make();
    disc(img, 40, 40, 11, [255, 255, 255, 255]);
    expect(at(cutGlow(img, 'drop'), 40, 40)[3]).toBe(255);
    expect(at(cutGlow(img, 'drop', true), 40, 40)[3]).toBe(0);
  });
  it('поля вокруг предмета срезаются', () => {
    const out = trim(cutGlow(make(), 'drop'));
    expect(out.width).toBeLessThan(40);
    expect(out.width).toBe(out.height);
  });
});

describe('кадры бега (лист dog_run)', () => {
  const box = (img: Img, x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) img.data.set([200, 140, 60, 255], (y * img.width + x) * 4);
  };
  const blank = (width: number, height: number): Img => ({ data: new Uint8Array(width * height * 4), width, height });
  const alpha = (img: Img, x: number, y: number) => img.data[(y * img.width + x) * 4 + 3];
  it('линия земли убирается вместе с куском под лапой, пёс цел', () => {
    const img = blank(200, 80);
    box(img, 80, 20, 120, 62);
    box(img, 20, 60, 180, 63);
    const out = cutLines(img);
    expect([alpha(out, 40, 61), alpha(out, 160, 61), alpha(out, 100, 61)]).toEqual([0, 0, 0]);
    expect([alpha(out, 100, 58), alpha(out, 81, 21)]).toEqual([255, 255]);
  });
  it('кадры — в одинаковых рамках, лапы на нижней кромке, тело посередине', () => {
    const [a, b] = [blank(60, 50), blank(90, 70)];
    box(a, 10, 10, 40, 40);
    box(b, 30, 5, 80, 45);
    const out = alignFrames([a, b]);
    expect([out[0].width, out[0].height]).toEqual([out[1].width, out[1].height]);
    for (const f of out) {
      const [l, , r, bottom] = opaqueBox(f);
      expect(bottom).toBe(1);
      expect(l + r).toBeCloseTo(1, 1);
    }
  });
});
