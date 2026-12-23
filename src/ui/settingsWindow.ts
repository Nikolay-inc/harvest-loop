// Окно настроек: звук, музыка, вибрация, меньше движения, аккаунт. Настройки — только этого устройства.

import type Phaser from 'phaser';
import { audioReport, sfx, syncMusic } from '../audio/sfx';
import { Account } from '../cloud/account';
import { track } from '../analytics';
import names from '../data/languages.json';
import { LANGS, loadLang, setLocale, systemLang, t } from '../i18n';
import { LEGAL_URL } from '../platform';
import { adPrivacyAvailable, openAdPrivacy } from '../monetization/admob';
import { askNotify, canNotify } from '../notify';
import { SaveService, type SavedLang } from '../state/save';
import { openAuthDialog } from './AuthDialog';
import { button, fitText, openWindow, text } from './farmWindows';
import { loadFontsFor } from './fonts';
import { openHelp } from './helpWindow';
import { OUTLINE } from './icons';
import { addScrollList } from './scrollList';
import { TYPE } from './typo';
import { currentView } from './viewport';
import { versionLabel } from '../version';

const ALL = ['sound', 'music', 'vibration', 'reduceMotion', 'notify'] as const;
const LABEL = { sound: 'set_sound', music: 'set_music', vibration: 'set_vibration', reduceMotion: 'set_motion', notify: 'set_notify' } as const;

export function openSettings(scene: Phaser.Scene, onChange: () => void = () => {}) {
  // Напоминания — только в приложении.
  const ROWS = ALL.filter((k) => k !== 'notify' || canNotify());
  const extra = (ROWS.length - 4) * 66;
  const win = openWindow(scene, { w: 860, h: 1470 + 2 * extra, title: t('set_title') });
  ROWS.forEach((key, i) => {
    const y = -540 - extra + i * 132;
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
  const lang = SaveService.load().settings.lang;
  win.content.add([
    button(scene, 0, 10 + extra, t('help_title'), () => (win.close(), openHelp(scene)), 700, 'cream').setName('set_help'),
    button(scene, 0, 150 + extra, `${t('set_language')}: ${lang ? names[lang] : t('lang_system')}`, () => (win.close(), openLanguages(scene)), 700, 'cream').setName('set_language'),
    button(scene, 0, 290 + extra, t('set_account'), () => (win.close(), openAuthDialog(Account.user ? 'account' : 'login')), 700, 'cream'),
    text(scene, 0, 658 + extra, versionLabel(), TYPE.caption).setName('version').setAlpha(0.7),
  ]);
  // Пять быстрых тапов по версии — состояние звука: снимок экрана для разбора, если звук пропал.
  const secret = scene.add.zone(0, 658 + extra, 420, 90).setInteractive().setName('version_tap');
  let taps: number[] = [];
  secret.on('pointerup', () => {
    taps = [...taps.filter((q) => Date.now() - q < 3000), Date.now()];
    if (taps.length < 5) return;
    taps = [];
    openSoundReport(scene);
  });
  win.content.add(secret);
  // Документы — на сайте студии. Где Google спрашивала согласие на рекламу, нужна кнопка «изменить выбор»: тогда документы в один ряд.
  const doc = (page: string) => () => void window.open(`${LEGAL_URL}${page}.html`, '_blank');
  const ads = adPrivacyAvailable();
  const y = 435 + extra;
  win.content.add([
    button(scene, ads ? -178 : 0, y, t('set_privacy'), doc('privacy'), ads ? 344 : 700, 'cream', 96),
    button(scene, ads ? 178 : 0, ads ? y : y + 125, t('set_terms'), doc('terms'), ads ? 344 : 700, 'cream', 96),
  ]);
  if (ads) win.content.add(button(scene, 0, y + 125, t('set_ads'), () => void openAdPrivacy(), 700, 'cream', 96).setName('set_ads'));
  return win;
}

/** Отладка звука. Подписи — технические, как и весь отчёт, без перевода. */
function openSoundReport(scene: Phaser.Scene) {
  const win = openWindow(scene, { w: 900, h: 1100, title: 'Sound debug' });
  const label = text(scene, -390, -430, '', TYPE.caption).setOrigin(0, 0).setAlign('left').setLineSpacing(12).setName('sound_report');
  const draw = () => label.setText([versionLabel(), ...audioReport()].join('\n'));
  draw();
  const timer = scene.time.addEvent({ delay: 500, loop: true, callback: () => (win.active ? draw() : timer.remove()) });
  win.content.add(label);
}

/** Выбор языка: «как на устройстве» и 33 языка, каждый — своим именем. */
function openLanguages(scene: Phaser.Scene) {
  const h = Math.min(1500, currentView(scene).h - 240);
  const win = openWindow(scene, { w: 960, h, title: t('set_language') });
  const scroll = addScrollList(scene, 0, -h / 2 + 70, 920, h - 150);
  win.content.add(scroll);
  const now = SaveService.load().settings.lang;
  const list: [SavedLang, string][] = [['', t('lang_system')], ...LANGS.map((l): [SavedLang, string] => [l, names[l]])];
  const rows = Math.ceil(list.length / 2);
  const row = 112;
  let busy = false;
  const make = (lang: SavedLang, name: string, x: number) => () => {
    const c = scene.add.container(x, 0);
    const g = scene.add.graphics();
    const on = lang === now;
    g.fillStyle(on ? 0x5cb531 : 0xe0c69a, 1).fillRoundedRect(-212, -48, 424, 96, 26);
    g.fillStyle(on ? 0xeaf7d6 : 0xfffdf6, 1).fillRoundedRect(-208, -44, 416, 86, 22);
    const zone = scene.add.zone(0, 0, 424, 100).setInteractive({ useHandCursor: true }).setName(`lang_${lang}`);
    zone.on('pointerup', async () => {
      if (busy) return;
      busy = true;
      sfx('tap');
      const next = lang || systemLang();
      try {
        await Promise.all([loadLang(next), loadFontsFor(next)]);
      } catch {
        // Кусок языка не загрузился (нет сети в браузере) — остаёмся на прежнем.
        busy = false;
        return;
      }
      SaveService.update((d) => void (d.settings.lang = lang));
      track('language', { lang: next });
      setLocale(next);
      scene.scene.restart();
    });
    c.add([g, fitText(text(scene, 0, -3, name, TYPE.body), 390), zone]);
    return c;
  };
  list.forEach(([lang, name], i) => scroll.item(8 + (i % rows) * row, 100, make(lang, name, i < rows ? -222 : 222), lang));
  scroll.finish(rows * row + 4);
  scroll.reveal(now);
  return win;
}
