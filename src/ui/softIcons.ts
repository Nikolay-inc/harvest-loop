// Значки, которых на листе icons.png ещё нет, но стоят рядом с картинками в шапке: рисуются на canvas с объёмом и бликами
// и потому не выбиваются из набора. Каждый — один раз в текстуру `icon:<имя>`. Придёт картинка — addIcon возьмёт её.

import type Phaser from 'phaser';

export const SOFT_ICONS = ['cozy', 'xp', 'undo', 'restart', 'levels', 'helmet'] as const;
export type SoftIcon = (typeof SOFT_ICONS)[number];

const SIZE = 192;
const LINE = '#4a2e1b';

type C = CanvasRenderingContext2D;
const grad = (c: C, y0: number, y1: number, ...stops: string[]) => {
  const g = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
};
/** Контур и заливка одной фигуры. */
const shape = (c: C, path: Path2D, fill: string | CanvasGradient, line = 10) => {
  c.lineWidth = line;
  c.strokeStyle = LINE;
  c.lineJoin = c.lineCap = 'round';
  c.stroke(path);
  c.fillStyle = fill;
  c.fill(path);
};

/** Жёлтая стрелка в стиле «назад»: дуга и наконечник одним контуром, сверху блик. */
const arrow = (c: C, arc: Path2D, tip: Path2D, shine: Path2D) => {
  c.lineJoin = c.lineCap = 'round';
  c.strokeStyle = LINE;
  c.lineWidth = 54;
  c.stroke(arc);
  c.lineWidth = 20;
  c.stroke(tip);
  const fill = grad(c, 20, 172, '#ffe14a', '#ffb81f', '#f08a12');
  c.strokeStyle = fill;
  c.lineWidth = 34;
  c.stroke(arc);
  c.fillStyle = fill;
  c.fill(tip);
  c.strokeStyle = 'rgba(255,255,255,.75)';
  c.lineWidth = 7;
  c.stroke(shine);
};

