// Видеокарта отняла контекст WebGL (память, сон телефона, обновление драйвера). Текстуры и буферы после возврата
// восстанавливает Phaser; наше дело — дописать сохранение, не играть вслепую и, если контекст не вернулся, открыть
// игру заново: иначе перед игроком остался бы пустой экран. Проверка — `npm run e2e-farm -- canvas`.

import Phaser from 'phaser';
import { track } from '../analytics';
import { SaveService } from '../state/save';

/** Сколько ждать возврата контекста и как часто можно перезагружать страницу. */
const WAIT = 4000;
const RELOAD_GAP = 60_000;
const KEY = 'harvest-loop.reloaded';

export function initContextLoss(game: Phaser.Game, reload = () => location.reload()) {
  const r = game.renderer;
  if (!(r instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
  let timer = 0;
  const wait = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      // В фоне контекст и не должен вернуться — ждём, пока игру откроют.
      if (document.hidden) return wait();
      const last = Number(sessionStorage.getItem(KEY)) || 0;
      if (Date.now() - last < RELOAD_GAP) return;
      sessionStorage.setItem(KEY, String(Date.now()));
      reload();
    }, WAIT);
  };
  r.on(Phaser.Renderer.Events.LOSE_WEBGL, () => {
    void SaveService.flush().catch(() => undefined);
    game.loop.sleep();
    track('webgl_lost', {});
    wait();
  });
  r.on(Phaser.Renderer.Events.RESTORE_WEBGL, () => {
    clearTimeout(timer);
    if (!document.hidden) game.loop.wake();
  });
}
