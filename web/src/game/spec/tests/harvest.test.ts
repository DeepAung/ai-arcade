import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PARAMS,
  D,
  MUTATIONS,
  TIERS,
  fruitCount,
  fruitPrice,
  harvest,
  harvestCycles,
  fruitMutationChancePpm,
  harvestsLeft,
  rollAffixes,
  logNormalFp,
  mutationChancePpm,
  salt,
  type Seed,
} from "../index.ts";
import { rollQuality, rollTier } from "../harvest.ts";
import { REG, line, near, rev, seedOf, withBredLine } from "./helpers.ts";

const plant = (B: number, L = 0, traits: string[] = []): Seed => ({ ...seedOf("apple"), genes: { V: 5, B, L }, traits });

test("tier ladder: 70 / 21 / 6.3 / 1.89 / 0.57 / 0.24 % over 200,000 draws", () => {
  const n = 200_000;
  const c = new Array(6).fill(0);
  for (let i = 0; i < n; i++) c[rollTier(rev(`t${i}`), 0, DEFAULT_PARAMS)]++;
  const want = [0.7, 0.21, 0.063, 0.0189, 0.00567, 0.00243];
  want.forEach((p, i) => near(c[i] / n, p, Math.max(0.0008, p * 0.12), TIERS[i].name));
  assert.ok(c[5] > 0, "Mythic does occur");
});

test("the tier step odds are config: q = 0 gives only Common, q = 1 only Mythic", () => {
  const p0 = { ...DEFAULT_PARAMS, tierStepPermille: [0, 0, 0, 0, 0] } as const;
  const p1 = { ...DEFAULT_PARAMS, tierStepPermille: [1000, 1000, 1000, 1000, 1000] } as const;
  for (let i = 0; i < 100; i++) {
    assert.equal(rollTier(rev(i), 0, p0), 0);
    assert.equal(rollTier(rev(i), 0, p1), 5);
  }
});

test("fruit count = 1 + floor(B / 5)", () => {
  assert.deepEqual([0, 4, 5, 9, 10].map((b) => fruitCount(b)), [1, 1, 2, 2, 3]);
  for (const [b, n] of [[0, 1], [5, 2], [10, 3]] as const) assert.equal(harvest(plant(b), rev(b), {}, REG).fruits.length, n);
});

test("quality: base 38/32/19/9/2 at L = 0, and L = 10 gives a 40% step up", () => {
  const n = 40_000;
  const dist = (L: number) => {
    const c = new Array(5).fill(0);
    for (let i = 0; i < n; i++) c[rollQuality(rev(`q${L}-${i}`), 0, L, DEFAULT_PARAMS)]++;
    return c.map((x) => x / n);
  };
  const l0 = dist(0);
  [0.38, 0.32, 0.19, 0.09, 0.02].forEach((p, i) => near(l0[i], p, 0.012, `L0 q${i}`));
  const l10 = dist(10);
  near(l10[0], 0.38 * 0.6, 0.012, "poor");
  near(l10[1], 0.32 * 0.6 + 0.38 * 0.4, 0.012, "normal");
  near(l10[4], 0.02 + 0.09 * 0.4, 0.008, "iridium (cap)");
  const mean = (d: number[]) => d.reduce((s, p, i) => s + p * i, 0);
  assert.ok(mean(l10) > mean(l0));
});

test("weight: W0 x (1 + 0.03B) x LogNormal(0, 0.25): mean ratio 1.19 at B = 5, never below 0", () => {
  const n = 2500;
  let sum = 0;
  let k = 0;
  let min = Infinity;
  for (let i = 0; i < n; i++) {
    for (const f of harvest(plant(5), rev(`w${i}`), {}, REG).fruits) {
      sum += f.weightG;
      k++;
      min = Math.min(min, f.weightG);
    }
  }
  near(sum / k / 200, 1.19, 0.03, "W / W0");
  assert.ok(min > 0);
});

test("rainbow chance P = 1 - (1 - r)^events", () => {
  near(mutationChancePpm(50_000, 10) / 1e6, 1 - 0.95 ** 10, 0.0005);
  near(mutationChancePpm(50_000, 1) / 1e6, 0.05, 0.0001);
  assert.equal(mutationChancePpm(50_000, 0), 0);
  assert.equal(mutationChancePpm(50_000, -5), 0);
  assert.equal(mutationChancePpm(1_000_000, 1), 1_000_000);
});

