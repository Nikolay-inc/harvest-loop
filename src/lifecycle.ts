// Жизненный цикл (по образцу Tinker Stack): приложение свернули — сохранение дописано на диск и в облако, цикл игры
// спит; вернулись — продолжаем. В браузере то же по visibilitychange. Сцены слушают game.events: APP_PAUSE /
// APP_RESUME (уровень не считает время в фоне) и APP_BACK («Назад» на Android на уровне — на ферму).

import type Phaser from 'phaser';
import { App } from '@capacitor/app';
import { holdAudio, releaseAudio } from './audio/sfx';
import { backAction, openWindows, popBack } from './backNav';
import { Account } from './cloud/account';
import { clearNotes, scheduleNotes } from './notify';
import { isNative, platform } from './platform';
import { SaveService } from './state/save';

export const APP_PAUSE = 'app-pause';
export const APP_RESUME = 'app-resume';
export const APP_BACK = 'app-back';

let paused = false;

export function pauseApp(game: Phaser.Game) {
  if (paused) return;
  paused = true;
  holdAudio('background');
  void SaveService.flush().catch(() => undefined);
  void Account.flushSync();
  game.events.emit(APP_PAUSE);
  game.loop.sleep();
}

export function resumeApp(game: Phaser.Game) {
  if (!paused) return;
  paused = false;
  releaseAudio('background');
  game.loop.wake();
  game.events.emit(APP_RESUME);
}

export function initLifecycle(game: Phaser.Game) {
  document.addEventListener('visibilitychange', () => (document.hidden ? pauseApp(game) : resumeApp(game)));
  // Вкладку закрывают — дописать сохранение (в браузере запись и так синхронная, в приложении — Preferences).
  window.addEventListener('pagehide', () => void SaveService.flush().catch(() => undefined));
  if (!isNative()) return;
  // Напоминания — только при настоящем уходе в фон. На iOS это 'pause' (didEnterBackground): isActive = false приходит и
  // под рекламой, окном покупки, запросом разрешения и шторкой. На Android наоборот: 'pause' (onPause) бывает и под
  // роликом, а isActive = false — это onStop, когда игры на экране уже нет; onPause всегда идёт перед ним.
  let left = false;
  const back = () => {
    left = false;
    resumeApp(game);
    void clearNotes();
  };
  void clearNotes();
  document.addEventListener('visibilitychange', () => document.hidden || void clearNotes());
  void App.addListener('appStateChange', ({ isActive }) => {
    if (isActive) return back();
    pauseApp(game);
    if (left && platform() === 'android') void scheduleNotes();
  }).catch(() => undefined);
  void App.addListener('pause', () => {
    left = true;
    pauseApp(game);
    if (platform() === 'ios') void scheduleNotes();
  }).catch(() => undefined);
  void App.addListener('resume', back).catch(() => undefined);
  void App.addListener('backButton', () => handleBack(game)).catch(() => undefined);
}

/** Кнопка «Назад» на Android (src/backNav.ts — порядок действий). */
export function handleBack(game: Phaser.Game) {
  const html = document.querySelector<HTMLElement>('.hl-auth');
  const act = backAction(
    game.scene.getScenes(true).map((s) => s.scene.key),
    openWindows(),
    !!html,
  );
  switch (act.kind) {
    case 'html':
      return void html!.querySelector<HTMLButtonElement>('.hl-auth__close')?.click();
    case 'window':
      return void popBack();
    case 'level':
      return void game.events.emit(APP_BACK);
    case 'exit':
      // Ферма — главный экран: как в обычных приложениях Android, «Назад» сворачивает игру.
      return void App.minimizeApp().catch(() => undefined);
    case 'ignore':
      return;
  }
}
