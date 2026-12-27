// Облако: проверка полей формы, синхронизация с заглушкой хранилища (перенесено из Tinker Stack) и «Назад».
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLocale } from '../src/i18n';
import { emptySave, memoryBackend, SAVE_VERSION, SaveService } from '../src/state/save';
import { toCloudPayload, type CloudPayload } from '../src/state/merge';
import { CloudSync } from '../src/cloud/sync';
import type { CloudStore } from '../src/cloud/store';
import { authErrorMessage, validateEmail, validatePassword, validatePasswordPair } from '../src/cloud/validate';
import { backAction, openWindows, popBack, pushBack } from '../src/backNav';

describe('проверка полей формы', () => {
  beforeAll(() => setLocale('ru'));

  it('email', () => {
    expect(validateEmail('  Anna@Mail.com ')).toBeNull();
    expect(validateEmail('')).toBe('Введи email');
    expect(validateEmail('anna@mail')).toMatch(/опечатка/);
  });

  it('пароль: от 8 символов, повтор совпадает', () => {
    expect(validatePassword('1234567')).toMatch(/не короче 8/);
    expect(validatePassword('12345678')).toBeNull();
    expect(validatePassword('x'.repeat(73))).toMatch(/длинный/);
    expect(validatePasswordPair('12345678', '12345679')).toBe('Пароли не совпадают');
  });

  it('ошибки Supabase — понятным текстом', () => {
    expect(authErrorMessage({ code: 'invalid_credentials' })).toBe('Неверный email или пароль');
    expect(authErrorMessage({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' })).toMatch(/интернет/);
    expect(authErrorMessage({ code: 'что-то новое' })).toMatch(/попробуй ещё раз/);
    setLocale('en');
    expect(authErrorMessage({ code: 'invalid_credentials' })).toBe('Wrong email or password');
  });
});

function fakeStore(initial: CloudPayload | null = null) {
  const saved: CloudPayload[] = [];
  let cloud: unknown = initial;
  let fail = false;
  const store: CloudStore = {
    load: vi.fn(async () => {
      if (fail) throw new Error('offline');
      return cloud;
    }),
    save: vi.fn(async (_id: string, p: CloudPayload) => {
      if (fail) throw new Error('offline');
      cloud = p;
      saved.push(JSON.parse(JSON.stringify(p)));
    }),
  };
  return { store, saved, setFail: (v: boolean) => (fail = v) };
}

describe('синхронизация с облаком', () => {
  beforeEach(() => {
    SaveService.setBackend(memoryBackend());
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it('при входе: облако и устройство сливаются и записываются обратно', async () => {
    SaveService.update((d) => {
      d.stars = { 1: 3 };
      d.level = 2;
    });
    const cloud = { ...emptySave(new Date('2026-01-01T00:00:00Z')), stars: { 2: 2 as const }, level: 3, coins: 999 };
    const { store, saved } = fakeStore(toCloudPayload(cloud));
    const sync = new CloudSync(store, 1000);
    await sync.start('user-1');
    const d = SaveService.load();
    expect(d.stars).toEqual({ 1: 3, 2: 2 });
    expect(d.level).toBe(3);
    expect(d.coins).toBe(100); // устройство новее — монеты с устройства
    expect(saved.at(-1)!.stars).toEqual({ 1: 3, 2: 2 });
    expect(sync.status).toBe('synced');
  });

  it('в облаке ферма из более новой игры — её не читаем и не затираем', async () => {
    SaveService.update((d) => void (d.coins = 77));
    const { store, saved } = fakeStore({ ...toCloudPayload(emptySave()), version: SAVE_VERSION + 1, coins: 999 });
    const sync = new CloudSync(store, 1000);
    await sync.start('user-1');
    SaveService.update((d) => void (d.coins = 78));
    await vi.advanceTimersByTimeAsync(5000);
    await sync.flush();
    expect([SaveService.load().coins, saved.length, sync.status]).toEqual([78, 0, 'offline']);
  });

  it('изменения уходят одной записью после паузы; смена настроек — не повод писать в облако', async () => {
    const { store, saved } = fakeStore();
    const sync = new CloudSync(store, 1000);
    await sync.start('user-1');
    const before = saved.length;
    SaveService.update((d) => (d.coins = 10));
    SaveService.update((d) => (d.coins = 20));
    SaveService.update((d) => (d.harvest = 5));
    expect(saved.length).toBe(before);
    await vi.advanceTimersByTimeAsync(1100);
    expect(saved.length).toBe(before + 1);
    expect(saved.at(-1)).toMatchObject({ coins: 20, harvest: 5 });
    // Сохранение с теми же данными (только настройки) — payload другой лишь по времени: проверяем, что настроек в нём нет.
    expect('settings' in saved.at(-1)!).toBe(false);
  });

  it('без сети — статус offline, следующее изменение повторит запись', async () => {
    const { store, saved, setFail } = fakeStore();
    const sync = new CloudSync(store, 500);
    setFail(true);
    await sync.start('user-1');
    expect(sync.status).toBe('offline');
    setFail(false);
    SaveService.update((d) => (d.level = 4));
    await vi.advanceTimersByTimeAsync(600);
    expect(sync.status).toBe('synced');
    expect(saved.at(-1)!.level).toBe(4);
  });

  it('после выхода облако не трогаем', async () => {
    const { store, saved } = fakeStore();
    const sync = new CloudSync(store, 500);
    await sync.start('user-1');
    sync.stop();
    const n = saved.length;
    SaveService.update((d) => (d.level = 5));
    await vi.advanceTimersByTimeAsync(600);
    expect(saved.length).toBe(n);
    expect(sync.status).toBe('off');
  });

  it('flush дописывает отложенное изменение сразу', async () => {
    const { store, saved } = fakeStore();
    const sync = new CloudSync(store, 5000);
    await sync.start('user-1');
    SaveService.update((d) => (d.level = 6));
    await sync.flush();
    expect(saved.at(-1)!.level).toBe(6);
  });
});

describe('«Назад» на Android', () => {
  it('порядок: HTML-окно → окно игры → уровень → ферма (свернуть)', () => {
    expect(backAction(['Farm'], 0, true)).toEqual({ kind: 'html' });
    expect(backAction(['Level'], 1, false)).toEqual({ kind: 'window' });
    expect(backAction(['Preload'], 0, false)).toEqual({ kind: 'ignore' });
    expect(backAction(['Level'], 0, false)).toEqual({ kind: 'level' });
    expect(backAction(['Farm'], 0, false)).toEqual({ kind: 'exit' });
  });

  it('окна закрываются сверху вниз', () => {
    const closed: string[] = [];
    const offA = pushBack(() => closed.push('a'));
    pushBack(() => closed.push('b'));
    expect(openWindows()).toBe(2);
    popBack();
    expect(closed).toEqual(['b']);
    offA();
    expect(popBack()).toBe(true); // b всё ещё зарегистрировано: снимает себя само при закрытии окна
    expect(closed).toEqual(['b', 'b']);
  });
});
