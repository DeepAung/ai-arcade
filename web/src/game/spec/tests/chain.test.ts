import test from "node:test";
import assert from "node:assert/strict";
import {
  BASE_LINES,
  LOCI,
  TRAITS,
  alleleOf,
  chainLineId,
  chainLineKey,
  decodeGenotype,
  encodeGenotype,
  expressSeed,
  harvest,
  harvestsLeft,
  isSeedConsumed,
  lineFromChain,
  registryFromChain,
  seedFromChain,
  traitFromChain,
  traitToChain,
  type ChainLine,
} from "../index.ts";
import { rev } from "./helpers.ts";

// Base lines as the contract constructor sets them: _baseLine(name, muV, muB, muL, h2, sig1, sig2, genotype).
const CHAIN_BASE: readonly [string, number, number, number, number, number, number, bigint][] = [
  ["Apple", 5, 5, 5, 700, 1, 5, 0xa150n],
  ["Pear", 4, 7, 4, 600, 6, 11, 0x70a3112222n],
  ["Plum", 5, 4, 6, 400, 15, 16, 0x1177500055n],
  ["Pine Berry", 7, 4, 4, 500, 4, 10, 0x2266338473n],
  ["Fig", 3, 7, 5, 600, 2, 18, 0x438811a344n],
  ["Lemon", 7, 5, 3, 700, 8, 3, 0x70a2221166n],
  ["Peach", 4, 5, 6, 500, 17, 14, 0x4044501151n],
  ["Moon Lychee", 3, 3, 9, 300, 20, 12, 0x5599338872n],
];

const chainBase = (i: number): ChainLine => {
  const [name, muV, muB, muL, h2, sig1, sig2, genotype] = CHAIN_BASE[i];
  return { parentA: 0n, parentB: 0n, depth: 0n, genotype, muV, muB, muL, h2, sig1, sig2, w0g: 200n, part: 0n, discoverer: "0x0000000000000000000000000000000000000000", discoveredAt: 0n, name };
};

test("the contract's base lines decode to exactly our base lines (looks, stats, signature traits)", () => {
  CHAIN_BASE.forEach((_, i) => {
    const want = BASE_LINES[i];
    const got = lineFromChain(i + 1, chainBase(i));
    assert.equal(got.id, want.id);
    assert.equal(got.name, want.name);
    assert.equal(got.isBase, true);
    assert.equal(got.parents, null);
    assert.deepEqual(got.alleles, want.alleles, `${want.id} genotype`);
    assert.deepEqual(got.mu, want.mu);
    assert.equal(got.h2, want.h2);
    assert.deepEqual(got.signatureTraits, want.signatureTraits, `${want.id} signature`);
    assert.equal(got.w0g, want.w0g);
    assert.equal(got.soil, want.soil);
    assert.equal(got.discoverer, undefined);
    assert.equal(got.signaturePart, null);
    assert.equal(encodeGenotype(want.alleles), CHAIN_BASE[i][7], `${want.id} encodes back`);
  });
});

test("alleleOf reads nibble (8 x locus + 4 x side); encode/decode round-trip with every allele index", () => {
  assert.equal(alleleOf(0xa150n, 0, 0), 0);
  assert.equal(alleleOf(0xa150n, 0, 1), 5);
  assert.equal(alleleOf(0xa150n, 1, 0), 1);
  assert.equal(alleleOf(0xa150n, 1, 1), 0xa);
  assert.equal(alleleOf("0xa150", 2, 0), 0);
  for (let k = 0; k < 12; k++) {
    const pairs = LOCI.map((l, i) => [(k + i) % l.alleles.length, (k * 3 + i) % l.alleles.length] as const);
    assert.deepEqual(decodeGenotype(encodeGenotype(pairs)), pairs);
  }
  assert.throws(() => encodeGenotype([[16, 0], [0, 0], [0, 0], [0, 0], [0, 0]]));
});

test("trait ids 1..22 follow TRAITS order (Glossy 1, Perennial 11, Evergreen 18); 0 = none", () => {
  assert.equal(TRAITS.length, 22);
  assert.equal(traitFromChain(0), null);
  assert.equal(traitFromChain(1n), "glossy");
  assert.equal(traitFromChain(11), "perennial");
  assert.equal(traitFromChain("18"), "evergreen");
  for (let i = 1; i <= 22; i++) assert.equal(traitToChain(traitFromChain(i)!), i);
  assert.throws(() => traitFromChain(23));
  assert.throws(() => traitToChain("nope"));
});

test("chain line ids: 1..8 are the base slugs, later ids are line-<n>", () => {
  assert.equal(chainLineKey(1), "apple");
  assert.equal(chainLineKey(8n), "moon_lychee");
  assert.equal(chainLineKey("9"), "line-9");
  assert.equal(chainLineId("fig"), 5);
  assert.equal(chainLineId("line-12"), 12);
  assert.equal(chainLineId("(apple+fig)"), null);
  assert.throws(() => chainLineKey(0));
});

const bredStruct: ChainLine = {
  parentA: 1n,
  parentB: 5n,
  depth: 1n,
  genotype: 0x431123a141n,
  muV: 4n,
  muB: 6n,
  muL: 5n,
  h2: 650n,
  sig1: 1n,
  sig2: 18n,
  w0g: 204n,
  part: 7n,
  discoverer: "0x1111111111111111111111111111111111111111",
  discoveredAt: 1765785600n,
  name: "",
};

