import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PARAMS,
  SPEC_V1_TIER_PRICES,
  MUTATIONS,
  TIERS,
  fruitCount,
  fruitPrice,
  harvest,
  harvestCycles,
  mutationChancePpm,
  type Seed,
} from "../index.ts";
import { rollQuality, rollTier } from "../harvest.ts";
import { REG, line, near, rev, seedOf } from "./helpers.ts";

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

test("mutation chance P = 1 - (1 - r)^hours", () => {
  near(mutationChancePpm(30_000, 10) / 1e6, 1 - 0.97 ** 10, 0.0005);
  near(mutationChancePpm(50_000, 1) / 1e6, 0.05, 0.0001);
  assert.equal(mutationChancePpm(30_000, 0), 0);
  assert.equal(mutationChancePpm(30_000, -5), 0);
  assert.equal(mutationChancePpm(1_000_000, 1), 1_000_000);
});

test("no weather means no mutation; 10 wet hours gives about 26% Wet", () => {
  for (let i = 0; i < 300; i++) for (const f of harvest(plant(0), rev(`nm${i}`), {}, REG).fruits) assert.equal(f.mutation, null);
  const n = 4000;
  let wet = 0;
  for (let i = 0; i < n; i++) {
    const f = harvest(plant(0), rev(`wet${i}`), { wet: 10 }, REG).fruits[0];
    assert.ok(f.mutation === null || f.mutation === "wet");
    if (f.mutation === "wet") wet++;
  }
  near(wet / n, 1 - 0.97 ** 10, 0.02, "wet");
});

test("Dewy doubles the Wet rate; Shimmering doubles Rainbow", () => {
  const n = 4000;
  let wet = 0;
  for (let i = 0; i < n; i++) if (harvest(plant(0, 0, ["dewy"]), rev(`dw${i}`), { wet: 10 }, REG).fruits[0].mutation === "wet") wet++;
  near(wet / n, 1 - 0.94 ** 10, 0.02, "dewy wet");
  let rb = 0;
  for (let i = 0; i < n; i++) if (harvest(plant(0, 0, ["shimmering"]), rev(`sh${i}`), { rainbow: 2 }, REG).fruits[0].mutation === "rainbow") rb++;
  near(rb / n, 1 - 0.9 ** 2, 0.02, "shimmer rainbow");
});

test("when several mutations hit, the highest multiplier wins", () => {
  const n = 1500;
  let rainbow = 0;
  for (let i = 0; i < n; i++) {
    const m = harvest(plant(0), rev(`hm${i}`), { wet: 500, frozen: 500, golden: 500, starlit: 500, rainbow: 500 }, REG).fruits[0].mutation;
    if (m === "rainbow") rainbow++;
  }
  assert.equal(rainbow, n, "all five hit with certainty, rainbow x25 is kept");
});

test("price = tierBase x quality x mutation x W/W0: spec examples without affixes", () => {
  assert.equal(fruitPrice(0, 1, -1, 200, 200), 5); // Common, Normal
  assert.equal(fruitPrice(2, 3, 0, 220, 200), 264); // Rare, Gold, Wet, W/W0 1.1 (spec 304 includes +15% affixes)
  assert.equal(fruitPrice(5, 4, 4, 300, 200), 480_000); // Mythic 1600 (option B), Iridium, Rainbow, 1.5
  const v1 = { ...DEFAULT_PARAMS, tierBasePrices: SPEC_V1_TIER_PRICES };
  assert.equal(fruitPrice(2, 3, 0, 220, 200, v1), 264);
  assert.equal(fruitPrice(5, 4, 4, 300, 200, v1), 750_000); // spec 1,875,000 includes +150% affixes
  assert.equal(fruitPrice(3, 1, -1, 200, 200), 200); // Epic is 200 under option B, 150 in the first draft
  assert.equal(MUTATIONS[4].multiplier, 25);
});

test("fruit price uses the line W0, not a global one", () => {
  const heavy = { lines: { ...REG.lines, apple: { ...line("apple"), w0g: 400 } } };
  const a = harvest(plant(5), rev("w0"), {}, REG).fruits[0];
  const b = harvest(plant(5), rev("w0"), {}, heavy).fruits[0];
  assert.equal(b.weightG, a.weightG * 2);
  assert.equal(a.price, b.price);
});

test("expected value of a plain fruit (B = 5, L = 0, no mutation): 32.4 coins by hand under option B prices (spec v1: 31.7)", () => {
  const n = 12_000;
  let sum = 0;
  let k = 0;
  for (let i = 0; i < n; i++) {
    for (const f of harvest(plant(5), rev(`ev${i}`), {}, REG).fruits) {
      sum += f.price;
      k++;
    }
  }
  near(sum / k, 32.4, 5, "mean price (heavy Mythic tail makes this noisy)");
});

test("harvest cycles: none 1, Perennial 2, Evergreen 3, both 3", () => {
  assert.equal(harvestCycles([]), 1);
  assert.equal(harvestCycles(["glossy"]), 1);
  assert.equal(harvestCycles(["perennial"]), 2);
  assert.equal(harvestCycles(["evergreen"]), 3);
  assert.equal(harvestCycles(["perennial", "evergreen"]), 3);
  assert.equal(harvest(plant(0, 0, ["perennial"]), rev(1), {}, REG).cycles, 2);
});

test("seed return: base line 100%, bred line 10%", () => {
  for (let i = 0; i < 200; i++) assert.equal(harvest(plant(0), rev(`sb${i}`), {}, REG).seedReturned, true);
  const bred = { lines: { ...REG.lines, "(apple+fig)": { ...line("apple"), id: "(apple+fig)", isBase: false, depth: 1 } } };
  const z: Seed = { ...plant(0), line: "(apple+fig)", depth: 1 };
  const n = 4000;
  let back = 0;
  for (let i = 0; i < n; i++) if (harvest(z, rev(`sr${i}`), {}, bred).seedReturned) back++;
  near(back / n, 0.1, 0.02, "bred return");
});

test("harvest is deterministic for one reveal and every fruit differs between reveals", () => {
  const a = harvest(plant(10, 5), rev("det"), { wet: 3 }, REG);
  assert.deepEqual(a, harvest(plant(10, 5), rev("det"), { wet: 3 }, REG));
  assert.notDeepEqual(a.fruits, harvest(plant(10, 5), rev("det2"), { wet: 3 }, REG).fruits);
  assert.equal(a.fruits.length, 3);
});

test("a plant whose line is missing from the registry is rejected", () => {
  assert.throws(() => harvest({ ...plant(0), line: "nope" }, rev(1), {}, REG));
});
