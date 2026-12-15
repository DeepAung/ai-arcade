import test from "node:test";
import assert from "node:assert/strict";
import { BASE_LINES, BUFF_PRICES, DEFAULT_PARAMS, SEED_PRICES, auctionSettlement, fruitPrice, seedPrice, sellOptions } from "../index.ts";

test("every base line has a seed price, bred lines have none", () => {
  for (const l of BASE_LINES) assert.ok(SEED_PRICES[l.id] > 0, l.id);
  assert.equal(Object.keys(SEED_PRICES).length, BASE_LINES.length);
  assert.equal(seedPrice("apple"), 40);
  assert.equal(seedPrice("plum"), 20);
  assert.equal(seedPrice("moon_lychee"), 30);
  assert.equal(seedPrice("some_bred_line"), null);
});

test("buff prices match the brief", () => {
  assert.deepEqual(BUFF_PRICES, { growth_tonic: 25, bloom_feed: 40, rich_compost: 10, lucky_charm: 15 });
});

test("the weight price factor W/W0 has no cap", () => {
  assert.equal(fruitPrice(0, 1, -1, 300, 200), 8); // 5 x 1.5 = 7.5 -> 8
  assert.equal(fruitPrice(0, 1, -1, 600, 200), 15); // x3 weight, x3 price
  assert.equal(fruitPrice(0, 1, -1, 199, 199), 5);
});

test("merchant pays up to 16,000; above that it is auction or Codex only", () => {
  assert.deepEqual(sellOptions(16_000), { merchant: 16_000, auctionOnly: false, codexTrophy: null });
  assert.deepEqual(sellOptions(16_001), { merchant: null, auctionOnly: true, codexTrophy: 25_000 });
  assert.equal(DEFAULT_PARAMS.merchantCapCoins, 16_000);
});

test("auction fee is 5%, rounded down, and burned", () => {
  assert.deepEqual(auctionSettlement(20_000), { fee: 1_000, sellerGets: 19_000 });
  assert.deepEqual(auctionSettlement(19), { fee: 0, sellerGets: 19 });
  assert.deepEqual(auctionSettlement(-5), { fee: 0, sellerGets: 0 });
});

test("Codex trophy is once per cultivar", () => {
  assert.equal(sellOptions(16_560).codexTrophy, 25_000);
  assert.equal(sellOptions(16_560, DEFAULT_PARAMS, { trophyClaimed: true }).codexTrophy, null);
  assert.equal(sellOptions(16_560, DEFAULT_PARAMS, { trophyClaimed: true }).auctionOnly, true);
});

test("seedPrice ignores prototype keys", () => {
  assert.equal(seedPrice("constructor"), null);
  assert.equal(seedPrice("toString"), null);
});
