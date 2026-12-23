// Напоминания (этап 10.1): локальные уведомления в приложении. Что и когда — `planNotes` (src/data/daily.ts): не чаще
// одного в день и только днём. Ставятся, когда игру сворачивают, и снимаются, когда возвращаются. В браузере их нет.

import { LocalNotifications } from '@capacitor/local-notifications';
import { planNotes } from './data/daily';
import { dayKey } from './data/quests';
import { GAME_TITLE } from './brand';
import { t } from './i18n';
import { isNative } from './platform';
import { SaveService } from './state/save';

const IDS = [101, 102, 103];
const TEXT = { coop: 'note_coop', build: 'note_build', quests: 'note_quests' } as const;
/** Когда сработает поставленное: вернулись позже — значит, сегодня уже напоминали. */
let planned: number[] = [];

export const canNotify = () => isNative();

/** Спросить разрешение системы; true — можно. */
export async function askNotify(): Promise<boolean> {
  if (!canNotify()) return false;
  try {
    const ok = (await LocalNotifications.requestPermissions()).display === 'granted';
    SaveService.update((d) => void (d.settings.notify = ok));
    return ok;
  } catch {
    return false;
  }
}

/** Игру свернули — поставить напоминания. */
export async function scheduleNotes(now = Date.now()) {
  if (!canNotify() || !SaveService.load().settings.notify) return;
  const list = planNotes(SaveService.load(), now).slice(0, IDS.length);
  planned = list.map((n) => n.at);
  await LocalNotifications.schedule({
    notifications: list.map((n, i) => ({ id: IDS[i], title: GAME_TITLE, body: t(TEXT[n.kind]), schedule: { at: new Date(n.at), allowWhileIdle: false } })),
  }).catch(() => undefined);
}

/** Вернулись — снять оставшиеся и запомнить, что сегодня уже напоминали. */
export async function clearNotes(now = Date.now()) {
  if (!canNotify()) return;
  const today = dayKey(now);
  if (planned.some((at) => at <= now && dayKey(at) === today)) SaveService.update((d) => void (d.daily.note = today));
  planned = [];
  await LocalNotifications.cancel({ notifications: IDS.map((id) => ({ id })) }).catch(() => undefined);
}
