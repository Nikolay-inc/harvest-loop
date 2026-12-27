import raw17 from './fixtures/save-v17.json';
import { fits, hasAccess, roadless, sizeOf, typeOf } from '../src/farm/farm';
import { PLOT_COUNT, plotOf } from '../src/farm/map';
import { tourDue } from '../src/farm/newbie';
import { mergeSaves } from '../src/state/merge';
import { beforeEach, describe, expect, it } from 'vitest';
import { emptySave, memoryBackend, migrate, SAVE_KEY, SAVE_VERSION, SaveService, type Migration, type SaveData } from '../src/state/save';
import { createPreferencesBackend, type PrefsApi } from '../src/state/preferencesBackend';

/** Настоящие сохранения 17-й версии: развитая ферма (scripts/richSave.ts того дня) и новый игрок. */
const v17 = raw17 as unknown as { rich: SaveData; fresh: SaveData; roadless: string[] };
/** Участок карты в 6 столбцов на карте в 16. */
const wide = (p: number) => Math.floor(p / 6) * 16 + (p % 6) + 5;

describe('формат сохранения', () => {
  it('новое сохранение — по схеме плана', () => {
    const s = emptySave(new Date('2026-12-20T10:00:00Z'));
    expect(s).toMatchObject({
      version: SAVE_VERSION,
      updatedAt: '2026-12-20T10:00:00.000Z',
      harvest: 160,
      coins: 100,
      level: 1,
      stars: {},
      boosters: { tow: 1, shed: 1, turn: 0 },
      inventory: [],
      cozyClaimed: 0,
      farmerXp: 0,
      tractorsOwned: ['classic'],
      tractorSkin: 'classic',
      flags: {},
    });
    expect(s.quests).toEqual({ day: '', list: [], chestClaimed: false });
    expect(s.buildings.map((b) => b.type)).toEqual(expect.arrayContaining(['house', 'barn', 'bed']));
    expect(s.plots.filter(Boolean)).toHaveLength(4);
  });

  it('v1 → v2: накопленное остаётся, появляются стартовая ферма и запас нового игрока', () => {
    const d = migrate({ version: 1, harvest: 50, coins: 30, level: 4, boosters: { tow: 2 }, buildings: [], plots: [] });
    expect(d).toMatchObject({ version: SAVE_VERSION, harvest: 210, coins: 130, level: 4, boosters: { tow: 3, shed: 1, turn: 0 } });
    expect(d.buildings.some((b) => b.type === 'house')).toBe(true);
    expect(d.plots.filter(Boolean)).toHaveLength(4);
  });

  it('мусор, пустое и сохранение без версии — новое сохранение', () => {
    for (const raw of [null, undefined, 42, 'x', [], {}, { level: 9 }, { version: 0, level: 9 }, { version: '1' }]) {
      expect(migrate(raw).level).toBe(1);
    }
  });

  it('битые поля текущей версии — значения по умолчанию, хорошие остаются', () => {
    const d = migrate({
      version: SAVE_VERSION,
      updatedAt: 'не дата',
      harvest: -5,
      coins: 12.7,
      level: 4,
      stars: { 1: 3, 2: 5, x: 2, 3: 1, 0: 2 },
      boosters: { tow: 2, shed: 'a' },
      buildings: [{ id: 'b1', type: 'coop', x: 1, y: 2, lv: 7, t0: 100 }, { id: 'b1', type: 'coop', x: 0, y: 0 }, { id: 'b2', type: 'mill', x: 1.5, y: 0 }, 'x'],
      plots: [true, 'yes', false],
      inventory: [{ type: 'mill', lv: 2 }, { lv: 1 }],
      tractorsOwned: ['retro', 'retro', 5],
      tractorSkin: 'golden',
      quests: { day: '2026-12-20', list: [{ id: 'q1', goal: 2, progress: 3, claimed: true }, { id: 'q2', progress: 1 }], chestClaimed: 'yes' },
      flags: { tut_1: true, tut_2: 'yes' },
      settings: { lang: 'xx', sound: false },
      junk: 1,
    });
    expect(d.harvest).toBe(0);
    expect(d.coins).toBe(12);
    expect(d.level).toBe(4);
    expect(d.stars).toEqual({ 1: 3, 3: 1 });
    expect(d.boosters).toEqual({ tow: 2, shed: 0, turn: 0 });
    expect(d.buildings).toEqual([{ id: 'b1', type: 'coop', x: 1, y: 2, lv: 5, t0: 100 }]);
    expect(d.plots).toHaveLength(PLOT_COUNT);
    expect(d.plots.filter(Boolean)).toHaveLength(1);
    expect(d.inventory).toEqual([{ type: 'mill', lv: 2 }]);
    expect(d.tractorsOwned).toEqual(['classic', 'retro']);
    expect(d.tractorSkin).toBe('classic'); // golden не куплен
    expect(d.quests).toEqual({ day: '2026-12-20', list: [{ id: 'q1', goal: 2, progress: 2, claimed: true }], chestClaimed: false });
    expect(d.flags).toEqual({ tut_1: true });
    expect(d.settings).toEqual({ lang: '', sound: false, music: true, vibration: true, reduceMotion: false, notify: false, lastCrop: '' });
    expect('junk' in d).toBe(false);
    expect(Date.parse(d.updatedAt)).not.toBeNaN();
  });

  it('миграции идут цепочкой по version до текущей', () => {
    const steps: Record<number, Migration> = {
      1: (d) => ({ ...d, coins: (d.gold as number) ?? 0 }),
      2: (d) => ({ ...d, harvest: ((d.coins as number) ?? 0) * 2 }),
    };
    const d = migrate({ version: 1, gold: 50, level: 3 }, steps, 3);
    expect(d.version).toBe(SAVE_VERSION);
    expect(d.coins).toBe(50);
    expect(d.harvest).toBe(100);
    expect(d.level).toBe(3);
    // С середины цепочки — только оставшиеся шаги.
    expect(migrate({ version: 2, coins: 7 }, steps, 3).harvest).toBe(14);
  });

  it('v5 → сейчас: старая ферма получает подъезд и встаёт на новую карту на те же места относительно дома', () => {
    const d = migrate({
      version: 5,
      level: 35,
      plots: Array.from({ length: 36 }, (_, i) => [3, 4, 6, 7, 13].includes(i)),
      buildings: [
        { id: 's1', type: 'house', x: 1, y: 4, lv: 1, t0: 0 },
        { id: 's14', type: 'path', x: 2, y: 6, lv: 1, t0: 0 },
        { id: 's15', type: 'path', x: 2, y: 7, lv: 1, t0: 0 },
        { id: 's16', type: 'path', x: 2, y: 8, lv: 1, t0: 0 },
        { id: 'b1', type: 'bakery', x: 3, y: 13, lv: 2, t0: 0 },
        { id: 'b2', type: 'clock', x: 3, y: 28, lv: 1, t0: 0 },
      ],
    });
    const at = (id: string) => ((b) => [b.x - 15, b.y])(d.buildings.find((b) => b.id === id)!);
    expect([at('s1'), at('b1')]).toEqual([[7, 4], [9, 14]]);
    // Старые 3, 4, 6, 7 и подаренные 9, 10 — вокруг дома, 13 — за мостом.
    expect(d.plots.flatMap((o, p) => (o ? [p] : []))).toEqual([8, 9, 14, 15, 20, 21, 27].map(wide));
    expect(hasAccess(d, d.buildings[0])).toBe(true);
  });

  it('v7 → сейчас: участки и постройки, которым места нет, переезжают целиком; ничего не теряется', () => {
    const old = [
      { id: 'h', type: 'house', x: 1, y: 6 },
      { id: 'mill', type: 'mill', x: 6, y: 3 },
      { id: 'bakery', type: 'bakery', x: 3, y: 17 },
      { id: 'clock', type: 'clock', x: 5, y: 30 },
      { id: 'fence', type: 'fence', x: 3, y: 28 },
      { id: 'townhall', type: 'townhall', x: 4, y: 31 },
    ].map((b) => ({ ...b, lv: 2, t0: 0 }));
    const d = migrate({ version: 7, level: 80, plots: Array(36).fill(true), buildings: old, inventory: [] });
    const at = (id: string) => ((b) => b && [b.x - 15, b.y])(d.buildings.find((b) => b.id === id));
    expect([at('h'), at('mill'), at('bakery')]).toEqual([[7, 6], [12, 3], [9, 17]]);
    // Вся старая земля открыта; южные ряды (со 147-го уровня) — ещё впереди.
    expect(d.plots.flatMap((o, p) => (o ? [p] : []))).toEqual(Array.from({ length: 36 }, (_, p) => wide(p)));
    // Часы и забор стояли на одном участке — и остались рядом.
    const [clock, fence] = [at('clock')!, at('fence')!];
    expect([clock[0] - fence[0], clock[1] - fence[1]]).toEqual([2, 2]);
    expect(d.buildings.length + d.inventory.length).toBe(old.length);
    for (const b of d.buildings) expect(fits(d, typeOf(b), b.x, b.y, b.id), b.id).toBe(true);
    // Половина карты открыта — столько же участков и после переноса, все у открытой земли.
    const half = migrate({ version: 7, level: 65, plots: Array.from({ length: 36 }, (_, i) => i < 16 || i === 25 || i === 28), buildings: old.slice(0, 2) });
    expect(half.plots.filter(Boolean)).toHaveLength(18);
  });

  it('v13 → сейчас: открытые участки остаются, 4-й и 5-й уровень построек переживают загрузку', () => {
    const d = migrate({ version: 13, level: 170, plots: Array(36).fill(true), buildings: [{ id: 'b', type: 'coop', x: 0, y: 0, lv: 5, t0: 0 }, { id: 'g', type: 'garage', x: 3, y: 0, lv: 5, t0: 0 }], inventory: [{ type: 'mill', lv: 4 }] });
    expect(d.plots.filter(Boolean)).toHaveLength(36);
    expect(d.buildings.map((b) => b.lv)).toEqual([5, 3]);
    expect(d.inventory[0].lv).toBe(4);
  });

  it('v17 → v18: карта шире — развитая ферма стоит, как стояла', () => {
    const d = migrate(structuredClone(v17.rich));
    const was = v17.rich;
    expect(d.buildings).toHaveLength(was.buildings.length);
    was.buildings.forEach((b, i) => {
      const { x, ...rest } = d.buildings[i];
      const { x: x0, ...rest0 } = b;
      expect(rest).toMatchObject(rest0);
      expect(x - x0, b.id).toBe(15);
      // Ни на дороге, ни на реке; земля под постройкой — та же, что была (пруд этой фермы стоял на закрытой).
      const n = sizeOf(b);
      for (let k = 0; k < n * n; k++) {
        const [i, j] = [k % n, Math.floor(k / n)];
        const p = plotOf(x + i, b.y + j);
        const p0 = Math.floor((b.y + j > 13 ? b.y + j - 2 : b.y + j) / 3) * 6 + Math.floor((x0 + i) / 3);
        expect(p, `${b.id} ${b.type}`).toBe(wide(p0));
        expect(d.plots[p]).toBe(was.plots[p0]);
      }
    });
    expect(d.plots).toHaveLength(PLOT_COUNT);
    expect(d.plots.flatMap((o, p) => (o ? [p] : []))).toEqual(was.plots.flatMap((o, p) => (o ? [wide(p)] : [])));
    // Подъезды те же, запас, склад и монеты не тронуты.
    expect(roadless(d).map((b) => b.id)).toEqual(v17.roadless);
    expect([d.inventory, d.barn, d.coins, d.level]).toEqual([was.inventory, was.barn, was.coins, was.level]);
  });
  it('v17 → v18: нетронутая стартовая ферма — как у нового игрока; облёт карты — только новичкам', () => {
    const d = migrate(structuredClone(v17.fresh));
    const now = emptySave();
    // Грядки прежнего сохранения помнят свой срок роста (v19).
    expect(d.buildings.map(({ grow, ...b }) => b)).toEqual(now.buildings);
    expect(d.plots).toEqual(now.plots);
    expect(tourDue({ ...d, flags: { ...d.flags, tut_farm_intro: true } })).toBe(true);
    const known = migrate({ ...structuredClone(v17.fresh), flags: { tut_farm_intro: true } });
    expect(tourDue(known)).toBe(false);
    // Облако проходит той же дорогой: на втором устройстве лежит старая карта.
    const merged = mergeSaves(now, { ...structuredClone(v17.rich), updatedAt: '2099-01-01T00:00:00.000Z' });
    expect(merged.buildings.find((b) => b.type === 'house')).toMatchObject({ x: 22, y: 6 });
    expect(merged.plots).toHaveLength(PLOT_COUNT);
  });

  it('v18 → v19: посаженное дозревает по прежнему сроку, стройки не меняются', () => {
    const build = { from: 1000, end: 9000 };
    const old = { ...emptySave(), version: 18, buildings: [{ id: 'a', type: 'bed', x: 18, y: 6, lv: 1, t0: 5, crop: 'grape' }, { id: 'b', type: 'bed', x: 19, y: 6, lv: 1, t0: 5 }, { id: 'c', type: 'mill', x: 20, y: 6, lv: 1, t0: 5, build }] };
    const d = migrate(structuredClone(old));
    expect(d.version).toBe(SAVE_VERSION);
    expect(d.buildings.map((b) => b.grow)).toEqual([9000, undefined, undefined]);
    expect(d.buildings[2].build).toEqual(build);
    expect(migrate(structuredClone(d)).buildings).toEqual(d.buildings);
  });

  it('нет шага миграции — ошибка, а не тихая потеря данных', () => {
    expect(() => migrate({ version: 1 }, {}, 2)).toThrow(/no migration from v1/);
  });

  it('сохранение более новой версии читается без потери известных полей', () => {
    expect(migrate({ version: SAVE_VERSION + 1, level: 12, coins: 300 })).toMatchObject({ version: SAVE_VERSION, level: 12, coins: 300 });
  });
});

