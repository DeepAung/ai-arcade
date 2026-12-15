import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PARAMS,
  alleleIndex,
  breed,
  cultivarCode,
  expressLocus,
  expressSeed,
  lookName,
  makeSeed,
  pairLineId,
  registerLine,
  rollNewTrait,
  TRAITS,
  type AllelePair,
  type Seed,
} from "../index.ts";
import { REG, ZERO_MUT, line, near, rev, seedOf } from "./helpers.ts";

const P0 = { ...DEFAULT_PARAMS, ...ZERO_MUT };
const al = (locus: Parameters<typeof alleleIndex>[0], id: string) => alleleIndex(locus, id);
const TREE = 0;
const LEAF = 1;
const FSHAPE = 2;
const FCOLOR = 3;
const PATTERN = 4;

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

test("known recipe: p_known 0.9, no new line is created twice", () => {
  const first = breed(seedOf("apple"), seedOf("fig"), (() => {
    for (let i = 0; ; i++) if (breed(seedOf("apple"), seedOf("fig"), rev(`k${i}`), REG).outcome === "discovered") return rev(`k${i}`);
  })(), REG);
  assert.ok(first.newLine);
  const reg2 = registerLine(REG, first.newLine!);
  const n = 3000;
  let known = 0;
  for (let i = 0; i < n; i++) {
    const r = breed(seedOf("fig"), seedOf("apple"), rev(`kk${i}`), reg2); // reversed order: same recipe
    assert.equal(r.newLine, null);
    if (r.outcome === "known") {
      known++;
      assert.equal(r.child.line, first.newLine!.id);
    }
  }
  near(known / n, 0.9, 0.025, "p_known");
});

test("pairLineId is order independent and nests without collisions", () => {
  assert.equal(pairLineId("fig", "apple"), pairLineId("apple", "fig"));
  assert.notEqual(pairLineId("(apple+fig)", "pear"), pairLineId("apple", "(fig+pear)"));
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
    assert.ok(nl.signatureTraits.some((t) => line("apple").signatureTraits.includes(t)));
    assert.ok(nl.signatureTraits.some((t) => line("moon_lychee").signatureTraits.includes(t)));
    assert.ok(nl.w0g >= 180 && nl.w0g <= 220, "W0 = parent mean x 0.9..1.1");
    assert.equal(r.child.depth, 1);
    assert.equal(r.child.line, nl.id);
  }
  assert.ok(created >= 3);
  // mu rounds half up from the REAL parent genes
  const hi = { ...a, genes: { V: 9, B: 8, L: 0 } };
  for (let i = 0; ; i++) {
    const r = breed(hi, m, rev(`h${i}`), REG);
    if (r.newLine) {
      assert.deepEqual(r.newLine.mu, { V: 6, B: 6, L: 5 }); // (9+3)/2, (8+3)/2=5.5 -> 6, (0+9)/2=4.5 -> 5
      break;
    }
  }
});

test("depth grows from the deeper parent: (apple+fig) x pear is depth 2", () => {
  let reg = REG;
  let deep: Seed | undefined;
  for (let i = 0; !deep; i++) {
    const r = breed(seedOf("apple"), seedOf("fig"), rev(`dd${i}`), reg);
    if (r.newLine) {
      reg = registerLine(reg, r.newLine);
      deep = r.child;
    }
  }
  for (let i = 0; ; i++) {
    const r = breed(deep, seedOf("pear"), rev(`d2${i}`), reg);
    if (r.newLine) {
      assert.equal(r.newLine.depth, 2);
      break;
    }
  }
});

test("Apple x Fig: 25% purple leaves (Purple is recessive: needs both copies)", () => {
  const n = 4000;
  let purple = 0;
  for (let i = 0; i < n; i++) {
    const { child } = breed(seedOf("apple"), seedOf("fig"), rev(`p${i}`), REG, P0);
    if (expressLocus(LEAF, child.alleles[LEAF]).allele === al("leaf", "purple")) purple++;
  }
  near(purple / n, 0.25, 0.025, "purple (no mutation)");
});

