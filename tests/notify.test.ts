import { beforeEach, describe, expect, it, vi } from 'vitest';

// Система: поставленное видно в pending только после того, как schedule завершился, — как на телефоне.
const h = vi.hoisted(() => ({
  os: 'ios' as 'ios' | 'android',
  on: {} as Record<string, ((e?: unknown) => void)[]>,
  pending: new Set<number>(),
  shown: new Set<number>(),
  calls: 0,
  finish: null as (() => void) | null,
  slow: false,
}));
vi.mock('../src/platform', () => ({ isNative: () => true, platform: () => h.os, WEB_URL: '', LEGAL_URL: '' }));
vi.mock('@capacitor/app', () => ({ App: { addListener: async (name: string, fn: () => void) => void (h.on[name] ??= []).push(fn) } }));
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    schedule: async ({ notifications }: { notifications: { id: number }[] }) => {
      h.calls++;
      if (h.slow) await new Promise<void>((ok) => (h.finish = ok));
      for (const n of notifications) h.pending.add(n.id);
    },
    cancel: async ({ notifications }: { notifications: { id: number }[] }) => notifications.forEach((n) => h.pending.delete(n.id)),
    removeAllDeliveredNotifications: async () => h.shown.clear(),
  },
}));

const settle = () => new Promise((ok) => setTimeout(ok, 5));
const fire = (name: string, e?: unknown) => h.on[name].forEach((fn) => fn(e));
const active = (isActive: boolean) => fire('appStateChange', { isActive });
/** Свернуть и вернуть — в том порядке событий, что у плагина на каждой системе. */
const leave = () => (h.os === 'ios' ? (active(false), fire('pause')) : (fire('pause'), active(false)));
const enter = () => (h.os === 'ios' ? (fire('resume'), active(true)) : (active(true), fire('resume')));

async function start(os: 'ios' | 'android') {
  Object.assign(h, { os, on: {}, calls: 0, finish: null, slow: false });
  vi.resetModules();
  vi.stubGlobal('document', { hidden: false, addEventListener: () => undefined, querySelector: () => null });
  vi.stubGlobal('window', { addEventListener: () => undefined });
  const { SaveService } = await import('../src/state/save');
  SaveService.update((d) => void (d.settings.notify = true));
  const { initLifecycle } = await import('../src/lifecycle');
  initLifecycle({ events: { emit: () => true }, loop: { sleep: () => undefined, wake: () => undefined } } as never);
  await settle();
}

describe.each(['ios', 'android'] as const)('напоминания только вне игры: %s', (os) => {
  beforeEach(() => {
    h.pending.clear();
    h.shown.clear();
  });
  it('ушли в фон — стоят, вернулись — сняты, показанные убраны', async () => {
    await start(os);
    leave();
    await settle();
    expect(h.pending.size).toBeGreaterThan(0);
    h.shown.add(101);
    enter();
    await settle();
    expect([h.pending.size, h.shown.size]).toEqual([0, 0]);
  });
  it('вернулись раньше, чем система их поставила, — в конце ничего', async () => {
    await start(os);
    h.slow = true;
    leave();
    await settle();
    enter();
    await settle();
    expect(h.calls).toBe(1);
    h.finish!();
    await settle();
    expect(h.pending.size).toBe(0);
  });
  it('вернулись и сразу ушли снова — напоминания стоят', async () => {
    await start(os);
    h.slow = true;
    leave();
    await settle();
    enter();
    h.slow = false;
    leave();
    h.finish!();
    await settle();
    expect(h.pending.size).toBeGreaterThan(0);
  });
  it('реклама, покупка, запрос разрешения или шторка — не ставятся', async () => {
    await start(os);
    // iOS — только «неактивно», Android — только onPause.
    if (os === 'ios') active(false);
    else fire('pause');
    await settle();
    expect(h.calls).toBe(0);
    enter();
    active(false);
    await settle();
    expect(h.calls).toBe(0);
  });
  it('запуск игры снимает оставшиеся с прошлого раза', async () => {
    h.pending.add(101).add(102);
    h.shown.add(103);
    await start(os);
    expect([h.pending.size, h.shown.size]).toEqual([0, 0]);
  });
});
