// Экран загрузки: название и полоса прогресса, грузит картинки из public/art/ (src/ui/art.ts). Картинок нет или
// ?art=code — очередь пустая и экран сразу уходит дальше. ?level=N открывает уровень N сразу, ?art=preview — экран
// проверки картинок.

import Phaser from 'phaser';
import { t } from '../i18n';
import { C, FONT, H, W } from '../ui/theme';
import { TYPE } from '../ui/typo';
import { addGrass, addProgressBar } from '../ui/kit';
import { keepFitted } from '../ui/viewport';
import { checkLoaded, queueArt, wantsPreview } from '../ui/art';

export class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  create() {
    const view = keepFitted(this);
    addGrass(this, view);
    this.add.text(W / 2, H / 2 - 120, t('app_title'), { fontFamily: FONT, fontSize: '120px', fontStyle: '800', color: C.ink }).setOrigin(0.5);
    this.add.text(W / 2, H / 2 - 20, t('app_subtitle'), { fontFamily: FONT, fontSize: `${TYPE.title}px`, fontStyle: '800', color: C.inkDim }).setOrigin(0.5);
    this.add.text(W / 2, H / 2 + 150, t('loading'), { fontFamily: FONT, fontSize: `${TYPE.body}px`, fontStyle: '800', color: C.inkDim }).setOrigin(0.5);
    // Картинки ещё грузятся — полоса всегда кодом.
    const bar = addProgressBar(this, W / 2, H / 2 + 78, 600, 48);
    const drawBar = (p: number) => bar.setProgress(p);
    const preview = wantsPreview(location.search);
    const queued = queueArt(this, undefined, preview);
    this.load.on('progress', drawBar);
    this.load.once('complete', () => {
      drawBar(1);
      checkLoaded(this, queued);
      this.goNext(preview);
    });
    this.load.start();
  }

  private goNext(preview: boolean) {
    if (preview) return void this.scene.start('ArtPreview');
    const fromUrl = Math.floor(Number(new URLSearchParams(location.search).get('level')));
    if (fromUrl >= 1) this.scene.start('Level', { level: fromUrl });
    else this.scene.start('Farm');
  }
}
