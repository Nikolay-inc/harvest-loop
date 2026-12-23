// Персональные предложения (задание 7): раз в пару дней — набор под игрока на два часа. Кому, когда, что внутри и
// насколько выгодно — чистые функции над SaveData, тест tests/offers.test.ts. Окно — src/ui/offerWindow.ts, показывает
// ферма (FarmScene.offerTick). Числа — OFFERS, сервер меняет их через REMOTE.

import { BOOSTER_PRICE, boostersFor, type BoosterKind } from '../data/boosters';
import type { ItemType } from '../data/buildings';
import type { Reward } from '../data/chests';
import { daysBetween } from '../data/daily';
import { GEMS } from '../data/gems';
import { PASS, passOn } from '../data/pass';
import { dayKey } from '../data/quests';
import { owned } from '../farm/farm';
import type { SaveData } from '../state/save';
import { PRODUCTS } from './rules';

export const OFFER_KEYS = ['offer_s', 'offer_m', 'offer_l'] as const;
export type OfferKey = (typeof OFFER_KEYS)[number];
export const isOffer = (k: string): k is OfferKey => (OFFER_KEYS as readonly string[]).includes(k);

/** new — ещё не платил, small — до $5, big — больше, back — вернулся после перерыва. */
export type Segment = 'new' | 'small' | 'big' | 'back';
/** Повод: первый заход за день, конец «Ярмарки», новый каждый 10-й уровень, 3★ на трудном, уровень фермера. */
export type Trigger = 'day' | 'season' | 'tenth' | 'hard' | 'farmer';

export interface OfferContent {
  gems: number;
  boosters: number;
  coins: number;
  /** Есть украшение; число — клевер взамен, если оно уже есть. */
  decor?: number;
}

const HOUR = 3600_000;
const DAY = 24 * HOUR;
/** Неточность часов — ещё не перевод назад. */
const TOLERANCE = 2 * 60_000;

/** Украшение большого набора: больше нигде не продаётся и не выпадает. */
export const OFFER_DECO: ItemType = 'giftstall';

export const OFFER_CONTENT: Record<OfferKey, OfferContent> = {
  offer_s: { gems: 100, boosters: 3, coins: 500 },
  offer_m: { gems: 300, boosters: 6, coins: 1500 },
  offer_l: { gems: 450, boosters: 8, coins: 2500, decor: 120 },
};

export const OFFERS = {
  enabled: true,
  durationMs: 2 * HOUR,
  cooldownMs: 48 * HOUR,
  content: { ...OFFER_CONTENT },
  /** Не раньше стольких дней после установки и этого уровня. */
  fromDay: 3,
  fromLevel: 8,
  /** Тишина после любой покупки. */
  afterBuyMs: 3 * DAY,
  /** Столько предложений подряд без покупки — и долгая пауза. */
  streak: 3,
  streakMs: 7 * DAY,
  /** Не заходил столько дней — «подарок возвращения». */
  backDays: 3,
  /** Граница «маленьких» трат, центы. */
  small: 500,
  /** Бустеров в запасе меньше — их и не хватает. */
  fewBoosters: 3,
};

/** Трудные уровни: «умный» игрок проходит их не чаще 7 раз из 10, а на 91–150, где трудно всё, — не чаще 5 (smart_win в docs/levels.csv, сверяет тест). */
export const HARD_LEVELS: readonly number[] = [
  24, 27, 34, 46, 47, 52, 58, 64, 76, 83, 96, 104, 108, 126, 134, 136, 141, 143, 145, 150, 154, 161, 163, 169, 171, 174, 176, 181,
  183, 184, 188, 189, 194, 195, 198, 199, 205, 206, 208, 209, 216, 219, 226, 228, 233, 234, 235, 251, 261, 271, 279, 280, 284, 291, 299,
];

// ── Что внутри ────────────────────────────────────────────────────────────────────────────────────────────────

const KINDS: readonly BoosterKind[] = ['tow', 'shed', 'turn'];
/** Монета в клевере: через бустеры, которые продаются за то и другое. Берём самый низкий курс, чтобы не завышать выгоду. */
const coinRate = () => Math.min(...KINDS.map((k) => GEMS.booster[k] / BOOSTER_PRICE[k]));
const five = (n: number) => Math.ceil(n / 5 - 1e-9) * 5;

/** Сколько клевера стоило бы то же самое. Украшение не считаем: у него нет цены. */
export const worth = (r: Reward) => (r.gems ?? 0) + r.boosters.reduce((s, b) => s + GEMS.booster[b], 0) + r.coins * coinRate();

