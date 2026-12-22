// Вибрация: в приложении — @capacitor/haptics, в браузере — navigator.vibrate (Android). Выключатель — в настройках.

import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { isNative } from '../platform';
import { SaveService } from '../state/save';

export type Buzz = 'light' | 'medium' | 'error' | 'win';
/** Шаблоны для браузера, мс (вибрация, пауза, …). */
export const WEB_BUZZ: Record<Buzz, number | number[]> = { light: 8, medium: [14, 40, 10], error: [12, 50, 12], win: [20, 60, 20, 60, 40] };

export function buzz(kind: Buzz) {
  if (typeof navigator === 'undefined' || !SaveService.load().settings.vibration) return;
  if (!isNative()) {
    // До первого касания браузер блокирует вибрацию и пишет ошибку в консоль.
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (ua && !ua.hasBeenActive) return;
    try {
      navigator.vibrate?.(WEB_BUZZ[kind]);
    } catch {
      /* вибрации нет */
    }
    return;
  }
  // Сбой нативного вызова игре не мешает.
  const run = kind === 'error' ? Haptics.notification({ type: NotificationType.Warning }) : kind === 'win' ? Haptics.notification({ type: NotificationType.Success }) : Haptics.impact({ style: kind === 'light' ? ImpactStyle.Light : ImpactStyle.Medium });
  void run.catch(() => undefined);
}
