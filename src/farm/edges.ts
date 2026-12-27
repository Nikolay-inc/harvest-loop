// Края карты (задача 22): сколько можно прокрутить ферму, чтобы ничего не осталось под шапкой и кнопками. Запас — не
// число клеток, а от содержимого: верх самой высокой постройки и её пузыря встаёт под шапку, низ — над «Играть», бока —
// рядом с колонками кнопок. Чистые функции — тест tests/edges.test.ts.

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Воздух между содержимым и панелью, точки экрана. */
export const AIR = 16;

/** Пузырь: радиусы — грядка, просьба (или постройка в клетку) и готовое; кайма, хвостик, на сколько он всплывает. */
export const BUBBLE = { bed: 27, ask: 42, done: 54, rim: 4, tail: 24, bob: 10 };

/** Середина пузыря над предметом n×n, точки карты. */
export const bubbleAt = (b: { x: number; y: number }, n: number, bed: boolean, cell: number) => ({
  x: (b.x + n / 2) * cell,
  y: (b.y + n) * cell - (bed ? cell * 1.14 : n === 1 ? cell * 1.3 : n * cell * 1.02),
});

/** Самая верхняя точка пузыря, когда он всплыл. */
export const bubbleTop = (b: { x: number; y: number }, n: number, bed: boolean, cell: number) =>
  bubbleAt(b, n, bed, cell).y - (bed ? BUBBLE.bed : n === 1 ? BUBBLE.ask : BUBBLE.done) - BUBBLE.rim - BUBBLE.bob;

/** Предмет на карте: клетка, размер и на сколько точек карты он виден над нижним краем своих клеток и под ним. */
export interface Thing {
  x: number;
  y: number;
  n: number;
  up: number;
  down: number;
  bubble: boolean;
  bed: boolean;
}

/**
 * Рамка содержимого, точки карты: вся земля (таблички участков — внутри неё) и всё, что из неё торчит. Место под пузырь
 * считается, даже если его сейчас нет: иначе карта подпрыгивала бы, когда товар забрали.
 */
export function contentBox(cols: number, rows: number, cell: number, things: Iterable<Thing>): Box {
  const out = { x0: 0, y0: 0, x1: cols * cell, y1: rows * cell };
  for (const t of things) {
    const floor = (t.y + t.n) * cell;
    out.y0 = Math.min(out.y0, floor - t.up, t.bubble ? bubbleTop(t, t.n, t.bed, cell) : Infinity);
    out.y1 = Math.max(out.y1, floor + t.down);
  }
  return out;
}

/** Пределы левого верхнего угла карты на экране: дальше содержимое ушло бы за панель. frame — свободное место экрана. */
export function limits(frame: Box, content: Box, scale: number): Box {
  const axis = (from: number, to: number, a: number, b: number) => {
    const [max, min] = [from + AIR - a * scale, to - AIR - b * scale];
    // Карта меньше места — по середине.
    return min > max ? [(min + max) / 2, (min + max) / 2] : [min, max];
  };
  const [x0, x1] = axis(frame.x0, frame.x1, content.x0, content.x1);
  const [y0, y1] = axis(frame.y0, frame.y1, content.y0, content.y1);
  return { x0, y0, x1, y1 };
}
