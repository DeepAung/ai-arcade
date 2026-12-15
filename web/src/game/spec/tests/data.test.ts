import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PARAMS, SPEC_V1_TIER_PRICES, BASE_LINES, LOCI, TIERS, QUALITIES, MUTATIONS, TRAITS, TRAIT_MAP, baseRegistry, expressLine, expressSeed, makeSeed } from "../index.ts";

test("5 loci with 8 / 12 / 6 / 12 / 8 looks = 46, and 55,296 faces", () => {
  assert.deepEqual(LOCI.map((l) => l.alleles.length), [8, 12, 6, 12, 8]);
  assert.equal(LOCI.reduce((n, l) => n + l.alleles.length, 0), 46);
  assert.equal(LOCI.reduce((n, l) => n * l.alleles.length, 1), 55296);
});

test("alleles are sorted D, I, R inside each locus (the allele index is the tie-break order)", () => {
  const rank = { D: 0, I: 1, R: 2 };
  for (const l of LOCI) for (let i = 1; i < l.alleles.length; i++) assert.ok(rank[l.alleles[i - 1].dom] <= rank[l.alleles[i].dom], l.id);
});

test("22 traits: 11 common, 7 rare, 3 epic, 1 legendary; cycles and mutation boosts", () => {
  assert.equal(TRAITS.length, 22);
  const by = (r: string) => TRAITS.filter((t) => t.rarity === r).length;
  assert.deepEqual([by("common"), by("rare"), by("epic"), by("legendary")], [11, 7, 3, 1]);
  assert.equal(TRAIT_MAP.perennial.cycles, 2);
  assert.equal(TRAIT_MAP.evergreen.cycles, 3);
  assert.equal(TRAIT_MAP.dewy.mutationBoost, "wet");
  assert.equal(TRAIT_MAP.glowing_fruit.mutationBoost, "starlit");
  assert.equal(TRAIT_MAP.crystal_veins.mutationBoost, "frozen");
  assert.equal(TRAIT_MAP.shimmering.mutationBoost, "rainbow");
});

test("8 base lines: V+B+L = 15, valid signature traits, and the visible look is the bold first allele", () => {
  assert.equal(BASE_LINES.length, 8);
  for (const l of BASE_LINES) {
    assert.equal(l.mu.V + l.mu.B + l.mu.L, 15, l.id);
    assert.equal(l.signatureTraits.length, 2);
    for (const t of l.signatureTraits) assert.ok(TRAIT_MAP[t], t);
    const looks = expressLine(l);
    assert.deepEqual(expressSeed(makeSeed(l), baseRegistry()), looks, `${l.id} seed shows the line's looks`);
    looks.forEach((lk, i) => {
      assert.equal(lk.allele, l.alleles[i][0], `${l.id} locus ${i} shows the bold allele`);
      assert.equal(lk.second, undefined, `${l.id} locus ${i} not two-tone`);
    });
  }
});

test("tier, quality, mutation tables match the spec", () => {
  assert.deepEqual(TIERS.map((t) => t.name), ["Common", "Uncommon", "Rare", "Epic", "Legendary", "Mythic"]);
  assert.deepEqual([...DEFAULT_PARAMS.tierBasePrices], [5, 12, 40, 200, 900, 1600]); // Research Desk option B
  assert.deepEqual([...SPEC_V1_TIER_PRICES], [5, 12, 40, 150, 600, 2500]);
  assert.deepEqual(QUALITIES.map((q) => q.priceTenths), [6, 10, 16, 30, 80]);
  assert.deepEqual(MUTATIONS.map((m) => m.multiplier), [2, 3, 5, 10, 25]);
});
