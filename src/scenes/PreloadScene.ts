// Экран загрузки (этап 1Б.3): сначала маленькая порция картинок для самой заставки (трава, лента, полоса, трактор,
// дом), потом — всё остальное с настоящей полосой прогресса. Название — крупным шрифтом с обводкой, подпись — на
// ленте. Картинок нет или ?art=code — заставка кодом и сразу дальше. ?level=N открывает уровень N, ?art=preview —
// экран проверки картинок.

import Phaser from 'phaser';
import { GAME_TITLE } from '../brand';
import { t } from '../i18n';
import { H, W } from '../ui/theme';
import { TYPE } from '../ui/typo';
import { addGrass, addProgressBar, addRibbon, labelStyle } from '../ui/kit';
import { keepFitted, type ViewRect } from '../ui/viewport';
import { ART, artKey, artName, checkLoaded, hasArt, queueArt, wantsPreview, type ArtFile } from '../ui/art';
import { motionOn } from '../ui/motion';
import { startsOnLevel } from '../farm/newbie';
import { loadLevels } from '../data/levels';
import { waitIn } from '../ui/waitIn';
import { SaveService } from '../state/save';
import { coachOn } from '../ui/coach';

/** Картинки самой заставки — грузятся первыми. */
const SPLASH = [ART.tex('grass'), ART.ui('ribbon'), ART.ui('bar_empty'), ART.ui('bar_fill'), ART.tractor('carrot'), ART.trailer('carrot'), ART.building('house_1')];

/**
 * Паузы перед повторами, мс. Phaser сам повторяет только обрыв сети, а ответ сервера 5xx считает окончательным: из-за
 * одного такого ответа вся игра уходила в графику кодом.
 */
const RETRY = [400, 1200, 3000];

export class PreloadScene extends Phaser.Scene {
  private queued: ArtFile[] = [];

  constructor() {
    super('Preload');
  }

  create() {
    const view = keepFitted(this);
    const preview = wantsPreview(location.search);
    this.queued = queueArt(this, SPLASH, preview);
    if (!this.queued.length) return this.loadRest(view, preview);
    this.load.once('complete', () => this.loadRest(view, preview));
    this.load.start();
  }

  private loadRest(view: ViewRect, preview: boolean) {
    const bar = this.splash(view);
    this.queued.push(...queueArt(this, undefined, preview));
    // Пачка уровней игрока — вместе с картинками: по ней составляются и задания.
    waitIn(this, loadLevels(SaveService.load().level));
    let shown = 0;
    this.load.on('progress', (p: number) => bar.setProgress((shown = Math.max(shown, p))));
    const done = (tries: number) => {
      // Что не пришло — ещё раз, с паузой: сервер мог ответить «зайдите позже».
      const lost = this.queued.some((f) => !this.textures.exists(artKey(artName(f.p))));
      if (lost && tries < RETRY.length) {
        this.time.delayedCall(RETRY[tries], () => {
          queueArt(this, undefined, preview);
          this.load.once('complete', () => done(tries + 1));
          this.load.start();
        });
        return;
      }
      bar.setProgress(1);
      checkLoaded(this, this.queued);
      this.goNext(preview);
    };
    this.load.once('complete', () => done(0));
    this.load.start();
  }

  /** Заставка: поляна, дом, покачивающийся трактор с прицепом, название и полоса загрузки. */
  private splash(view: ViewRect) {
    addGrass(this, view, { seed: 11 });
    const cy = H / 2;
    if (hasArt(this, ART.building('house_1'))) {
      const house = this.add.image(W / 2, cy - 260, artKey(ART.building('house_1')));
      house.setScale(420 / house.width);
    }
    if (hasArt(this, ART.tractor('carrot'))) {
      const train = this.add.container(W / 2 + 330, cy - 200);
      const tr = this.add.image(0, 150, artKey(ART.trailer('carrot')));
      const tc = this.add.image(0, 0, artKey(ART.tractor('carrot')));
      train.add([tr.setScale(150 / tr.height), tc.setScale(150 / tc.height)]);
      if (motionOn()) this.tweens.add({ targets: train, y: train.y - 24, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
    }
    this.add.text(W / 2, cy + 20, GAME_TITLE, labelStyle(130)).setOrigin(0.5);
    addRibbon(this, W / 2, cy + 160, 720, t('app_subtitle'));
    const bar = addProgressBar(this, W / 2, cy + 330, 640, 60);
    this.add.text(W / 2, cy + 420, t('loading'), labelStyle(TYPE.body)).setOrigin(0.5);
    return bar;
  }

  private goNext(preview: boolean) {
    if (preview) return void this.scene.start('ArtPreview');
    const fromUrl = Math.floor(Number(new URLSearchParams(location.search).get('level')));
    const save = SaveService.load();
    if (fromUrl >= 1) this.scene.start('Level', { level: fromUrl });
    // Новичок сначала играет: на ферму попадёт после второго уровня.
    else if (coachOn() && startsOnLevel(save)) this.scene.start('Level', { level: save.level });
    else this.scene.start('Farm');
  }
}
