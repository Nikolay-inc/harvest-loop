// Время фермы. По умолчанию — часы устройства; при входе в аккаунт сверяются с сервером Supabase (функция server_now,
// supabase/002_server_time.sql): если часы ушли вперёд, дальше считаем по серверу, и накопленное «в будущем» не
// засчитывается, пока настоящее время его не догонит. Отставшие часы не трогаем — выгоды от них нет.

/** Меньше этого расхождения — не перевод часов, а обычная неточность. */
export const SKEW_TOLERANCE = 2 * 60_000;

let offset = 0;
let sure = false;

/** Время для ферм, мс. */
export const farmNow = () => Date.now() + offset;

/** Поправка по серверному времени: только когда часы устройства спешат. */
export function skewOffset(serverMs: number, localMs: number): number {
  return localMs - serverMs > SKEW_TOLERANCE ? serverMs - localMs : 0;
}

export function syncClock(serverMs: number, localMs = Date.now()) {
  offset = skewOffset(serverMs, localMs);
  sure = true;
}

/** Время сверено с сервером: ему можно верить, даже если оно раньше виденного. */
export const clockSure = () => sure;