test("per-fruit chance at harvest: Wet 15%, Frozen 10%, Golden 5%, Starlit 3% while active, 0 otherwise", () => {
  const want = { wet: 150_000, frozen: 100_000, golden: 50_000, starlit: 30_000 } as const;
  for (const [m, ppm] of Object.entries(want) as [keyof typeof want, number][]) {
    assert.equal(fruitMutationChancePpm(m, [], { [m]: true }), ppm, m);
    assert.equal(fruitMutationChancePpm(m, [], {}), 0, `${m} off`);
  }
  assert.equal(fruitMutationChancePpm("rainbow", [], { rainbow: 1 }), 50_000);
  assert.equal(fruitMutationChancePpm("rainbow", [], {}), 0);
  // A boosting trait doubles the chance.
  assert.equal(fruitMutationChancePpm("wet", ["dewy"], { wet: true }), 300_000);
  assert.equal(fruitMutationChancePpm("frozen", ["crystal_veins"], { frozen: true }), 200_000);
  assert.equal(fruitMutationChancePpm("starlit", ["glowing_fruit"], { starlit: true }), 60_000);
  assert.equal(fruitMutationChancePpm("rainbow", ["shimmering"], { rainbow: 2 }), mutationChancePpm(100_000, 2));
  assert.equal(fruitMutationChancePpm("wet", ["glowing_fruit"], { wet: true }), 150_000, "other boosts do nothing");
});

test("no weather means no mutation; Wet weather at harvest gives about 15% Wet fruit", () => {
  for (let i = 0; i < 300; i++) for (const f of harvest(plant(0), rev(`nm${i}`), {}, REG).fruits) assert.equal(f.mutation, null);
  const n = 4000;
  let wet = 0;
  for (let i = 0; i < n; i++) {
    const f = harvest(plant(0), rev(`wet${i}`), { wet: true }, REG).fruits[0];
    assert.ok(f.mutation === null || f.mutation === "wet");
    if (f.mutation === "wet") wet++;
  }
  near(wet / n, 0.15, 0.02, "wet");
});

test("mutations roll per fruit: fruits of one harvest mutate independently", () => {
  let mixed = 0;
  for (let i = 0; i < 400; i++) {
    const ms = harvest(plant(10), rev(`pf${i}`), { wet: true }, REG).fruits.map((f) => f.mutation);
    if (new Set(ms).size > 1) mixed++;
  }
  near(mixed / 400, 1 - 0.85 ** 3 - 0.15 ** 3, 0.07, "some fruit wet, some not");
});

test("Dewy doubles Wet (30%); Shimmering doubles Rainbow per event", () => {
  const n = 4000;
  let wet = 0;
  for (let i = 0; i < n; i++) if (harvest(plant(0, 0, ["dewy"]), rev(`dw${i}`), { wet: true }, REG).fruits[0].mutation === "wet") wet++;
  near(wet / n, 0.3, 0.02, "dewy wet");
  let rb = 0;
  for (let i = 0; i < n; i++) if (harvest(plant(0, 0, ["shimmering"]), rev(`sh${i}`), { rainbow: 2 }, REG).fruits[0].mutation === "rainbow") rb++;
  near(rb / n, 1 - 0.9 ** 2, 0.02, "shimmer rainbow");
});

test("when several mutations hit, the highest multiplier wins", () => {
  const sure = { ...DEFAULT_PARAMS, mutationRatePpm: { wet: 1e6, frozen: 1e6, golden: 1e6, starlit: 1e6, rainbow: 1e6 } };
  const all = { wet: true, frozen: true, golden: true, starlit: true };
  for (let i = 0; i < 200; i++) {
    assert.equal(harvest(plant(0), rev(`hm${i}`), { ...all, rainbow: 1 }, REG, {}, sure).fruits[0].mutation, "rainbow");
    assert.equal(harvest(plant(0), rev(`hn${i}`), all, REG, {}, sure).fruits[0].mutation, "starlit");
    assert.equal(harvest(plant(0), rev(`ho${i}`), { wet: true, frozen: true }, REG, {}, sure).fruits[0].mutation, "frozen");
  }
});

test("Bloom Feed gives one more fruit; Rich Compost adds 10% to the quality step; a late harvest loses one step", () => {
  assert.equal(harvest(plant(5), rev("bf"), {}, REG, { buffs: ["bloom_feed"] }).fruits.length, 3);
  const n = 20_000;
  let compost = 0;
  for (let i = 0; i < n; i++) {
    const r = rev(`rc${i}`);
    const plain = rollQuality(r, 0, 5, DEFAULT_PARAMS);
    compost += rollQuality(r, 0, 5, DEFAULT_PARAMS, { buffs: ["rich_compost"] }) - plain;
    assert.equal(rollQuality(r, 0, 5, DEFAULT_PARAMS, { late: true }), Math.max(0, plain - 1));
  }
  near(compost / n, 0.1 * 0.98, 0.01, "10% more steps, except from Iridium");
});

