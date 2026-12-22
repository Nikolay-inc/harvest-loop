// Шрифты до первого кадра: холст рисует текст только загруженным шрифтом. Nunito знает латиницу и кириллицу; греческий,
// грузинский и армянский — Noto Sans (запасные семейства в FONT, src/ui/theme.ts). Файлы письма грузятся по
// unicode-range, поэтому образец — буквы нужного языка.

import type { Locale } from '../i18n';

const WEIGHTS = [900, 800, 700];
/** Латиница, латиница с диакритикой и кириллица — разные файлы. */
const SAMPLE = 'AaĄąŁłŐőİı\u0424\u0444\u0407\u0457\u049A\u049B';
const OWN: Partial<Record<Locale, [string, string]>> = { el: ['Noto Sans', 'Ελλη'], ka: ['Noto Sans Georgian', 'ქართ'], hy: ['Noto Sans Armenian', 'Հայե'] };

/** Загрузить шрифты языка (не дольше ms, потом — запасной шрифт системы). */
export async function loadFontsFor(locale: Locale, ms = 1500): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const own = OWN[locale];
  const all = Promise.all(WEIGHTS.flatMap((w) => [document.fonts.load(`${w} 48px Nunito`, SAMPLE), ...(own ? [document.fonts.load(`${w} 48px "${own[0]}"`, own[1])] : [])]));
  await Promise.race([all, new Promise((r) => setTimeout(r, ms))]).catch(() => undefined);
}