describe('SaveService', () => {
  let backend: ReturnType<typeof memoryBackend>;
  beforeEach(() => {
    backend = memoryBackend();
    SaveService.setBackend(backend);
    SaveService.now = () => new Date('2026-12-20T12:00:00Z');
  });

  it('новому игроку сразу пишет сохранение текущей версии', () => {
    expect(SaveService.load().level).toBe(1);
    expect(JSON.parse(backend.dump()[SAVE_KEY]).version).toBe(SAVE_VERSION);
  });

  it('update меняет и ставит updatedAt; после «перезагрузки» данные те же', () => {
    SaveService.update((d) => {
      d.level = 5;
      d.coins = 120;
      d.stars[4] = 2;
    });
    SaveService.setBackend(memoryBackend(backend.dump())); // как новый запуск
    const d = SaveService.load();
    expect(d).toMatchObject({ level: 5, coins: 120, stars: { 4: 2 }, updatedAt: '2026-12-20T12:00:00.000Z' });
  });

  it('replace не трогает updatedAt и сообщает подписчикам', () => {
    const seen: string[] = [];
    const off = SaveService.subscribe((d) => seen.push(d.updatedAt));
    SaveService.replace({ ...emptySave(new Date('2025-01-01T00:00:00Z')), level: 9 });
    off();
    expect(SaveService.load().level).toBe(9);
    expect(seen).toEqual(['2025-01-01T00:00:00.000Z']);
  });

  it('нецелая версия — мусор: новое сохранение', () => {
    const raw = JSON.stringify({ version: 0.5 });
    const b = memoryBackend({ [SAVE_KEY]: raw });
    SaveService.setBackend(b);
    expect(SaveService.load().level).toBe(1);
    expect(JSON.parse(b.dump()[SAVE_KEY]).version).toBe(SAVE_VERSION);
  });
});

describe('Preferences в приложении', () => {
  const fakePrefs = (init: Record<string, string> = {}) => {
    const mem = new Map(Object.entries(init));
    const api: PrefsApi = {
      get: async ({ key }) => ({ value: mem.get(key) ?? null }),
      set: async ({ key, value }) => void mem.set(key, value),
      remove: async ({ key }) => void mem.delete(key),
    };
    return { api, mem };
  };

  it('пишет с задержкой одной записью, flush — сразу; первый запуск переносит localStorage', async () => {
    const { api, mem } = fakePrefs();
    const legacy = { getItem: (k: string) => (k === SAVE_KEY ? JSON.stringify({ version: 1, level: 7 }) : null) };
    const b = await createPreferencesBackend(api, { delayMs: 10_000, legacyLocalStorage: legacy });
    expect(JSON.parse(mem.get(SAVE_KEY)!).level).toBe(7);
    b.write(SAVE_KEY, '{"version":1,"level":8}');
    b.write(SAVE_KEY, '{"version":1,"level":9}');
    expect(JSON.parse(mem.get(SAVE_KEY)!).level).toBe(7);
    await b.flush();
    expect(JSON.parse(mem.get(SAVE_KEY)!).level).toBe(9);
  });
});
