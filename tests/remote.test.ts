import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EVENTS, recentEvents, sessionStart, setAnalyticsProvider, track } from '../src/analytics';
import { applyRemote, initRemote, parseMoves, parseRemote, remoteDefaults, setRemoteProvider } from '../src/analytics/remoteConfig';
import { BOOSTER_PRICE, CONTINUE, continueMoves, continuePrice } from '../src/data/boosters';
import { def, SEEDS } from '../src/data/buildings';
import { PENS, PRICE, RECIPES } from '../src/data/goods';
import { CHEST } from '../src/data/chests';
import { levelData } from '../src/data/levels';
import { MARKET } from '../src/data/market';
import { levelReward } from '../src/data/rewards';
import { PLOT_PRICES } from '../src/farm/map';
import { AD_RULES, PRODUCTS } from '../src/monetization/rules';
import { GEMS } from '../src/data/gems';
import { PASS } from '../src/data/pass';
import { upgradePrice } from '../src/farm/farm';
import { TEMPLATE_FILE, templateText } from '../scripts/remoteTemplate';

const set = (raw: Record<string, unknown>) => applyRemote(parseRemote(raw));
const snapshot = () => JSON.stringify([def('coop'), def('bench'), SEEDS, PRICE, PENS, RECIPES, PLOT_PRICES, BOOSTER_PRICE, CONTINUE, CHEST, AD_RULES, MARKET, GEMS, PASS, PRODUCTS, def('carousel'), levelReward(10, 30, 2, 1, false), levelData(10).moves]);
afterEach(() => {
  applyRemote(remoteDefaults());
  setRemoteProvider(null);
  setAnalyticsProvider(null);
  vi.unstubAllGlobals();
});

