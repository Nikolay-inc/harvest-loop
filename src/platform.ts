// Где запущена игра: в мобильном приложении (Capacitor, Android / iOS) или в браузере. Перенесено из Tinker Stack.

import { Capacitor } from '@capacitor/core';

export function isNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function platform(): 'ios' | 'android' | 'web' {
  try {
    return Capacitor.getPlatform() as 'ios' | 'android' | 'web';
  } catch {
    return 'web';
  }
}

/** Адрес веб-версии: в приложении ссылки из писем (подтверждение, сброс пароля) ведут сюда. */
export const WEB_URL = 'https://nikolay-inc.github.io/harvest-loop/';

/** Политика и условия на сайте студии Sever Games (страницы появятся на шаге 12.3). */
export const LEGAL_URL = 'https://nikolay-inc.github.io/legal/harvest-loop/';
