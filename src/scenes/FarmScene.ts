// Ферма — главный экран (план: тропы уровней нет). Шаг 1.2: пустая карта, шапка с урожаем, монетами и входом в
// аккаунт, кнопка «Играть · ур. N». Карта, участки и постройки — этап 5.

import Phaser from 'phaser';
import { Account } from '../cloud/account';
import { t } from '../i18n';
import { SaveService } from '../state/save';
import { openAuthDialog } from '../ui/AuthDialog';
import { addButton, addCounter, addGrass } from '../ui/kit';
import { C, FONT, W } from '../ui/theme';
import { TYPE } from '../ui/typo';
import { currentView, edgeRows, stretchLayout } from '../ui/viewport';
import { versionLabel } from '../version';

/** Район карты: 4×3 участка по 3×3 клетки (план, шаг 5.1); клетка — 44 pt узкого экрана. */
export const PLOT_COLS = 4;
export const PLOT_ROWS = 3;
export const PLOT_CELLS = 3;
export const CELL = 132;

export class FarmScene extends Phaser.Scene {
  constructor() {
    super('Farm');
  }

  create() {
    const bounds = stretchLayout(this);
    const { topY, rowY } = edgeRows(bounds);
    addGrass(this, currentView(this));
    this.drawMap((topY + 90 + rowY - 120) / 2);

    const save = SaveService.load();
    // Шапка: аккаунт слева, урожай и монеты справа.
    const account = addButton(this, 0, topY, this.accountLabel(), () => openAuthDialog(Account.user ? 'account' : 'login', { onClose: relabel }), {
      h: 96,
      size: TYPE.body,
    });
    // Кнопка растёт под подпись — левый край остаётся на месте.
    const relabel = () => {
      account.setLabel(this.accountLabel());
      account.setX(40 + account.width / 2);
    };
    relabel();
    const coins = addCounter(this, W - 40 - 300, topY, 'coin', save.coins);
    const harvest = addCounter(this, W - 40 - 300 - 24 - 300, topY, 'harvest', save.harvest);

    // Кнопка «Играть» — следующий уровень.
    const play = addButton(this, W / 2, rowY - 40, t('play_level', { n: save.level }), () => this.scene.start('Level', { level: SaveService.load().level }), {
      kind: 'green',
      w: 640,
      h: 170,
      size: TYPE.title + 8,
    });
    this.add.text(W / 2, rowY + 95, versionLabel(), { fontFamily: FONT, fontSize: `${TYPE.caption}px`, color: C.inkDim }).setOrigin(0.5).setAlpha(0.7);
    this.input.keyboard?.on('keydown-ENTER', () => this.scene.start('Level', { level: SaveService.load().level }));

    // Сохранение поменялось снаружи (слияние с облаком после входа) — обновить числа; вход и выход — подпись кнопки.
    const offSave = SaveService.subscribe((d) => {
      coins.setValue(d.coins);
      harvest.setValue(d.harvest);
      play.setLabel(t('play_level', { n: d.level }));
    });
    const offAccount = Account.on((e) => {
      if (e.type === 'changed') relabel();
    });
    this.events.once('shutdown', () => {
      offSave();
      offAccount();
    });
  }

  private accountLabel(): string {
    return Account.user ? t('account_short') : t('login');
  }

  /** Пустая карта: участки района контуром по центру между шапкой и кнопкой, целиком по ширине (прокрутка и масштаб — этап 5.1). */
  private drawMap(cy: number) {
    const g = this.add.graphics().setDepth(-5);
    const gap = 16;
    const cell = Math.min(CELL, (W - 80 - (PLOT_COLS - 1) * gap) / (PLOT_COLS * PLOT_CELLS));
    const plot = PLOT_CELLS * cell;
    const w = PLOT_COLS * plot + (PLOT_COLS - 1) * gap;
    const h = PLOT_ROWS * plot + (PLOT_ROWS - 1) * gap;
    const x0 = W / 2 - w / 2;
    const y0 = cy - h / 2;
    for (let r = 0; r < PLOT_ROWS; r++) {
      for (let c = 0; c < PLOT_COLS; c++) {
        const x = x0 + c * (plot + gap);
        const y = y0 + r * (plot + gap);
        g.fillStyle(C.grassDark, 0.35).fillRoundedRect(x, y, plot, plot, 24);
        g.lineStyle(4, 0xffffff, 0.35).strokeRoundedRect(x, y, plot, plot, 24);
        g.lineStyle(2, 0xffffff, 0.15);
        for (let i = 1; i < PLOT_CELLS; i++) {
          g.lineBetween(x + i * cell, y + 12, x + i * cell, y + plot - 12);
          g.lineBetween(x + 12, y + i * cell, x + plot - 12, y + i * cell);
        }
      }
    }
  }
}
