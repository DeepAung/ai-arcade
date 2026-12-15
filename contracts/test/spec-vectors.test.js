const { expect } = require("chai");
const { deployRigged, mintSeed } = require("./helpers");
const vectors = require("./fixtures/spec-vectors.json");

// scripts/gen-spec-vectors.mjs computes these with the browser module (web/src/game/spec). From the same reveal,
// the chain must give the same numbers.
describe("Agreement with web/src/game/spec", function () {
  const num = (xs) => xs.map(Number);

  it(`fruitWeightG equals harvest() weightG on ${vectors.weights.reduce((n, w) => n + w.weights.length, 0)} fruit weights`, async function () {
    const { game } = await deployRigged();
    const wrong = [];
    for (const v of vectors.weights) {
      for (const [fruit, weightG] of v.weights.entries()) {
        const got = await game.fruitWeightG.staticCall(v.r, v.w0g, v.b, fruit);
        if (got !== BigInt(weightG)) wrong.push(`r=${v.r} w0g=${v.w0g} B=${v.b} fruit=${fruit}: chain ${got}, browser ${weightG}`);
      }
    }
    expect(wrong).to.deep.equal([]);
  });

  it("fruitWeightG matches the golden weight vectors from Game Logic Engineer (99 weights, incl. a W0 = 1 line)", async function () {
    const { game } = await deployRigged();
    const gle = require("./fixtures/weight-vectors-gle.json");
    const wrong = [];
    for (const v of gle.weights) {
      const got = await game.fruitWeightG.staticCall(v.rng, v.w0g, v.b, v.fruit);
      if (got !== BigInt(v.weightG)) wrong.push(`line ${v.line} W0 ${v.w0g} B ${v.b} fruit ${v.fruit}: chain ${got}, golden ${v.weightG}`);
    }
    expect(wrong).to.deep.equal([]);
  });

  it(`breed rolls settle like breed(): line, V/B/L, traits and new lines over ${vectors.breeds.cases.length} breeds`, async function () {
    const c = await deployRigged();
    // Two starting seeds per base line, like the generator: round 1 = lines 1..8, round 2 = lines 1..8 again.
    for (let round = 0; round < 2; round++) {
      for (let line = 1; line <= 8; line++) await mintSeed(c.game, c.nft, c.player, line);
    }
    const wrong = [];
    for (const [i, v] of vectors.breeds.cases.entries()) {
      await c.game.connect(c.player).breed(v.a, v.b);
      const rollId = await c.game.lastReqId();
      await c.game.settleWith(rollId, v.r);
      const s = await c.nft.getSeed(await c.game.rollResultTokenId(rollId));
      const got = num([s.line, s.v, s.b, s.l, s.trait1, s.trait2]);
      const want = [v.line, v.v, v.b_, v.l, ...(v.traits.length ? v.traits : [0]), ...(v.traits.length > 1 ? [] : [0])];
      if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`case ${i}: child ${got}, browser ${want}`);
      if (v.newLine) {
        const l = await c.game.lines(v.newLine.id);
        const g = l.genotype;
        const alleles = [];
        for (let locus = 0; locus < 5; locus++) {
          alleles.push(Number(await c.game.alleleOf(g, locus, 0)), Number(await c.game.alleleOf(g, locus, 1)));
        }
        const n = v.newLine;
        // The chain stores the parent line ids ascending; the browser's offline breed() sorts them as text. Same pair.
        const asc = (a, b) => (Number(a) < Number(b) ? [Number(a), Number(b)] : [Number(b), Number(a)]);
        const gotLine = [...asc(l.parentA, l.parentB), Number(l.depth), ...alleles, ...num([l.muV, l.muB, l.muL, l.h2, l.sig1, l.sig2, l.w0g, l.part])];
        const wantLine = [...asc(n.parentA, n.parentB), n.depth, ...n.alleles, n.muV, n.muB, n.muL, n.h2, n.sig1, n.sig2, n.w0g, n.part];
        if (JSON.stringify(gotLine) !== JSON.stringify(wantLine)) wrong.push(`case ${i}: line ${gotLine}, browser ${wantLine}`);
      }
    }
    expect(wrong).to.deep.equal([]);
  });
});
