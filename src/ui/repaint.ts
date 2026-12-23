// Перекраска зелёного на картинке в другой цвет: оттенок меняется, объём, блики и тёмный контур остаются.

/** Точки RGBA меняются на месте; color — 0xRRGGBB. */
export function repaintGreen(px: Uint8ClampedArray, color: number) {
  const to = [(color >> 16) & 255, (color >> 8) & 255, color & 255];
  const top = Math.max(...to);
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
    // Только зелёное: жёлтые ножи, фары и серые колёса не трогаем.
    if (g <= r * 1.06 || g <= b * 1.15 || g < 24) continue;
    const low = Math.min(r, g, b);
    // Насыщенность 0…1 (у бликов ниже) и яркость; зелёный корпус темнее большинства цветов культур.
    const sat = Math.min(1, (g - low) / g / 0.8);
    const v = Math.min(255, g * (top / 200));
    for (let k = 0; k < 3; k++) px[i + k] = v * (1 - sat * (1 - to[k] / top));
  }
}
