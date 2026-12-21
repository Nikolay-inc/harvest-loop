// Уровень. Этап 1Б.3: экран по ключевому кадру docs/art-ref/key_level.png — шапка (круглая «назад», плашка с номером,
// собранный урожай), поле в рамке, кольцевая дорога, навес, двор, бустеры внизу. Пока механики нет, на экране —
// пример уровня (src/data/levelDemo.ts); поезда, ходы и бустеры работают с этапа 2.
// В разработке (npm run dev) внизу справа кнопка «DEV: win» — засчитать уровень, чтобы проверять сохранение и ферму
// до появления механики; в сборку она не попадает.

import Phaser from 'phaser';
import { track } from '../analytics';
import { DEMO_FIELD, DEMO_SHED, DEMO_TRAINS, DEMO_YARD } from '../data/levelDemo';
import { t } from '../i18n';
import { APP_BACK } from '../lifecycle';
import type { TrainView } from '../level/trains';
import { SaveService, type Stars } from '../state/save';
import { ART, artKey, hasArt, type IconName } from '../ui/art';
import { addBadge, addButton, addCounter, addGrass, addPlaque, addRoundButton, addToast, labelStyle } from '../ui/kit';
import { addField, addRoad, addShed, addTrain, addYard } from '../ui/levelArt';
import { levelLayout, type LevelLayout } from '../ui/levelLayout';
import { W } from '../ui/theme';
import { TYPE } from '../ui/typo';
import { currentView, edgeRows, stretchLayout, type ViewRect } from '../ui/viewport';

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
    this.background(currentView(this));

    // Шапка: «назад» значком, номер уровня на плашке, собранный урожай.
    addRoundButton(this, 40 + 62, topY, 'back', () => this.toFarm(), 62);
    // Плашка растёт под подпись (длинные языки), но не шире места между кнопкой и счётчиком.
    const title = this.add.text(W / 2, topY - 5, t('level_title', { n: this.level }), labelStyle(TYPE.title)).setOrigin(0.5).setDepth(1);
    const room = W - 2 * 300;
    if (title.width > room - 60) title.setScale((room - 60) / title.width);
    addPlaque(this, W / 2, topY, Math.min(room, Math.max(400, title.displayWidth + 80)), 104);
    addCounter(this, W - 40 - 250, topY, 'harvest', 0, 250, 96);

    // Поле, дорога, навес и двор — одним масштабом между шапкой и бустерами.
    const L = levelLayout(topY + 80, rowY - 100, DEMO_FIELD.length, DEMO_YARD.cols, DEMO_YARD.rows);
    addRoad(this, L);
    addField(this, L, DEMO_FIELD);
    this.roadTrains(L);
    addShed(this, L, DEMO_SHED);
    addYard(this, L);
    for (const tr of DEMO_TRAINS) addTrain(this, L.yard.x, L.yard.y, L.yard.cell, tr);
    // Пока механики нет — подсказка, что поезда появятся (исчезает сама).
    addToast(this, W / 2, L.shed.y + L.shed.h * 0.6, t('level_soon'), 2600);

    // Бустеры: круглые деревянные кнопки с запасом на кружке («+» — купить, этап 2.3).
    const boosters = SaveService.load().boosters;
    const booster = (x: number, icon: IconName, n: number) => {
      addRoundButton(this, x, rowY + 5, icon, () => addToast(this, W / 2, rowY - 150, t('soon')), 74);
      addBadge(this, x + 54, rowY - 45, n > 0 ? String(n) : '+');
    };
    booster(W / 2 - 110, 'tow', boosters.tow);
    booster(W / 2 + 110, 'shed_plus', boosters.shed);

    if (import.meta.env.DEV) addButton(this, W - 40 - 120, rowY + 5, 'DEV: win', () => this.devWin(), { kind: 'orange', w: 240, h: 96, size: TYPE.caption });

    // «Назад» на Android и Escape — на ферму.
    const back = () => this.toFarm();
    this.game.events.on(APP_BACK, back);
    this.input.keyboard?.on('keydown-ESC', back);
    this.events.once('shutdown', () => this.game.events.off(APP_BACK, back));
    track('level_start', { level: this.level });
  }

  /** Фон: картинка ui/bg_level на весь экран, иначе солнечная поляна кодом. */
  private background(view: ViewRect) {
    if (!hasArt(this, ART.bgLevel)) {
      addGrass(this, view, { seed: 3 });
      return;
    }
    // Картинка — по ширине экрана; если экран выше её (1080×1920 и длиннее), сверху и снизу продолжается луг —
    // плитка травы, а стык прикрыт мягким переходом.
    const img = this.add.image(view.x + view.w / 2, view.y + view.h / 2, artKey(ART.bgLevel)).setDepth(-10);
    img.setScale(view.w / img.width);
    if (img.displayHeight >= view.h) return;
    (addGrass(this, view, { seed: 3 }) as Phaser.GameObjects.Components.Depth & Phaser.GameObjects.GameObject).setDepth(-11);
    const fade = this.add.graphics().setDepth(-9);
    const top = img.y - img.displayHeight / 2;
    const bottom = img.y + img.displayHeight / 2;
    const band = 90;
    for (let i = 0; i < band; i += 6) {
      const a = 0.5 * (1 - i / band);
      fade.fillStyle(0x86c04a, a).fillRect(view.x, top + i, view.w, 6).fillRect(view.x, bottom - i - 6, view.w, 6);
    }
  }

  /** Два поезда на дороге, как на кадре: оранжевый сверху едет вправо, зелёный снизу — влево. */
  private roadTrains(L: LevelLayout) {
    const c = L.yard.cell * 0.85;
    const at = (cx: number, cy: number, tr: Omit<TrainView, 'x' | 'y'>) => addTrain(this, cx - c / 2, cy - c / 2, c, { ...tr, x: 0, y: 0 });
    at(W / 2 + c * 0.9, L.road.y + L.road.width / 2, { crop: 'carrot', trailers: 2, dir: 'right', fill: [3, 2] });
    at(W / 2 - c * 0.6, L.road.y + L.road.h - L.road.width / 2, { crop: 'cabbage', trailers: 1, dir: 'left', fill: [1] });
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
