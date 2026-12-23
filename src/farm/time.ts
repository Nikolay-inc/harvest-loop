// Время словами (задание 3, пункт 3) — один вид для всей игры. Отсчёт: «45с», «12м 05с», «1ч 20м», «2д 3ч»;
// длительность («растёт 15м», «1ч 30м») — без нулевого хвоста. Подписи — ключи time_s, time_m, time_h, time_d.
// Без Phaser; на экране отсчёт рисует addTimer (src/ui/timer.ts). Тест — tests/timer.test.ts.

import { t } from '../i18n';

type Unit = 'd' | 'h' | 'm' | 's';
const SIZE: Record<Unit, number> = { d: 86_400, h: 3600, m: 60, s: 1 };
const UNITS = Object.keys(SIZE) as Unit[];
const LABEL = { d: 'time_d', h: 'time_h', m: 'time_m', s: 'time_s' } as const;

/** Две старшие единицы. Неполная секунда считается целой: «0с» — только когда время вышло. */
export function splitTime(ms: number): [Unit, number][] {
  const sec = Math.max(0, Math.ceil(ms / 1000));
  const i = UNITS.findIndex((u) => sec >= SIZE[u]);
  if (i < 0 || UNITS[i] === 's') return [['s', sec]];
  const [big, small] = [UNITS[i], UNITS[i + 1]];
  return [[big, Math.floor(sec / SIZE[big])], [small, Math.floor((sec % SIZE[big]) / SIZE[small])]];
}
const join = (parts: [Unit, number][]) => parts.map(([u, n], i) => t(LABEL[u], { n: i && u !== 'h' ? String(n).padStart(2, '0') : String(n) })).join(' ');

/** Сколько осталось. */
export const timeText = (ms: number) => join(splitTime(ms));
/** Часы предложения: «01:59:07». */
export const clockText = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':');
};
/** Сколько длится: «15м», а не «15м 00с». */
export const spanText = (ms: number) => join(splitTime(ms).filter(([, n], i) => !i || n > 0));
