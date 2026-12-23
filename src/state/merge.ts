// Слияние сохранения устройства с облачным — по updatedAt (план, шаг 1.2). Чистые функции, тест — tests/merge.test.ts.
//
// Основа — более новое сохранение целиком: валюты, бустеры, постройки, склад, участки, задания. Так покупка и трата
// на одном устройстве не «воскресают» на другом. Но то, что игрок заслужил и что только растёт, не теряется никогда,
// даже из более старого сохранения: номер уровня и звёзды — максимум, опыт фермера и пороги уюта — максимум,
// тракторы коллекции — объединение (часть куплена за деньги), разовые отметки (обучение показано) — объединение.
// Настройки (язык, звук) — всегда устройства. В облако они не уходят.

import { migrate, type SaveData, type Settings, type Stars } from './save';

/** Что лежит в облаке: всё сохранение, кроме настроек устройства. */
export type CloudPayload = Omit<SaveData, 'settings'>;

export function toCloudPayload(save: SaveData): CloudPayload {
  const { settings: _settings, ...rest } = save;
  return JSON.parse(JSON.stringify(rest)) as CloudPayload;
}

/** Облачные данные → сохранение (миграция той же цепочкой; настройки — переданные). */
export function fromCloudPayload(payload: unknown, settings: Settings): SaveData {
  return { ...migrate(payload), settings: { ...settings } };
}

function maxStars(a: Record<number, Stars>, b: Record<number, Stars>): Record<number, Stars> {
  const out: Record<number, Stars> = { ...a };
  for (const [k, v] of Object.entries(b)) out[Number(k)] = Math.max(out[Number(k)] ?? 0, v) as Stars;
  return out;
}

/** Слить сохранение устройства с облачным; облака нет — сохранение устройства как есть. */
export function mergeSaves(local: SaveData, cloud: unknown): SaveData {
  if (cloud === null || cloud === undefined) return local;
  const remote = fromCloudPayload(cloud, local.settings);
  const cloudNewer = Date.parse(remote.updatedAt) > Date.parse(local.updatedAt);
  const base = cloudNewer ? remote : local;
  const tractorsOwned = [...new Set([...base.tractorsOwned, ...local.tractorsOwned, ...remote.tractorsOwned])];
  return {
    ...JSON.parse(JSON.stringify(base)),
    updatedAt: cloudNewer ? remote.updatedAt : local.updatedAt,
    level: Math.max(local.level, remote.level),
    stars: maxStars(local.stars, remote.stars),
    farmerXp: Math.max(local.farmerXp, remote.farmerXp),
    farmerSeen: Math.max(local.farmerSeen, remote.farmerSeen),
    chests: Math.max(local.chests, remote.chests),
    cozyClaimed: Math.max(local.cozyClaimed, remote.cozyClaimed),
    orders: { ...JSON.parse(JSON.stringify(base.orders)), done: Math.max(local.orders.done, remote.orders.done) } as SaveData['orders'],
    tractorsOwned,
    tractorSkin: base.tractorSkin,
    // Купленное за деньги не теряется; таймер набора на втором устройстве не начинается заново.
    shop: {
      ...base.shop,
      noAds: local.shop.noAds || remote.shop.noAds,
      starter: local.shop.starter || remote.shop.starter,
      starterUntil: local.shop.starterUntil && remote.shop.starterUntil ? Math.min(local.shop.starterUntil, remote.shop.starterUntil) : local.shop.starterUntil || remote.shop.starterUntil,
      tx: [...new Set([...remote.shop.tx, ...local.shop.tx])].slice(-100),
      // Незавершённая оплата — дело этого устройства.
      pending: local.shop.pending,
    },
    // Награды дня и этапы события второй раз на другом устройстве не выдаются.
    daily: mergeDaily(local, remote),
    market: mergeMarket(local, remote, base),
    flags: { ...remote.flags, ...local.flags },
    settings: { ...local.settings },
  };
}

function mergeDaily(a: SaveData, b: SaveData): SaveData['daily'] {
  const last = a.daily.day >= b.daily.day ? a.daily : b.daily;
  const max = (k: 'level' | 'note') => (a.daily[k] > b.daily[k] ? a.daily[k] : b.daily[k]);
  return { ...last, level: max('level'), note: max('note'), stars: Math.max(a.daily.stars, b.daily.stars) };
}
function mergeMarket(a: SaveData, b: SaveData, base: SaveData): SaveData['market'] {
  if (a.market.event !== b.market.event) return { ...(a.market.event > b.market.event ? a.market : b.market) };
  return { ...base.market, stage: Math.max(a.market.stage, b.market.stage) };
}

/** Есть ли у гостя что терять (чтобы предложить войти и не потерять прогресс). */
export function hasProgress(save: SaveData): boolean {
  return save.level > 1 || Object.keys(save.stars).length > 0 || save.farmerXp > 0 || save.buildings.some((b) => !b.id.startsWith('s'));
}
