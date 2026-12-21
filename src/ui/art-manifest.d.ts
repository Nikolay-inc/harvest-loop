// Список картинок public/art/ — собирает плагин scripts/artPlugin.ts (этап 1Б.1).
declare module 'virtual:art-manifest' {
  /** p — путь от public/art/ («crops/carrot.webp»), b — размер в байтах. */
  const files: { p: string; b: number }[];
  export default files;
}
