import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PARAMS,
  alleleIndex,
  breed,
  cultivarCode,
  drawLineAlleles,
  expressLine,
  expressLocus,
  expressSeed,
  isKnownPair,
  isSeedConsumed,
  lookCode,
  lookName,
  makeSeed,
  pairLineId,
  recipeKey,
  recipeLine,
  registerLine,
  rollNewTrait,
  signaturePartOf,
  TRAITS,
  type AllelePair,
  type LineDef,
  type Registry,
  type Seed,
} from "../index.ts";
import { REG, ZERO_MUT, line, near, rev, seedOf, withBredLine } from "./helpers.ts";

const P0 = { ...DEFAULT_PARAMS, ...ZERO_MUT };
const al = (locus: Parameters<typeof alleleIndex>[0], id: string) => alleleIndex(locus, id);
const TREE = 0;
const LEAF = 1;
const FSHAPE = 2;
const FCOLOR = 3;
const PATTERN = 4;

/** Breeds a x b until a line is discovered; returns the registry with it and the child. */
function discover(a: Seed, b: Seed, tag: string, reg: Registry = REG) {
  for (let i = 0; ; i++) {
    const r = breed(a, b, rev(`${tag}${i}`), reg);
    if (r.newLine) return { reg: registerLine(reg, r.newLine), line: r.newLine, child: r.child };
  }
}

test("same line x same line: child is always that line (100%)", () => {
  for (let i = 0; i < 300; i++) {
    const r = breed(seedOf("apple"), seedOf("apple"), rev(i), REG);
    assert.equal(r.outcome, "same");
    assert.equal(r.child.line, "apple");
    assert.equal(r.newLine, null);
  }
});

test("new pair: p_disc 0.4 makes a new line, 0.3 / 0.3 fall back to a parent", () => {
  const n = 3000;
  const c = { discovered: 0, parentA: 0, parentB: 0 } as Record<string, number>;
  for (let i = 0; i < n; i++) {
    const r = breed(seedOf("apple"), seedOf("fig"), rev(`d${i}`), REG);
    c[r.outcome]++;
    if (r.outcome === "discovered") assert.equal(r.child.line, "(apple+fig)");
    if (r.outcome === "parentA") assert.equal(r.child.line, "apple");
    if (r.outcome === "parentB") assert.equal(r.child.line, "fig");
  }
  near(c.discovered / n, 0.4, 0.035, "p_disc");
  near(c.parentA / n, 0.3, 0.035, "back to A");
  near(c.parentB / n, 0.3, 0.035, "back to B");
});

test("known recipe: p_known = 1.0, always the stored line, in either parent order, never a new line", () => {
  const { reg, line: z } = discover(seedOf("apple"), seedOf("fig"), "k");
  for (let i = 0; i < 500; i++) {
    for (const [a, b] of [["fig", "apple"], ["apple", "fig"]] as const) {
      const r = breed(seedOf(a), seedOf(b), rev(`kk${i}`), reg);
      assert.equal(r.outcome, "known");
      assert.equal(r.newLine, null);
      assert.equal(r.child.line, z.id);
      assert.deepEqual(expressSeed(r.child, reg), expressLine(z), "later breeders get the stored looks");
    }
  }
});

test("registerLine never overwrites a registered line (same id or same parent pair)", () => {
  const { reg, line: z } = discover(seedOf("apple"), seedOf("fig"), "ow");
  const other: LineDef = { ...z, alleles: z.alleles.map(() => [7, 7] as const), name: "Impostor" };
  assert.equal(registerLine(reg, other), reg);
  assert.equal(registerLine(reg, { ...other, id: "line-99" }), reg, "same recipe under another id");
  assert.equal(reg.lines[z.id].name, z.name);
  assert.ok(isKnownPair(reg, "fig", "apple"));
  assert.equal(recipeLine(reg, "fig", "apple"), z);
  assert.equal(recipeLine(reg, "apple", "apple"), undefined);
});

