// Что открылось: сверяем с настоящими таблицами, своих списков у функции нет.
import { describe, expect, it } from 'vitest';
import { def, ITEM_TYPES, SEEDS, SHOP_BUILD, SHOP_DECO, shopItemsAt } from '../src/data/buildings';
import { TURN_FROM } from '../src/data/boosters';
import { PASS } from '../src/data/pass';
import { shopCalls, tabCalls } from '../src/farm/alerts';
import { limitOf, xpFor } from '../src/farm/farm';
import { farmerUnlocks, newInShop, nextUnlock, seeShop, unlocksBetween } from '../src/farm/unlocks';
import en from '../src/i18n/en.json';
import { mergeSaves, toCloudPayload } from '../src/state/merge';
import { emptySave, migrate, SAVE_VERSION } from '../src/state/save';

const ids = (from: number, to: number) => unlocksBetween(from, to).map((u) => u.id);

describe('открытия по уровням головоломки', () => {
  it('4 — домик, 5 — сено и «Ярмарка», 6 — коровник, помидор, заказы и молоко, 9 — мельница', () => {
    expect(ids(3, 4)).toContain('cottage');
    expect(ids(4, 5)).toEqual(expect.arrayContaining(['grass', 'pass']));
    expect(ids(5, 6).slice(0, 3)).toEqual(['cowshed', 'tomato', 'orders']);
    expect(ids(5, 6)).toContain('milk');
    expect(ids(8, 9)[0]).toBe('mill');
    expect(ids(TURN_FROM - 1, TURN_FROM)).toContain('turn');
  });
  it('граница: левый уровень не входит, правый входит; пустой диапазон пуст', () => {
    expect(ids(6, 6)).toEqual([]);
    expect(ids(7, 3)).toEqual([]);
    expect(ids(6, 7)).not.toContain('cowshed');
  });
  it('награды событий и уже стоящие постройки не попадают', () => {
    const every = ids(0, 9999);
    for (const t of ITEM_TYPES) {
      const it = def(t);
      expect(every.includes(t) && t !== 'orders', t).toBe(!it.fixed && !(it.event && !it.gems));
    }
  });
  it('таблицы — единственный источник: каждый предмет и растение открывается ровно на своём уровне', () => {
    for (const t of [...SHOP_BUILD, ...SHOP_DECO]) expect(unlocksBetween(def(t).level - 1, def(t).level).find((u) => u.id === t), t).toMatchObject({ level: def(t).level, buyable: true });
    for (const [s, q] of Object.entries(SEEDS)) expect(ids(q.level - 1, q.level), s).toContain(s);
  });
  it('участки — одной строкой на диапазон, названия есть в переводах', () => {
    expect(ids(1, 60).filter((x) => x.startsWith('plot'))).toEqual(['plot_2']);
    for (const u of unlocksBetween(0, 9999)) expect(en, u.nameKey).toHaveProperty(u.nameKey);
  });
  it('выключили «Ярмарку» с сервера — о ней ни слова', () => {
    PASS.enabled = false;
    expect(ids(4, 5)).not.toContain('pass');
    PASS.enabled = true;
  });
  it('ближайшее впереди: после 8-го — мельница, после 300-го — земля, в конце — ничего', () => {
    expect(nextUnlock(400)).toMatchObject({ kind: 'building', n: 1, level: 401 });
    expect(nextUnlock(405)).toMatchObject({ kind: 'plot', level: 410 });
    expect(nextUnlock(8)).toMatchObject({ id: 'mill', level: 9 });
    expect(nextUnlock(950)).toMatchObject({ kind: 'building', n: 1 });
    expect(nextUnlock(1000)).toBeNull();
  });
});

describe('открытия по уровню фермера', () => {
  it('2 и 4 — ещё грядка, 3 — ничего; предел тот же, что в магазине', () => {
    expect(farmerUnlocks(1, 2)).toMatchObject([{ id: 'bed', n: 1, max: 6 }]);
    expect(farmerUnlocks(2, 3)).toEqual([]);
    expect(farmerUnlocks(3, 4)).toMatchObject([{ n: 1, max: 7 }]);
    expect(farmerUnlocks(1, 6)).toMatchObject([{ n: 3, max: 8 }]);
    expect(farmerUnlocks(4, 4)).toEqual([]);
    for (const n of [2, 4, 7, 60]) expect(limitOf({ ...emptySave(), farmerXp: xpFor(n) }, 'bed')).toBe(farmerUnlocks(-10, n)[0].max);
  });
});

describe('метка «NEW»', () => {
  it('у нового игрока меток нет; уровень открыл — точка на своей вкладке, посмотрел — погасла', () => {
    const d = { ...emptySave(), coins: 0, harvest: 0 };
    expect([newInShop(d, 'build'), newInShop(d, 'deco'), shopCalls(d)]).toEqual([[], [], false]);
    d.level = 6;
    expect(newInShop(d, 'build')).toEqual(['cottage', 'cowshed']);
    expect(newInShop(d, 'deco')).toContain('bench');
    expect([tabCalls(d, 'build'), tabCalls(d, 'deco'), shopCalls(d)]).toEqual([true, true, true]);
    seeShop(d, 'build');
    expect([tabCalls(d, 'build'), tabCalls(d, 'deco')]).toEqual([false, true]);
    seeShop(d, 'deco');
    expect(shopCalls(d)).toBe(false);
  });
});

describe('сохранение', () => {
  it('v16 → v17: всё открытое уже показано, окно и метки не вываливаются', () => {
    const { unlocksSeenLevel: _a, shopSeen: _b, ...old } = emptySave();
    const d = migrate({ ...old, version: 16, level: 59 });
    expect([d.version, d.unlocksSeenLevel, d.shopSeen]).toEqual([SAVE_VERSION, 59, shopItemsAt(59)]);
    expect([unlocksBetween(d.unlocksSeenLevel, d.level), newInShop(d, 'build'), newInShop(d, 'deco')]).toEqual([[], [], []]);
  });
  it('мусор в полях чинится, показанное не обгоняет уровень', () => {
    const d = migrate({ ...emptySave(), level: 5, unlocksSeenLevel: 40, shopSeen: ['coop', 'coop', 'nope', 7] });
    expect([d.unlocksSeenLevel, d.shopSeen]).toEqual([5, ['coop']]);
    expect(migrate({ ...emptySave(), level: 5, unlocksSeenLevel: 'x', shopSeen: null })).toMatchObject({ unlocksSeenLevel: 5, shopSeen: shopItemsAt(5) });
  });
  it('через облако: показанное — максимум, просмотренное — вместе', () => {
    const a = { ...emptySave(), level: 9, unlocksSeenLevel: 4, shopSeen: ['coop' as const] };
    const b = { ...emptySave(), level: 9, unlocksSeenLevel: 9, shopSeen: ['mill' as const] };
    const m = mergeSaves(a, toCloudPayload(b));
    expect(m.unlocksSeenLevel).toBe(9);
    expect([...m.shopSeen].sort()).toEqual(['coop', 'mill']);
  });
});
