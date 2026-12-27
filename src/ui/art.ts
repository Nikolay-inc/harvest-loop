// Рисованная графика (этап 1Б.1): картинки из public/art/ поверх графики в коде, по образцу Tinker Stack.
//
// Список файлов — `virtual:art-manifest` (scripts/artPlugin.ts): игра знает только то, что реально лежит в папке.
// Ключ текстуры — `art:` + путь без расширения («art:crops/carrot»); имена — папка/имя из art-src/manifest.json
// (таблица docs/ART.md). Нет картинки — этот элемент рисуется кодом (UI-кит src/ui/kit.ts).
// Режимы: `?art=code` — вся графика кодом (для сравнения); `?art=preview` — экран со всем нарезанным. Если хоть одна
// картинка не загрузилась — дальше вся игра кодом, в аналитику уходит `art_fallback` (смешанного вида нет).

import type Phaser from 'phaser';
import files from 'virtual:art-manifest';
import { track } from '../analytics';
import { def, type ItemType, type Seed } from '../data/buildings';
import boxes from './artBox.json';

export interface ArtFile {
  /** Путь от public/art/ с расширением. */
  p: string;
  /** Размер, байт. */
  b: number;
}

export type ArtMode = 'art' | 'code';
/** Почему графика кодом: флаг в адресе, картинок нет, картинка не загрузилась. */
export type ArtReason = 'flag' | 'empty' | 'load_error';

const EXT = /\.(png|webp|jpe?g)$/i;

/** Имя картинки (папка/имя без расширения) по пути файла. */
export const artName = (path: string) => path.replace(EXT, '');
/** Ключ текстуры картинки. */
export const artKey = (name: string) => `art:${name}`;
/** Непрозрачная часть картинки фермы в долях сторон [слева, сверху, справа, снизу], без тени (считает npm run art). */
export const artBox = (name: string) => ((boxes as Record<string, number[]>)[name] ?? [0, 0, 1, 1]) as [number, number, number, number];

/** Культуры: шесть цветов поездов (docs/ART.md, бриф стиля). */
export const CROPS = ['carrot', 'cabbage', 'wheat', 'tomato', 'eggplant', 'blueberry'] as const;
export type Crop = (typeof CROPS)[number];
/** Культура поездов — рисует drawCrop; остальные растут только на ферме и рисуются в goodArt.ts. */
export const isTrainCrop = (g: string): g is Crop => (CROPS as readonly string[]).includes(g);

/** Животные с листов animals.png, animals_new.png и animals_long.png: у каждого поза «стоит» и «ест». */
export const ANIMALS = ['hen', 'cow', 'sheep', 'pig', 'duck', 'goat', 'rabbit', 'alpaca', 'ostrich'] as const;
export type Animal = (typeof ANIMALS)[number];

/** Элементы интерфейса с листа ui.png. */
export const UI_PARTS = ['btn_green', 'btn_orange', 'btn_cream', 'btn_round', 'btn_close', 'panel_wood', 'window_cream', 'ribbon', 'plaque', 'bar_empty', 'bar_fill', 'star_on', 'star_off', 'hand'] as const;
/** Элементы, которых на листе ещё нет (docs/ART-TODO.md): рисуются кодом или из соседних картинок. */
export const UI_TODO = ['btn_round_green'] as const;
export type UiPart = (typeof UI_PARTS)[number] | (typeof UI_TODO)[number];

/** Значки с листов icons.png, icons_extra.png и icons_tools.png и картинки задания 6 (клевер, золотой сундук, пропуск). */
export const ICONS = ['coin', 'harvest', 'heart', 'star', 'chest', 'chest_open', 'tow', 'shed_plus', 'turn', 'moves', 'lock', 'gear', 'shop', 'garage', 'quests', 'back', 'gem', 'gems_s', 'gems_m', 'gems_l', 'chest_gold', 'chest_gold_open', 'pass_icon', 'pass_premium', 'pass_point', 'build', 'check', 'crate', 'level', 'store',
  'tool_sickle', 'seed_bag', 'calendar', 'gift', 'video', 'noads', 'noroad', 'undo', 'restart', 'cozy', 'xp',
  'offer_s', 'offer_m', 'offer_l', 'offer_timer', 'levels', 'helmet'] as const;