const spread = (d: SaveData, n: number) => {
  const can = boostersFor(d.level);
  return Array.from({ length: n }, (_, i) => can[i % can.length]);
};

/** Чего игроку не хватает: бустеры кончаются — их больше; копит клевер на «Ярмарку» — больше клевера. */
export function needOf(d: SaveData): 'boosters' | 'gems' | null {
  if (KINDS.reduce((s, k) => s + d.boosters[k], 0) < OFFERS.fewBoosters) return 'boosters';
  if (passOn(d) && !d.pass.premium && d.gems >= PASS.price / 3 && d.gems < PASS.price) return 'gems';
  return null;
}

/** Состав набора под игрока. Ценность не ниже обычного состава: недостающее добирается клевером. */
export function offerReward(d: SaveData, key: OfferKey): Reward {
  const c = OFFERS.content[key];
  const has = c.decor !== undefined && owned(d, OFFER_DECO) > 0;
  const extra = has ? c.decor! : 0;
  const make = (gems: number, boosters: number): Reward => ({
    coins: c.coins,
    boosters: spread(d, boosters),
    gems,
    ...(c.decor !== undefined && !has ? { item: OFFER_DECO } : {}),
  });
  const base = make(c.gems + extra, c.boosters);
  const need = needOf(d);
  if (!need) return base;
  const [g, b] = need === 'boosters' ? [0.8, 1.5] : [1.2, 0.5];
  const r = make(five(c.gems * g) + extra, Math.max(1, Math.round(c.boosters * b)));
  const less = worth(base) - worth(r);
  return less > 0 ? { ...r, gems: five(r.gems! + less) } : r;
}

const usd = (key: 'gems_s' | 'gems_m' | 'gems_l' | OfferKey) => Number(PRODUCTS[key].price.replace('$', ''));

/** Сколько клевера дают за эти деньги обычные наборы. */
export function usualGems(price: number): number {
  const packs = (['gems_s', 'gems_m', 'gems_l'] as const).map((k) => [usd(k), GEMS.packs[k]] as const);
  const exact = packs.find(([p]) => p === price);
  // Такого набора нет — считаем по лучшему курсу: сравнение не в нашу пользу.
  return exact ? exact[1] : price * Math.max(...packs.map(([p, n]) => n / p));
}

/** «Выгоднее в N раз» — вниз до десятых. */
export const offerDeal = (key: OfferKey, r: Reward) => Math.floor((worth(r) / usualGems(usd(key))) * 10 + 1e-6) / 10;

// ── Кому и когда ──────────────────────────────────────────────────────────────────────────────────────────────

export const segmentOf = (d: SaveData, back = false): Segment => (back ? 'back' : d.offer.spent <= 0 ? 'new' : d.offer.spent <= OFFERS.small ? 'small' : 'big');
export const offerKeyOf = (s: Segment): OfferKey => (s === 'small' ? 'offer_m' : s === 'big' ? 'offer_l' : 'offer_s');

/** Первый заход за день: отметить его. back — игрока не было несколько дней; null — сегодня уже заходил. */
export function visit(d: SaveData, now: number): { back: boolean } | null {
  const o = d.offer;
  const today = dayKey(now);
  if (!o.firstDay || o.firstDay > today) o.firstDay = today;
  if (o.lastDay === today) return null;
  const gap = o.lastDay ? daysBetween(o.lastDay, today) : 0;
  o.lastDay = today;
  return { back: gap >= OFFERS.backDays };
}

/** Идёт ли предложение прямо сейчас. */
export const offerOn = (d: SaveData, now: number): OfferKey | null => (d.offer.key && now < d.offer.expiresAt ? (d.offer.key as OfferKey) : null);
export const offerLeft = (d: SaveData, now: number) => Math.max(0, d.offer.expiresAt - now);

/** Часы устройства перевели назад (время с сервера вне подозрений). */
const jumped = (d: SaveData, now: number, sure: boolean) => !sure && now < d.offer.seen - TOLERANCE;

/** Пора ли звать syncOffer: предложение кончилось, часы перевели или пора запомнить время. */
export function offerDue(d: SaveData, now: number, sure = false): boolean {
  const o = d.offer;
  if (jumped(d, now, sure)) return true;
  return !!o.key && (now >= o.expiresAt || now < o.shownAt - TOLERANCE || o.expiresAt - now > OFFERS.durationMs + TOLERANCE || now - o.seen > 60_000);
}

