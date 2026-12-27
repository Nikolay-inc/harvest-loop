// Напоминания (этап 10.1): локальные уведомления в приложении. Что и когда — `planNotes` (src/data/daily.ts): не чаще
// одного в день и только днём. Ставятся, когда игра ушла в фон (lifecycle.ts), и снимаются при запуске и возвращении:
// пока игра на экране, их быть не должно. В браузере их нет.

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
/** Игра сейчас в фоне. */
let away = false;
/** Обращения к системе — строго по одному: снять можно только то, что уже поставлено. */
let queue: Promise<void> = Promise.resolve();
const inTurn = (job: () => Promise<void>) => (queue = queue.then(job).catch(() => undefined));

/** Снять поставленные и убрать из шторки уже показанные. */
async function drop() {
  await LocalNotifications.cancel({ notifications: IDS.map((id) => ({ id })) }).catch(() => undefined);
  await LocalNotifications.removeAllDeliveredNotifications().catch(() => undefined);
}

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

/** Игра ушла в фон — поставить напоминания. */
export async function scheduleNotes(now = Date.now()) {
  if (!canNotify()) return;
  away = true;
  if (!SaveService.load().settings.notify) return;
  const list = planNotes(SaveService.load(), now).slice(0, IDS.length);
  planned = list.map((n) => n.at);
  const notifications = list.map((n, i) => ({ id: IDS[i], title: GAME_TITLE, body: t(TEXT[n.kind]), schedule: { at: new Date(n.at), allowWhileIdle: false } }));
  await inTurn(async () => {
    if (!away) return;
    await LocalNotifications.schedule({ notifications }).catch(() => undefined);
    // Вернулись, пока ставили.
    if (!away) await drop();
  });
}

/** Игра на экране (запуск, возвращение) — снять всё и запомнить, если сегодня уже напоминали. */
export async function clearNotes(now = Date.now()) {
  if (!canNotify()) return;
  away = false;
  const today = dayKey(now);
  if (planned.some((at) => at <= now && dayKey(at) === today)) SaveService.update((d) => void (d.daily.note = today));
  planned = [];
  await inTurn(async () => {
    if (!away) await drop();
  });
}
