import Phaser from 'phaser';
import '@fontsource/nunito/800.css';
import { SplashScreen } from '@capacitor/splash-screen';
import { LANGS, setLocale, systemLang, t, type Locale } from './i18n';
import { isNative } from './platform';
import { C, FONT, H, W } from './ui/theme';
import { refreshScaleOnRotate } from './ui/viewport';
import { versionLabel } from './version';

/** Временный экран-заставка шага 1.1: название и версия. Сцены фермы и уровня — шаг 1.2. */
class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  create() {
    this.add.rectangle(W / 2, H / 2, W * 3, H * 3, C.grass);
    this.add.text(W / 2, H / 2 - 80, t('app_title'), { fontFamily: FONT, fontSize: '120px', fontStyle: '800', color: C.ink }).setOrigin(0.5);
    this.add.text(W / 2, H / 2 + 40, t('app_subtitle'), { fontFamily: FONT, fontSize: '60px', fontStyle: '800', color: C.inkDim }).setOrigin(0.5);
    this.add.text(W / 2, H / 2 + 160, t('loading'), { fontFamily: FONT, fontSize: '40px', color: C.inkDim }).setOrigin(0.5);
    this.add.text(W / 2, H - 80, versionLabel(), { fontFamily: FONT, fontSize: '32px', color: C.inkDim }).setOrigin(0.5);
  }
}

/** Язык: ?lang=en|ru|qps (qps — псевдо-язык для проверки вёрстки), иначе язык системы. */
function initLocale() {
  const urlLang = new URLSearchParams(location.search).get('lang') as Locale | null;
  setLocale(urlLang && ([...LANGS, 'qps'] as string[]).includes(urlLang) ? urlLang : systemLang());
}

function boot() {
  initLocale();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: W,
    height: H,
    backgroundColor: C.grass,
    scale: { mode: Phaser.Scale.EXPAND, autoCenter: Phaser.Scale.CENTER_BOTH },
    audio: { noAudio: true },
    banner: false,
    scene: [TitleScene],
  });
  refreshScaleOnRotate(game);
  if (isNative()) game.events.once('poststep', () => void SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => undefined));
}

boot();
