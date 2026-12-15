import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PARAMS, baseRegistry, type TierId } from "../index.ts";
import { createGrove, loadGrove, random256, type BasketFruit, type GroveState } from "../../grove.ts";
import * as demo from "../../demo.ts";

const NOW = Date.UTC(2026, 11, 15);
const fruit = (id: number, tier: TierId = "legendary", over: Partial<BasketFruit> = {}): BasketFruit => ({
  id, line: "apple", tier, quality: "iridium", weightG: 200, mutation: null, affixes: [], price: 1000, ...over,
});
const withFruit = (...fruits: BasketFruit[]): GroveState => ({ ...demo.startDay(createGrove(NOW), NOW), fruits, nextId: 1000 });

test("a save from before the demo loads, and the demo state survives a round trip", () => {
  const { demo: _, ...old } = createGrove(NOW);
  assert.deepEqual(loadGrove(JSON.stringify(old))?.demo, demo.NEW_DEMO);
  const g = demo.mintShowcase(withFruit(fruit(1)), 1, NOW)!.state;
  assert.deepEqual(loadGrove(JSON.stringify(g)), g);
});

test("mint: Legendary and Mythic only, fee paid, fruit leaves the basket, one a day", () => {
  const g = withFruit(fruit(1), fruit(2), fruit(3, "epic"));
  assert.equal(demo.mintShowcase(g, 3, NOW), null, "an Epic fruit is never an NFT");
  const { state, nft } = demo.mintShowcase(g, 1, NOW)!;
  assert.equal(nft.label, "#1/50");
  assert.equal(state.coins, g.coins - DEFAULT_PARAMS.showcaseMintFeeCoins);
  assert.deepEqual(state.fruits.map((f) => f.id), [2, 3]);
  assert.equal(demo.mintShowcase(state, 2, NOW), null, "second mint on the same day");
  assert.equal(demo.mintShowcase(demo.nextDay(state, NOW), 2, NOW)!.nft.label, "#2/50");
  assert.equal(demo.mintShowcase({ ...g, coins: 99 }, 1, NOW), null, "cannot pay the fee");
});

test("mint: never above 10 Mythic and 50 Legendary per line", () => {
  for (const [tier, cap] of [["mythic", 10], ["legendary", 50]] as const) {
    let g: GroveState = { ...withFruit(...Array.from({ length: cap + 1 }, (_, i) => fruit(i + 1, tier))), coins: 1e6 };
    for (let i = 1; i <= cap; i++) g = demo.nextDay(demo.mintShowcase(g, i, NOW)!.state, NOW);
    assert.equal(demo.mintShowcase(g, cap + 1, NOW), null);
    assert.equal(g.demo.nfts.length, cap);
  }
});

test("fruit market: 5% tax, price limit, cancel gives the fruit back, no double sale", () => {
  const g = withFruit(fruit(1));
  assert.equal(demo.listFruit(g, 1, 2001), g, "above 2x the listed price");
  assert.equal(demo.listFruit(g, 1, 0), g);
  assert.equal(demo.listFruit(g, 1, NaN), g);
  const listed = demo.listFruit(g, 1, 2000);
  assert.equal(listed.fruits.length, 0, "a listed fruit cannot be sold or minted too");
  assert.equal(demo.closeListing(listed, 1, false).fruits[0].id, 1);
  const sold = demo.closeListing(listed, 1, true);
  assert.equal(sold.coins, g.coins + 1900);
  assert.equal(demo.closeListing(sold, 1, true), sold);
});

test("NFT market: pays demo USDT, never coins; an unlisted NFT does not sell", () => {
  const minted = demo.mintShowcase(withFruit(fruit(1)), 1, NOW)!;
  const id = minted.nft.id;
  assert.equal(demo.sellNft(minted.state, id), minted.state);
  assert.equal(demo.priceNft(minted.state, id, 0.5), minted.state);
  const sold = demo.sellNft(demo.priceNft(minted.state, id, 1000), id);
  assert.equal(sold.demo.usdtCents, 950);
  assert.equal(sold.coins, minted.state.coins);
  assert.equal(sold.demo.nfts.length, 0);
});

test("quests: only lines the player can grow, paid once, seed reward only from a discovered line", () => {
  const g = withFruit();
  const orders = g.demo.board!.orders;
  assert.ok(orders.length >= 3 && orders.every((o) => ["apple", "pear", "plum", "fig"].includes(o.line)));
  const o = orders[0];
  assert.equal(demo.deliverQuest(g, o.id), null, "nothing to deliver");
  const ready = { ...g, fruits: Array.from({ length: o.count + 1 }, (_, i) => fruit(i + 1, "mythic", { line: o.line })) };
  const done = demo.deliverQuest(ready, o.id)!;
  assert.equal(done.state.coins, g.coins + o.reward);
  assert.equal(done.state.fruits.length, 1);
  assert.equal(done.seedLine, null, "no hybrid found yet, so no hybrid seed");
  assert.equal(demo.deliverQuest(done.state, o.id), null, "paid once");
  const apple = baseRegistry().lines.apple;
  const hybrid = { ...apple, id: "(apple+fig)", isBase: false, depth: 1, parents: ["apple", "fig"] as const, finderConfirmed: true };
  const found = demo.deliverQuest({ ...ready, registry: { lines: { ...g.registry.lines, [hybrid.id]: hybrid } } }, o.id)!;
  assert.equal(found.seedLine, hybrid.id);
  assert.equal(found.state.seeds.at(-1)!.seed.starter, false);
  assert.equal(demo.startDay(done.state, NOW), done.state, "the board stays for the day");
  assert.deepEqual(demo.nextDay(done.state, NOW).demo.board!.done, []);
});

test("login reward: once a day", () => {
  const first = demo.claimLogin(withFruit(), NOW)!;
  assert.equal(first.state.coins, 455);
  assert.equal(demo.claimLogin(first.state, NOW), null);
  assert.equal(demo.claimLogin(demo.nextDay(first.state, NOW), NOW)!.state.demo.streak.streak, 2);
});

test("contest: one entry a day, top 3 win coins and a cup, tier does not count, the house never adds coins", () => {
  const fee = DEFAULT_PARAMS.contestEntryCoins;
  assert.ok(demo.contestPrizes().reduce((a, b) => a + b, 0) <= 8 * fee * 0.9);
  for (let d = 0; d < demo.CONTEST_THEMES.length; d++) {
    const now = NOW + d * 86_400_000;
    const win = demo.enterContest(withFruit(fruit(1, "common", { weightG: 9999, mutation: "starlit" })), 1, now)!;
    assert.equal(win.result.place, 1);
    assert.equal(win.state.coins, 450 - fee + demo.contestPrizes()[0]);
    assert.ok(win.state.demo.nfts[0].cup);
    assert.equal(win.state.fruits.length, 1, "the fruit stays");
    assert.equal(demo.enterContest(win.state, 1, now), null);
    const lose = demo.enterContest(withFruit(fruit(1, "mythic", { weightG: 1, quality: "poor" })), 1, now)!;
    assert.equal(lose.result.place, 8);
    assert.equal(lose.state.demo.nfts.length, 0);
  }
});

test("the test Legendary and Mythic are real apples of that tier", () => {
  for (const tier of ["legendary", "mythic"] as const) {
    const g = demo.giftShowpiece(withFruit(), tier, random256);
    assert.equal(g.fruits[0].tier, tier);
    assert.ok(g.fruits[0].price > 0 && demo.canShowcase(g.fruits[0]));
  }
});
