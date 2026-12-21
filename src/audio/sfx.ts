// Звуки (заглушка до этапа звука): имена событий уже расставлены по игре, проигрывания пока нет.
// Включён ли звук — настройка устройства `settings.sound`.

import { SaveService } from '../state/save';

export type Sfx = 'tap' | 'pop' | 'coin' | 'harvest' | 'error' | 'win' | 'whoosh' | 'place';

/** Последние звуки — для тестов и отладки (`?debug`). */
export const sfxLog: Sfx[] = [];

export function sfx(name: Sfx) {
  if (!SaveService.load().settings.sound) return;
  sfxLog.push(name);
  if (sfxLog.length > 50) sfxLog.shift();
}
