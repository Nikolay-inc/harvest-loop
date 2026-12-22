import { describe, expect, it } from 'vitest';
import { emptySave, type SaveData } from '../src/state/save';
import { hasProgress, mergeSaves, toCloudPayload } from '../src/state/merge';

const at = (iso: string, patch: Partial<SaveData> = {}): SaveData => ({ ...emptySave(new Date(iso)), ...patch });

describe('слияние с облаком по updatedAt', () => {
  it('облака нет — сохранение устройства как есть', () => {
    const local = at('2026-12-20T10:00:00Z', { coins: 50 });
    expect(mergeSaves(local, null)).toBe(local);
  });

  it('облако новее — валюты, бустеры и постройки из облака', () => {
    const local = at('2026-12-20T10:00:00Z', { coins: 500, harvest: 40, boosters: { tow: 3, shed: 0, turn: 0 } });
    const cloud = toCloudPayload(
      at('2026-12-20T11:00:00Z', { coins: 80, harvest: 10, boosters: { tow: 1, shed: 2, turn: 0 }, buildings: [{ id: 'b1', type: 'coop', x: 2, y: 3, lv: 1, t0: 5 }] }),
    );
    const m = mergeSaves(local, cloud);
    expect(m).toMatchObject({ coins: 80, harvest: 10, boosters: { tow: 1, shed: 2, turn: 0 }, updatedAt: '2026-12-20T11:00:00.000Z' });
    expect(m.buildings).toHaveLength(1);
  });

  it('устройство новее — его валюты; облако не «воскрешает» потраченное', () => {
    const local = at('2026-12-20T12:00:00Z', { coins: 10 });
    const cloud = toCloudPayload(at('2026-12-20T11:00:00Z', { coins: 900 }));
    expect(mergeSaves(local, cloud).coins).toBe(10);
    expect(mergeSaves(local, cloud).updatedAt).toBe('2026-12-20T12:00:00.000Z');
  });

  it('заслуженное не теряется из более старого: уровень, звёзды, опыт, уют, тракторы, отметки', () => {
    // Гость на новом телефоне сыграл 1 уровень (новее), в облаке аккаунта — 20 уровней.
    const local = at('2026-12-20T12:00:00Z', { level: 2, stars: { 1: 3 }, farmerXp: 10, flags: { tut_level1: true } });
    const cloud = toCloudPayload(
      at('2026-12-01T00:00:00Z', { level: 21, stars: { 1: 2, 2: 3, 20: 1 }, farmerXp: 900, cozyClaimed: 4, tractorsOwned: ['classic', 'golden'], tractorSkin: 'golden', flags: { tut_farm: true } }),
    );
    const m = mergeSaves(local, cloud);
    expect(m.level).toBe(21);
    expect(m.stars).toEqual({ 1: 3, 2: 3, 20: 1 });
    expect(m.farmerXp).toBe(900);
    expect(m.cozyClaimed).toBe(4);
    expect(m.tractorsOwned).toEqual(['classic', 'golden']);
    expect(m.flags).toEqual({ tut_farm: true, tut_level1: true });
    expect(m.tractorSkin).toBe('classic'); // выбор — из более нового
  });

  it('настройки — всегда устройства, в облако не уходят', () => {
    const local = at('2026-12-01T00:00:00Z', { settings: { lang: 'ru', sound: false, music: true, vibration: true, reduceMotion: false, notify: false, lastCrop: '' } });
    const payload = toCloudPayload(at('2026-12-20T00:00:00Z'));
    expect('settings' in payload).toBe(false);
    expect(mergeSaves(local, payload).settings).toEqual({ lang: 'ru', sound: false, music: true, vibration: true, reduceMotion: false, notify: false, lastCrop: '' });
  });

  it('облако — мусор или старая версия: приводится тем же migrate', () => {
    const local = at('2026-12-20T00:00:00Z', { level: 3 });
    expect(mergeSaves(local, { junk: true }).level).toBe(3);
  });

  it('hasProgress — есть что терять', () => {
    expect(hasProgress(emptySave())).toBe(false);
    expect(hasProgress({ ...emptySave(), level: 2 })).toBe(true);
  });
});