test("affixes: 25% per trait, 35% with Lucky Charm; a pair gives its combo 10% of the time instead", () => {
  const n = 20_000;
  const share = (traits: string[], name: string, buffs: ("lucky_charm" | "bloom_feed")[] = []) => {
    let hit = 0;
    for (let i = 0; i < n; i++) if (rollAffixes(rev(`af${i}`), 0, traits, DEFAULT_PARAMS, buffs).names.includes(name)) hit++;
    return hit / n;
  };
  near(share(["glossy"], "Shiny"), 0.25, 0.012, "Shiny");
  near(share(["glossy"], "Shiny", ["lucky_charm"]), 0.35, 0.012, "Shiny + charm");
  near(share(["albino", "shimmering"], "Pearl Halo"), 0.1, 0.01, "Pearl Halo");
  near(share(["albino", "shimmering"], "Shimmer"), 0.9 * 0.25, 0.012, "single affix only when the combo missed");
  assert.equal(share(["albino"], "Pearl Halo"), 0, "half a pair is no pair");
  for (let i = 0; i < 2000; i++) {
    const a = rollAffixes(rev(`ac${i}`), 0, ["albino", "shimmering"]);
    if (a.names.includes("Pearl Halo")) assert.deepEqual(a, { names: ["Pearl Halo"], bonusPct: 120 });
  }
});

test("affixes: only the 2 highest are kept and the bonus stops at 150%", () => {
  const sure = { ...DEFAULT_PARAMS, affixPct: 100, comboPct: 0 };
  assert.deepEqual(rollAffixes(1n, 0, ["glossy", "shimmering", "albino"], sure), { names: ["Shimmer", "Pure white"], bonusPct: 70 });
  assert.equal(rollAffixes(1n, 0, ["shimmering", "albino"], { ...sure, affixCapPct: 60 }).bonusPct, 60);
  const combo = { ...DEFAULT_PARAMS, comboPct: 100, affixPct: 100 };
  assert.deepEqual(rollAffixes(1n, 0, ["albino", "shimmering", "glowing_fruit", "crystal_veins"], combo).bonusPct, 150, "120 + 80 is cut to 150");
});

test("price = tierBase x quality x mutation x W/W0 x (1 + affixes): the spec examples", () => {
  assert.equal(fruitPrice(0, 1, -1, 200, 200), 5); // Common, Normal
  assert.equal(fruitPrice(2, 3, 0, 220, 200), 264); // Rare, Gold, Wet, W/W0 1.1 before affixes
  assert.equal(fruitPrice(2, 3, 0, 220, 200, 15), 304); // + Juicy and Shiny
  assert.equal(fruitPrice(5, 4, 4, 300, 200, 150), 1_875_000); // the ceiling example: about 1.9 million
  assert.equal(MUTATIONS[4].multiplier, 25);
});

test("fruit price uses the line W0, not a global one", () => {
  const heavy = { lines: { ...REG.lines, apple: { ...line("apple"), w0g: 400 } } };
  const a = harvest(plant(5), rev("w0"), {}, REG).fruits[0];
  const b = harvest(plant(5), rev("w0"), {}, heavy).fruits[0];
  assert.equal(b.weightG, a.weightG * 2);
  assert.equal(a.price, b.price);
});

test("expected value of a plain fruit (B = 5, L = 0, no mutation): about 32 coins", () => {
  const n = 12_000;
  let sum = 0;
  let k = 0;
  for (let i = 0; i < n; i++) {
    for (const f of harvest(plant(5), rev(`ev${i}`), {}, REG).fruits) {
      sum += f.price;
      k++;
    }
  }
  near(sum / k, 31.7, 6, "mean price (heavy Mythic tail makes this noisy)");
});

test("harvest cycles: none 1, Perennial 2, Evergreen 3, both 3", () => {
  assert.equal(harvestCycles([]), 1);
  assert.equal(harvestCycles(["glossy"]), 1);
  assert.equal(harvestCycles(["perennial"]), 2);
  assert.equal(harvestCycles(["evergreen"]), 3);
  assert.equal(harvestCycles(["perennial", "evergreen"]), 3);
  assert.equal(harvest(plant(0, 0, ["perennial"]), rev(1), {}, REG).cycles, 2);
});

