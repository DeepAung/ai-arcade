// Goals (pure, off chain): the daily order board and the daily login streak.
// Orders: 3-5 a day, each asks for N fruit of a line at a minimum tier and quality, and pays 2-3x what the
// merchant would pay for exactly those goods. Everything comes from one day seed, so every player sees the same
// board for a day and the UI can recompute it any time. Streak: one claim per day; missing a day resets it; day 7
// is the capstone; a full week is worth less than ~2 base harvests.

import { keccak256, toUtf8Bytes } from "ethers";
import { DEFAULT_PARAMS, type Params } from "./config.ts";
import { BASE_LINE_IDS, QUALITIES, TIERS } from "./data.ts";
import { fruitPrice } from "./harvest.ts";
import { D, pickN, salt } from "./rng.ts";
import type { Fruit, QualityId, TierId } from "./types.ts";

const DAY_MS = 86_400_000;
/** Bangkok, UTC+7: the default day boundary for orders and the streak. */
export const DEFAULT_TZ_OFFSET_MINUTES = 420;

/** Day number (days since 1970-01-01 in the given time zone). Orders and the streak both use it. */
export function dayIndex(ms: number, tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES): number {
  return Math.floor((ms + tzOffsetMinutes * 60_000) / DAY_MS);
}

/**
 * The day seed of the order board: keccak256("PixelGrove.orders|<season>|<day>"). Public on purpose (the board
 * is the same for everyone and can be checked). A server or chain seed can replace it later: dailyOrders takes any.
 */
export function orderDaySeed(day: number, season = "s1"): bigint {
  if (!Number.isInteger(day)) throw new Error("day must be a whole number");
  return BigInt(keccak256(toUtf8Bytes(`PixelGrove.orders|${season}|${day}`)));
}

export interface Order {
  /** Stable id: "<day>-<index>". */
  id: string;
  day: number;
  line: string;
  /** Minimum tier and quality; better fruit also counts. */
  minTier: TierId;
  minQuality: QualityId;
  count: number;
  /** Coins paid on delivery. */
  reward: number;
  /** What the merchant pays for exactly the asked goods (no mutation, weight = W0), for the "x2.5" label. */
  merchantValue: number;
}

export interface OrderOptions {
  /** Lines orders may ask for. Default: the 8 base lines (every player can grow them). */
  lines?: readonly string[];
}

function weighted(r: bigint, s: bigint, weights: readonly number[]): number {
  const total = weights.reduce((a, w) => a + w, 0);
  if (total <= 0) throw new Error("weights must not all be 0");
  let x = pickN(r, s, total);
  for (let i = 0; i < weights.length; i++) {
    x -= weights[i];
    if (x < 0) return i;
  }
  return weights.length - 1;
}

const between = (r: bigint, s: bigint, [lo, hi]: readonly [number, number]) => lo + pickN(r, s, hi - lo + 1);

/**
 * The order board of one day: params.orderCount orders (3-5), lines distinct while there are enough.
 * Same `daySeed` + options = same board. Salts: domain ORDER, i = order index (255 = board size), j = field.
 */
export function dailyOrders(day: number, daySeed: bigint = orderDaySeed(day), options: OrderOptions = {}, params: Params = DEFAULT_PARAMS): Order[] {
  const pool = [...(options.lines ?? BASE_LINE_IDS)];
  if (pool.length === 0) throw new Error("no lines to order");
  const n = between(daySeed, salt(D.ORDER, 255, 0), params.orderCount);
  const orders: Order[] = [];
  let left = [...pool];
  for (let i = 0; i < n; i++) {
    if (left.length === 0) left = [...pool];
    const line = left.splice(pickN(daySeed, salt(D.ORDER, i, 0), left.length), 1)[0];
    const tier = weighted(daySeed, salt(D.ORDER, i, 1), params.orderTierWeights);
    const quality = weighted(daySeed, salt(D.ORDER, i, 2), params.orderQualityWeights);
    const count = between(daySeed, salt(D.ORDER, i, 3), params.orderFruitCount[tier]);
    const pct = between(daySeed, salt(D.ORDER, i, 4), params.orderRewardPct);
    const merchantValue = count * fruitPrice(tier, quality, -1, 1, 1, 0, params);
    orders.push({
      id: `${day}-${i}`,
      day,
      line,
      minTier: TIERS[tier].id,
      minQuality: QUALITIES[quality].id,
      count,
      reward: Math.floor((merchantValue * pct) / 100),
      merchantValue,
    });
  }
  return orders;
}

