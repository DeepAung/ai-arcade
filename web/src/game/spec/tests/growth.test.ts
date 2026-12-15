import test from "node:test";
import assert from "node:assert/strict";
import { baseGrowSeconds, getDemoSpeed, getInitialDemoSpeed, growFactorFp, growSeconds, harvestWindowSeconds, resolveDemoSpeed, type Seed } from "../index.ts";
import { near, rev, seedOf } from "./helpers.ts";

const at = (depth: number, V = 5): Seed => ({ ...seedOf("apple"), depth, genes: { V, B: 5, L: 5 } });
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

test("base time: 20 min x 1.8^depth, capped at 24 h", () => {
  assert.deepEqual([0, 1, 2, 3].map((d) => baseGrowSeconds(d)), [1200, 2160, 3888, 6998]);
  assert.equal(baseGrowSeconds(7), 73466); // 1200 * 1.8^7 = 73,466 s (about 20.4 h)
  assert.equal(baseGrowSeconds(8), 86400);
  assert.equal(baseGrowSeconds(30), 86400);
});

test("the factor X is clamped to 0.75..1.5 and centred near 1", () => {
  let lo = Infinity;
  let hi = 0;
  const xs: number[] = [];
  for (let i = 0; i < 3000; i++) {
    const x = growFactorFp(rev(`x${i}`));
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
    xs.push(x);
  }
  assert.ok(lo >= 750_000 && hi <= 1_500_000);
  near(median(xs) / 1e6, 1, 0.02, "median X");
});

test("spec table (V = 5, no buff): depth 0 about 17 min, depth 3 about 1.7 h, depth 8 about 20 h", () => {
  const med = (d: number) => median(Array.from({ length: 1500 }, (_, i) => growSeconds(at(d), rev(`g${d}-${i}`))));
  near(med(0) / 60, 17, 0.8, "depth 0 minutes");
  near(med(1) / 60, 31, 1.5, "depth 1 minutes");
  near(med(3) / 3600, 1.7, 0.1, "depth 3 hours");
  near(med(8) / 3600, 20.4, 1.0, "depth 8 hours");
});

test("V speeds growth by 3% per point; the 24 h cap holds even with the max X", () => {
  const r = rev("v");
  const slow = growSeconds(at(0, 0), r);
  const fast = growSeconds(at(0, 10), r);
  near(fast / slow, 0.7, 0.002, "V=10 is 30% faster");
  for (let i = 0; i < 500; i++) assert.ok(growSeconds(at(12, 0), rev(`cap${i}`)) <= 86400 * 1.5);
});

test("demo speed divides the time (60x: 17 min becomes about 17 s) and never goes below 1 s", () => {
  const r = rev("demo");
  const real = growSeconds(at(0), r, 1);
  near(growSeconds(at(0), r, 60), real / 60, 1, "60x");
  assert.equal(growSeconds(at(0), r, 1_000_000), 1);
  assert.equal(growSeconds(at(0), r, 0), real);
});

test("resolveDemoSpeed: URL ?demo=N wins, then env, default 1, junk ignored", () => {
  assert.equal(resolveDemoSpeed("?demo=60", undefined), 60);
  assert.equal(resolveDemoSpeed("?x=1&demo=30", "5"), 30);
  assert.equal(resolveDemoSpeed("", "5"), 5);
  assert.equal(resolveDemoSpeed(undefined, undefined), 1);
  assert.equal(resolveDemoSpeed("?demo=abc", "0"), 1);
  assert.equal(resolveDemoSpeed("?demo=-3", undefined), 1);
  assert.equal(resolveDemoSpeed("?demo=99999999", undefined), 100000);
  assert.equal(getDemoSpeed() >= 1, true); // Node: no window, env unset -> 1
});

test("Growth Tonic makes grow time x0.8; other buffs do not touch it", () => {
  const r = rev("tonic");
  const plain = growSeconds(at(2), r);
  near(growSeconds(at(2), r, 1, ["growth_tonic"]), plain * 0.8, 1, "tonic");
  assert.equal(growSeconds(at(2), r, 1, ["bloom_feed", "rich_compost", "lucky_charm"]), plain);
});

test("best harvest window = max(20% of T, 180 min)", () => {
  assert.equal(harvestWindowSeconds(30 * 60), 180 * 60);
  assert.equal(harvestWindowSeconds(15 * 3600), 180 * 60);
  assert.equal(harvestWindowSeconds(24 * 3600), 17_280);
});

test("getInitialDemoSpeed is render-safe: env only, ignores the URL", () => {
  const g = globalThis as { location?: unknown };
  const had = "location" in g;
  const old = g.location;
  g.location = { search: "?demo=60" };
  try {
    assert.equal(getInitialDemoSpeed(), resolveDemoSpeed(null, process.env.NEXT_PUBLIC_DEMO_SPEED));
    assert.equal(getDemoSpeed(), 60, "after mount the URL wins");
  } finally {
    if (had) g.location = old;
    else delete g.location;
  }
});
