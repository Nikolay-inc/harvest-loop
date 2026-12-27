// Персональные предложения (задание 7): кому, когда, что внутри, насколько выгодно и защита от перевода часов.

import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { SHOP_DECO } from '../src/data/buildings';
import { rollChest, rollGoldChest } from '../src/data/chests';
import { GEMS } from '../src/data/gems';
import { syncPass } from '../src/data/pass';
import { clockText } from '../src/farm/time';
import { isBreather, isIntro } from '../src/core/gen';
import { isHard, LEVEL_COUNT, loadAllLevels } from '../src/data/levels';
import { canOffer, Moment, OFFER_CONTENT, OFFER_DECO, OFFER_KEYS, offerDeal, offerDue, offerKeyOf, offerOn, offerReward, OFFERS, parseContent, segmentOf, startOffer, syncOffer, usualGems, visit, worth } from '../src/monetization/offers';
import { applyPending, applyPurchase, onSale } from '../src/monetization/rules';
import { mergeSaves, toCloudPayload } from '../src/state/merge';
import { emptySave, migrate, type SaveData } from '../src/state/save';

const HOUR = 3600_000;
const DAY = 24 * HOUR;
const NOW = new Date(2026, 5, 10, 12).getTime();
const yes = () => true;
/** Игрок, которому уже можно предлагать. */
const player = (over: Partial<SaveData> = {}): SaveData => {
  const d = { ...emptySave(new Date(NOW)), level: 20, boosters: { tow: 3, shed: 3, turn: 0 }, ...over };
  d.offer.firstDay = '2026-06-01';
  return d;
};

describe('кому', () => {
  it('сегмент по тратам и по перерыву', () => {
    const d = player();
    const at = (spent: number, back = false) => ((d.offer.spent = spent), offerKeyOf(segmentOf(d, back)));
    expect([at(0), at(99), at(500), at(501)]).toEqual(['offer_s', 'offer_m', 'offer_m', 'offer_l']);
    expect(segmentOf(d, true)).toBe('back');
    expect(at(5000, true)).toBe('offer_s');
  });
  it('заход: раз в день; вернулся через три дня — подарок возвращения', () => {
    const d = emptySave(new Date(NOW));
    expect(visit(d, NOW)).toEqual({ back: false });
    expect(d.offer.firstDay).toBe('2026-06-10');
    expect(visit(d, NOW + HOUR)).toBeNull();
    expect(visit(d, NOW + 2 * DAY)).toEqual({ back: false });
    expect(visit(d, NOW + 5 * DAY)).toEqual({ back: true });
    expect(d.offer.firstDay).toBe('2026-06-10');
  });
});

