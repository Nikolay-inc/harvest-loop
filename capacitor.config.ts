import type { CapacitorConfig } from '@capacitor/cli';
import { GAME_TITLE } from './src/brand';

// Мобильное приложение. appId закрепляется за приложением в Google Play и App Store при первой
// загрузке — потом не менять. Сборка для приложения — npm run build:app (относительные пути, base './').
const BG = '#6fbf4f';

const config: CapacitorConfig = {
  appId: 'com.severgames.harvestloop',
  appName: GAME_TITLE,
  webDir: 'dist',
  backgroundColor: BG,
  ios: {
    // Веб-вью под вырезом и полоской «домой»: безопасную зону игра считает сама (env(safe-area-inset-*), viewport.ts).
    contentInset: 'never',
    backgroundColor: BG,
  },
  android: {
    backgroundColor: BG,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: false, // прячет игра после первого кадра (src/main.ts)
      backgroundColor: BG,
      showSpinner: false,
    },
  },
};

export default config;
