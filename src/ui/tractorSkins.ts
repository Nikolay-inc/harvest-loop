// Модели тракторов из коллекции (этап 6.2): детали рисуются на canvas поверх обычного трактора и прицепа — картинки
// с листа или рисунка кодом, поэтому цвет кузова и значок культуры остаются видны. Готовая текстура — одна на модель
// и культуру: `skin:<модель>:<культура>:<звено>`. Координаты деталей — точки картинки (трактор 169×223, прицеп 156×203).

import Phaser from 'phaser';
import type { TractorId } from '../data/tractors';
import { ART, artKey, hasArt, type Crop } from './art';
import { drawTractor, drawTrailer } from './levelArt';

type Kind = 'tractor' | 'trailer';
type Ctx = CanvasRenderingContext2D;

const SIZE: Record<Kind, [number, number]> = { tractor: [169, 223], trailer: [156, 203] };
/** Поля вокруг картинки: большие колёса и крылья выходят за её край. */
export const SKIN_PAD = 22;
const SCALE = 1.5;
const LINE = '#3a2113';

// ── Кисти ─────────────────────────────────────────────────────────────────────────────────────────────────────

function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}
/** Заливка с бликом слева сверху и тёмный контур. */
function paint(c: Ctx, x: number, y: number, w: number, h: number, light: string, dark: string, lw = 4) {
  const g = c.createLinearGradient(x, y, x + w * 0.6, y + h);
  g.addColorStop(0, light);
  g.addColorStop(1, dark);
  c.fillStyle = g;
  c.fill();
  c.lineWidth = lw;
  c.strokeStyle = LINE;
  c.stroke();
}
function box(c: Ctx, x: number, y: number, w: number, h: number, r: number, light: string, dark = light, lw = 4) {
  rr(c, x, y, w, h, r);
  paint(c, x, y, w, h, light, dark, lw);
}
function disc(c: Ctx, x: number, y: number, r: number, light: string, dark = light, lw = 4) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  const g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, light);
  g.addColorStop(1, dark);
  c.fillStyle = g;
  c.fill();
  c.lineWidth = lw;
  c.strokeStyle = LINE;
  c.stroke();
}
function gloss(c: Ctx, x: number, y: number, w: number, h: number, a = 0.45) {
  c.fillStyle = `rgba(255,255,255,${a})`;
  rr(c, x, y, w, h, Math.min(w, h) / 2);
  c.fill();
}
function clipped(c: Ctx, path: () => void, draw: () => void) {
  c.save();
  path();
  c.clip();
  draw();
  c.restore();
}
/** Шина с протектором «ёлочкой»; rim — цвет диска по внешнему краю. */
function tyre(c: Ctx, x: number, y: number, w: number, h: number, light = '#7b6257', dark = '#3d2c26', rim?: string) {
  box(c, x, y, w, h, w * 0.36, light, dark);
  clipped(c, () => rr(c, x, y, w, h, w * 0.36), () => {
    c.strokeStyle = 'rgba(30,18,12,.55)';
    c.lineWidth = Math.max(3, h * 0.045);
    for (let yy = y - w * 0.3; yy < y + h + w * 0.3; yy += h * 0.15) {
      c.beginPath();
      c.moveTo(x, yy + w * 0.32);
      c.lineTo(x + w / 2, yy);
      c.lineTo(x + w, yy + w * 0.32);
      c.stroke();
    }
    if (rim) {
      c.fillStyle = rim;
      c.fillRect(x < 78 ? x + 2 : x + w - 8, y + h * 0.18, 6, h * 0.64);
    }
  });
}
/** Гусеница: длинная лента с поперечными траками. */
function track(c: Ctx, x: number, y: number, w: number, h: number) {
  box(c, x, y, w, h, w * 0.45, '#8b8f94', '#4a4e54');
  clipped(c, () => rr(c, x, y, w, h, w * 0.45), () => {
    c.strokeStyle = 'rgba(35,28,26,.75)';
    c.lineWidth = 3.5;
    for (let yy = y + 9; yy < y + h; yy += 13) {
      c.beginPath();
      c.moveTo(x, yy);
      c.lineTo(x + w, yy);
      c.stroke();
    }
  });
  rr(c, x + w * 0.32, y + 10, w * 0.36, h - 20, w * 0.18);
  c.fillStyle = 'rgba(40,34,32,.5)';
  c.fill();
}
/** Крыша кабины: место картинки 48…121 × 96…168. */
const roof = (c: Ctx, light: string, dark: string, r = 13) => box(c, 47, 95, 75, 75, r, light, dark);
const both = (c: Ctx, w: number, draw: (c: Ctx) => void) => {
  draw(c);
  c.save();
  c.translate(w, 0);
  c.scale(-1, 1);
  draw(c);
  c.restore();
};
const lamp = (c: Ctx, x: number, y: number, r: number, color = '#ffd64a') => disc(c, x, y, r, '#fffbe0', color, 3.5);
function flower(c: Ctx, x: number, y: number, r: number, color: string) {
  c.fillStyle = color;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
    c.beginPath();
    c.arc(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.5, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = '#ffd23f';
  c.beginPath();
  c.arc(x, y, r * 0.38, 0, Math.PI * 2);
  c.fill();
}

// ── Модели ────────────────────────────────────────────────────────────────────────────────────────────────────

interface Skin {
  /** Масштаб самой картинки (мини-трактор меньше). */
  k?: number;
  over: (c: Ctx) => void;
  /** Прицеп: колёса и кант кузова (середина с грузом остаётся открытой). */
  trailer: (c: Ctx) => void;
}

/** Уголки и полосы на бортах прицепа. */
function corners(c: Ctx, light: string, dark: string) {
  both(c, 156, (c) => {
    box(c, 25, 38, 26, 15, 6, light, dark, 3);
    box(c, 25, 184, 26, 15, 6, light, dark, 3);
  });
}
const wheels = (c: Ctx, draw: (c: Ctx) => void) => both(c, 156, draw);

const SKINS: Record<Exclude<TractorId, 'classic'>, Skin> = {
  // Ретро: полосатый тент с фестонами, высокая труба, большие латунные фары, белые боковины шин.
  retro: {
    over: (c) => {
      both(c, 169, (c) => {
        tyre(c, 1, 102, 43, 98, '#7b6257', '#3d2c26', '#fff3dc');
        lamp(c, 38, 18, 15, '#e0a02a');
      });
      clipped(c, () => rr(c, 40, 92, 89, 84, 10), () => {
        for (let i = 0; i < 7; i++) {
          c.fillStyle = i % 2 ? '#fff6e4' : '#e2503f';
          c.fillRect(40 + i * 12.8, 90, 13, 90);
        }
        c.fillStyle = 'rgba(90,40,20,.18)';
        c.fillRect(40, 152, 89, 30);
      });
      rr(c, 40, 92, 89, 84, 10);
      c.lineWidth = 4;
      c.strokeStyle = LINE;
      c.stroke();
      gloss(c, 46, 97, 77, 7, 0.5);
      disc(c, 116, 60, 12, '#ffe08a', '#b87a1c');
      disc(c, 116, 60, 6, '#4a3a30', '#1f1611', 2);
    },
    trailer: (c) => {
      wheels(c, (c) => tyre(c, 1, 78, 27, 95, '#7b6257', '#3d2c26', '#fff3dc'));
      corners(c, '#fff6e4', '#e8c98f');
    },
  },
  // Мини: маленький, с круглой крышей в горошек.
  mini: {
    k: 0.84,
    over: (c) => {
      disc(c, 84.5, 132, 45, '#ff8d7a', '#d8352c');
      c.fillStyle = '#fff8ea';
      for (const [x, y, r] of [[84, 131, 11], [62, 116, 7], [106, 115, 7], [61, 147, 6], [107, 148, 7], [85, 163, 6], [84, 100, 6]]) {
        c.beginPath();
        c.arc(x, y, r, 0, Math.PI * 2);
        c.fill();
      }
      gloss(c, 58, 97, 26, 8, 0.4);
    },
    trailer: (c) => corners(c, '#ff8d7a', '#d8352c'),
  },
  // Гусеничный: две ленты вместо колёс, стальная крыша с люком.
  crawler: {
    over: (c) => {
      both(c, 169, (c) => track(c, 0, 20, 43, 186));
      roof(c, '#c9ced4', '#7f868e', 8);
      disc(c, 84.5, 132, 21, '#e6eaee', '#8f969e');
      c.fillStyle = '#5b6168';
      for (const [x, y] of [[56, 104], [113, 104], [56, 161], [113, 161]]) {
        c.beginPath();
        c.arc(x, y, 3.4, 0, Math.PI * 2);
        c.fill();
      }
    },
    trailer: (c) => {
      wheels(c, (c) => track(c, 0, 58, 28, 128));
      corners(c, '#c9ced4', '#7f868e');
    },
  },
  // Гоночный: белые полосы, номер на крыше, антикрыло, гладкие широкие шины.
  racer: {
    over: (c) => {
      both(c, 169, (c) => {
        box(c, -4, 104, 47, 92, 13, '#5a5a60', '#1f1f24');
        c.fillStyle = '#ffd23f';
        c.fillRect(-1, 124, 5, 52);
        box(c, 10, 28, 32, 54, 11, '#5a5a60', '#1f1f24');
        c.fillStyle = '#ffffff';
        c.fillRect(52, 17, 8, 60);
      });
      roof(c, '#ffffff', '#cfd6de', 20);
      disc(c, 84.5, 132, 25, '#ff6a5a', '#c9252c');
      c.fillStyle = '#ffffff';
      c.font = '900 38px Nunito, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('7', 84, 134);
      box(c, 18, 178, 133, 19, 7, '#ff6a5a', '#c9252c');
      gloss(c, 26, 181, 117, 5, 0.5);
    },
    trailer: (c) => {
      wheels(c, (c) => {
        box(c, -2, 80, 30, 92, 11, '#5a5a60', '#1f1f24');
        c.fillStyle = '#ffd23f';
        c.fillRect(1, 100, 4, 52);
      });
      corners(c, '#ffffff', '#cfd6de');
    },
  },
  // Красный (стартовый набор): алые крылья и крыша с золотой звездой, хромированная решётка и трубы.
  red: {
    over: (c) => {
      both(c, 169, (c) => {
        box(c, -3, 100, 44, 98, 14, '#ff7a66', '#b81d1d');
        gloss(c, 4, 108, 8, 74, 0.45);
        box(c, 12, 30, 29, 50, 10, '#ff7a66', '#b81d1d');
        box(c, 44, 44, 11, 46, 5, '#ffffff', '#9aa4ae', 3);
        lamp(c, 40, 17, 14);
      });
      for (let i = 0; i < 4; i++) box(c, 62 + i * 12, 10, 8, 26, 3, '#ffffff', '#a9b3bd', 2.5);
      roof(c, '#ff6a55', '#b81d1d', 16);
      gloss(c, 55, 101, 58, 7, 0.55);
      c.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
        const r = i % 2 ? 12 : 27;
        c.lineTo(84.5 + Math.cos(a) * r, 136 + Math.sin(a) * r);
      }
      c.closePath();
      paint(c, 58, 108, 54, 54, '#fff0a0', '#f2a516');
    },
    trailer: (c) => {
      wheels(c, (c) => {
        box(c, -2, 74, 30, 100, 12, '#ff7a66', '#b81d1d');
        gloss(c, 3, 84, 6, 76, 0.4);
      });
      corners(c, '#fff0a0', '#f2a516');
    },
  },
  // Ярмарочный («Рынок»): полосатый тент вместо крыши, флажки по бокам, корзины яблок на крыльях.
  fair: {
    over: (c) => {
      both(c, 169, (c) => {
        box(c, 0, 104, 42, 90, 13, '#8a6a52', '#4e372a');
        box(c, 11, 34, 32, 40, 10, '#e5b070', '#a8642c');
        for (const [x, y] of [[21, 45], [33, 45], [27, 57], [21, 66], [33, 66]]) disc(c, x, y, 7, '#ff7a66', '#d02a2a', 2);
      });
      clipped(c, () => rr(c, 38, 88, 93, 92, 14), () => {
        for (let i = 0; i < 6; i++) {
          c.fillStyle = i % 2 ? '#fff8ec' : '#3b78e0';
          c.fillRect(38 + i * 15.5, 88, 16, 92);
        }
      });
      rr(c, 38, 88, 93, 92, 14);
      c.lineWidth = 4;
      c.strokeStyle = LINE;
      c.stroke();
      gloss(c, 46, 94, 77, 7, 0.55);
      disc(c, 84.5, 134, 13, '#fff0a0', '#f2a516');
    },
    trailer: (c) => {
      wheels(c, (c) => box(c, 0, 78, 27, 92, 12, '#8a6a52', '#4e372a'));
      corners(c, '#fff8ec', '#3b78e0');
    },
  },
  // Электро: солнечная панель, молнии на крыльях, зелёные огни.
  electro: {
    over: (c) => {
      box(c, 41, 91, 87, 84, 9, '#eef4f8', '#b7c6d2');
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) box(c, 47 + i * 25.5, 97 + j * 24.5, 23.5, 22.5, 3, '#5fa8f0', '#1c4f9e', 2);
      c.save();
      c.globalAlpha = 0.35;
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.moveTo(47, 142);
      c.lineTo(92, 97);
      c.lineTo(108, 97);
      c.lineTo(47, 158);
      c.fill();
      c.restore();
      both(c, 169, (c) => {
        lamp(c, 40, 20, 12, '#4fe08a');
        c.beginPath();
        for (const [i, [x, y]] of [[34, 112], [22, 138], [31, 138], [26, 162], [41, 131], [32, 131], [38, 112]].entries()) c[i ? 'lineTo' : 'moveTo'](x, y);
        c.closePath();
        paint(c, 22, 112, 20, 50, '#fff8b0', '#ffd21f', 3);
      });
    },
    trailer: (c) => {
      corners(c, '#eef4f8', '#b7c6d2');
      both(c, 156, (c) => lamp(c, 34, 191, 8, '#4fe08a'));
    },
  },
  // Пчёлка: жёлто-чёрная полосатая крыша, прозрачные крылья, усики.
  bee: {
    over: (c) => {
      both(c, 169, (c) => {
        c.beginPath();
        c.ellipse(16, 128, 38, 22, 0.55, 0, Math.PI * 2);
        c.fillStyle = 'rgba(226,246,255,.88)';
        c.fill();
        c.lineWidth = 3.5;
        c.strokeStyle = LINE;
        c.stroke();
        c.beginPath();
        c.ellipse(14, 126, 24, 11, 0.55, 0, Math.PI * 2);
        c.strokeStyle = 'rgba(90,150,190,.6)';
        c.lineWidth = 2.5;
        c.stroke();
        c.beginPath();
        c.moveTo(62, 6);
        c.quadraticCurveTo(48, -2, 44, -12);
        c.lineWidth = 5;
        c.strokeStyle = LINE;
        c.stroke();
        disc(c, 43, -12, 6, '#ffe26a', '#f0ac1c', 3);
      });
      const oval = () => {
        c.beginPath();
        c.ellipse(84.5, 134, 40, 45, 0, 0, Math.PI * 2);
      };
      oval();
      paint(c, 45, 89, 80, 90, '#ffe46b', '#f3ab17');
      clipped(c, oval, () => {
        c.fillStyle = '#3a2a22';
        for (const y of [106, 130, 154]) c.fillRect(40, y, 90, 12);
      });
      oval();
      c.lineWidth = 4;
      c.strokeStyle = LINE;
      c.stroke();
      gloss(c, 58, 96, 24, 8, 0.6);
    },
    trailer: (c) => {
      both(c, 156, (c) => {
        for (const [i, y] of [48, 72, 96, 120, 144, 168].entries()) {
          c.fillStyle = i % 2 ? '#ffd23f' : '#3a2a22';
          c.fillRect(30, y, 9, 22);
        }
      });
      corners(c, '#ffe46b', '#f3ab17');
    },
  },
  // Паровой: медная крыша с заклёпками, толстая труба, чугунные колёса с ободом, латунные обручи.
  steam: {
    over: (c) => {
      both(c, 169, (c) => {
        tyre(c, 0, 98, 45, 106, '#8d7a6c', '#2e2622', '#d98a3c');
        box(c, 46, 74, 14, 9, 3, '#ffe08a', '#b87a1c', 3);
        box(c, 46, 5, 14, 9, 3, '#ffe08a', '#b87a1c', 3);
      });
      roof(c, '#f0a566', '#a04f22', 8);
      box(c, 55, 103, 59, 59, 5, '#d9813f', '#b35f2b', 2.5);
      c.fillStyle = '#ffd9a0';
      for (const [x, y] of [[52, 100], [84, 99], [117, 100], [52, 132], [117, 132], [52, 165], [84, 166], [117, 165]]) {
        c.beginPath();
        c.arc(x, y, 2.6, 0, Math.PI * 2);
        c.fill();
      }
      disc(c, 116, 62, 17, '#6b6460', '#26201d');
      disc(c, 116, 62, 11, '#ffe08a', '#b87a1c', 2.5);
      disc(c, 116, 62, 7, '#3b302a', '#0f0b09', 2);
    },
    trailer: (c) => {
      wheels(c, (c) => tyre(c, 0, 76, 28, 100, '#8d7a6c', '#2e2622', '#d98a3c'));
      corners(c, '#ffe08a', '#b87a1c');
    },
  },
  // Цветочный: сад на крыше, цветы у фар и на бортах.
  flower: {
    over: (c) => {
      roof(c, '#a8e06a', '#4f9a34', 16);
      c.fillStyle = 'rgba(48,110,34,.5)';
      for (const [x, y] of [[62, 108], [98, 120], [70, 140], [106, 152], [88, 104], [58, 158]]) {
        c.beginPath();
        c.arc(x, y, 7, 0, Math.PI * 2);
        c.fill();
      }
      for (const [x, y, r, col] of [[64, 113, 13, '#ff8fb8'], [101, 111, 12, '#ffffff'], [84, 134, 15, '#c58bff'], [62, 152, 12, '#ffffff'], [106, 151, 13, '#ff7d6b']] as const) flower(c, x, y, r, col);
      both(c, 169, (c) => {
        flower(c, 38, 20, 16, '#ff8fb8');
        flower(c, 31, 126, 11, '#ffffff');
        flower(c, 34, 152, 11, '#ffd0e2');
      });
    },
    trailer: (c) =>
      both(c, 156, (c) => {
        for (const [i, y] of [48, 80, 112, 144, 176, 194].entries()) flower(c, 35, y, 11, ['#ff8fb8', '#ffffff', '#c58bff'][i % 3]);
      }),
  },
  // Погрузчик: ковш с зубьями впереди, стрелы вдоль капота, проблесковый маячок.
  loader: {
    over: (c) => {
      both(c, 169, (c) => {
        box(c, 31, 6, 13, 96, 5, '#ffd95a', '#e09a12');
        disc(c, 37.5, 92, 6, '#e6eaee', '#80868c', 3);
      });
      box(c, 8, -12, 153, 27, 7, '#ffd95a', '#e09a12');
      box(c, 16, -5, 137, 12, 4, '#b98018', '#8a5c10', 2.5);
      for (let i = 0; i < 7; i++) box(c, 15 + i * 20.5, -20, 11, 12, 3, '#eef1f4', '#9aa1a8', 2.5);
      roof(c, '#ffe58a', '#eeb02a', 8);
      for (let i = 0; i < 4; i++) {
        c.fillStyle = 'rgba(58,33,19,.85)';
        c.beginPath();
        c.moveTo(52 + i * 17, 166);
        c.lineTo(61 + i * 17, 166);
        c.lineTo(69 + i * 17, 152);
        c.lineTo(60 + i * 17, 152);
        c.fill();
      }
      disc(c, 84.5, 124, 14, '#ffd0a0', '#ff7a1a');
      gloss(c, 78, 114, 9, 6, 0.8);
    },
    trailer: (c) => {
      both(c, 156, (c) => box(c, 27, 64, 11, 112, 4, '#ffd95a', '#e09a12', 3));
      corners(c, '#ffd95a', '#e09a12');
    },
  },
  // Монстр-трак: огромные колёса, люстра фар на крыше, хромированный бампер.
  monster: {
    over: (c) => {
      both(c, 169, (c) => {
        tyre(c, -20, 92, 50, 118, '#6d5a52', '#2a1f1b', '#dfe4e8');
        tyre(c, -10, 4, 44, 80, '#6d5a52', '#2a1f1b', '#dfe4e8');
      });
      box(c, 42, 97, 85, 17, 6, '#e6eaee', '#8f969e');
      for (let i = 0; i < 4; i++) lamp(c, 54 + i * 20.3, 105.5, 8);
      c.fillStyle = '#ff7a1a';
      c.beginPath();
      for (const [i, [x, y]] of [[84, 122], [94, 138], [104, 132], [100, 158], [69, 158], [65, 132], [75, 138]].entries()) c[i ? 'lineTo' : 'moveTo'](x, y);
      c.fill();
      c.fillStyle = '#ffd23f';
      c.beginPath();
      for (const [i, [x, y]] of [[84, 138], [92, 156], [77, 156]].entries()) c[i ? 'lineTo' : 'moveTo'](x, y);
      c.fill();
    },
    trailer: (c) => {
      wheels(c, (c) => tyre(c, -16, 62, 40, 122, '#6d5a52', '#2a1f1b', '#dfe4e8'));
      corners(c, '#e6eaee', '#8f969e');
    },
  },
  // Золотой: золотая крыша с короной, золотые диски, фары и отделка.
  gold: {
    over: (c) => {
      both(c, 169, (c) => {
        tyre(c, 1, 102, 43, 98, '#8a6a4a', '#4a3020', '#ffd84a');
        box(c, 47, 6, 9, 72, 4, '#fff2a8', '#e0a01a', 3);
        lamp(c, 39, 19, 14, '#ffc21f');
      });
      roof(c, '#fff3a6', '#e09a12', 14);
      box(c, 54, 102, 61, 61, 9, '#ffe06a', '#f0ae22', 2.5);
      c.beginPath();
      for (const [i, [x, y]] of [[62, 148], [58, 116], [73, 130], [84.5, 109], [96, 130], [111, 116], [107, 148]].entries()) c[i ? 'lineTo' : 'moveTo'](x, y);
      c.closePath();
      paint(c, 58, 109, 54, 40, '#fffbe0', '#ffc832', 3.5);
      disc(c, 84.5, 139, 5, '#ff8a9a', '#d8203c', 2);
      disc(c, 70, 140, 4, '#8fd0ff', '#2a7ad8', 2);
      disc(c, 99, 140, 4, '#8fd0ff', '#2a7ad8', 2);
      gloss(c, 54, 99, 30, 5, 0.8);
      box(c, 50, 176, 69, 12, 5, '#fff2a8', '#e0a01a', 3);
    },
    trailer: (c) => {
      wheels(c, (c) => tyre(c, 1, 78, 27, 95, '#8a6a4a', '#4a3020', '#ffd84a'));
      both(c, 156, (c) => box(c, 29, 50, 9, 136, 4, '#fff2a8', '#e0a01a', 3));
      corners(c, '#fff3a6', '#e09a12');
    },
  },
};