test("chain verdict decides: known -> the given line; not known -> parent or discovery; never re-derived", () => {
  const { reg, line: z } = discover(seedOf("apple"), seedOf("fig"), "v");
  // The chain says known: no draw decides, even with a reveal that would locally fall back.
  for (let i = 0; i < 50; i++) {
    const r = breed(seedOf("apple"), seedOf("fig"), rev(`vk${i}`), reg, DEFAULT_PARAMS, { line: z.id, known: true });
    assert.equal(r.outcome, "known");
    assert.equal(r.child.line, z.id);
  }
  const same = breed(seedOf("pear"), seedOf("pear"), rev("vs"), REG, DEFAULT_PARAMS, { line: "pear", known: true });
  assert.equal(same.outcome, "same");
  // Not known: falling back to a parent line.
  const fa = breed(seedOf("apple"), seedOf("lemon"), rev("vfa"), REG, DEFAULT_PARAMS, { line: "apple", known: false });
  assert.deepEqual([fa.outcome, fa.child.line, fa.newLine], ["parentA", "apple", null]);
  const fb = breed(seedOf("apple"), seedOf("lemon"), rev("vfa"), REG, DEFAULT_PARAMS, { line: "lemon", known: false });
  assert.deepEqual([fb.outcome, fb.child.line, fb.newLine], ["parentB", "lemon", null]);
  // Not known, a new chain line id: the discovery is built under that id.
  const d = breed(seedOf("apple"), seedOf("lemon"), rev("vd"), REG, DEFAULT_PARAMS, { line: "line-9", known: false });
  assert.equal(d.outcome, "discovered");
  assert.equal(d.newLine?.id, "line-9");
  assert.equal(d.child.line, "line-9");
  // Already loaded from the chain: the stored line is used and not rebuilt.
  const stored: LineDef = { ...d.newLine!, alleles: d.newLine!.alleles.map(() => [1, 1] as const), mu: { V: 9, B: 9, L: 9 } };
  const reg2 = registerLine(REG, stored);
  const d2 = breed(seedOf("apple"), seedOf("lemon"), rev("vd"), reg2, DEFAULT_PARAMS, { line: "line-9", known: false });
  assert.equal(d2.newLine, null);
  assert.equal(d2.outcome, "discovered");
  assert.deepEqual(expressSeed(d2.child, reg2), expressLine(stored));
  assert.throws(() => breed(seedOf("apple"), seedOf("lemon"), rev("x"), REG, DEFAULT_PARAMS, { line: "line-77", known: true }));
});

test("recipe key and offline line id are sorted: order free and nest without collisions", () => {
  assert.equal(pairLineId("fig", "apple"), pairLineId("apple", "fig"));
  assert.equal(recipeKey("fig", "apple"), "apple|fig");
  assert.notEqual(pairLineId("(apple+fig)", "pear"), pairLineId("apple", "(fig+pear)"));
});

test("a new line's parents are sorted whichever seed comes first", () => {
  const x = discover(seedOf("fig"), seedOf("apple"), "srt");
  const y = discover(seedOf("apple"), seedOf("fig"), "srt2");
  assert.deepEqual(x.line.parents, ["apple", "fig"]);
  assert.deepEqual(y.line.parents, ["apple", "fig"]);
  assert.equal(x.line.id, y.line.id);
});

