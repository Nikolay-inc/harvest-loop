import { describe, expect, it } from 'vitest';
import { bestMoves } from '../src/core/gen';
import { claimLogin, DAILY_LEVELS, dailyIndex, dailyOpen, loginDay, loginReady, planNotes, winDaily } from '../src/data/daily';
import { chestsReady } from '../src/data/chests';
import { DAILY, fromJson } from '../src/data/levels';
import { dayKey } from '../src/data/quests';
import { mergeSaves, toCloudPayload } from '../src/state/merge';
import { emptySave, migrate } from '../src/state/save';

const at = (d: number, h: number) => new Date(2026, 11, d, h).getTime();

describe('награда за вход', () => {
  it('семь дней подряд, раз в день, на 7-й — подарок, потом круг', () => {
    const d = emptySave();
    const got: number[] = [];
    for (let i = 1; i <= 8; i++) {
      const day = `2026-12-${String(i).padStart(2, '0')}`;
      const r = claimLogin(d, day, () => 0.99)!;
      got.push(r.n);
      if (r.n === 7) expect(r.reward.item).toBeTruthy();
      expect(claimLogin(d, day)).toBeNull();
    }
    expect(got).toEqual([1, 2, 3, 4, 5, 6, 7, 1]);
    expect(d.inventory).toHaveLength(1);
  });
  it('на 7-й день может выпасть модель трактора', () => {
    const d = emptySave();
    Object.assign(d.daily, { day: '2026-12-06', streak: 6 });
    const r = claimLogin(d, '2026-12-07', () => 0)!;
    expect(r.reward.tractor && d.tractorsOwned.includes(r.reward.tractor)).toBe(true);
  });
  it('один пропуск серию не сбрасывает, два — сбрасывают; часы назад не дают награду', () => {
    const d = emptySave();
    Object.assign(d.daily, { day: '2026-12-10', streak: 3 });
    expect(loginDay(d, '2026-12-11')).toBe(4);
    expect(loginDay(d, '2026-12-12')).toBe(4);
    expect(loginDay(d, '2026-12-13')).toBe(1);
    expect(loginReady(d, '2026-12-09')).toBe(false);
  });
});

describe('уровень дня', () => {
  it('30 картинок по кругу, каждая решается в лимит ходов', () => {
    expect(Object.keys(DAILY)).toHaveLength(DAILY_LEVELS);
    expect(new Set(Array.from({ length: 30 }, (_, i) => dailyIndex(dayKey(at(1 + i, 12))))).size).toBe(30);
    for (const [n, j] of Object.entries(DAILY)) {
      const lv = fromJson(j);
      expect(bestMoves(lv), `уровень дня ${n}`).toBeLessThanOrEqual(lv.moves);
      expect(lv.trains.length).toBeGreaterThan(5);
    }
  });
  it('с 6-го уровня, раз в сутки, звезда — в счёт сундука', () => {
    const d = emptySave();
    expect(dailyOpen(d, '2026-12-22')).toBe(false);
    d.level = 6;
    expect(dailyOpen(d, '2026-12-22')).toBe(true);
    expect(winDaily(d, '2026-12-22')).toBe(true);
    expect(winDaily(d, '2026-12-22')).toBe(false);
    expect(dailyOpen(d, '2026-12-22')).toBe(false);
    expect(dailyOpen(d, '2026-12-23')).toBe(true);
    d.daily.stars = 20;
    expect(chestsReady(d)).toBe(1);
  });
});

describe('напоминания', () => {
  it('не чаще одного в день и только днём', () => {
    const d = emptySave();
    d.buildings.push({ id: 'b1', type: 'coop', x: 6, y: 6, lv: 1, t0: 0, jobs: [{ g: 'egg', n: 3, end: at(22, 12) + 20 * 60_000 }] });
    for (const h of [0, 7, 12, 18, 20, 23]) {
      const list = planNotes(d, at(22, h));
      expect(new Set(list.map((n) => dayKey(n.at))).size).toBe(list.length);
      for (const n of list) {
        expect(n.at).toBeGreaterThan(at(22, h));
        expect(new Date(n.at).getHours()).toBeGreaterThanOrEqual(10);
        expect(new Date(n.at).getHours()).toBeLessThanOrEqual(21);
      }
    }
    expect(planNotes(d, at(22, 12))[0]).toEqual({ at: at(22, 14), kind: 'coop' });
  });
  it('сегодня уже напоминали или ничего не делается — сегодня молчим', () => {
    const d = emptySave();
    expect(planNotes(d, at(22, 12)).every((n) => n.kind === 'quests')).toBe(true);
    d.buildings.push({ id: 'b1', type: 'coop', x: 6, y: 6, lv: 1, t0: 0, jobs: [{ g: 'egg', n: 3, end: at(22, 12) + 20 * 60_000 }] });
    d.daily.note = '2026-12-22';
    expect(planNotes(d, at(22, 12)).every((n) => dayKey(n.at) !== '2026-12-22')).toBe(true);
  });
});

it('слияние: награда дня и этап события второй раз не выдаются', () => {
  const a = emptySave(new Date(1000));
  const b = emptySave(new Date(2000));
  Object.assign(a.daily, { day: '2026-12-22', streak: 4, level: '2026-12-22', stars: 9 });
  Object.assign(b.daily, { day: '2026-12-20', streak: 3, stars: 8 });
  Object.assign(a.market, { event: 5, stage: 7 });
  Object.assign(b.market, { event: 5, stage: 4, help: 2 });
  const m = mergeSaves(a, toCloudPayload(b));
  expect(m.daily).toEqual(a.daily);
  expect(m.market).toMatchObject({ event: 5, stage: 7, help: 2 });
  expect(migrate({ version: 4, level: 9 }).daily).toEqual(emptySave().daily);
});
