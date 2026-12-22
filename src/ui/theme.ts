// Размеры и цвета. Игра рисуется в виртуальном холсте 1080×1920 (вертикально) и масштабируется под экран.
// Палитра — по ключевым кадрам docs/art-ref/ (этап 1Б.3): солнечная трава, тёмная земля грядок, песочная дорога,
// светлое дерево плашек, кремовые окна, глянцевая зелёная кнопка.

export const W = 1080;
export const H = 1920;

/** Заголовки, кнопки, цифры — жирный Nunito (лежит в бандле, см. main.ts). */
export const FONT = 'Nunito, "Noto Sans", "Noto Sans Georgian", "Noto Sans Armenian", "Avenir Next", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';

export const C = {
  grass: 0x8cc84b,
  grassLight: 0xb8e26c,
  grassDark: 0x5f9e35,
  grassLine: 0x74b33f,
  forest: 0x3f8a3a,
  forestDark: 0x2c6a2e,
  soil: 0x6b4226,
  soilDark: 0x4a2c18,
  road: 0xe2bd82,
  roadDark: 0xc39457,
  gravel: 0xb9ad9c,
  gravelDark: 0x9a8e7d,
  wood: 0xb07a45,
  woodDark: 0x7a4b2a,
  cream: 0xfff8ec,
  creamDark: 0xefe3cc,
  ink: '#2f2416',
  inkDim: '#6b5a42',
  primary: 0xff8a1f,
  primaryDark: 0xc96a14,
  ghost: 0xefe3cc,
  ghostDark: 0xc9b896,
  coin: 0xffcf26,
  harvest: 0xf2c230,
  star: 0xffcf4a,
  text: '#fff8ec',
  shade: 0x1d2a1a,
};

export const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