const tierIdx = (t: TierId) => TIERS.findIndex((x) => x.id === t);
const qualityIdx = (q: QualityId) => QUALITIES.findIndex((x) => x.id === q);

/** True when the fruit counts for the order: same line, tier and quality at least the asked ones. */
export function orderMatches(fruit: Fruit, order: Order): boolean {
  return fruit.line === order.line && tierIdx(fruit.tier) >= tierIdx(order.minTier) && qualityIdx(fruit.quality) >= qualityIdx(order.minQuality);
}

export interface OrderFill {
  complete: boolean;
  /** Indices into the given fruit list to hand over: the cheapest matching fruit first (keep your best ones). */
  use: number[];
  /** Fruit still missing (0 when complete). */
  missing: number;
}

/** Which fruit to deliver for an order. Hand over `use` and pay `order.reward` only when `complete`. */
export function fillOrder(order: Order, fruits: readonly Fruit[]): OrderFill {
  const use = fruits
    .map((f, i) => ({ f, i }))
    .filter(({ f }) => orderMatches(f, order))
    .sort((a, b) => a.f.price - b.f.price || a.i - b.i)
    .slice(0, order.count)
    .map(({ i }) => i);
  return { complete: use.length === order.count, use, missing: order.count - use.length };
}

// ---------------------------------------------------------------------------------------------------------------
// Daily login streak

export interface StreakState {
  /** Day index of the last claim (dayIndex), null if never claimed. */
  lastClaimDay: number | null;
  /** Days in a row claimed so far (0 = none). Goes past 7; the reward table repeats every 7 days. */
  streak: number;
}

export const NEW_STREAK: StreakState = { lastClaimDay: null, streak: 0 };

export interface StreakReward {
  /** 1..7: where this claim sits in the week (7 = capstone). */
  dayOfWeek: number;
  coins: number;
  /** Free items (buff ids, see BUFFS). */
  items: readonly string[];
}

export interface StreakClaim {
  state: StreakState;
  /** null when today is already claimed (or the clock went back): nothing to give. */
  reward: StreakReward | null;
  /** True when a missed day broke an earlier streak. */
  reset: boolean;
}

function rewardFor(streak: number, params: Params): StreakReward {
  const n = params.streakRewards.length;
  const dayOfWeek = ((streak - 1) % n) + 1;
  const r = params.streakRewards[dayOfWeek - 1];
  return { dayOfWeek, coins: r.coins, items: r.items };
}

/**
 * What claiming on `today` would do, without changing anything (for the "Day 3 of 7" badge). `next` is today's
 * reward when it can be claimed, else tomorrow's (if the streak continues).
 */
export function streakStatus(state: StreakState, today: number, params: Params = DEFAULT_PARAMS): { canClaim: boolean; willReset: boolean; next: StreakReward } {
  const claim = claimStreak(state, today, params);
  return { canClaim: claim.reward !== null, willReset: claim.reset, next: claim.reward ?? rewardFor(state.streak + 1, params) };
}

/** Claims today's login reward. Call once per day (a second call the same day gives nothing). */
export function claimStreak(state: StreakState, today: number, params: Params = DEFAULT_PARAMS): StreakClaim {
  if (!Number.isInteger(today)) throw new Error("today must be a day index");
  const last = state.lastClaimDay;
  if (last !== null && today <= last) return { state, reward: null, reset: false };
  const continues = last !== null && today === last + 1;
  const streak = continues ? state.streak + 1 : 1;
  return {
    state: { lastClaimDay: today, streak },
    reward: rewardFor(streak, params),
    reset: !continues && state.streak > 0,
  };
}

/** Coins + item shop value of one full week of claims (the cap check: keep it under ~2 base harvests). */
export function streakWeekValue(itemPrices: Readonly<Record<string, number>>, params: Params = DEFAULT_PARAMS): number {
  return params.streakRewards.reduce((s, r) => s + r.coins + r.items.reduce((a, id) => a + (itemPrices[id] ?? 0), 0), 0);
}
