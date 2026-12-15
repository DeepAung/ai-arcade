import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PARAMS, BASE_LINES, COMBOS, LOCI, SIGNATURE_PARTS, TIERS, QUALITIES, MUTATIONS, TRAITS, TRAIT_MAP, baseRegistry, expressLine, expressSeed, makeSeed } from "../index.ts";

test("5 loci with 8 / 12 / 6 / 12 / 8 looks = 46, and 55,296 faces", () => {
  assert.deepEqual(LOCI.map((l) => l.alleles.length), [8, 12, 6, 12, 8]);
  assert.equal(LOCI.reduce((n, l) => n + l.alleles.length, 0), 46);
  assert.equal(LOCI.reduce((n, l) => n * l.alleles.length, 1), 55296);
});

test("alleles are sorted D, I, R inside each locus (the allele index is the tie-break order)", () => {
  const rank = { D: 0, I: 1, R: 2 };
  for (const l of LOCI) for (let i = 1; i < l.alleles.length; i++) assert.ok(rank[l.alleles[i - 1].dom] <= rank[l.alleles[i].dom], l.id);
});

test("fruit colours keep the requirement's order: Teal is the last one (the index is the chain encoding)", () => {
  assert.deepEqual(LOCI[3].alleles.map((a) => a.name), ["Red", "Orange", "Yellow", "Lime", "Pink", "Coral", "Blue", "Purple", "Black", "White pearl", "Gold", "Teal"]);
});

test("affix bonuses, pair affixes and the 8 signature parts match the spec", () => {
  assert.deepEqual(TRAITS.map((t) => t.affixPct), [5, 5, 5, 5, 5, 5, 5, 8, 5, 5, 5, 10, 10, 12, 10, 10, 10, 10, 20, 25, 25, 50]);
  assert.deepEqual(COMBOS.map((c) => [c.affix, c.affixPct]), [["Harlequin", 35], ["Willow Coil", 35], ["Romance", 40], ["Moonlit", 60], ["Prism", 80], ["Pearl Halo", 120]]);
  for (const c of COMBOS) for (const t of c.traits) assert.ok(TRAIT_MAP[t], t);
  assert.equal(SIGNATURE_PARTS.length, 8);
  assert.ok(BASE_LINES.every((l) => l.signaturePart === null), "base lines have no signature part");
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
  assert.deepEqual([...DEFAULT_PARAMS.tierBasePrices], [5, 12, 40, 150, 600, 2500]);
  assert.deepEqual(QUALITIES.map((q) => q.priceTenths), [6, 10, 16, 30, 80]);
  assert.deepEqual(MUTATIONS.map((m) => m.multiplier), [2, 3, 5, 10, 25]);
});
