// Грядка на ферме под тем же углом, что дома и деревья: земля лежит плоскостью и чуть развёрнута, спереди и справа
// видна её толщина, а растения стоят на ней в полный рост. Клетка остаётся квадратной — палец попадает как раньше.
// Рисунок один раз собирается на canvas из квадратной плитки `tiles/bed_*` (её же, видом сверху, рисует уровень).

import type Phaser from 'phaser';
import { ART, artKey, hasArt } from './art';
import { C } from './theme';

type P = readonly [number, number];

/** Углы земли в долях клетки от середины её нижнего края: слева сверху и дальше по часовой. */
const QUAD: readonly P[] = [[-0.33, -0.9], [0.49, -0.9], [0.33, -0.2], [-0.49, -0.2]];
/** Толщина земли и скругление углов, доли клетки. */
const DEEP = 0.11;
const ROUND = 0.07;
/** Растения на грядке — вдоль и поперёк плоскости (0–1); дальний ряд первым: ближние закрывают его. */
const ROWS: readonly P[] = [[0.27, 0.3], [0.75, 0.3], [0.25, 0.82], [0.73, 0.82]];

const on = ([u, v]: P): P => {
  const mix = (a: P, b: P, k: number): P => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  return mix(mix(QUAD[0], QUAD[3], v), mix(QUAD[1], QUAD[2], v), u);
};

/** Где стоят растения: точки корня в долях клетки от середины её нижнего края. */
export const BED_PLANTS: readonly P[] = ROWS.map(on);
/** Наибольшая сторона спелого растения в долях клетки. */
export const PLANT = 0.47;

/** Текстура: размер в долях клетки, где в ней нижний край клетки, и запас чёткости (зум карты, карточка магазина). */
const TEX = { w: 1.14, h: 1, base: 0.95, res: 2 } as const;
export const BED_LOOK = { scale: 1 / TEX.res, originY: TEX.base / TEX.h } as const;

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** Ключ текстуры грядки: alt — второй рисунок земли, sown — с лунками под растениями. */
export function bedKey(scene: Phaser.Scene, cell: number, alt = false, sown = false): string {
  const tile = ART.bed(false, alt);
  const art = hasArt(scene, tile);
  const key = `bed:${art ? 'art' : 'code'}:${alt ? 1 : 0}${sown ? 1 : 0}`;
  if (scene.textures.exists(key)) return key;
  const k = cell * TEX.res;
  const tex = scene.textures.createCanvas(key, Math.ceil(TEX.w * k), Math.ceil(TEX.h * k))!;
  const g = tex.getContext();
  const px = ([x, y]: P, dy = 0): [number, number] => [(x + TEX.w / 2) * k, (y + dy + TEX.base) * k];
  const slab = (dy: number) => {
    const at = QUAD.map((q) => px(q, dy));
    g.beginPath();
    g.moveTo((at[0][0] + at[1][0]) / 2, at[0][1]);
    for (let i = 1; i <= 4; i++) g.arcTo(...at[i % 4], ...at[(i + 1) % 4], ROUND * k);
    g.closePath();
  };
  g.lineJoin = 'round';
  // Тень на траве, бок земли, верх.
  g.fillStyle = 'rgba(29, 58, 18, 0.28)';
  slab(DEEP + 0.045);
  g.fill();
  g.strokeStyle = '#43250f';
  g.lineWidth = 0.045 * k;
  g.fillStyle = '#5f3519';
  for (const dy of [DEEP, DEEP * 0.5, 0]) {
    slab(dy);
    g.stroke();
    g.fill();
  }
  g.save();
  slab(0);
  g.clip();
  const [a, b, , d] = QUAD.map((q) => px(q));
  // Плитка ложится на плоскость целиком, без своей рамки по краю.
  const crop = 0.09;
  const src = art ? (scene.textures.get(artKey(tile)).getSourceImage() as HTMLImageElement) : null;
  const [w, h] = src ? [src.width, src.height] : [100, 100];
  const [iw, ih] = [w * (1 - 2 * crop), h * (1 - 2 * crop)];
  g.transform((b[0] - a[0]) / iw, (b[1] - a[1]) / iw, (d[0] - a[0]) / ih, (d[1] - a[1]) / ih, a[0], a[1]);
  if (src) g.drawImage(src, -w * crop, -h * crop);
  else {
    g.fillStyle = hex(alt ? 0x75492a : C.soil);
    g.fillRect(-w, -h, w * 3, h * 3);
    g.fillStyle = hex(C.soilDark);
    for (let i = 0; i < 4; i++) g.fillRect(-w, ih * (0.14 + i * 0.24), w * 3, ih * 0.07);
  }
  g.restore();
  // Светлая кромка по дальнему краю — земля приподнята над травой.
  g.save();
  slab(0);
  g.clip();
  slab(0.012);
  g.strokeStyle = 'rgba(196, 134, 84, 0.55)';
  g.lineWidth = 0.03 * k;
  g.stroke();
  g.restore();
  if (sown) {
    for (const q of BED_PLANTS) {
      const [x, y] = px(q);
      const hole = (ry: number, rx: number, fill: string, dy: number) => {
        g.fillStyle = fill;
        g.beginPath();
        g.ellipse(x, y + dy * k, rx * k, ry * k, 0, 0, Math.PI * 2);
        g.fill();
      };
      hole(0.055, 0.155, '#8a5530', 0.008);
      hole(0.045, 0.14, '#3a1d0b', -0.004);
    }
  }
  tex.refresh();
  return key;
}