test("new line stats: depth = max+1, mu = rounded parent mean, h2 = mean, one signature trait from each parent", () => {
  const a = seedOf("apple"); // 5/5/5, h2 .7
  const m = seedOf("moon_lychee"); // 3/3/9, h2 .3
  let created = 0;
  for (let i = 0; i < 200 && created < 5; i++) {
    const r = breed(a, m, rev(`s${i}`), REG);
    if (!r.newLine) continue;
    created++;
    const nl = r.newLine;
    assert.equal(nl.depth, 1);
    assert.deepEqual(nl.parents, ["apple", "moon_lychee"]);
    assert.deepEqual(nl.mu, { V: 4, B: 4, L: 7 });
    assert.equal(nl.h2, 500);
    assert.equal(nl.alleles.length, 5);
    assert.ok(nl.signatureTraits.some((t) => line("apple").signatureTraits.includes(t)));
    assert.ok(nl.signatureTraits.some((t) => line("moon_lychee").signatureTraits.includes(t)));
    assert.ok(nl.w0g >= 180 && nl.w0g <= 220, "W0 = parent mean x 0.9..1.1");
    assert.equal(nl.signaturePart, signaturePartOf(line("moon_lychee"), line("apple")), "a hash of the pair: same for every roll and order");
    assert.equal(r.child.depth, 1);
    assert.equal(r.child.line, nl.id);
  }
  assert.ok(created >= 3);
  const hi = { ...a, genes: { V: 9, B: 8, L: 0 } };
  for (let i = 0; ; i++) {
    const r = breed(hi, m, rev(`h${i}`), REG);
    if (r.newLine) {
      assert.deepEqual(r.newLine.mu, { V: 6, B: 6, L: 5 }); // (9+3)/2, (8+3)/2=5.5 -> 6, (0+9)/2=4.5 -> 5
      break;
    }
  }
});

test("h2 of a new line is rounded to 2 decimals; the 28 base pairs spread over the 8 signature parts", () => {
  const reg = withBredLine("x", "apple", { h2: 550 });
  const { line: nl } = discover({ ...seedOf("apple"), line: "x" }, seedOf("pear"), "h2r", reg); // (0.55 + 0.60) / 2 = 0.575
  assert.equal(nl.h2, 580);
  const bases = Object.values(REG.lines);
  const parts = new Set(bases.flatMap((a, i) => bases.slice(i + 1).map((b) => signaturePartOf(a, b))));
  assert.ok(parts.size >= 6 && [...parts].every((p) => p >= 0 && p < 8), `${[...parts]}`);
});

test("depth grows from the deeper parent: (apple+fig) x pear is depth 2", () => {
  const first = discover(seedOf("apple"), seedOf("fig"), "dd");
  const second = discover(first.child, seedOf("pear"), "d2", first.reg);
  assert.equal(second.line.depth, 2);
});

/** Share of new lines whose look at `locus` is `allele`, drawn with drawLineAlleles. */
function lookShare(la: LineDef, lb: LineDef, locus: number, test: (pair: AllelePair) => boolean, n: number, tag: string, params = P0) {
  let hit = 0;
  for (let i = 0; i < n; i++) if (test(drawLineAlleles(la, lb, rev(`${tag}${i}`), params)[locus])) hit++;
  return hit / n;
}

test("Mendel at discovery: Apple x Fig gives a purple-leaf line 25% of the time", () => {
  const purple = al("leaf", "purple");
  near(lookShare(line("apple"), line("fig"), LEAF, (p) => expressLocus(LEAF, p).allele === purple, 4000, "p"), 0.25, 0.025, "purple");
  const dflt = lookShare(line("apple"), line("fig"), LEAF, (p) => expressLocus(LEAF, p).allele === purple, 4000, "pm", DEFAULT_PARAMS);
  near(dflt, 0.25 * 0.99 * 0.99, 0.03, "purple with 1% mutation");
});

test("Pear x Lemon lines: 25% gold fruit, 25% golden spiral, 6.25% both", () => {
  const n = 6000;
  let gold = 0;
  let spiral = 0;
  let both = 0;
  for (let i = 0; i < n; i++) {
    const g5 = drawLineAlleles(line("pear"), line("lemon"), rev(`g${i}`), P0);
    const g = expressLocus(FCOLOR, g5[FCOLOR]).allele === al("fruitColor", "gold");
    const s = expressLocus(PATTERN, g5[PATTERN]).allele === al("pattern", "golden_spiral");
    if (g) gold++;
    if (s) spiral++;
    if (g && s) both++;
  }
  near(gold / n, 0.25, 0.02, "gold fruit");
  near(spiral / n, 0.25, 0.02, "golden spiral");
  near(both / n, 0.0625, 0.012, "both");
});

