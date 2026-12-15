import test from "node:test";
import assert from "node:assert/strict";
import {
  BASE_LINE_IDS,
  BUFF_PRICES,
  DEFAULT_PARAMS,
  NEW_STREAK,
  QUALITIES,
  TIERS,
  claimStreak,
  dailyOrders,
  dayIndex,
  fillOrder,
  fruitPrice,
  harvest,
  orderDaySeed,
  orderMatches,
  streakStatus,
  streakWeekValue,
  type Fruit,
  type Order,
} from "../index.ts";
import { REG, rev, seedOf } from "./helpers.ts";

const tIdx = (id: string) => TIERS.findIndex((t) => t.id === id);
const qIdx = (id: string) => QUALITIES.findIndex((q) => q.id === id);

test("dayIndex: days in Bangkok time by default; the day turns at 00:00 UTC+7", () => {
  const midnightBkk = Date.UTC(2026, 11, 15, 17, 0, 0); // 16 Dec 00:00 Bangkok
  assert.equal(dayIndex(midnightBkk) - dayIndex(midnightBkk - 1), 1);
  assert.equal(dayIndex(midnightBkk, 0), dayIndex(midnightBkk - 1, 0));
  assert.equal(dayIndex(0, 0), 0);
});

test("order board: same day seed, same board; 3-5 orders with distinct lines", () => {
  const sizes = new Set<number>();
  for (let day = 20000; day < 20200; day++) {
    const a = dailyOrders(day);
    assert.deepEqual(a, dailyOrders(day, orderDaySeed(day)));
    assert.ok(a.length >= 3 && a.length <= 5);
    sizes.add(a.length);
    assert.equal(new Set(a.map((o) => o.line)).size, a.length, "lines distinct");
    a.forEach((o, i) => {
      assert.equal(o.id, `${day}-${i}`);
      assert.ok(BASE_LINE_IDS.includes(o.line));
    });
  }
  assert.deepEqual([...sizes].sort(), [3, 4, 5]);
  assert.notDeepEqual(dailyOrders(1), dailyOrders(2));
  assert.notDeepEqual(dailyOrders(1, orderDaySeed(1, "s1")), dailyOrders(1, orderDaySeed(1, "s2")));
});

test("orders ask for Common..Rare at Normal..Gold, sensible counts, and pay 2-3x merchant value", () => {
  const tiers = [0, 0, 0];
  let total = 0;
  for (let day = 0; day < 400; day++) {
    for (const o of dailyOrders(day)) {
      const t = tIdx(o.minTier);
      const q = qIdx(o.minQuality);
      assert.ok(t >= 0 && t <= 2, o.minTier);
      assert.ok(q >= 1 && q <= 3, o.minQuality);
      const [lo, hi] = DEFAULT_PARAMS.orderFruitCount[t];
      assert.ok(o.count >= lo && o.count <= hi);
      assert.equal(o.merchantValue, o.count * fruitPrice(t, q, -1, 1, 1));
      assert.ok(o.reward >= 2 * o.merchantValue && o.reward <= 3 * o.merchantValue, `${o.reward} vs ${o.merchantValue}`);
      tiers[t]++;
      total++;
    }
  }
  assert.ok(tiers[0] / total > 0.5 && tiers[2] / total < 0.15, `tier mix ${tiers}`);
});

test("orders can use other lines (e.g. discovered ones); more orders than lines repeats lines", () => {
  const a = dailyOrders(5, orderDaySeed(5), { lines: ["line-9", "line-10"] });
  for (const o of a) assert.ok(["line-9", "line-10"].includes(o.line));
  assert.throws(() => dailyOrders(5, orderDaySeed(5), { lines: [] }));
});

const fruit = (line: string, tier: string, quality: string, price: number): Fruit =>
  ({ line, tier, quality, weightG: 200, mutation: null, price }) as Fruit;

test("fulfilment: same line, tier and quality at least; cheapest matching fruit used first", () => {
  const order: Order = { id: "1-0", day: 1, line: "pear", minTier: "uncommon", minQuality: "silver", count: 2, reward: 100, merchantValue: 38 };
  assert.ok(orderMatches(fruit("pear", "rare", "gold", 1), order));
  assert.ok(orderMatches(fruit("pear", "uncommon", "silver", 1), order));
  assert.ok(!orderMatches(fruit("pear", "common", "iridium", 1), order), "tier too low");
  assert.ok(!orderMatches(fruit("pear", "mythic", "normal", 1), order), "quality too low");
  assert.ok(!orderMatches(fruit("apple", "rare", "gold", 1), order), "wrong line");
  const bag = [fruit("pear", "mythic", "iridium", 9000), fruit("apple", "rare", "gold", 120), fruit("pear", "uncommon", "silver", 19), fruit("pear", "rare", "gold", 120)];
  assert.deepEqual(fillOrder(order, bag), { complete: true, use: [2, 3], missing: 0 });
  assert.deepEqual(fillOrder(order, bag.slice(0, 2)), { complete: false, use: [0], missing: 1 });
  assert.deepEqual(fillOrder(order, []), { complete: false, use: [], missing: 2 });
});

test("streak: day 1..7 rewards, day 7 capstone with Bloom Feed, then the week repeats", () => {
  let s = NEW_STREAK;
  const got: number[] = [];
  for (let d = 100; d < 114; d++) {
    const c = claimStreak(s, d);
    assert.ok(c.reward);
    assert.equal(c.reset, false);
    got.push(c.reward!.dayOfWeek);
    if (c.reward!.dayOfWeek === 7) assert.deepEqual(c.reward!.items, ["bloom_feed"]);
    else assert.deepEqual(c.reward!.items, []);
    s = c.state;
  }
  assert.deepEqual(got, [1, 2, 3, 4, 5, 6, 7, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(s.streak, 14);
});

test("streak: one claim per day; a missed day resets to day 1; clock going back gives nothing", () => {
  const d1 = claimStreak(NEW_STREAK, 50);
  const again = claimStreak(d1.state, 50);
  assert.equal(again.reward, null);
  assert.equal(again.state, d1.state);
  const d2 = claimStreak(d1.state, 51);
  assert.equal(d2.reward!.dayOfWeek, 2);
  const late = claimStreak(d2.state, 53);
  assert.equal(late.reset, true);
  assert.equal(late.reward!.dayOfWeek, 1);
  assert.deepEqual(late.state, { lastClaimDay: 53, streak: 1 });
  assert.equal(claimStreak(late.state, 40).reward, null);
  assert.equal(claimStreak(NEW_STREAK, 9).reset, false, "a first claim is not a reset");
});

test("streakStatus previews without changing state", () => {
  const s = claimStreak(claimStreak(NEW_STREAK, 1).state, 2).state;
  assert.deepEqual(streakStatus(s, 3), { canClaim: true, willReset: false, next: { dayOfWeek: 3, coins: 10, items: [] } });
  assert.deepEqual(streakStatus(s, 2).canClaim, false);
  assert.equal(streakStatus(s, 2).next.dayOfWeek, 3, "tomorrow's reward");
  assert.equal(streakStatus(s, 5).willReset, true);
});

test("a full streak week (coins + Bloom Feed at shop price) is worth less than 2 base harvests", () => {
  const week = streakWeekValue(BUFF_PRICES);
  assert.equal(week, 120);
  const n = 3000;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += harvest(seedOf("apple"), rev(`wk${i}`), {}, REG).fruits.reduce((s, f) => s + f.price, 0);
  const perHarvest = sum / n;
  assert.ok(week <= 2 * perHarvest, `week ${week} vs harvest ${perHarvest}`);
});