/** Привести ко времени; возвращает предложение, которое закончилось без покупки. */
export function syncOffer(d: SaveData, now: number, sure = false): { key: string; segment: string } | null {
  const o = d.offer;
  const back = jumped(d, now, sure);
  const over = !!o.key && (back || now >= o.expiresAt || now < o.shownAt - TOLERANCE || o.expiresAt - now > OFFERS.durationMs + TOLERANCE);
  // Часы были впереди: иначе пауза до следующего предложения тянулась бы до «того» времени.
  if (back || o.shownAt > now + TOLERANCE) o.shownAt = Math.min(o.shownAt, now);
  o.seen = now;
  if (!over) return null;
  const was = { key: o.key, segment: o.segment };
  Object.assign(o, { key: '', reward: null, dismissStreak: o.dismissStreak + 1 });
  return was;
}

/** Можно ли сейчас начать новое предложение. sells — есть ли товар в магазине. */
export function canOffer(d: SaveData, now: number, key: OfferKey, sells: (k: OfferKey) => boolean): boolean {
  const o = d.offer;
  const today = dayKey(now);
  if (!OFFERS.enabled || o.key || !sells(key) || d.level < OFFERS.fromLevel) return false;
  if (!o.firstDay || daysBetween(o.firstDay, today) < OFFERS.fromDay || o.lastAutoShowDay === today) return false;
  // Стартовый набор ещё продаётся или сегодня уже предлагали «Без рекламы» — двух окон с ценой не бывает.
  if (d.shop.starterUntil > now && !d.shop.starter) return false;
  if (d.shop.offerAt && dayKey(d.shop.offerAt) === today) return false;
  if (o.shownAt && now - o.shownAt < OFFERS.cooldownMs) return false;
  if (o.lastPurchaseAt && now - o.lastPurchaseAt < OFFERS.afterBuyMs) return false;
  return o.dismissStreak < OFFERS.streak || now - o.shownAt >= OFFERS.streakMs;
}

/** Начать предложение: состав запоминается — покупка выдаст ровно то, что показано. null — сейчас нельзя. */
export function startOffer(d: SaveData, now: number, sells: (k: OfferKey) => boolean, back = false): OfferKey | null {
  const segment = segmentOf(d, back);
  const key = offerKeyOf(segment);
  if (!canOffer(d, now, key, sells)) return null;
  const o = d.offer;
  Object.assign(o, {
    id: o.id + 1, key, segment, reward: offerReward(d, key), shownAt: now, expiresAt: now + OFFERS.durationMs, seen: now, lastAutoShowDay: dayKey(now),
    dismissStreak: o.dismissStreak >= OFFERS.streak ? 0 : o.dismissStreak,
  });
  return key;
}

/** Состав идущего предложения; его нет — обычный. */
export const shownReward = (d: SaveData, key: OfferKey): Reward => (d.offer.key === key && d.offer.reward ? structuredClone(d.offer.reward) : offerReward(d, key));

/** «gems:100,boosters:3,coins:500» с сервера; непонятное — как в коде. */
export function parseContent(s: string, fallback: OfferContent): OfferContent {
  const out: Partial<Record<string, number>> = {};
  for (const part of s.split(',')) {
    const m = /^\s*(gems|boosters|coins|decor)\s*:\s*(\d{1,6})\s*$/.exec(part);
    if (!m) return { ...fallback };
    out[m[1]] = +m[2];
  }
  if (!out.gems || (out.boosters ?? 0) > 100) return { ...fallback };
  return { gems: out.gems, boosters: out.boosters ?? 0, coins: out.coins ?? 0, ...(out.decor !== undefined ? { decor: out.decor } : {}) };
}

// ── Повод ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Повод ждёт спокойной фермы. После проигрыша или продолжения предложений нет — до следующей чистой победы. */
export const Moment = {
  why: null as Trigger | null,
  back: false,
  bad: false,
  set(why: Trigger, back = false) {
    Moment.why = why;
    Moment.back = back;
  },
  lost() {
    Moment.bad = true;
    Moment.clear();
  },
  /** Победа: уровень, звёзды, первая ли, были ли продолжения. */
  won(level: number, stars: number, first: boolean, continues: number) {
    if (continues) return Moment.lost();
    Moment.bad = false;
    if (first && level % 10 === 0) Moment.set('tenth');
    else if (stars === 3 && HARD_LEVELS.includes(level)) Moment.set('hard');
  },
  clear() {
    Moment.why = null;
    Moment.back = false;
  },
};
