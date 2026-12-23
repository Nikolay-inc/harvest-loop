// Раскладка «строки наград» (задание 3, пункт 2): чистые числа, без Phaser. Тест — tests/rewardRow.test.ts.
// У каждой пары свой слот: картинка, отступ, число; следующая картинка начинается только после числа.

/** Отступ между картинкой и числом и между соседними парами — в долях картинки. */
const INNER = 0.1;
const OUTER = 0.36;
/** Во вторую строку переходим, если в одной пришлось бы ужать сильнее. */
const SHRINK = 0.8;

export interface RowPlace {
  scale: number;
  w: number;
  h: number;
  /** Середина картинки, левый край числа и середина строки — от центра всей плашки, уже с масштабом. */
  slots: { x: number; text: number; y: number }[];
}

/**
 * texts — ширина чисел при размере картинки size (0 — числа нет). Не помещается в max: сначала мельче,
 * потом в две строки, потом ещё мельче.
 */
export function placeRow(texts: readonly number[], size: number, max: number, lines = 2): RowPlace {
  const width = (k: number) => size + (texts[k] ? size * INNER + texts[k] : 0);
  const gap = size * OUTER;
  const span = (from: number, to: number) => {
    let w = -gap;
    for (let k = from; k < to; k++) w += width(k) + gap;
    return Math.max(0, w);
  };
  const n = texts.length;
  let cut = n;
  let scale = Math.min(1, max / Math.max(1, span(0, n)));
  if (lines > 1 && n > 2 && scale < SHRINK) {
    const wide = (k: number) => Math.max(span(0, k), span(k, n));
    let best = 1;
    for (let k = 2; k < n; k++) if (wide(k) <= wide(best)) best = k;
    cut = best;
    scale = Math.min(1, max / wide(best));
  }
  const rows = cut < n ? 2 : 1;
  const step = size * 1.12 * scale;
  const slots: RowPlace['slots'] = [];
  for (const [r, [from, to]] of ([[0, cut], [cut, n]] as const).entries()) {
    let x = (-span(from, to) * scale) / 2;
    for (let k = from; k < to; k++) {
      slots.push({ x: x + (size * scale) / 2, text: x + size * (1 + INNER) * scale, y: (r - (rows - 1) / 2) * step });
      x += (width(k) + gap) * scale;
    }
  }
  return { scale, w: Math.max(span(0, cut), span(cut, n)) * scale, h: size * scale + (rows - 1) * step, slots };
}