test("Mendel table: Aa x Aa = 75% dominant look, Aa x aa = 50%", () => {
  const droop = al("tree", "droop");
  const round = al("tree", "round");
  const mk = (a: AllelePair): LineDef => ({ ...line("apple"), alleles: [a, ...line("apple").alleles.slice(1)] });
  const isRound = (p: AllelePair) => expressLocus(TREE, p).allele === round;
  near(lookShare(mk([round, droop]), mk([round, droop]), TREE, isRound, 4000, "m"), 0.75, 0.025, "Aa x Aa");
  near(lookShare(mk([round, droop]), mk([droop, droop]), TREE, isRound, 4000, "n"), 0.5, 0.025, "Aa x aa");
});

test("1% mutation per allele at discovery: an all-plain pattern gains other patterns ~0.875% per allele", () => {
  const plain = al("pattern", "plain");
  const n = 6000;
  let other = 0;
  for (let i = 0; i < n; i++) for (const x of drawLineAlleles(line("apple"), line("apple"), rev(`mu${i}`))[PATTERN]) if (x !== plain) other++;
  near(other / (2 * n), 0.01 * (7 / 8), 0.004, "mutation");
  assert.ok(other > 0);
});

test("looks belong to the line: every plant of a line shows the line's looks, whatever the reveal", () => {
  const { reg, line: z, child } = discover(seedOf("pear"), seedOf("lemon"), "lk");
  const want = expressLine(z);
  for (let i = 0; i < 200; i++) {
    const r = breed(child, child, rev(`lk2${i}`), reg);
    assert.equal(r.child.line, z.id);
    assert.deepEqual(expressSeed(r.child, reg), want);
    assert.equal("alleles" in r.child, false, "a seed has no alleles of its own");
  }
  for (const b of ["apple", "fig", "moon_lychee"]) assert.deepEqual(expressSeed(seedOf(b), REG), expressLine(line(b)));
});

test("expression: D > I > R, ties give two-tone for colours and the higher table entry otherwise", () => {
  assert.deepEqual(expressLocus(TREE, [al("tree", "droop"), al("tree", "round")]), { allele: al("tree", "round") });
  assert.deepEqual(expressLocus(LEAF, [al("leaf", "purple"), al("leaf", "olive")]), { allele: al("leaf", "olive") });
  assert.deepEqual(expressLocus(LEAF, [al("leaf", "olive"), al("leaf", "lime")]), { allele: al("leaf", "lime"), second: al("leaf", "olive") });
  assert.deepEqual(expressLocus(FCOLOR, [al("fruitColor", "gold"), al("fruitColor", "black")]), { allele: al("fruitColor", "black"), second: al("fruitColor", "gold") });
  assert.deepEqual(expressLocus(TREE, [al("tree", "bush"), al("tree", "round")]), { allele: al("tree", "round") });
  assert.deepEqual(expressLocus(FSHAPE, [al("fruitShape", "oval"), al("fruitShape", "pear")]), { allele: al("fruitShape", "pear") });
  assert.deepEqual(expressLocus(PATTERN, [al("pattern", "lace"), al("pattern", "mosaic")]), { allele: al("pattern", "mosaic") });
  assert.deepEqual(expressLocus(LEAF, [al("leaf", "silver"), al("leaf", "silver")]), { allele: al("leaf", "silver") });
  assert.equal(lookName(LEAF, { allele: al("leaf", "lime"), second: al("leaf", "olive") }), "Lime/Olive");
  assert.deepEqual(expressLocus(FCOLOR, [al("fruitColor", "lime"), al("fruitColor", "yellow")]), { allele: al("fruitColor", "yellow"), second: al("fruitColor", "lime") });
});

