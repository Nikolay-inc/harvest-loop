// Загрузка сцены ждёт не только картинки, но и обещание (пачку уровней): оно стоит в очереди загрузчика Phaser как файл.

import Phaser from 'phaser';

/** Дольше не ждём: игра идёт дальше и без него. */
export const WAIT_MS = 8000;
let n = 0;

class WaitFile extends Phaser.Loader.File {
  constructor(loader: Phaser.Loader.LoaderPlugin, private what: Promise<unknown>) {
    super(loader, { type: 'wait', key: `wait_${++n}`, url: '' });
  }
  load() {
    const next = () => this.loader?.nextFile(this, true);
    void Promise.race([this.what, new Promise((ok) => setTimeout(ok, WAIT_MS))]).then(next, next);
  }
  onProcess() {
    this.onProcessComplete();
  }
}

/** Поставить ожидание в очередь загрузки: 'complete' придёт, когда обещание исполнится, сорвётся или выйдет время. */
export const waitIn = (scene: Phaser.Scene, what: Promise<unknown>) => void scene.load.addFile(new WaitFile(scene.load, what));
