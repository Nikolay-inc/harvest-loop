import { beforeAll, describe, expect, it } from 'vitest';
import { setLocale } from '../src/i18n';
import { spanText, splitTime, timeText } from '../src/farm/time';

const [S, M, H, D] = [1000, 60_000, 3_600_000, 86_400_000];

describe('таймеры', () => {
  beforeAll(() => setLocale('ru'));
  it('отсчёт: секунды, минуты с секундами, часы с минутами, сутки с часами', () => {
    expect(timeText(45 * S)).toBe('45с');
    expect(timeText(12 * M + 5 * S)).toBe('12м 05с');
    expect(timeText(H + 20 * M + 40 * S)).toBe('1ч 20м');
    expect(timeText(2 * D + 3 * H)).toBe('2д 3ч');
    expect(timeText(15 * M)).toBe('15м 00с');
  });
  it('границы: ноль только в конце, 59,2 с — это минута', () => {
    expect(timeText(0)).toBe('0с');
    expect(timeText(-5000)).toBe('0с');
    expect(timeText(1)).toBe('1с');
    expect(timeText(59.2 * S)).toBe('1м 00с');
    expect(timeText(H - 1)).toBe('1ч 00м');
    expect(splitTime(D)).toEqual([['d', 1], ['h', 0]]);
  });
  it('длительность — без нулевого хвоста', () => {
    expect(spanText(15 * M)).toBe('15м');
    expect(spanText(1.5 * H)).toBe('1ч 30м');
    expect(spanText(3 * H)).toBe('3ч');
    expect(spanText(30 * S)).toBe('30с');
  });
  it('за минуту подпись меняется каждую секунду', () => {
    expect(new Set(Array.from({ length: 60 }, (_, i) => timeText(5 * M - i * S))).size).toBe(60);
  });
});
