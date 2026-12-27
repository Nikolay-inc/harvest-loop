// Стройка по времени: новая постройка сначала строится, улучшение тоже занимает время. Чистые функции над сохранением,
// вызывать внутри SaveService.update. Тест — tests/build.test.ts.
//
// `Building.build` есть, пока стройка идёт: новая постройка (без up) не работает и не даёт уюта; улучшаемая работает
// на прежнем уровне. Время вышло — finishBuilds снимает отметку, и дальше постройка обычная.

import { BUILD, canUpgrade, def, type ItemType } from '../data/buildings';
import { rushPrice, spendGems } from '../data/gems';
import type { Building, SaveData } from '../state/save';
import { autoStart } from './chain';
import { isExtra, typeOf } from './farm';

/** Сколько строится (мс): новая — по каталогу, улучшение до уровня lv — половина, потом полный срок и дальше, но не дольше BUILD.max. */
export const buildTime = (t: ItemType, lv = 1) => (canUpgrade(t) ? Math.round(Math.min(BUILD.max, (def(t).build ?? 0) * BUILD.mult * (lv > 1 ? BUILD.upgrade * (lv - 1) : 1)) * 1000) : 0);
/** Постройка сверх обычного числа (после 300-го уровня) строится дольше всех. */
export const extraTime = () => Math.round(BUILD.max * Math.min(1, BUILD.mult) * 1000);
/** Сколько будет строиться следующая такая. */
export const nextBuildTime = (d: SaveData, t: ItemType) => (canUpgrade(t) && isExtra(d, t) ? extraTime() : buildTime(t));

/** Новая постройка ещё строится: не работает, уюта не даёт. */
export const isSite = (b: Pick<Building, 'build'>) => !!b.build && !b.build.up;
export const buildLeft = (b: Pick<Building, 'build'>, now: number) => (b.build ? Math.max(0, b.build.end - now) : 0);
/** Доля готового, 0–1. */
export const buildDone = (b: Pick<Building, 'build'>, now: number) => (b.build ? Math.min(1, Math.max(0, (now - b.build.from) / Math.max(1, b.build.end - b.build.from))) : 1);

/** Начать: новую постройку (over — сверх обычного числа) или улучшение. Нулевой срок — готово сразу. */
export function startBuild(d: SaveData, b: Building, now: number, up = false, over = false) {
  // Самый первый курятник — урок: ждать почти нечего.
  const ms = !up && b.type === 'coop' && !d.flags.first_coop ? Math.min(buildTime(b.type), BUILD.first * 1000) : over ? extraTime() : buildTime(typeOf(b), up ? b.lv + 1 : 1);
  b.build = { from: now, end: now + ms, ...(up ? { up: true as const } : {}) };
  if (!ms) finish(d, b);
}

function finish(d: SaveData, b: Building) {
  const { end, up } = b.build!;
  delete b.build;
  if (up) return void b.lv++;
  // Достроили, пока игрока не было, — работает с той самой минуты.
  b.t0 = end;
  autoStart(d, b, end);
}

export const buildsDue = (d: SaveData, now: number) => d.buildings.some((b) => b.build && b.build.end <= now);
/** Достроенное — в строй. up — это было улучшение. */
export function finishBuilds(d: SaveData, now: number): { b: Building; up: boolean }[] {
  return d.buildings.filter((b) => b.build && b.build.end <= now).map((b) => {
    const up = !!b.build!.up;
    finish(d, b);
    return { b, up };
  });
}

/** Ролик сокращает стройку на BUILD.adMs. */
export function hurryBuild(d: SaveData, id: string, now: number): boolean {
  const b = d.buildings.find((q) => q.id === id);
  if (!b?.build || !buildLeft(b, now)) return false;
  b.build.end = Math.max(now, b.build.end - BUILD.adMs);
  return true;
}

/** Достроить за клевер. Возвращает, сколько списано. */
export function rushBuild(d: SaveData, id: string, now: number): number {
  const b = d.buildings.find((q) => q.id === id);
  const left = b ? buildLeft(b, now) : 0;
  const price = rushPrice(left);
  if (!b?.build || !left || !spendGems(d, price, 'rush')) return 0;
  b.build.end = now;
  return price;
}