/** Значки, которых на листе ещё нет (docs/ART-TODO.md): пока только графикой кодом. */
export const ICONS_TODO = [] as const satisfies readonly string[];
/** Все значки игры: у каждого есть графика кодом (src/ui/icons.ts). */
export const ALL_ICONS = [...ICONS, ...ICONS_TODO] as const;
export type IconName = (typeof ALL_ICONS)[number];

/** Кадры бега пса (лист dog/dog_run.png): одна рамка на все, нижний край — линия лап. */
export const DOG_RUN = ['run_1', 'run_2', 'run_3', 'run_4'] as const;

export const ART = {
  ui: (part: UiPart) => `ui/${part}`,
  icon: (name: IconName) => `icons/${name}`,
  bgLevel: 'ui/bg_level',
  pass: (p: 'pass_banner' | 'pass_bg') => `pass/${p}`,
  offer: (p: 'offer_bg' | 'offer_header' | 'offer_badge') => `offer/${p}`,
  tex: (t: 'grass' | 'road' | 'gravel') => `tiles/tex_${t}`,
  crop: (c: Crop | Seed | 'weed' | 'haystack') => `crops/${c}`,
  /** Растение на грядке: сено растёт травой, а тюком становится в амбаре. */
  plant: (c: Seed) => (c === 'grass' ? 'map/grass_tall' : `crops/${c}`),
  bed: (dark: boolean, alt: boolean) => `tiles/bed_${dark ? 'dark_' : ''}${alt ? 'b' : 'a'}`,
  tractor: (c: Crop) => `trains/tractor_${c}`,
  trailer: (c: Crop) => `trains/trailer_${c}`,
  pile: (c: Crop, n: 1 | 2 | 3) => `trains/pile_${c}_${n}`,
  yard: (y: 'shed_roof' | 'shed_post' | 'fence' | 'barrier' | 'key' | 'tarp' | 'combine' | 'turn_arrow' | 'entry_arrow') => `yard/${y}`,
  building: (b: 'house_1' | 'barn_1' | 'coop_1' | 'mill_1' | 'tree_apple' | 'flowerbed') => `buildings/${b}`,
  map: (m: 'forest_plot' | 'sign_wood' | 'bush' | 'rock' | 'fence_h' | 'fence_v') => `map/${m}`,
  animal: (a: Animal, eat: boolean) => `animals/${a}${eat ? '_eat' : ''}`,
  good: (g: string) => `goods/${g}`,
  dog: (pose: 'wave' | 'point' | 'happy' | 'sad' | 'think' | 'sleep' | (typeof DOG_RUN)[number]) => `dog/${pose}`,
};

/** Дикая земля закрытых участков (листы wild_*.png); камень — с листа farm_land. */
export const WILD_ART = ['tree_oak', 'tree_pine', 'tree_birch', 'stump', 'grass_tall', 'log', 'mushrooms', 'bush'] as const;
/** Чего на листах ещё нет (docs/ART-TODO.md). */
export const WILD_TODO = ['rocks'] as const;

/** Прежний грузовик (лист farm_animals), запасной: нарисован носом влево, вправо — отражение. */
export const TRUCK_ART = 'buildings/truck';
/** Грузовик по направлениям: вправо, к камере, от камеры; влево — отражение «вправо». */
export const TRUCK = { right: 'buildings/truck_right', down: 'buildings/truck_down', up: 'buildings/truck_up' } as const;

/** Стройка (лист build_site.png): начало и почти готовый каркас. */
export const SITE_ART = ['buildings/site_1', 'buildings/site_2'] as const;