describe('когда', () => {
  it('два часа, потом снимается; следующее — через двое суток', () => {
    const d = player();
    expect(startOffer(d, NOW, yes)).toBe('offer_s');
    expect(d.offer).toMatchObject({ id: 1, key: 'offer_s', segment: 'new', shownAt: NOW, expiresAt: NOW + 2 * HOUR });
    expect(startOffer(d, NOW + HOUR, yes)).toBeNull();
    expect(offerOn(d, NOW + 2 * HOUR - 1)).toBe('offer_s');
    expect(offerOn(d, NOW + 2 * HOUR)).toBeNull();
    expect(syncOffer(d, NOW + HOUR)).toBeNull();
    expect(offerDue(d, NOW + 2 * HOUR)).toBe(true);
    expect(syncOffer(d, NOW + 2 * HOUR)).toEqual({ key: 'offer_s', segment: 'new' });
    expect(d.offer).toMatchObject({ key: '', reward: null, dismissStreak: 1 });
    expect(startOffer(d, NOW + 47 * HOUR, yes)).toBeNull();
    expect(startOffer(d, NOW + 48 * HOUR, yes)).toBe('offer_s');
  });
  it('новичкам, без магазина и рядом с другим окном цены — нет', () => {
    const ok = (over: (d: SaveData) => void, sells = yes) => {
      const d = player();
      over(d);
      return canOffer(d, NOW, 'offer_s', sells);
    };
    expect(ok(() => undefined)).toBe(true);
    expect(ok(() => undefined, () => false)).toBe(false);
    expect(ok((d) => (d.level = 7))).toBe(false);
    expect(ok((d) => (d.level = 8))).toBe(true);
    expect(ok((d) => (d.offer.firstDay = '2026-06-08'))).toBe(false);
    expect(ok((d) => (d.offer.firstDay = '2026-06-07'))).toBe(true);
    expect(ok((d) => (d.shop.starterUntil = NOW + HOUR))).toBe(false);
    expect(ok((d) => (d.shop.offerAt = NOW - HOUR))).toBe(false);
    expect(ok((d) => (d.offer.lastAutoShowDay = '2026-06-10'))).toBe(false);
  });
  it('после любой покупки — три дня тишины', () => {
    const d = player();
    applyPurchase(d, 'gems_s', 't1', undefined, NOW);
    expect(d.offer).toMatchObject({ spent: 99, lastPurchaseAt: NOW });
    expect(startOffer(d, NOW + 3 * DAY - HOUR, yes)).toBeNull();
    expect(startOffer(d, NOW + 3 * DAY, yes)).toBe('offer_m');
  });
  it('три подряд без покупки — неделя тишины, потом счёт с начала', () => {
    const d = player();
    let at = NOW;
    for (let i = 0; i < 3; i++, at += 2 * DAY) {
      expect(startOffer(d, at, yes)).toBe('offer_s');
      syncOffer(d, at + 2 * HOUR);
    }
    const last = at - 2 * DAY;
    expect(d.offer.dismissStreak).toBe(3);
    expect(startOffer(d, last + 6 * DAY, yes)).toBeNull();
    expect(startOffer(d, last + 7 * DAY, yes)).toBe('offer_s');
    expect(d.offer.dismissStreak).toBe(0);
  });
  it('часы назад — предложение снято; с сервером время вне подозрений', () => {
    const d = player();
    startOffer(d, NOW, yes);
    syncOffer(d, NOW + HOUR);
    const e = structuredClone(d);
    expect(offerDue(d, NOW + HOUR - 60_000)).toBe(false);
    expect(syncOffer(d, NOW + HOUR - 10 * 60_000)).toMatchObject({ key: 'offer_s' });
    expect(syncOffer(e, NOW + HOUR - 10 * 60_000, true)).toBeNull();
    // Часы были впереди на год: пауза не растягивается на год.
    const f = player();
    startOffer(f, NOW + 365 * DAY, yes);
    expect(syncOffer(f, NOW)).toMatchObject({ key: 'offer_s' });
    expect(f.offer.shownAt).toBe(NOW);
  });
  it('повод: после проигрыша и продолжения — нет, до чистой победы', () => {
    Moment.bad = false;
    Moment.clear();
    Moment.won(30, 1, true, 0);
    expect(Moment.why).toBe('tenth');
    Moment.lost();
    expect([Moment.why, Moment.bad]).toEqual([null, true]);
    Moment.won(30, 1, true, 1);
    expect([Moment.why, Moment.bad]).toEqual([null, true]);
    Moment.won(24, 3, false, 0);
    expect([Moment.why, Moment.bad]).toEqual(['hard', false]);
    Moment.clear();
    Moment.won(30, 3, false, 0);
    Moment.won(24, 2, true, 0);
    expect(Moment.why).toBeNull();
  });
  it('трудные уровни — по проверке набора: их хватает, и лёгкие вводные в них не попадают', { timeout: 60_000 }, async () => {
    await loadAllLevels();
    const [head, ...rows] = readFileSync(new URL('../docs/levels.csv', import.meta.url), 'utf8').trim().split('\n').map((l) => l.split(','));
    const at = head.indexOf('smart_win');
    const hard = rows.filter((r) => Number(r[at]) <= (Number(r[0]) > 90 && Number(r[0]) <= 150 ? 0.5 : 0.7)).map((r) => Number(r[0]));
    expect(at).toBeGreaterThan(0);
    expect(Array.from({ length: LEVEL_COUNT }, (_, i) => i + 1).filter(isHard)).toEqual(hard);
    expect(hard.slice(0, 5)).toEqual([24, 27, 34, 46, 47]);
    expect(hard.some((l) => isBreather(l) && isIntro(l))).toBe(false);
    // Дальше 300-го трудных не меньше и не больше, чем на 151–300: сложность не растёт.
    const share = (a: number, b: number) => hard.filter((l) => l >= a && l <= b).length / (b - a + 1);
    for (let a = 301; a < LEVEL_COUNT; a += 175) expect(Math.abs(share(a, a + 174) - share(151, 300)), `${a}`).toBeLessThan(0.12);
  });
});

