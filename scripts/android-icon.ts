// Шаг `npm run icons` после `capacitor-assets generate`: генератор ужимает слои иконки Android до видимых 72 из 108 dp
// (inset 16,7 %). Наш слой (scripts/make-icons.ts) нарисован на все 108 dp с запасом по краям — отступ не нужен.
// И нарезает генератор слои по 48 dp (192 px вместо 432) — на плотных экранах мыло, поэтому слои пишем здесь.
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const xml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@mipmap/ic_launcher_background" />
    <foreground android:drawable="@mipmap/ic_launcher_foreground" />
</adaptive-icon>
`;
for (const name of ['ic_launcher', 'ic_launcher_round']) writeFileSync(`android/app/src/main/res/mipmap-anydpi-v26/${name}.xml`, xml);
const DENSITY = { ldpi: 0.75, mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [dpi, k] of Object.entries(DENSITY)) {
  for (const layer of ['background', 'foreground']) {
    await sharp(`assets/icon-${layer}.png`).resize(108 * k).png({ compressionLevel: 9 }).toFile(`android/app/src/main/res/mipmap-${dpi}/ic_launcher_${layer}.png`);
  }
}
console.log('Иконка Android: слои на все 108 dp');
