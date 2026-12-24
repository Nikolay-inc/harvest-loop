// Версия игры и номер сборки: подставляет Vite (vite.config.ts → define).

import { t } from './i18n';
import { testAds } from './monetization/config';
import { isNative } from './platform';

declare const __APP_VERSION__: string;
declare const __APP_BUILD__: number;

export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.0.0';
export const APP_BUILD: number = typeof __APP_BUILD__ === 'number' ? __APP_BUILD__ : 0;

/** «1.0.0 (build 3)»; в приложении с тестовой рекламой — с пометкой, чтобы такую сборку не выпустили в магазин. */
export const versionLabel = () => t('version_label', { v: APP_VERSION, build: APP_BUILD }) + (isNative() && testAds() ? ' · test ads' : '');
