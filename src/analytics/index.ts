// Аналитика — заглушка до этапа 11 (Firebase Analytics и Remote Config). События уже пишутся через track():
// пока они копятся в памяти (последние 200, для отладки и тестов) и в разработке выводятся в консоль.

export type Params = Record<string, string | number | boolean>;
export interface TrackedEvent {
  name: string;
  params: Params;
  t: number;
}

const MAX = 200;
const buffer: TrackedEvent[] = [];

export function track(name: string, params: Params = {}) {
  buffer.push({ name, params, t: Date.now() });
  if (buffer.length > MAX) buffer.splice(0, buffer.length - MAX);
  if (import.meta.env.DEV && import.meta.env.MODE !== 'test') console.debug('[analytics]', name, params);
}

/** Последние события (отладка, тесты). */
export const recentEvents = (): readonly TrackedEvent[] => buffer;
