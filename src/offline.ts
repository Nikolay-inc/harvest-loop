// Веб-версия без сети (public/sw.js): после запуска, когда браузер свободен, дозагружаются все пачки уровней, и список
// файлов игры уходит в кэш. В приложениях и при разработке не включается: там файлы и так рядом.

import { loadAllLevels } from './data/levels';
import { isNative } from './platform';

/** Через сколько после запуска дозагружать остальное: первые минуты сеть нужна самой игре. */
const LATER_MS = 20_000;

export function initOffline(): void {
  if (!import.meta.env.PROD || isNative() || !('serviceWorker' in navigator)) return;
  // Файлов у игры больше, чем браузер помнит сам (250).
  performance.setResourceTimingBufferSize?.(2000);
  const base = new URL(import.meta.env.BASE_URL, location.href).href;
  const ready = navigator.serviceWorker.register(`${base}sw.js`).then(() => navigator.serviceWorker.ready);
  ready.catch(() => undefined);
  setTimeout(async () => {
    // Экономия трафика включена — лишнего не качаем.
    if ((navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
    try {
      await loadAllLevels();
      const files = performance.getEntriesByType('resource').map((r) => r.name.split('#')[0]).filter((u) => u.startsWith(base) && !u.endsWith('/sw.js'));
      (await ready).active?.postMessage({ files: [base, ...new Set(files)] });
    } catch {
      /* нет сети — получится в следующий раз */
    }
  }, LATER_MS);
}
