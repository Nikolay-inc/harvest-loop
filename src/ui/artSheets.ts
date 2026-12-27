// Листы картинок (этап 1Б.1): art-src/manifest.json — таблица из docs/ART.md. Её читают и нарезка (scripts/art.ts),
// и игра (какие картинки ждать, экран ?art=preview), и тест сверяет её с docs/ART.md.

import manifest from '../../art-src/manifest.json';

export type SheetKind = 'reference' | 'single' | 'sprites';

export interface ArtSheet {
  /** Имя файла в art-src/. */
  file: string;
  /** reference — ключевой кадр (не режется), single — картинка целиком, sprites — лист объектов. */
  kind: SheetKind;
  /** Папка в public/art/. */
  folder?: string;
  /** Имена объектов по порядку на листе. */
  names?: string[];
  /** Сетка листа: колонки × ряды. */
  grid?: [number, number];
  /** Наибольшая сторона в игре, px. */
  size?: number;
  /** Лист на белом фоне с мягкими тенями под объектами: тень становится полупрозрачной. */
  shadow?: boolean;
  /** Тень зеленоватая (трава отсвечивает на белое). */
  green?: boolean;
  /** Лист на белом фоне: белые просветы внутри объектов (между стойками) — тоже фон. */
  holes?: boolean;
  /** Просвет — белое пятно не меньше стольких px листа (без этого — только крупные). */
  hole?: number;
  /** Тень бывает только ниже этой доли высоты объекта: белые цветы и камень выше неё не трогаются. */
  ground?: number;
  /** Своя доля `ground` у отдельных объектов (белый борт чаши, низкие цветы). */
  grounds?: Record<string, number>;
  /** Ширина светлой каймы у края, px листа (обычно 7): у светлой шерсти — уже. */
  fringe?: number;
  /** В этих объектах просветов нет: белое внутри — краска (плафоны, циферблат). */
  solid?: string[];
  /** Предмет в сиянии на белом: keep — сияние прозрачным слоем, drop — убрать его вместе с искрами (мелкие значки). */
  glow?: 'keep' | 'drop';
  /** У этих объектов убрать траву под ними (машина ездит по дороге). */
  noGrass?: string[];
  /** Кадры одного движения: линии земли убираются, кадры выравниваются по лапам в одинаковых рамках. */
  frames?: boolean;
  /** Эти объекты нужны ещё и крупно: вторая картинка «имя_big» с такой наибольшей стороной. */
  big?: Record<string, number>;
}

export const ART_SHEETS: readonly ArtSheet[] = manifest.sheets as ArtSheet[];

/** Имена картинок листа: «папка/имя» (как путь в public/art/ без расширения). */
export const sheetArtNames = (s: ArtSheet): string[] => (s.kind === 'reference' ? [] : (s.names ?? []).map((n) => `${s.folder}/${n}`));

/** Все картинки, которых ждёт игра, по порядку листов. */
export const EXPECTED_ART: readonly string[] = ART_SHEETS.flatMap((s) => [...sheetArtNames(s), ...Object.keys(s.big ?? {}).map((n) => `${s.folder}/${n}_big`)]);