test("Apple x Fig with the default 1% mutation stays close to 25%", () => {
  const n = 4000;
  let purple = 0;
  for (let i = 0; i < n; i++) {
    const { child } = breed(seedOf("apple"), seedOf("fig"), rev(`pm${i}`), REG);
    if (expressLocus(LEAF, child.alleles[LEAF]).allele === al("leaf", "purple")) purple++;
  }
  near(purple / n, 0.25 * 0.99 * 0.99, 0.03, "purple (default)");
});

test("Pear x Lemon: 25% gold fruit, 25% golden spiral, 6.25% both", () => {
  const n = 6000;
  let gold = 0;
  let spiral = 0;
  let both = 0;
  for (let i = 0; i < n; i++) {
    const { child } = breed(seedOf("pear"), seedOf("lemon"), rev(`g${i}`), REG, P0);
    const g = expressLocus(FCOLOR, child.alleles[FCOLOR]).allele === al("fruitColor", "gold");
    const s = expressLocus(PATTERN, child.alleles[PATTERN]).allele === al("pattern", "golden_spiral");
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
  const mk = (a: AllelePair): Seed => ({ ...seedOf("apple"), alleles: [a, ...seedOf("apple").alleles.slice(1)] });
  const n = 4000;
  let aa = 0;
  let ar = 0;
  for (let i = 0; i < n; i++) {
    const c1 = breed(mk([round, droop]), mk([round, droop]), rev(`m${i}`), REG, P0).child;
    if (expressLocus(TREE, c1.alleles[TREE]).allele === round) aa++;
    const c2 = breed(mk([round, droop]), mk([droop, droop]), rev(`n${i}`), REG, P0).child;
    if (expressLocus(TREE, c2.alleles[TREE]).allele === round) ar++;
  }
  near(aa / n, 0.75, 0.025, "Aa x Aa");
  near(ar / n, 0.5, 0.025, "Aa x aa");
});

test("1% mutation per allele: an all-plain pattern gains other patterns ~0.875% per allele", () => {
  const plain = al("pattern", "plain");
  const n = 6000;
  let other = 0;
  for (let i = 0; i < n; i++) {
    const { child } = breed(seedOf("apple"), seedOf("apple"), rev(`mu${i}`), REG);
    for (const x of child.alleles[PATTERN]) if (x !== plain) other++;
  }
  const rate = other / (2 * n);
  near(rate, 0.01 * (7 / 8), 0.004, "mutation");
  assert.equal(other > 0, true);
});

test("expression: D > I > R, ties give two-tone for colours and the higher table entry otherwise", () => {
  // dominance
  assert.deepEqual(expressLocus(TREE, [al("tree", "droop"), al("tree", "round")]), { allele: al("tree", "round") });
  assert.deepEqual(expressLocus(LEAF, [al("leaf", "purple"), al("leaf", "olive")]), { allele: al("leaf", "olive") });
  // tie, leaf colour: two-tone, main = higher in the table, highlight = the other
  assert.deepEqual(expressLocus(LEAF, [al("leaf", "olive"), al("leaf", "lime")]), { allele: al("leaf", "lime"), second: al("leaf", "olive") });
  assert.deepEqual(expressLocus(FCOLOR, [al("fruitColor", "gold"), al("fruitColor", "black")]), { allele: al("fruitColor", "black"), second: al("fruitColor", "gold") });
  // tie, other loci: one look only
  assert.deepEqual(expressLocus(TREE, [al("tree", "bush"), al("tree", "round")]), { allele: al("tree", "round") });
  assert.deepEqual(expressLocus(FSHAPE, [al("fruitShape", "oval"), al("fruitShape", "pear")]), { allele: al("fruitShape", "pear") });
  assert.deepEqual(expressLocus(PATTERN, [al("pattern", "lace"), al("pattern", "mosaic")]), { allele: al("pattern", "mosaic") });
  // pure pair
  assert.deepEqual(expressLocus(LEAF, [al("leaf", "silver"), al("leaf", "silver")]), { allele: al("leaf", "silver") });
  assert.equal(lookName(LEAF, { allele: al("leaf", "lime"), second: al("leaf", "olive") }), "Lime/Olive");
});

test("Pear x Lemon two-tone: Lime x Yellow fruit colour tie gives a new look", () => {
  const looks = expressLocus(FCOLOR, [al("fruitColor", "lime"), al("fruitColor", "yellow")]);
  assert.deepEqual(looks, { allele: al("fruitColor", "yellow"), second: al("fruitColor", "lime") });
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
  for (let i = 0; i < n; i++) {
    const { child } = breed(withTrait("mossy"), withTrait(), rev(`t${i}`), REG, noNew);
    if (child.traits.includes("mossy")) got++;
  }
  near(got / n, 0.5, 0.03, "inherit");
  for (let i = 0; i < 1000; i++) {
    const { child } = breed(withTrait("mossy", "curly"), withTrait("dewy", "curly"), rev(`tt${i}`), REG, noNew);
    assert.ok(child.traits.length <= 2);
    assert.equal(new Set(child.traits).size, child.traits.length);
  }
});

test("traits: a new trait appears in 3% of breedings; rarity 60/30/9/1; signature traits weigh x3", () => {
  const n = 8000;
  let fresh = 0;
  for (let i = 0; i < n; i++) if (breed(seedOf("apple"), seedOf("apple"), rev(`nt${i}`), REG).child.traits.length > 0) fresh++;
  near(fresh / n, 0.03, 0.01, "new trait rate");

  const counts: Record<string, number> = {};
  const m = 20000;
  for (let i = 0; i < m; i++) {
    const id = rollNewTrait(rev(`rt${i}`), line("apple"), DEFAULT_PARAMS);
    counts[id] = (counts[id] ?? 0) + 1;
  }
  const rarityOf = (t: string) => TRAIT_RARITY[t];
  const byRarity: Record<string, number> = { common: 0, rare: 0, epic: 0, legendary: 0 };
  for (const [id, c] of Object.entries(counts)) byRarity[rarityOf(id)] += c;
  near(byRarity.common / m, 0.6, 0.02, "common");
  near(byRarity.rare / m, 0.3, 0.02, "rare");
  near(byRarity.epic / m, 0.09, 0.012, "epic");
  near(byRarity.legendary / m, 0.01, 0.006, "legendary");
  // inside common: 11 traits, glossy and twin_fruit (apple signature) weigh 3 each: 3 / (9 + 6) = 20%
  near((counts.glossy ?? 0) / byRarity.common, 0.2, 0.025, "signature x3");
  near((counts.mossy ?? 0) / byRarity.common, 1 / 15, 0.02, "plain trait");
});

const TRAIT_RARITY: Record<string, string> = Object.fromEntries(TRAITS.map((t) => [t.id, t.rarity]));

test("cultivar code uses what you can see, not the hidden alleles", () => {
  const a = seedOf("apple");
  const hidden: Seed = { ...a, alleles: a.alleles.map((p, i) => (i === TREE ? ([al("tree", "round"), al("tree", "palm")] as const) : p)) };
  assert.equal(cultivarCode(a), cultivarCode(hidden));
  assert.equal(cultivarCode({ ...a, traits: ["twin_fruit", "glossy"] }), "apple|round.leaf.round.red.plain|glossy+twin_fruit");
  const lime: Seed = { ...a, alleles: a.alleles.map((p, i) => (i === LEAF ? ([al("leaf", "lime"), al("leaf", "olive")] as const) : p)) };
  assert.equal(cultivarCode(lime), "apple|round.lime/olive.round.red.plain|");
  assert.notEqual(cultivarCode(lime), cultivarCode(a));
  assert.equal(expressSeed(a).length, 5);
});

test("breed is deterministic: same reveal, same child", () => {
  const x = breed(seedOf("pear"), seedOf("lemon"), rev("same"), REG);
  const y = breed(seedOf("pear"), seedOf("lemon"), rev("same"), REG);
  assert.deepEqual(x, y);
  assert.notDeepEqual(x.child, breed(seedOf("pear"), seedOf("lemon"), rev("other"), REG).child);
});

test("makeSeed refuses a bred line (its alleles come from breeding)", () => {
  assert.throws(() => makeSeed({ ...line("apple"), baseAlleles: undefined }));
});