/** Предметы фермы, у которых картинка уже есть на листах farm_start, farm_land и beds. */
const ITEM_NAMES: Partial<Record<ItemType, string>> = {
  tree: ART.building('tree_apple'),
  flowers: ART.building('flowerbed'),
  bush: ART.map('bush'),
  rock: ART.map('rock'),
  sign: ART.map('sign_wood'),
  bed: ART.bed(false, false),
  giftstall: ART.offer('offer_header'),
};
/** Картинка предмета фермы: buildings/<тип>_1 или decor/<тип>; нет файла — рисунок кодом (src/ui/itemArt.ts). */
export const itemArtName = (t: ItemType) => ITEM_NAMES[t] ?? (def(t).kind === 'deco' ? `decor/${t}` : `buildings/${t}_1`);

// ── Чистые правила (тест tests/art.test.ts) ────────────────────────────────────────────────────────────────────

/** Режим при запуске: `?art=code` — графика кодом; картинок нет — тоже. */
export function pickMode(search: string, list: readonly ArtFile[]): { mode: ArtMode; reason?: ArtReason } {
  if (new URLSearchParams(search).get('art') === 'code') return { mode: 'code', reason: 'flag' };
  if (list.length === 0) return { mode: 'code', reason: 'empty' };
  return { mode: 'art' };
}

/** Открыть экран проверки картинок вместо игры. */
export const wantsPreview = (search: string) => new URLSearchParams(search).get('art') === 'preview';

/** Сколько байт. */
export const totalBytes = (list: readonly ArtFile[]) => list.reduce((s, f) => s + f.b, 0);

// ── Состояние ──────────────────────────────────────────────────────────────────────────────────────────────────

const byName = new Map(files.map((f) => [artName(f.p), f]));
let state = pickMode(typeof location === 'undefined' ? '' : location.search, files);

/** Картинки включены (не `?art=code`, есть файлы, ничего не упало при загрузке). */
export const artOn = () => state.mode === 'art';
export const artMode = () => state;
/** Есть ли такая картинка в наборе (без учёта режима). */
export const artExists = (name: string) => byName.has(name);
/** Рисовать ли этот элемент картинкой: режим `art`, файл есть и уже загружен. */
export const hasArt = (scene: Phaser.Scene, name: string) => artOn() && byName.has(name) && scene.textures.exists(artKey(name));

/** Экран ?art=preview переключает картинки и код на лету — сравнить элементы кита. */
export function setCodeArt(code: boolean) {
  if (code) state = { mode: 'code', reason: 'flag' };
  else if (state.reason !== 'load_error') state = pickMode('', files);
}

/** Адрес файла (с base сборки: /harvest-loop/ на Pages, ./ в приложении). */
export const artUrl = (path: string) => `${import.meta.env.BASE_URL}art/${path}`;

/** Картинка не загрузилась — дальше вся игра кодом, в аналитику — какая. */
export function fallBack(file: string) {
  if (state.mode === 'code') return;
  state = { mode: 'code', reason: 'load_error' };
  console.warn(`[art] failed to load ${file}, falling back to code graphics`);
  track('art_fallback', { file });
}

/**
 * Поставить в очередь загрузчика сцены картинки (по умолчанию — все из набора). Нет в наборе или уже загружено —
 * пропускает. На экране ?art=preview грузится всё и при `?art=code`, чтобы переключать на лету.
 */
export function queueArt(scene: Phaser.Scene, names: readonly string[] = [...byName.keys()], force = false): ArtFile[] {
  if (!artOn() && !force) return [];
  const queued: ArtFile[] = [];
  for (const name of names) {
    const f = byName.get(name);
    if (!f || scene.textures.exists(artKey(name))) continue;
    scene.load.image(artKey(name), artUrl(f.p));
    queued.push(f);
  }
  return queued;
}

/** После загрузки: все ли картинки стали текстурами. Нет — откат на графику кодом. */
export function checkLoaded(scene: Phaser.Scene, queued: readonly ArtFile[]): boolean {
  const lost = queued.find((f) => !scene.textures.exists(artKey(artName(f.p))));
  if (lost) fallBack(artName(lost.p));
  return !lost;
}

export const ART_FILES: readonly ArtFile[] = files;
