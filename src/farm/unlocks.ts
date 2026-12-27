// Что открылось (задача 18): всё, что становится доступно с уровнем головоломки, и то, что даёт уровень фермера.
// Своих списков нет: источник — те же таблицы, по которым живут магазин, грядки, участки, заказы и «Ярмарка».
// Чистые функции, тест — tests/unlocks.test.ts. Окна — src/ui/unlockWindow.ts.

import { BOOSTER_ICON, boostersFor, TURN_FROM } from '../data/boosters';
import { canUpgrade, def, extraLevels, ITEM_TYPES, SEEDS, SHOP_BUILD, shopItemsAt, type ItemType, type Seed } from '../data/buildings';
import { GOODS, isCrop, levelOf, ORDERS } from '../data/goods';
import { PASS } from '../data/pass';
import type { SaveData } from '../state/save';
import { bedLimit } from './farm';
import { PLOT_LEVELS } from './map';

export type UnlockKind = 'building' | 'crop' | 'feature' | 'plot' | 'booster' | 'deco' | 'good';

export interface Unlock {
  kind: UnlockKind;
  id: string;
  /** С какого уровня: головоломки, а у грядок — фермера. */
  level: number;
  /** Картинка: предмет каталога (building, deco, заказы), товар или растение (crop, good), иначе значок. */
  icon: string;
  nameKey: string;
  /** Продаётся в магазине. */
  buyable: boolean;
  /** На сколько вырос предел (грядки, ещё одна такая же постройка) и какой он теперь (грядки). */
  n?: number;
  max?: number;
}

/** Порядок важности: в окне видно первые четыре. Товар приходит вместе с постройкой — он последний. */
const ORDER: readonly UnlockKind[] = ['building', 'crop', 'feature', 'plot', 'booster', 'deco', 'good'];

/** Всё, что открывают уровни головоломки. */
function all(): Unlock[] {
  const out: Unlock[] = [];
  for (const t of ITEM_TYPES) {
    const it = def(t);
    // Награды событий не открываются уровнем, лавка и доска заказов уже стоят (о доске — «заказы» ниже).
    if (it.fixed || (it.event && !it.gems)) continue;
    out.push({ kind: canUpgrade(t) || t === 'bed' ? 'building' : 'deco', id: t, level: it.level, icon: t, nameKey: `item_${t}`, buyable: true });
    for (const level of extraLevels(t)) out.push({ kind: 'building', id: t, level, icon: t, nameKey: `item_${t}`, buyable: true, n: 1 });
  }
  for (const s of Object.keys(SEEDS) as Seed[]) out.push({ kind: 'crop', id: s, level: SEEDS[s].level, icon: s, nameKey: `crop_${s}`, buyable: false });
  for (const g of GOODS) if (!isCrop(g)) out.push({ kind: 'good', id: g, level: levelOf(g), icon: g, nameKey: `good_${g}`, buyable: false });
  for (const level of new Set(PLOT_LEVELS)) out.push({ kind: 'plot', id: `plot_${level}`, level, icon: 'levels', nameKey: 'plot_title', buyable: false });
  for (const b of boostersFor(Infinity)) out.push({ kind: 'booster', id: b, level: boostersFor(1).includes(b) ? 1 : TURN_FROM, icon: BOOSTER_ICON[b], nameKey: `booster_${b}`, buyable: false });
  out.push({ kind: 'feature', id: 'orders', level: ORDERS.from, icon: 'orders', nameKey: 'item_orders', buyable: false });
  if (PASS.enabled) out.push({ kind: 'feature', id: 'pass', level: PASS.fromLevel, icon: 'pass_icon', nameKey: 'pass_title', buyable: false });
  return out.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.level - b.level);
}

/** Что открылось на уровнях головоломки (from, to]. Участки нескольких уровней — одной строкой: игроку важна новая земля. */
export function unlocksBetween(from: number, to: number): Unlock[] {
  const list = all().filter((u) => u.level > from && u.level <= to);
  const plot = list.find((u) => u.kind === 'plot');
  return list.filter((u) => u.kind !== 'plot' || u === plot);
}

/** Ближайшее открытие впереди; null — открыто всё. */
export function nextUnlock(level: number): Unlock | null {
  const later = all().filter((u) => u.level > level);
  const near = Math.min(...later.map((u) => u.level));
  return later.find((u) => u.level === near) ?? null;
}

/** Что дали уровни фермера (from, to]: от них зависит только предел грядок. */
export function farmerUnlocks(from: number, to: number): Unlock[] {
  const [n, max] = [bedLimit(to) - bedLimit(from), bedLimit(to)];
  return n > 0 ? [{ kind: 'building', id: 'bed', level: to, icon: 'bed', nameKey: 'item_bed', buyable: true, n, max }] : [];
}

/** Вкладка магазина, где лежит предмет. */
export const shopTabOf = (t: ItemType): 'build' | 'deco' => (SHOP_BUILD.includes(t) ? 'build' : 'deco');

/** Открыто, но эту вкладку с тех пор не смотрели — метка «NEW». */
export function newInShop(d: SaveData, tab: 'build' | 'deco'): ItemType[] {
  return shopItemsAt(d.level).filter((t) => shopTabOf(t) === tab && !d.shopSeen.includes(t));
}

/** Вкладку открыли. */
export function seeShop(d: SaveData, tab: 'build' | 'deco') {
  d.shopSeen.push(...newInShop(d, tab));
}