const DRAW: Record<SoftIcon, (c: C) => void> = {
  // Домик с сердцем на стене: уют фермы.
  cozy: (c) => {
    shape(c, new Path2D('M124 34 h24 v44 h-24 z'), grad(c, 30, 80, '#d9a27a', '#a8674a'));
    shape(c, new Path2D('M38 90 L96 44 L154 90 V166 Q154 176 144 176 H48 Q38 176 38 166 Z'), grad(c, 60, 176, '#fff3d6', '#f0cf98'));
    shape(c, new Path2D('M96 14 Q101 14 106 18 L180 80 Q188 88 181 97 Q173 105 164 98 L96 42 L28 98 Q19 105 11 97 Q4 88 12 80 L86 18 Q91 14 96 14 Z'), grad(c, 14, 100, '#ff7a4d', '#c8371f'));
    c.strokeStyle = 'rgba(255,255,255,.55)';
    c.lineWidth = 6;
    c.stroke(new Path2D('M84 30 L40 67'));
    shape(c, new Path2D('M96 160 C62 136 56 122 58 108 C61 92 84 88 96 106 C108 88 131 92 134 108 C136 122 130 136 96 160 Z'), grad(c, 94, 160, '#ff6d92', '#e01e50'), 8);
    c.fillStyle = 'rgba(255,255,255,.8)';
    c.fill(new Path2D('M68 108 q3 -9 12 -8 q-1 7 -8 14 q-5 1 -4 -6 z'));
  },
  // Дугой назад, против часовой: отменить.
  undo: (c) => arrow(c, new Path2D('M66 72 H112 A42 42 0 0 1 112 156 H70'), new Path2D('M74 24 V120 L16 72 Z'), new Path2D('M84 65 H114 A46 46 0 0 1 140 76')),
  // Почти полный круг по часовой: начать заново.
  restart: (c) => arrow(c, new Path2D('M146 74 A58 58 0 1 1 96 44'), new Path2D('M92 4 V86 L142 45 Z'), new Path2D('M44 92 A54 54 0 0 1 74 53')),
  // Соломенная шляпа с красной лентой, как у пса: опыт фермера.
  xp: (c) => {
    c.translate(96, 100);
    c.rotate(-0.1);
    c.translate(-96, -100);
    shape(c, new Path2D('M96 104 C150 104 186 118 186 136 C186 156 146 168 96 168 C46 168 6 156 6 136 C6 118 42 104 96 104 Z'), grad(c, 104, 168, '#ffdf7e', '#e0982f'));
    shape(c, new Path2D('M40 134 C40 66 58 28 96 28 C134 28 152 66 152 134 C152 148 40 148 40 134 Z'), grad(c, 28, 140, '#ffe895', '#eeb045'), 9);
    shape(c, new Path2D('M41 112 C62 124 130 124 151 112 L152 134 C140 149 52 149 40 134 Z'), grad(c, 112, 146, '#f4553f', '#b9271d'), 7);
    c.strokeStyle = 'rgba(168,104,24,.5)';
    c.lineWidth = 4;
    c.stroke(new Path2D('M56 84 q40 14 80 0 M66 58 q30 11 60 0 M22 138 q10 14 34 19 M170 138 q-10 14 -34 19'));
    c.strokeStyle = 'rgba(255,255,255,.75)';
    c.lineWidth = 7;
    c.stroke(new Path2D('M66 66 q6 -20 20 -25'));
  },
  // Карта с тропинкой, звёздами и флажком: все уровни.
  levels: (c) => {
    shape(c, new Path2D('M16 54 L66 36 L126 56 L176 38 V146 L126 164 L66 144 L16 162 Z'), grad(c, 36, 164, '#fff6dc', '#efcf94'));
    c.fillStyle = 'rgba(170,110,50,.2)';
    c.fill(new Path2D('M66 36 L126 56 V164 L66 144 Z'));
    c.strokeStyle = '#c2703a';
    c.lineWidth = 9;
    c.setLineDash([3, 17]);
    c.stroke(new Path2D('M36 134 C60 96 86 146 104 108 C114 86 128 92 142 78'));
    c.setLineDash([]);
    const star = (x: number, y: number) => new Path2D(Array.from({ length: 10 }, (_, i) => ((a, r) => `${i ? 'L' : 'M'}${x + Math.cos(a) * r} ${y + Math.sin(a) * r}`)(-Math.PI / 2 + (i * Math.PI) / 5, i % 2 ? 10 : 21)).join(' ') + ' Z');
    shape(c, star(42, 92), grad(c, 72, 112, '#ffe57a', '#ffb81f'), 7);
    shape(c, star(94, 78), grad(c, 58, 98, '#ffe57a', '#ffb81f'), 7);
    shape(c, new Path2D('M140 14 h9 v72 h-9 z'), '#c98a4a', 8);
    shape(c, new Path2D('M149 16 L186 32 L149 50 Z'), grad(c, 16, 50, '#ff6b4a', '#d42a1c'), 8);
  },
  // Строительная каска.
  helmet: (c) => {
    shape(c, new Path2D('M30 126 C30 70 58 38 96 38 C134 38 162 70 162 126 Z'), grad(c, 38, 130, '#ffe45c', '#f5a81c'));
    shape(c, new Path2D('M80 34 Q80 26 88 26 H104 Q112 26 112 34 V122 H80 Z'), grad(c, 26, 122, '#fff08a', '#ffc02c'), 8);
    shape(c, new Path2D('M20 122 H172 Q184 122 184 134 Q184 148 170 148 H22 Q8 148 8 134 Q8 122 20 122 Z'), grad(c, 122, 148, '#ffdf55', '#e8951a'));
    c.strokeStyle = 'rgba(255,255,255,.8)';
    c.lineWidth = 7;
    c.stroke(new Path2D('M48 100 q6 -28 24 -40'));
  },
};

/** Ключ готовой текстуры значка. */
export function softIcon(scene: Phaser.Scene, name: SoftIcon): string {
  const key = `icon:${name}`;
  if (!scene.textures.exists(key)) {
    const tex = scene.textures.createCanvas(key, SIZE, SIZE)!;
    DRAW[name](tex.getContext());
    tex.refresh();
  }
  return key;
}
export const isSoft = (name: string): name is SoftIcon => (SOFT_ICONS as readonly string[]).includes(name);