test("lineFromChain builds a bred line: parent slugs, depth, packed looks, discoverer", () => {
  const l = lineFromChain(9n, bredStruct);
  assert.equal(l.id, "line-9");
  assert.equal(l.name, "line-9", "no name yet: the id");
  assert.equal(l.isBase, false);
  assert.equal(l.depth, 1);
  assert.deepEqual(l.parents, ["apple", "fig"]);
  assert.deepEqual(l.alleles, decodeGenotype(0x431123a141n));
  assert.deepEqual(l.mu, { V: 4, B: 6, L: 5 });
  assert.deepEqual(l.signatureTraits, ["glossy", "evergreen"]);
  assert.equal(l.signaturePart, 7);
  assert.equal(l.chainId, 9);
  assert.equal(l.discoverer, bredStruct.discoverer);
  assert.equal(l.discoveredAt, 1765785600);
  assert.equal(l.finderConfirmed, undefined);
  assert.equal(lineFromChain(9, { ...bredStruct, finderConfirmed: true }).finderConfirmed, true);
  assert.equal(lineFromChain(9, { ...bredStruct, sig2: 0n }).signatureTraits.length, 1);
  assert.equal(lineFromChain(9, { ...bredStruct, name: "Dusk Apple" }).name, "Dusk Apple");
});

test("seedFromChain: genes, traits in slot order, chain info; the line must be loaded first", () => {
  const reg = registryFromChain([...CHAIN_BASE.map((_, i) => [i + 1, chainBase(i)] as const), [9n, bredStruct] as const]);
  const s = seedFromChain(
    { line: 9n, v: 6n, b: 5n, l: 3n, trait1: 0n, trait2: 11n, harvestsUsed: 1n, parentA: 3n, parentB: 4n, cloneOf: 0n, rollId: 42n, breeder: "0x2222222222222222222222222222222222222222" },
    reg,
    17n,
  );
  assert.equal(s.line, "line-9");
  assert.equal(s.depth, 1);
  assert.deepEqual(s.parents, ["apple", "fig"]);
  assert.deepEqual(s.genes, { V: 6, B: 5, L: 3 });
  assert.deepEqual(s.traits, ["perennial"]);
  assert.deepEqual(s.chain, { rollId: 42n, harvestsUsed: 1, parentA: 3, parentB: 4, cloneOf: 0, tokenId: 17, breeder: "0x2222222222222222222222222222222222222222" });
  assert.deepEqual(expressSeed(s, reg), expressSeed({ ...s, genes: { V: 0, B: 0, L: 0 } }, reg), "looks come from the line");
  const base = seedFromChain({ line: 1, v: 5, b: 5, l: 5, trait1: 1, trait2: 0, harvestsUsed: 0, parentA: 0, parentB: 0, cloneOf: 0, rollId: 0 }, reg);
  assert.deepEqual(base.traits, ["glossy"]);
  assert.equal(base.chain?.tokenId, undefined);
  assert.equal(s.starter, false);
  assert.equal(base.starter, true);
  assert.throws(() => seedFromChain({ line: 10, v: 0, b: 0, l: 0, trait1: 0, trait2: 0, harvestsUsed: 0, parentA: 0, parentB: 0, cloneOf: 0, rollId: 0 }, reg));
});

test("on chain only a seed without parents is a starting seed: a bred seed on a base line is used up like any other", () => {
  const reg = registryFromChain(CHAIN_BASE.map((_, i) => [i + 1, chainBase(i)] as const));
  const apple = { line: 1n, v: 5n, b: 5n, l: 5n, trait1: 1n, trait2: 0n, cloneOf: 0n, rollId: 7n };
  const start = seedFromChain({ ...apple, harvestsUsed: 0n, parentA: 0n, parentB: 0n }, reg);
  const fallback = seedFromChain({ ...apple, harvestsUsed: 0n, parentA: 2n, parentB: 5n }, reg);
  const copy = seedFromChain({ ...apple, harvestsUsed: 0n, parentA: 2n, parentB: 5n, cloneOf: 12n }, reg);
  const used = seedFromChain({ ...apple, harvestsUsed: 1n, parentA: 2n, parentB: 5n }, reg);
  assert.equal(isSeedConsumed(start), false);
  assert.equal(harvestsLeft(start), Infinity);
  for (const s of [fallback, copy]) {
    assert.equal([s.line, s.depth, s.starter].join(), "apple,0,false");
    assert.equal(isSeedConsumed(s), true);
    assert.equal(harvestsLeft(s), 1);
  }
  assert.equal(harvestsLeft(used), 0);
  let found = false;
  for (let i = 0; i < 200; i++) {
    const r = rev(`csr${i}`);
    if (harvest(fallback, r, {}, reg).seedReturned) found = true;
    assert.equal(harvest(start, r, {}, reg).seedReturned, false, "a starting seed never returns a seed");
  }
  assert.ok(found, "a bred plant on a base line can return a seed");
});

test("registryFromChain keeps the first entry for an id (never overwrites)", () => {
  const reg = registryFromChain([
    [9n, bredStruct],
    [9n, { ...bredStruct, muV: 9n }],
  ]);
  assert.equal(reg.lines["line-9"].mu.V, 4);
});
