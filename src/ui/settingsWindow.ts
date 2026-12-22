// Окно настроек: звук, музыка, вибрация, меньше движения, аккаунт. Настройки — только этого устройства.

import type Phaser from 'phaser';
import { sfx, syncMusic } from '../audio/sfx';
import { Account } from '../cloud/account';
import { t } from '../i18n';
import { askNotify, canNotify } from '../notify';
import { SaveService } from '../state/save';
import { openAuthDialog } from './AuthDialog';
import { button, fitText, openWindow, text } from './farmWindows';
import { OUTLINE } from './icons';
import { TYPE } from './typo';

const ALL = ['sound', 'music', 'vibration', 'reduceMotion', 'notify'] as const;
const LABEL = { sound: 'set_sound', music: 'set_music', vibration: 'set_vibration', reduceMotion: 'set_motion', notify: 'set_notify' } as const;

export function openSettings(scene: Phaser.Scene, onChange: () => void = () => {}) {
  // Напоминания — только в приложении.
  const ROWS = ALL.filter((k) => k !== 'notify' || canNotify());
  const extra = (ROWS.length - 4) * 66;
  const win = openWindow(scene, { w: 860, h: 860 + 2 * extra, title: t('set_title') });
  ROWS.forEach((key, i) => {
    const y = -270 - extra + i * 132;
    const label = text(scene, -350, y, t(LABEL[key]), TYPE.body + 4).setOrigin(0, 0.5);
    fitText(label, 480);
    const sw = scene.add.container(270, y).setName(`set_${key}`);
    const g = scene.add.graphics();
    const draw = () => {
      const on = SaveService.load().settings[key];
      g.clear();
      g.fillStyle(OUTLINE, 1).fillRoundedRect(-85, -42, 170, 84, 42);
      g.fillStyle(on ? 0x5cb531 : 0xc9b08c, 1).fillRoundedRect(-79, -36, 158, 72, 36);
      g.fillStyle(OUTLINE, 1).fillCircle(on ? 42 : -42, 0, 38);
      g.fillStyle(0xfffaf0, 1).fillCircle(on ? 42 : -42, 0, 32);
    };
    draw();
    sw.add(g);
    // Нажимается вся строка.
    const zone = scene.add.zone(0, y, 760, 120).setInteractive({ useHandCursor: true });
    zone.on('pointerup', () => {
      // Включить напоминания можно только с разрешения системы.
      if (key === 'notify' && !SaveService.load().settings.notify) void askNotify().then(() => win.active && draw());
      else SaveService.update((d) => void (d.settings[key] = !d.settings[key]));
      draw();
      sfx('tap');
      if (key === 'music') syncMusic();
      onChange();
    });
    win.content.add([label, sw, zone]);
  });
  win.content.add(button(scene, 0, 290 + extra, t('set_account'), () => (win.close(), openAuthDialog(Account.user ? 'account' : 'login')), 460, 'cream'));
  return win;
}
