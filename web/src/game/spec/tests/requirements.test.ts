// Acceptance tests of docs/PIXEL_GROVE_REQUIREMENTS.md, section 9, for the rules that live in the browser.
// On chain: one First Finder per line is in contracts/test/PixelGrove.test.js. Not built yet, so not tested: line
// deeds, showcase NFT mint caps (only in config) and the Lootbox.
import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PARAMS, breed, expressLocus, expressSeed, harvestWindowSeconds, registerLine, type Seed } from "../index.ts";
import { createGrove, crossInPot, plantSeed } from "../../grove.ts";
import { REG, line, near, rev, seedOf } from "./helpers.ts";

const DROOP = 5;

test("Apple x Peach 4,000 times without a recipe: 40% new lines, 25% of them Droop", () => {
  let found = 0;
  let droop = 0;
  for (let i = 0; i < 4000; i++) {
    const { newLine } = breed(seedOf("apple"), seedOf("peach"), rev(`ap${i}`), REG);
    if (!newLine) continue;
    found++;
    if (expressLocus(0, newLine.alleles[0]).allele === DROOP) droop++;
  }
  near(found / 4000, 0.4, 0.03, "new lines");
  near(droop / found, 0.25, 0.04, "Droop");
});

test("Moon Lychee x Lemon 2,000 times: a child never looks different from its line", () => {
  let reg = REG;
  const looks = new Map<string, string>();
  for (let i = 0; i < 2000; i++) {
    const r = breed(seedOf("moon_lychee"), seedOf("lemon"), rev(`ml${i}`), reg);
    if (r.newLine) reg = registerLine(reg, r.newLine);
    const look = JSON.stringify(expressSeed(r.child, reg));
    assert.equal(look, looks.get(r.child.line) ?? look);
    looks.set(r.child.line, look);
  }
});

test("a pair with a recipe gives its line 1,000 times out of 1,000", () => {
  let reg = REG;
  for (let i = 0; reg === REG; i++) {
    const { newLine } = breed(seedOf("apple"), seedOf("fig"), rev(`k${i}`), REG);
    if (newLine) reg = registerLine(reg, newLine);
  }
  for (let i = 0; i < 1000; i++) assert.equal(breed(seedOf("apple"), seedOf("fig"), rev(`kk${i}`), reg).child.line, "(apple+fig)");
});

test("Apple parents with V = 9: children average V = 7.8 over 4,000 breeds", () => {
  const nine: Seed = { ...seedOf("apple"), genes: { V: 9, B: 5, L: 5 } };
  let sum = 0;
  for (let i = 0; i < 4000; i++) sum += breed(nine, nine, rev(`v${i}`), REG).child.genes.V;
  near(sum / 4000, 7.8, 0.06, "mean V");
});

test("base seeds are never used up by planting or breeding", () => {
  let g = createGrove(0);
  g = plantSeed(g, 1, 0, 1n, 1, 0);
  g = crossInPot(g, [1, 2], 1, { rng: rev("keep") }, 1, 0);
  assert.deepEqual(g.seeds.slice(0, 4).map((s) => s.seed), ["apple", "pear", "plum", "fig"].map((id) => seedOf(id)));
});

test("a plant with T = 30 min has a 180 min best window; showcase caps are 10 Mythic and 50 Legendary", () => {
  assert.equal(harvestWindowSeconds(30 * 60), 180 * 60);
  assert.deepEqual(DEFAULT_PARAMS.nftCapPerLinePerSeason, { mythic: 10, legendary: 50 });
  assert.equal(line("apple").h2, 700);
});