/** Картинка звена без деталей: с листа или нарисованная кодом. */
function source(scene: Phaser.Scene, kind: Kind, crop: Crop): CanvasImageSource {
  const name = kind === 'tractor' ? ART.tractor(crop) : ART.trailer(crop);
  if (hasArt(scene, name)) return scene.textures.get(artKey(name)).getSourceImage() as HTMLImageElement;
  const key = `skinbase:${kind}:${crop}`;
  if (!scene.textures.exists(key)) {
    const c = 240;
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.translateCanvas(c * 0.5, c * (kind === 'tractor' ? 0.52 : 0.62));
    if (kind === 'tractor') drawTractor(g, crop, c);
    else drawTrailer(g, crop, c, 0);
    g.generateTexture(key, c, c * (kind === 'tractor' ? 0.98 : 1.06));
    g.destroy();
  }
  return scene.textures.get(key).getSourceImage() as HTMLCanvasElement;
}

/** Ключ текстуры звена в этой модели; размер — картинка с полями SKIN_PAD. */
export function skinTexture(scene: Phaser.Scene, id: TractorId, crop: Crop, kind: Kind): string {
  const key = `skin:${id}:${crop}:${kind}:${hasArt(scene, ART.tractor(crop)) ? 'art' : 'code'}`;
  if (scene.textures.exists(key)) return key;
  const [w, h] = SIZE[kind];
  const tex = scene.textures.createCanvas(key, Math.ceil((w + 2 * SKIN_PAD) * SCALE), Math.ceil((h + 2 * SKIN_PAD) * SCALE))!;
  const c = tex.getContext();
  const s = id === 'classic' ? null : SKINS[id];
  c.imageSmoothingQuality = 'high';
  c.lineJoin = 'round';
  c.scale(SCALE, SCALE);
  c.translate(SKIN_PAD, SKIN_PAD);
  // Маленький трактор прижат к прицепу: сцепки соединяются.
  const k = kind === 'tractor' ? s?.k ?? 1 : 1;
  c.translate((w * (1 - k)) / 2, h * (1 - k));
  c.scale(k, k);
  c.drawImage(source(scene, kind, crop), 0, 0, w, h);
  if (kind === 'tractor') s?.over(c);
  else s?.trailer(c);
  tex.refresh();
  return key;
}

/** Звено в модели: height — высота самой картинки без полей. */
export function addSkin(scene: Phaser.Scene, id: TractorId, crop: Crop, kind: Kind, height: number): Phaser.GameObjects.Image {
  const [, h] = SIZE[kind];
  return scene.add.image(0, 0, skinTexture(scene, id, crop, kind)).setScale(height / h / SCALE);
}