describe('что внутри', () => {
  beforeEach(() => void Object.assign(OFFERS.content, OFFER_CONTENT));
  it('обычный состав — по заданию', () => {
    const d = player();
    expect(offerReward(d, 'offer_s')).toEqual({ gems: 100, coins: 500, boosters: ['tow', 'shed', 'tow'] });
    const m = offerReward(d, 'offer_m');
    expect([m.gems, m.coins, m.boosters.length]).toEqual([300, 1500, 6]);
    const l = offerReward(d, 'offer_l');
    expect([l.gems, l.coins, l.boosters.length, l.item]).toEqual([450, 2500, 8, OFFER_DECO]);
    d.inventory.push({ type: OFFER_DECO, lv: 1 });
    const again = offerReward(d, 'offer_l');
    expect([again.gems, again.item]).toEqual([570, undefined]);
    d.level = 75;
    expect(offerReward(d, 'offer_s').boosters).toEqual(['tow', 'shed', 'turn']);
  });
  it('под нужду: ценность не ниже обычной', () => {
    for (const key of OFFER_KEYS) {
      const base = worth(offerReward(player(), key));
      const few = offerReward(player({ boosters: { tow: 1, shed: 1, turn: 0 } }), key);
      const saver = player({ gems: 150 });
      syncPass(saver, NOW);
      const clover = offerReward(saver, key);
      const plain = offerReward(player(), key);
      expect(few.boosters.length, key).toBeGreaterThan(plain.boosters.length);
      expect(few.gems!, key).toBeLessThan(plain.gems!);
      expect(clover.boosters.length, key).toBeLessThan(plain.boosters.length);
      expect(clover.gems!, key).toBeGreaterThan(plain.gems!);
      expect(Math.min(worth(few), worth(clover)), key).toBeGreaterThanOrEqual(base - 1e-9);
    }
  });
  it('выгода — от настоящих наборов, вниз до десятых', () => {
    expect([usualGems(0.99), usualGems(2.99)]).toEqual([GEMS.packs.gems_s, GEMS.packs.gems_m]);
    expect(usualGems(3.99)).toBeGreaterThan(GEMS.packs.gems_m);
    for (const key of OFFER_KEYS) {
      const r = offerReward(player(), key);
      const real = worth(r) / usualGems({ offer_s: 0.99, offer_m: 2.99, offer_l: 3.99 }[key]);
      expect(offerDeal(key, r)).toBeLessThanOrEqual(real);
      expect(real - offerDeal(key, r)).toBeLessThan(0.1);
      // Даже одним клевером набор выгоднее обычного.
      expect(r.gems! / usualGems({ offer_s: 0.99, offer_m: 2.99, offer_l: 3.99 }[key])).toBeGreaterThan(1.4);
    }
  });
  it('украшение больше нигде не взять', () => {
    expect(SHOP_DECO).not.toContain(OFFER_DECO);
    const d = player({ level: 90 });
    let seed = 3;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 2000; i++) expect([rollChest(d, rand).item, rollGoldChest(d, rand).item]).not.toContain(OFFER_DECO);
  });
  it('состав с сервера', () => {
    expect(parseContent('gems:80, coins:200', OFFER_CONTENT.offer_s)).toEqual({ gems: 80, boosters: 0, coins: 200 });
    for (const bad of ['', 'gems:x', 'coins:100', 'gems:10,boosters:1000', 'free']) expect(parseContent(bad, OFFER_CONTENT.offer_l)).toEqual(OFFER_CONTENT.offer_l);
  });
  it('часы предложения', () => {
    expect([clockText(2 * HOUR), clockText(3_661_000), clockText(500), clockText(-5)]).toEqual(['02:00:00', '01:01:01', '00:00:01', '00:00:00']);
  });
});