test("seed return: starting seeds never return one; every bred plant 10% per harvest, also on a base line", () => {
  for (let i = 0; i < 200; i++) assert.equal(harvest(plant(0), rev(`sb${i}`), {}, REG).seedReturned, false);
  const bred = withBredLine("(apple+fig)");
  const z: Seed = { ...plant(0), line: "(apple+fig)", depth: 1, starter: false };
  const n = 4000;
  let back = 0;
  for (let i = 0; i < n; i++) if (harvest(z, rev(`sr${i}`), {}, bred).seedReturned) back++;
  near(back / n, 0.1, 0.02, "bred return");
  // A bred child that fell back to a base line is an ordinary bred plant.
  const fallback: Seed = { ...plant(0), starter: false };
  back = 0;
  for (let i = 0; i < n; i++) if (harvest(fallback, rev(`sr${i}`), {}, REG).seedReturned) back++;
  near(back / n, 0.1, 0.02, "base-line bred plant");
  const hit = Array.from({ length: 100 }, (_, i) => i).find((i) => harvest(fallback, rev(`sr${i}`), {}, REG).seedReturned)!;
  assert.equal(harvest(plant(0), rev(`sr${hit}`), {}, REG).seedReturned, false, "same reveal, starting seed: no seed");
});

test("harvests left: starting seeds unlimited; every bred plant = cycles - harvestsUsed from the chain, also on a base line", () => {
  assert.equal(harvestsLeft(plant(0)), Infinity);
  assert.equal(harvestsLeft(plant(0), { ...DEFAULT_PARAMS, baseSeedsReusable: false }), 1);
  const fallback: Seed = { ...plant(0), starter: false };
  assert.equal(harvestsLeft(fallback), 1);
  const z: Seed = { ...plant(0, 0, ["evergreen"]), starter: false };
  assert.equal(harvestsLeft(z), 3);
  const chain = { rollId: 1n, harvestsUsed: 2, parentA: 3, parentB: 4, cloneOf: 0 };
  assert.equal(harvestsLeft({ ...z, chain }), 1);
  assert.equal(harvestsLeft({ ...fallback, chain }), 0);
  assert.equal(harvestsLeft({ ...z, chain: { ...chain, harvestsUsed: 5 } }), 0);
});

test("golden weight vectors, the same numbers the chain port is checked against (weight must stay bit-exact)", () => {
  // Shared file: pixel-grove-weight-vectors-2026-12-15.json. Three reveals, one per fruit slot.
  const r = [
    0xb537ca04d590e802608066dd062347a9b30feee86d84f1041b7d2c50a2aadb03n,
    0x81f6085baed57dd6a7dba99461e9c9edb5bcaed50b9d92f89d9da7a5585b5ee7n,
    0xb5f9625aa3fec8ea9d6a2cdb990ee8713a1c61931a1b6c2ce9a0e61d2e7f590bn,
  ];
  assert.deepEqual(r.map((x, fruit) => logNormalFp(x, salt(D.FRUIT_WEIGHT, fruit), DEFAULT_PARAMS.weightSigmaPpm)), [784636, 716674, 1061092]);
  assert.deepEqual(r.map((x, fruit) => harvest(plant(10), x, {}, REG).fruits[fruit].weightG), [204, 186, 275], "W0 200, B 10");
  const bred = withBredLine("w181", "apple", { w0g: 181 });
  const onBred: Seed = { ...plant(10), line: "w181", depth: 1, starter: false };
  assert.deepEqual(r.map((x, fruit) => harvest(onBred, x, {}, bred).fruits[fruit].weightG), [184, 168, 249], "W0 181, B 10");
});

test("fruits name their line; trait order does not change the harvest", () => {
  const a = harvest(plant(10, 3, ["dewy", "glossy"]), rev("ord"), { wet: true }, REG);
  const b = harvest(plant(10, 3, ["glossy", "dewy"]), rev("ord"), { wet: true }, REG);
  assert.deepEqual(a, b);
  for (const f of a.fruits) assert.equal(f.line, "apple");
});

test("harvest is deterministic for one reveal and every fruit differs between reveals", () => {
  const a = harvest(plant(10, 5), rev("det"), { wet: true }, REG);
  assert.deepEqual(a, harvest(plant(10, 5), rev("det"), { wet: true }, REG));
  assert.notDeepEqual(a.fruits, harvest(plant(10, 5), rev("det2"), { wet: true }, REG).fruits);
  assert.equal(a.fruits.length, 3);
});

test("a plant whose line is missing from the registry is rejected", () => {
  assert.throws(() => harvest({ ...plant(0), line: "nope" }, rev(1), {}, REG));
});
