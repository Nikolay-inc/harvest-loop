// Плагин Vite (этап 1Б.1): модуль `virtual:art-manifest` — список картинок в public/art/ с размерами (как в Tinker
// Stack). Игра грузит только то, что реально лежит в папке: нет файла — этот элемент рисуется кодом (src/ui/art.ts).

import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

const ID = 'virtual:art-manifest';
const RESOLVED = '\0' + ID;
const IMAGE = /\.(png|webp|jpe?g)$/i;

/** Файлы картинок папки (рекурсивно): путь от папки через «/» и размер в байтах, по алфавиту. */
export function scanArt(dir: string): { p: string; b: number }[] {
  if (!existsSync(dir)) return [];
  const out: { p: string; b: number }[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d).sort()) {
      const full = join(d, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else if (IMAGE.test(name)) out.push({ p: relative(dir, full).split(sep).join('/'), b: st.size });
    }
  };
  walk(dir);
  return out;
}

export function artManifest(dir = 'public/art'): Plugin {
  return {
    name: 'harvest-art-manifest',
    resolveId: (id) => (id === ID ? RESOLVED : undefined),
    load: (id) => (id === RESOLVED ? `export default ${JSON.stringify(scanArt(dir))};` : undefined),
    configureServer(server) {
      // Нарезали или убрали картинку во время npm run dev — список пересобирается, страница перезагружается.
      const refresh = (file: string) => {
        if (!file.includes(`${sep}public${sep}art${sep}`)) return;
        const mod = server.moduleGraph.getModuleById(RESOLVED);
        if (mod) server.moduleGraph.invalidateModule(mod);
        server.ws.send({ type: 'full-reload' });
      };
      server.watcher.on('add', refresh);
      server.watcher.on('unlink', refresh);
    },
  };
}
