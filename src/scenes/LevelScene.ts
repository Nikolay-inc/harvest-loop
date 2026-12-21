// Уровень. Шаг 1.2: пустой экран с номером и кнопкой «Назад»; поезда, двор, дорога и навес — этап 2.
// В разработке (npm run dev) внизу кнопка «DEV: win» — засчитать уровень, чтобы проверять сохранение и ферму
// до появления механики; в сборку она не попадает.

import Phaser from 'phaser';
import { track } from '../analytics';
import { t } from '../i18n';
import { APP_BACK } from '../lifecycle';
import { SaveService, type Stars } from '../state/save';
import { drawTractor } from '../ui/draw';
import { addButton } from '../ui/kit';
import { C, FONT, H, W } from '../ui/theme';
import { TYPE } from '../ui/typo';
import { currentView, edgeRows, stretchLayout } from '../ui/viewport';

export class LevelScene extends Phaser.Scene {
  private level = 1;

  constructor() {
    super('Level');
  }

  init(data: { level?: number }) {
    this.level = Math.max(1, Math.floor(data.level ?? SaveService.load().level));
  }

  create() {
    const bounds = stretchLayout(this, 320, { restartData: () => ({ level: this.level }) });
    const { topY, rowY } = edgeRows(bounds);
    const view = currentView(this);
    this.add.graphics().setDepth(-10).fillStyle(C.soil, 1).fillRect(view.x, view.y, view.w, view.h);

    const backBtn = addButton(this, 0, topY, `‹ ${t('back')}`, () => this.toFarm(), { h: 96 });
    backBtn.setX(40 + backBtn.width / 2);
    this.add.text(W / 2, topY + 150, t('level_title', { n: this.level }), { fontFamily: FONT, fontSize: `${TYPE.title + 20}px`, fontStyle: '800', color: C.text }).setOrigin(0.5);

    const g = this.add.graphics();
    drawTractor(g, W / 2, H / 2 - 60, 220);
    this.add.text(W / 2, H / 2 + 160, t('level_soon'), { fontFamily: FONT, fontSize: `${TYPE.body + 6}px`, fontStyle: '800', color: C.text }).setOrigin(0.5);

    if (import.meta.env.DEV) addButton(this, W / 2, rowY - 40, 'DEV: win', () => this.devWin(), { kind: 'orange', w: 400 });

    // «Назад» на Android и Escape — на ферму.
    const back = () => this.toFarm();
    this.game.events.on(APP_BACK, back);
    this.input.keyboard?.on('keydown-ESC', back);
    this.events.once('shutdown', () => this.game.events.off(APP_BACK, back));
    track('level_start', { level: this.level });
  }

  private toFarm() {
    this.scene.start('Farm');
  }

  /** Засчитать уровень на 3 звезды с наградой по плану (урожай = 36 грядок, монеты = 20 + 4 × номер). */
  private devWin() {
    const n = this.level;
    SaveService.update((d) => {
      d.stars[n] = Math.max(d.stars[n] ?? 0, 3) as Stars;
      d.level = Math.max(d.level, n + 1);
      d.harvest += 36;
      d.coins += 20 + 4 * n;
    });
    this.toFarm();
  }
}