test("numeric genes: Apple (mu 5, h2 .7) with V = 9 parents averages 7.8", () => {
  const hi: Seed = { ...seedOf("apple"), genes: { V: 9, B: 1, L: 5 } };
  const n = 3000;
  let v = 0;
  let b = 0;
  let l = 0;
  for (let i = 0; i < n; i++) {
    const { child } = breed(hi, hi, rev(`ge${i}`), REG);
    v += child.genes.V;
    b += child.genes.B;
    l += child.genes.L;
  }
  near(v / n, 7.8, 0.12, "V");
  near(b / n, 5 + 0.7 * (1 - 5), 0.12, "B regresses up toward mu");
  near(l / n, 5, 0.1, "L");
});

test("numeric genes are integers clamped to 0..10 (extreme parents, h2 1.0)", () => {
  const mkReg = (mu: number) => ({ lines: { ...REG.lines, apple: { ...line("apple"), mu: { V: mu, B: mu, L: mu }, h2: 1000 } } });
  for (const [mu, parent] of [[10, 10], [0, 0]] as const) {
    const reg = mkReg(mu);
    const p: Seed = { ...seedOf("apple"), genes: { V: parent, B: parent, L: parent } };
    let hit = 0;
    for (let i = 0; i < 1500; i++) {
      const { child } = breed(p, p, rev(`c${mu}${i}`), reg);
      for (const k of ["V", "B", "L"] as const) {
        const g = child.genes[k];
        assert.ok(Number.isInteger(g) && g >= 0 && g <= 10, `${k}=${g}`);
        if (g === parent) hit++;
      }
    }
    assert.ok(hit > 1500 * 3 * 0.4, "the clamp edge is reached often");
  }
});

test("traits: each parent trait passes on 50%, never more than 2, no duplicates", () => {
  const withTrait = (...traits: string[]): Seed => ({ ...seedOf("apple"), traits });
  const noNew = { ...P0, newTraitPermille: 0 };
  const n = 3000;
  let got = 0;
  for (let i = 0; i < n; i++) if (breed(withTrait("mossy"), withTrait(), rev(`t${i}`), REG, noNew).child.traits.includes("mossy")) got++;
  near(got / n, 0.5, 0.03, "inherit");
  for (let i = 0; i < 1000; i++) {
    const { child } = breed(withTrait("mossy", "curly"), withTrait("dewy", "curly"), rev(`tt${i}`), REG, noNew);
    assert.ok(child.traits.length <= 2);
    assert.equal(new Set(child.traits).size, child.traits.length);
  }
});

const TRAIT_RARITY: Record<string, string> = Object.fromEntries(TRAITS.map((t) => [t.id, t.rarity]));

test("traits: a new trait appears in 3% of breedings; rarity 60/30/9/1; signature traits weigh x3", () => {
  const bare: Seed = { ...seedOf("apple"), traits: [] };
  const n = 8000;
  let fresh = 0;
  for (let i = 0; i < n; i++) if (breed(bare, bare, rev(`nt${i}`), REG).child.traits.length > 0) fresh++;
  near(fresh / n, 0.03, 0.01, "new trait rate");

  const counts: Record<string, number> = {};
  const m = 20000;
  for (let i = 0; i < m; i++) {
    const id = rollNewTrait(rev(`rt${i}`), line("apple"), DEFAULT_PARAMS);
    counts[id] = (counts[id] ?? 0) + 1;
  }
  const byRarity: Record<string, number> = { common: 0, rare: 0, epic: 0, legendary: 0 };
  for (const [id, c] of Object.entries(counts)) byRarity[TRAIT_RARITY[id]] += c;
  near(byRarity.common / m, 0.6, 0.02, "common");
  near(byRarity.rare / m, 0.3, 0.02, "rare");
  near(byRarity.epic / m, 0.09, 0.012, "epic");
  near(byRarity.legendary / m, 0.01, 0.006, "legendary");
  near((counts.glossy ?? 0) / byRarity.common, 0.2, 0.025, "signature x3"); // 3 / (9 + 6)
  near((counts.mossy ?? 0) / byRarity.common, 1 / 15, 0.02, "plain trait");
});