describe('настройки с сервера', () => {
  it('значения по умолчанию ничего не меняют — они те же, что в правилах игры', () => {
    const was = snapshot();
    applyRemote(remoteDefaults());
    expect(snapshot()).toBe(was);
  });
  it('цены, награды, таймеры, шансы, реклама и событие меняются; второй раз — от исходных чисел', () => {
    const [coop, bench, moves] = [def('coop').price, def('bench').price, levelData(10).moves];
    for (let i = 0; i < 2; i++) set({ price_buildings_mult: '2', price_decor_mult: 0.5, farm_time_mult: 2, crop_time_mult: 1.5, price_booster_tow: '10', price_continue: 99, continue_second_mult: 3, continue_moves_late: 4, chest_tractor: 1, ads_interstitial_enabled: 'false', ads_interstitial_gap_sec: 60, market_every: 7, market_anchor: '2027-01-01', reward_coins_base: 100, level_moves_extra: '10:2' });
    expect(def('coop').price).toBe(coop * 2);
    expect(PENS.coop!.time).toBe(40 * 60);
    expect(SEEDS.carrot.time).toBe(45 * 60);
    // Улучшения в монетах от цены в урожае не зависят.
    expect(upgradePrice({ type: 'coop', lv: 1 })).toBe(480);
    expect(def('bench').price).toBe(Math.round(bench * 0.5));
    expect(BOOSTER_PRICE.tow).toBe(10);
    expect([continuePrice(1), continuePrice(31), continuePrice(1, 1), continueMoves(20)]).toEqual([99, 90, 297, 4]);
    expect(CHEST.tractor).toBe(1);
    expect(AD_RULES).toMatchObject({ interstitials_enabled: false, gapMs: 60_000 });
    expect(MARKET).toMatchObject({ every: 7, anchor: '2027-01-01' });
    expect(levelReward(1, 10, 0, 1, false).coins).toBe(104);
    expect(levelData(10).moves).toBe(moves + 2);
  });
  it('урожай за уровни: общий множитель не трогает первые десять, кривая — по точкам, ошибка в ней — прежняя', () => {
    const at = (l: number) => levelReward(l, 100, 0, 1, false).harvest;
    const was = [5, 10, 11, 30, 60].map(at);
    set({ reward_harvest_mult: 0.5 });
    expect([5, 10].map(at)).toEqual(was.slice(0, 2));
    [11, 30, 60].forEach((l, i) => expect(Math.abs(at(l) - was[i + 2] / 2)).toBeLessThanOrEqual(1));
    set({ reward_harvest_curve: '10:2, 20:1' });
    expect([1, 10, 15, 20, 900].map(at)).toEqual([200, 200, 150, 100, 100]);
    for (const bad of ['20:1,10:2', '10:9', '10:', 'мало']) {
      set({ reward_harvest_curve: bad });
      expect([5, 10, 11, 30, 60].map(at), bad).toEqual(was);
    }
  });
  it('клевер и «Ярмарка»: цены, наборы, номер и начало сезона', () => {
    set({ pass_premium_price: 250, season_id: 4, season_start: '2027-02-01', gems_pack_m: 220, gems_rush_minutes: 5, gems_rush_curve: 0.5, gems_deco_arch: 90 });
    expect(PASS).toMatchObject({ price: 250, id: 4, start: '2027-02-01' });
    expect([GEMS.packs.gems_m, PRODUCTS.gems_m.reward.gems, GEMS.rushMs, GEMS.rushCurve, def('fair_arch').gems]).toEqual([220, 220, 300_000, 0.5, 90]);
    expect(parseRemote({ season_start: 'скоро' }).season_start).toBe('');
  });
  it('мусор и числа вне границ отбрасываются', () => {
    expect(parseRemote({ price_booster_tow: -5, price_continue: 'дорого', chest_decor: 7, market_anchor: 'завтра', market_enabled: 'может', чужое: 1 })).toEqual(remoteDefaults());
    expect(parseMoves('8:1, 31-33:2,x:9,5:999')).toEqual({ 8: 1, 31: 2, 32: 2, 33: 2 });
  });
  it('шаблон для Firebase совпадает с числами в коде (npm run remote-template)', () => {
    expect(readFileSync(TEMPLATE_FILE, 'utf8')).toBe(templateText());
  });
  it('лимит ходов не опускается ниже решения', () => {
    set({ level_moves_extra: '10:-20' });
    const lv = levelData(10);
    expect(lv.moves).toBe(lv.best);
  });
  it('полученное действует со следующего запуска; сбой сервера не мешает', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    setRemoteProvider(async () => ({ price_continue: '75' }));
    initRemote();
    await Promise.resolve().then(() => undefined);
    expect(CONTINUE.price[0]).toBe(60);
    setRemoteProvider(() => Promise.reject(new Error('нет сети')));
    initRemote();
    expect(CONTINUE.price[0]).toBe(75);
  });
});

describe('аналитика', () => {
  it('события плана есть, в коде — только из таблицы, лишних в таблице нет', () => {
    for (const n of ['level_start', 'level_win', 'level_fail', 'booster_use', 'continue_used', 'building_buy', 'building_upgrade', 'plot_unlock', 'chest_open', 'quest_done', 'tractor_unlock', 'tutorial_step', 'session_day'])
      expect(EVENTS).toContain(n);
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(join(dir, f.name)) : f.name.endsWith('.ts') ? [join(dir, f.name)] : []));
    const code = walk('src').filter((f) => !f.endsWith('analytics/index.ts')).map((f) => readFileSync(f, 'utf8')).join('\n');
    for (const n of EVENTS) if (!n.startsWith('session_')) expect(code, n).toContain(`'${n}'`);
  });
  it('поставщик получает события; его сбой игру не роняет', () => {
    const got: string[] = [];
    setAnalyticsProvider((n) => {
      got.push(n);
      throw new Error('sdk');
    });
    track('level_start', { level: 1 });
    expect(got).toEqual(['level_start']);
  });
  it('session_day — раз в день, номер от первого запуска', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    const from = recentEvents().length;
    for (const day of [1, 1, 2, 9]) sessionStart(new Date(2027, 0, day, 12));
    expect(recentEvents().slice(from).filter((e) => e.name === 'session_day').map((e) => e.params.day)).toEqual([0, 1, 8]);
  });
});