describe('покупка', () => {
  it('выдаётся показанное, один раз, предложение снято', () => {
    const d = player({ boosters: { tow: 0, shed: 0, turn: 0 }, coins: 0 });
    startOffer(d, NOW, yes);
    const shown = structuredClone(d.offer.reward!);
    expect([onSale(d, 'offer_s', NOW), onSale(d, 'offer_m', NOW), onSale(d, 'offer_s', NOW + 3 * HOUR)]).toEqual([true, false, false]);
    expect(applyPurchase(d, 'offer_s', 'x1', shown, NOW + HOUR)).toEqual(shown);
    expect([d.gems, d.coins, d.boosters.tow + d.boosters.shed]).toEqual([shown.gems, 500, shown.boosters.length]);
    expect(d.offer).toMatchObject({ key: '', reward: null, dismissStreak: 0, spent: 99, lastPurchaseAt: NOW + HOUR });
    expect(applyPurchase(d, 'offer_s', 'x1', shown)).toBeNull();
    expect(d.gems).toBe(shown.gems);
  });
  it('подтвердили позже — состав прежний, хотя таймер вышел', () => {
    const d = player();
    startOffer(d, NOW, yes);
    const reward = structuredClone(d.offer.reward!);
    d.shop.pending = [{ key: 'offer_s', at: NOW + HOUR, reward }];
    const e = migrate(JSON.parse(JSON.stringify(d)));
    expect(e.shop.pending).toEqual(d.shop.pending);
    expect(e.offer).toEqual(d.offer);
    syncOffer(e, NOW + 5 * HOUR);
    expect(applyPending(e, [{ id: 'com.severgames.harvestloop.offer_s', tx: 'late', at: NOW + 6 * HOUR }], NOW + 6 * HOUR)).toEqual([{ key: 'offer_s', reward }]);
    expect(e.gems).toBe(reward.gems);
  });
});

describe('сохранение и второе устройство', () => {
  it('старое сохранение: траты по отметкам, давнему игроку не ждать', () => {
    const old = JSON.parse(JSON.stringify(emptySave())) as Record<string, unknown>;
    delete old.offer;
    const shop = { ...(old.shop as object), noAds: true, gems: { a: 60, b: 500 } };
    const d = migrate({ ...old, version: 10, level: 75, shop });
    expect(d.offer.spent).toBe(499 + 99 + 699);
    expect(d.offer.firstDay).toBe('2026-01-01');
    expect(migrate({ ...old, version: 10, level: 5 }).offer.firstDay).toBe('');
  });
  it('пауза общая, купленное на другом устройстве здесь не висит', () => {
    const a = player();
    startOffer(a, NOW, yes);
    const b = { ...player(), updatedAt: new Date(NOW + HOUR).toISOString() };
    expect(mergeSaves(a, toCloudPayload(b)).offer).toMatchObject({ key: 'offer_s', shownAt: NOW });
    const c = migrate({ ...JSON.parse(JSON.stringify(a)), updatedAt: new Date(NOW + HOUR).toISOString() });
    applyPurchase(c, 'offer_s', 'z', c.offer.reward!, NOW + HOUR);
    const m = mergeSaves(a, toCloudPayload(c));
    expect(m.offer).toMatchObject({ key: '', reward: null, spent: 99, lastPurchaseAt: NOW + HOUR });
    expect(m.gems).toBe(c.gems);
  });
});
