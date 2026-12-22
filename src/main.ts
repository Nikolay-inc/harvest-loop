import Phaser from 'phaser';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import '@fontsource/nunito/900.css';
import { Preferences } from '@capacitor/preferences';
import { SplashScreen } from '@capacitor/splash-screen';
import { initAudio } from './audio/sfx';
import { Account } from './cloud/account';
import { LANGS, setLocale, systemLang, type Locale } from './i18n';
import { initLifecycle } from './lifecycle';
import { isNative } from './platform';
import { ArtPreviewScene } from './scenes/ArtPreviewScene';
import { FarmScene } from './scenes/FarmScene';
import { LevelScene } from './scenes/LevelScene';
import { MarketScene } from './scenes/MarketScene';
import { PreloadScene } from './scenes/PreloadScene';
import { createPreferencesBackend } from './state/preferencesBackend';
import { SaveService } from './state/save';
import { openAuthDialog, setGameInputHooks } from './ui/AuthDialog';
import { C, H, W } from './ui/theme';
import { refreshScaleOnRotate } from './ui/viewport';
import { track } from './analytics';

/** Язык: ?lang=en|ru|qps (qps — псевдо-язык для проверки вёрстки), иначе выбранный игроком, иначе язык системы. */
function initLocale() {
  const urlLang = new URLSearchParams(location.search).get('lang') as Locale | null;
  const saved = SaveService.load().settings.lang;
  setLocale(urlLang && ([...LANGS, 'qps'] as string[]).includes(urlLang) ? urlLang : saved || systemLang());
}

/** Образец для загрузки шрифта: латиница и кириллица (у Nunito это разные файлы). */
const FONT_SAMPLE = 'Harvest \u0424\u0435\u0440\u043c\u0430';

/** Холст рисует текст только загруженным шрифтом — ждём Nunito (не дольше 1,5 с, иначе запасной шрифт). */
function fontsReady(): Promise<unknown> {
  if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
  const load = Promise.all([document.fonts.load('900 48px Nunito', FONT_SAMPLE), document.fonts.load('800 48px Nunito', FONT_SAMPLE), document.fonts.load('700 48px Nunito', FONT_SAMPLE)]);
  return Promise.race([load, new Promise((r) => setTimeout(r, 1500))]).catch(() => undefined);
}

/** Нативный вызов на старте: ошибка или зависание (дольше ms) не останавливают запуск — вернётся fallback. */
async function safeNative<T>(what: string, run: () => Promise<T>, fallback: T, ms = 3000): Promise<T> {
  try {
    return await Promise.race([run(), new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
  } catch (e) {
    console.warn(`[boot] ${what}:`, e);
    return fallback;
  }
}

let splashHidden = false;
function hideSplash() {
  if (splashHidden || !isNative()) return;
  splashHidden = true;
  void SplashScreen.hide({ fadeOutDuration: 250 }).catch(() => undefined);
}

async function boot() {
  // Страховка: заставка с launchAutoHide: false сама не уйдёт — если старт застрял или упал, прячем её через 10 с.
  if (isNative()) {
    setTimeout(hideSplash, 10_000);
    // Сохранение в приложении — Preferences (localStorage WebView система может очистить). Не ответил — localStorage.
    const prefs = await safeNative('preferences', () => createPreferencesBackend(Preferences, { legacyLocalStorage: localStorage }), null, 5000);
    if (prefs) SaveService.setBackend(prefs);
  }
  initLocale();
  await fontsReady();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: W,
    height: H,
    backgroundColor: C.grass,
    // EXPAND: поле 1080×1920 всегда целиком на экране, а лишнее место заполняет фон (без полос).
    scale: { mode: Phaser.Scale.EXPAND, autoCenter: Phaser.Scale.CENTER_BOTH },
    input: { activePointers: 2 },
    audio: { noAudio: true },
    render: { antialias: true },
    banner: false,
    scene: [PreloadScene, FarmScene, LevelScene, MarketScene, ArtPreviewScene],
  });
  refreshScaleOnRotate(game);
  // Свернули — сохранение на диск и в облако, цикл спит; «Назад» на Android.
  initLifecycle(game);
  initAudio();
  // Пока открыто окно входа — игра не принимает нажатия.
  setGameInputHooks({
    pause: () => (game.input.enabled = false),
    resume: () => (game.input.enabled = true),
  });
  // Аккаунт и облачное сохранение (если заданы ключи Supabase, .env.example). Без ключей — только локально.
  Account.init();
  Account.on((e) => {
    if (e.type === 'recovery') openAuthDialog('recovery');
    if (e.type === 'link_error') openAuthDialog('login', { message: { text: e.message } });
  });
  if (isNative()) game.events.once('poststep', hideSplash);
  track('session_start');
  // Для отладки в консоли браузера во время разработки.
  if (import.meta.env.DEV) (window as unknown as { game: Phaser.Game }).game = game;
}

void boot().catch((e) => {
  // Запуск упал — не оставляем игрока на заставке.
  console.error('[boot]', e);
  hideSplash();
});
