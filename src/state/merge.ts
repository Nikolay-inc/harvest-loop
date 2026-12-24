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
  const other = cloudNewer ? local : remote;
  const tractorsOwned = [...new Set([...base.tractorsOwned, ...local.tractorsOwned, ...remote.tractorsOwned])];
  return {
    ...JSON.parse(JSON.stringify(base)),
    updatedAt: cloudNewer ? remote.updatedAt : local.updatedAt,
    // Клевер — как монеты, но купленный за деньги на втором устройстве добавляется.
    gems: base.gems + Object.entries(other.shop.gems).reduce((s, [tx, n]) => s + (tx in base.shop.gems ? 0 : n), 0),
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
      gems: { ...other.shop.gems, ...base.shop.gems },
      // Незавершённая оплата — дело этого устройства.
      pending: local.shop.pending,
    },
    // Награды дня и этапы события второй раз на другом устройстве не выдаются.
    daily: mergeDaily(local, remote),
    market: mergeMarket(local, remote, base),
    pass: mergePass(base, other),
    offer: mergeOffer(base, other),
    // Увидел на одном устройстве — на другом не повторяем.
    unlocksSeenLevel: Math.max(local.unlocksSeenLevel, remote.unlocksSeenLevel),
    shopSeen: [...new Set([...local.shopSeen, ...remote.shopSeen])],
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

/** Предложение — то, что показано позже: пауза между ними общая. Куплено на другом устройстве — здесь его уже нет. */
function mergeOffer(base: SaveData, other: SaveData): SaveData['offer'] {
  const [a, b] = [base.offer, other.offer];
  const last = b.shownAt > a.shownAt ? b : a;
  const max = <K extends 'lastPurchaseAt' | 'spent' | 'id'>(k: K) => Math.max(a[k], b[k]);
  const late = (k: 'lastAutoShowDay' | 'lastDay') => (a[k] > b[k] ? a[k] : b[k]);
  const out = { ...structuredClone(last), id: max('id'), lastPurchaseAt: max('lastPurchaseAt'), spent: max('spent'), firstDay: [a.firstDay, b.firstDay].filter(Boolean).sort()[0] ?? '', lastDay: late('lastDay'), lastAutoShowDay: late('lastAutoShowDay'), seen: a.seen };
  return out.lastPurchaseAt >= last.shownAt && out.lastPurchaseAt ? { ...out, key: '', reward: null, dismissStreak: 0 } : out;
}

/** Один сезон — очки по максимуму, забранное и платная дорожка объединяются; разные — более поздний. */
function mergePass(base: SaveData, other: SaveData): SaveData['pass'] {
  const [a, b] = [base.pass, other.pass];
  const start = [a.start, b.start].filter(Boolean).sort()[0] ?? '';
  const seen = Math.max(a.seen, b.seen);
  if (a.season !== b.season) return { ...structuredClone(a.season > b.season ? a : b), start, seen };
  const both = (x: number[], y: number[]) => [...new Set([...x, ...y])].sort((p, q) => p - q);
  const week = a.week === b.week ? a.tasks.map((q) => {
    const o = b.tasks.find((r) => r.id === q.id);
    return { ...q, progress: Math.max(q.progress, o?.progress ?? 0), claimed: q.claimed || !!o?.claimed };
  }) : structuredClone(a.week > b.week ? a.tasks : b.tasks);
  return { ...a, start, seen, points: Math.max(a.points, b.points), premium: a.premium || b.premium, free: both(a.free, b.free), paid: both(a.paid, b.paid), week: a.week > b.week ? a.week : b.week, tasks: week };
}

/** Есть ли у гостя что терять (чтобы предложить войти и не потерять прогресс). */
export function hasProgress(save: SaveData): boolean {
  return save.level > 1 || Object.keys(save.stars).length > 0 || save.farmerXp > 0 || save.buildings.some((b) => !b.id.startsWith('s'));
}