test("rarity draw max is the sum of the weights, not a fixed 100", () => {
  const onlyLegend = { ...DEFAULT_PARAMS, rarityWeights: [0, 0, 0, 7] as const };
  const half = { ...DEFAULT_PARAMS, rarityWeights: [1, 1, 0, 0] as const };
  let rare = 0;
  for (let i = 0; i < 2000; i++) {
    assert.equal(rollNewTrait(rev(`lg${i}`), line("apple"), onlyLegend), "shimmering");
    const t = rollNewTrait(rev(`hf${i}`), line("apple"), half);
    assert.ok(TRAIT_RARITY[t] === "common" || TRAIT_RARITY[t] === "rare");
    if (TRAIT_RARITY[t] === "rare") rare++;
  }
  near(rare / 2000, 0.5, 0.04, "weights 1:1 give 50/50");
});

test("cultivar code is line + sorted traits; looks are the line's (lookCode)", () => {
  const a = seedOf("apple");
  assert.equal(cultivarCode({ ...a, traits: ["twin_fruit", "glossy"] }), "apple|glossy+twin_fruit");
  assert.equal(cultivarCode({ ...a, traits: ["glossy", "twin_fruit"] }), "apple|glossy+twin_fruit");
  assert.equal(lookCode(line("apple")), "round.leaf.round.red.plain");
  assert.equal(lookCode(line("fig")), "spreading.olive.pear.black.rings");
});

test("breed is deterministic: same reveal, same child", () => {
  const x = breed(seedOf("pear"), seedOf("lemon"), rev("same"), REG);
  assert.deepEqual(x, breed(seedOf("pear"), seedOf("lemon"), rev("same"), REG));
  assert.notDeepEqual(x.child, breed(seedOf("pear"), seedOf("lemon"), rev("other"), REG).child);
});

test("only starting seeds are never used up: every bred seed is, also a fallback child that lands on a base line", () => {
  assert.deepEqual(seedOf("apple").traits, ["glossy"]);
  assert.deepEqual(seedOf("pear").traits, ["big_leaves"]);
  assert.deepEqual(seedOf("moon_lychee").traits, ["glowing_fruit"]);
  assert.equal(isSeedConsumed(seedOf("apple")), false);
  assert.equal(isSeedConsumed(seedOf("apple"), { ...DEFAULT_PARAMS, baseSeedsReusable: false }), true);
  assert.equal(isSeedConsumed({ ...seedOf("apple"), starter: undefined }), true, "no mark = a bred seed");
  const fallbacks: string[] = [];
  for (let i = 0; i < 300; i++) {
    const { child, outcome } = breed(seedOf("apple"), seedOf("fig"), rev(`cs${i}`), REG);
    assert.equal(isSeedConsumed(child), true, outcome);
    if (outcome === "parentA" || outcome === "parentB") {
      fallbacks.push(child.line);
      assert.ok(child.line === "apple" || child.line === "fig");
    }
  }
  assert.ok(fallbacks.includes("apple") && fallbacks.includes("fig"), "both base lines get bred children");
  assert.equal(isSeedConsumed(breed(seedOf("apple"), seedOf("apple"), rev("cs"), REG).child), true, "same-line child");
  const { line: z, child } = discover(seedOf("apple"), seedOf("fig"), "csd");
  assert.equal(isSeedConsumed(child), true);
  assert.throws(() => makeSeed(z), "makeSeed is for base lines only");
});
