// На какие куски режется 9-slice (3-slice — без верха и низа): для режима Canvas, без Phaser. Тест tests/slicePieces.test.ts.

export interface Sides {
  left: number;
  right: number;
  top: number;
  bottom: number;
}
/** Откуда в картинке (sx…sh) и куда в элементе (dx…dh). */
export interface Piece {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

/** fw×fh — картинка, w×h — элемент; углы не тянутся, стороны тянутся вдоль, середина — в обе стороны. */
export function slicePieces(fw: number, fh: number, w: number, h: number, s: Sides): Piece[] {
  const spans = (size: number, out: number, a: number, b: number) =>
    [[0, a, 0, a], [a, size - a - b, a, out - a - b], [size - b, b, out - b, b]].filter(([, n, , m]) => n > 0 && m > 0);
  const cols = spans(fw, w, s.left, s.right);
  const rows = spans(fh, h, s.top, s.bottom);
  return rows.flatMap(([sy, sh, dy, dh]) => cols.map(([sx, sw, dx, dw]) => ({ sx, sy, sw, sh, dx, dy, dw, dh })));
}
