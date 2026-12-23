/// <reference types="vitest/config" />
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { artManifest } from './scripts/artPlugin';
import { GAME_ABOUT, GAME_NAME } from './src/brand';

// Версия — из package.json, сборка — число коммитов (без git — 0).
const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };
let build = 0;
try {
  build = Number(execSync('git rev-list --count HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()) || 0;
} catch {
  /* нет git или коммитов — сборка 0 */
}

export default defineConfig(({ command, isPreview, mode }) => ({
  // GitHub Pages: игра живёт по адресу /harvest-loop/; dev-сервер — в корне, vite preview — как на Pages.
  // Приложение (Capacitor, режим app): относительные пути — файлы лежат внутри APK / IPA.
  base: mode === 'app' ? './' : command === 'build' || isPreview ? '/harvest-loop/' : '/',
  plugins: [artManifest(), { name: 'brand', transformIndexHtml: (html: string) => html.replace(/%GAME_NAME%/g, GAME_NAME).replace(/%GAME_ABOUT%/g, GAME_ABOUT) }],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __APP_BUILD__: build,
  },
  build: {
    chunkSizeWarningLimit: 2000,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
  },
}));
