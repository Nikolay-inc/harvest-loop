import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sdk = vi.hoisted(() => ({
  native: true,
  setEnabled: vi.fn(async () => undefined),
  logEvent: vi.fn(async (_: unknown) => undefined),
  fetchAndActivate: vi.fn(async () => undefined),
  getString: vi.fn(async ({ key }: { key: string }) => (key === 'price_continue' ? { value: '75', source: 2 } : { value: '', source: 0 })),
}));
vi.mock('@capacitor/core', () => ({ registerPlugin: () => sdk }));
vi.mock('../src/platform', () => ({ isNative: () => sdk.native }));

import { EVENTS, setAnalyticsProvider, track } from '../src/analytics';
import { initFirebase, needsConsent, toFirebase } from '../src/analytics/firebase';
import { applyRemote, initRemote, remoteDefaults, setRemoteProvider } from '../src/analytics/remoteConfig';

beforeEach(() => {
  sdk.native = true;
  vi.clearAllMocks();
});
afterEach(() => {
  setAnalyticsProvider(null);
  setRemoteProvider(null);
  applyRemote(remoteDefaults());
  vi.unstubAllGlobals();
});

describe('Firebase', () => {
  it('согласие нужно в ЕЭЗ, Британии и Швейцарии и когда пояс неизвестен', () => {
    for (const z of ['Europe/Berlin', 'Europe/London', 'Europe/Zurich', 'Atlantic/Canary', 'Asia/Nicosia', 'UTC', 'Etc/GMT+3', '', undefined]) expect(needsConsent(z), String(z)).toBe(true);
    for (const z of ['Europe/Moscow', 'Europe/Belgrade', 'Europe/Istanbul', 'America/New_York', 'Asia/Almaty', 'Asia/Tbilisi']) expect(needsConsent(z), z).toBe(false);
  });
  it('имена событий подходят Firebase, session_start не уходит, флаги — числа, строки — до 100 знаков', () => {
    for (const n of EVENTS) expect(n).toMatch(/^(?!firebase_|google_|ga_)[a-z][a-z0-9_]{0,39}$/);
    expect(toFirebase('session_start', {})).toBeNull();
    expect(toFirebase('farm_plant', { crop: 'x'.repeat(120), swipe: true, n: 2 })).toEqual({ name: 'farm_plant', params: { crop: 'x'.repeat(100), swipe: 1, n: 2 } });
  });
  it('в приложении события уходят в Firebase', () => {
    initFirebase('Asia/Almaty');
    track('level_start', { level: 3 });
    expect(sdk.setEnabled).toHaveBeenCalledWith({ enabled: true });
    expect(sdk.logEvent).toHaveBeenCalledExactlyOnceWith({ name: 'level_start', params: { level: 3 } });
  });
  it('без согласия и в вебе не уходит ничего', () => {
    initFirebase('Europe/Paris');
    track('level_start', { level: 3 });
    expect(sdk.setEnabled).toHaveBeenCalledExactlyOnceWith({ enabled: false });
    sdk.native = false;
    initFirebase('Asia/Almaty');
    track('level_start', { level: 3 });
    expect(sdk.setEnabled).toHaveBeenCalledTimes(1);
    expect(sdk.logEvent).not.toHaveBeenCalled();
  });
  it('с сервера берутся только заданные там значения', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
    initFirebase('Europe/Paris');
    initRemote();
    await vi.waitFor(() => expect(store.size).toBe(1));
    expect(JSON.parse([...store.values()][0])).toEqual({ price_continue: '75' });
  });
});
