// Writes test/fixtures/spec-vectors.json from the browser module (web/src/game/spec):
//   breeds  - 60 breeds from one starting pool: line, V/B/L and every new line
//   weights - fruit weights of harvest(), which the chain recomputes in fruitWeightG
// contracts/test reads the same file, so the tests prove the contract and the browser compute the same numbers
// from one rng. Needs Node 22.18+ (type stripping) and web/node_modules. Run: node scripts/gen-spec-vectors.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const spec = await import(new URL("../../web/src/game/spec/index.ts", import.meta.url));
const {
  BASE_LINES, TRAITS, D, baseRegistry, makeSeed, breed, registerLine, isKnownPair, harvest, normalFp, salt,
} = spec;

const hex = (r) => "0x" + r.toString(16).padStart(64, "0");
const traitId = (id) => TRAITS.findIndex((t) => t.id === id) + 1;
const lcg = (seed) => {
  let s = BigInt(seed);
  return () => (s = (s * 6364136223846793005n + 1442695040888963407n) & ((1n << 64n) - 1n));
};
const next = lcg(20261215);
const rand = (max) => Number((next() >> 33n) % BigInt(max));
const reveal = () => {
  let hex = "";
  for (let i = 0; i < 4; i++) hex += next().toString(16).padStart(16, "0");
  return BigInt("0x" + hex);
};

// --- Breeds -------------------------------------------------------------------------------------------------------
// Same starting pool as the test mints on chain: two starting seeds per base line, then one child per breed.
const OPS = 60;
const pool = [];
for (let k = 0; k < 2; k++) {
  BASE_LINES.forEach((line, i) => pool.push({ lineId: i + 1, seed: makeSeed(line), base: true, alive: true }));
}
let registry = baseRegistry();
const lineIds = Object.fromEntries(BASE_LINES.map((l, i) => [l.id, i + 1]));
const cases = [];

for (let op = 0; op < OPS; op++) {
  const alive = pool.map((p, i) => (p.alive ? i : -1)).filter((i) => i >= 0);
  const a = alive[rand(alive.length)];
  let b = alive[rand(alive.length)];
  if (b === a) b = alive[(alive.indexOf(a) + 1) % alive.length];
  const pa = pool[a];
  const pb = pool[b];
  const r = reveal();
  const sameLine = pa.seed.line === pb.seed.line;
  const known = sameLine || isKnownPair(registry, pa.seed.line, pb.seed.line);
  const res = breed(pa.seed, pb.seed, r, registry);

  let newLine = null;
  if (res.newLine) {
    const id = Object.keys(lineIds).length + 1;
    lineIds[res.newLine.id] = id;
    const [lo, hi] = res.newLine.parents;
    const sig = res.newLine.signatureTraits;
    newLine = {
      id,
      parentA: lineIds[lo],
      parentB: lineIds[hi],
      depth: res.newLine.depth,
      alleles: res.newLine.alleles.flat(), // 10 allele indices, two per locus
      muV: res.newLine.mu.V,
      muB: res.newLine.mu.B,
      muL: res.newLine.mu.L,
      h2: res.newLine.h2,
      sig1: traitId(sig[0]),
      sig2: sig.length > 1 ? traitId(sig[1]) : 0,
      w0g: res.newLine.w0g,
      part: res.newLine.signaturePart,
    };
    // The chain hashes the pair's line ids into the signature part, so later breeds need this line's id.
    registry = registerLine(registry, { ...res.newLine, chainId: id });
  }

  // Token id of pool slot i is i + 1 on chain (the test mints in this order and nothing else).
  cases.push({
    a: a + 1,
    b: b + 1,
    r: hex(r),
    outcome: res.outcome,
    known,
    line: lineIds[res.child.line],
    v: res.child.genes.V,
    b_: res.child.genes.B,
    l: res.child.genes.L,
    traits: res.child.traits.map(traitId),
    newLine,
  });

  // A starting seed is not used up by breeding; a seed that came from breeding is burned when it is a parent.
  pa.alive = pa.base;
  pb.alive = pb.base;
  pool.push({ lineId: lineIds[res.child.line], seed: res.child, base: false, alive: true });
}

// --- Harvest weights ----------------------------------------------------------------------------------------------
// Reveals at both tails of the weight draw (where the expFp rounding has the most steps), plus a spread of
// arbitrary ones. W0 200 g (every base line) for each B, other W0 values to exercise the final division.
const tails = [];
for (let r = 1n; r <= 20_000n; r++) tails.push([normalFp(r, salt(D.FRUIT_WEIGHT, 0)), r]);
tails.sort((x, y) => x[0] - y[0]);
const reveals = [...tails.slice(0, 3), ...tails.slice(-3)].map((x) => x[1]);
for (let i = 0; i < 30; i++) reveals.push(reveal());

const weights = [];
const addWeight = (w0g, b, r) => {
  const registry = { lines: { ...baseRegistry().lines, apple: { ...baseRegistry().lines.apple, w0g } } };
  const plant = { line: "apple", depth: 0, parents: null, genes: { V: 5, B: b, L: 5 }, traits: [] };
  weights.push({ r: hex(r), w0g, b, weights: harvest(plant, r, {}, registry).fruits.map((f) => f.weightG) });
};
for (let b = 0; b <= 10; b++) for (const r of reveals) addWeight(200, b, r);
for (const w0g of [97, 180, 211, 220, 333, 1999]) for (const b of [0, 5, 10]) for (const r of reveals.slice(0, 10)) addWeight(w0g, b, r);

const tally = {};
for (const c of cases) tally[c.outcome] = (tally[c.outcome] ?? 0) + 1;
const fruitWeights = weights.reduce((n, w) => n + w.weights.length, 0);
const out = path.join(here, "../test/fixtures/spec-vectors.json");
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(
  out,
  JSON.stringify({
    note: "Generated by scripts/gen-spec-vectors.mjs from web/src/game/spec; do not edit.",
    breeds: { outcomes: tally, cases },
    weights,
  }) + "\n"
);
console.log(`wrote ${out}: ${cases.length} breeds ${JSON.stringify(tally)}, ${weights.length} harvests, ${fruitWeights} fruit weights`);
