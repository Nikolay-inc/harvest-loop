// Размеры и цвета. Игра рисуется в виртуальном холсте 1080×1920 (вертикально) и масштабируется под экран.
// Палитра — тёплая ферма из прототипа (docs/prototype/index.html): трава, земля, кремовые окна, оранжевая кнопка.

export const W = 1080;
export const H = 1920;

/** Заголовки, кнопки, цифры — жирный Nunito (лежит в бандле, см. main.ts). */
export const FONT = 'Nunito, "Avenir Next", "Segoe UI", system-ui, -apple-system, Roboto, sans-serif';

export const C = {
  grass: 0x8fd16a,
  grassDark: 0x6fbf4f,
  grassLine: 0x7fc35c,
  soil: 0x8a5a32,
  soilDark: 0x6b4426,
  road: 0xc9a46b,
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
