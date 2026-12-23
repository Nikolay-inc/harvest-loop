// Открытие сундука: вся сцена — функция времени, поэтому без обрывов и её можно ускорить с любого места.
// Без Phaser — тест tests/chestTime.test.ts, картинка — chestScene.ts.

/** Моменты сцены, мс. */
export const CHEST_T = {
  /** Прилетел сверху и коснулся земли. */
  land: 380,
  /** Пружинка затихла — начинается тряска 0,8 с. */
  shake: 620,
  /** Тряска кончилась — подпрыгивает. */
  open: 1420,
  /** На подъёме прыжка закрытый сундук сменяется открытым. */
  swap: 1500,
  /** Прыжок закончился. */
  rest: 1680,
  /** Первая награда вылетает; следующие — с шагом. */
  loot: 1540,
  step: 150,
  fly: 420,
  /** Отскок в слоте и накрутка числа. */
  count: 260,
} as const;
/** Тап доводит сцену до конца за столько мс. */
export const SKIP_MS = 300;
/** Откуда падает, точек раскладки. */
export const DROP = 1150;

/** Когда всё на месте и появляется «Забрать». */
export const chestEnd = (n: number) => CHEST_T.loot + CHEST_T.step * Math.max(0, n - 1) + CHEST_T.fly + CHEST_T.count;

export interface ChestPose {
  y: number;
  sx: number;
  sy: number;
  /** Градусы. */
  angle: number;
  open: boolean;
  /** Сила тряски 0…1. */
  shake: number;
}

const part = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));

export function chestPose(t: number): ChestPose {
  const T = CHEST_T;
  const p: ChestPose = { y: 0, sx: 1, sy: 1, angle: 0, open: t >= T.swap, shake: 0 };
  const stretch = (k: number) => {
    p.sx -= k * 0.8;
    p.sy += k;
  };
  if (t < T.land) {
    const k = Math.max(0, t) / T.land;
    p.y = -DROP * (1 - k * k);
    stretch(0.1 * Math.sin(Math.PI * k));
  } else if (t < T.shake) {
    const k = part(t, T.land, T.shake);
    stretch(-0.3 * Math.sin(Math.PI * 2.5 * k) * Math.exp(-2.4 * k) * (1 - k));
  } else if (t < T.open) {
    const k = part(t, T.shake, T.open);
    // Нарастает и чаще (до 10 раз в секунду — на 60 кадрах ещё не рябит), перед самым открытием замирает.
    p.shake = k * k * Math.min(1, (1 - k) / 0.1);
    const phase = Math.PI * 2 * (2.5 * k + 3 * k * k);
    p.angle = 7 * p.shake * Math.sin(phase);
    stretch(0.09 * p.shake * Math.sin(phase * 0.5));
  } else if (t < T.rest) {
    const k = Math.sin(Math.PI * part(t, T.open, T.rest));
    p.y = -50 * k;
    p.sx += 0.15 * k;
    p.sy += 0.15 * k;
  }
  return p;
}

/** Награда i: fly — доля полёта (меньше 0 — ещё в сундуке), hop — отскок в слоте, count — накрутка числа. */
export function lootPose(t: number, i: number): { fly: number; hop: number; count: number } {
  const from = CHEST_T.loot + CHEST_T.step * i;
  const landed = part(t, from + CHEST_T.fly, from + CHEST_T.fly + CHEST_T.count);
  const k = part(t, from, from + CHEST_T.fly);
  return { fly: t < from ? -1 : 1 - (1 - k) ** 2, hop: Math.sin(Math.PI * landed), count: 1 - (1 - landed) ** 2 };
}
