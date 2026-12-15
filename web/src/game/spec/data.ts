// Spec tables, copied from docs/Pixel_Grove___Block_12__2.md (rev 2). Order inside a locus = dominance order
// (D first, then I, then R); inside the same level, spec table order. Do not reorder: allele numbers are
// indices into these lists and become the on-chain encoding.

import type {
  AllelePair,
  AlleleDef,
  Dominance,
  Genes,
  LineDef,
  LocusDef,
  LocusId,
  MutationId,
  QualityId,
  Rarity,
  Registry,
  TierId,
  TraitDef,
} from "./types.ts";

const a = (id: string, name: string, dom: Dominance): AlleleDef => ({ id, name, dom });

export const LOCI: readonly LocusDef[] = [
  {
    id: "tree",
    name: "Tree shape",
    twoTone: false,
    alleles: [
      a("round", "Round", "D"),
      a("bush", "Bush", "D"),
      a("tall", "Tall", "I"),
      a("cone", "Cone", "I"),
      a("spreading", "Spreading", "I"),
      a("droop", "Droop", "R"),
      a("spiky", "Spiky", "R"),
      a("palm", "Palm", "R"),
    ],
  },
  {
    id: "leaf",
    name: "Leaf colour",
    twoTone: true,
    alleles: [
      a("forest", "Forest", "D"),
      a("leaf", "Leaf", "D"),
      a("lime", "Lime", "I"),
      a("olive", "Olive", "I"),
      a("teal", "Teal", "I"),
      a("golden", "Golden", "I"),
      a("autumn", "Autumn", "I"),
      a("sky", "Sky", "R"),
      a("silver", "Silver", "R"),
      a("crimson", "Crimson", "R"),
      a("purple", "Purple", "R"),
      a("midnight", "Midnight", "R"),
    ],
  },
  {
    id: "fruitShape",
    name: "Fruit shape",
    twoTone: false,
    alleles: [
      a("round", "Round", "D"),
      a("pear", "Pear", "I"),
      a("oval", "Oval", "I"),
      a("cluster", "Cluster", "I"),
      a("pod", "Pod", "R"),
      a("star", "Star", "R"),
    ],
  },
  {
    id: "fruitColor",
    name: "Fruit colour",
    twoTone: true,
    alleles: [
      a("red", "Red", "D"),
      a("orange", "Orange", "D"),
      a("yellow", "Yellow", "I"),
      a("lime", "Lime", "I"),
      a("pink", "Pink", "I"),
      a("coral", "Coral", "I"),
      a("teal", "Teal", "R"),
      a("blue", "Blue", "R"),
      a("purple", "Purple", "R"),
      a("black", "Black", "R"),
      a("white_pearl", "White pearl", "R"),
      a("gold", "Gold", "R"),
    ],
  },
  {
    id: "pattern",
    name: "Canopy pattern",
    twoTone: false,
    alleles: [
      a("plain", "Plain", "D"),
      a("ripple", "Ripple", "I"),
      a("bands", "Bands", "I"),
      a("rings", "Rings", "I"),
      a("mosaic", "Mosaic", "R"),
      a("lace", "Lace", "R"),
      a("starburst", "Starburst", "R"),
      a("golden_spiral", "Golden spiral", "R"),
    ],
  },
];

export const LOCUS_IDS: readonly LocusId[] = LOCI.map((l) => l.id);
export const LOCUS_COUNT = LOCI.length;

/** Allele index by locus id and allele id. Throws on a typo so data errors fail loudly. */
export function alleleIndex(locus: LocusId, alleleId: string): number {
  const li = LOCUS_IDS.indexOf(locus);
  const idx = LOCI[li].alleles.findIndex((x) => x.id === alleleId);
  if (idx < 0) throw new Error(`unknown allele ${locus}:${alleleId}`);
  return idx;
}

// ---- Traits (22) ----

const t = (
  id: string,
  name: string,
  rarity: Rarity,
  affix: string,
  extra: { cycles?: number; mutationBoost?: MutationId } = {},
): TraitDef => ({ id, name, rarity, affix, ...extra });

export const TRAITS: readonly TraitDef[] = [
  t("glossy", "Glossy", "common", "Shiny"),
  t("freckled", "Freckled", "common", "Speckled"),
  t("curly", "Curly", "common", "Curled stem"),
  t("mossy", "Mossy", "common", "Earthy"),
  t("twin_fruit", "Twin fruit", "common", "Twin"),
  t("big_leaves", "Big leaves", "common", "Shaded"),
  t("pale_bark", "Pale bark", "common", "Pale"),
  t("striped_fruit", "Striped fruit", "common", "Striped"),
  t("tiny_fruit", "Tiny fruit", "common", "Mini"),
  t("thick_trunk", "Thick trunk", "common", "Sturdy"),
  t("perennial", "Perennial", "common", "Seasoned", { cycles: 2 }),
  t("variegated", "Variegated", "rare", "Marbled"),
  t("twisted", "Twisted", "rare", "Spiral"),
  t("heart_fruit", "Heart fruit", "rare", "Heart-shaped"),
  t("weeping", "Weeping", "rare", "Teardrop"),
  t("dewy", "Dewy", "rare", "Juicy", { mutationBoost: "wet" }),
  t("blossoming", "Blossoming", "rare", "Fragrant"),
  t("evergreen", "Evergreen", "rare", "Evergreen", { cycles: 3 }),
  t("albino", "Albino", "epic", "Pure white"),
  t("glowing_fruit", "Glowing fruit", "epic", "Glowing", { mutationBoost: "starlit" }),
  t("crystal_veins", "Crystal veins", "epic", "Crystalline", { mutationBoost: "frozen" }),
  t("shimmering", "Shimmering", "legendary", "Shimmer", { mutationBoost: "rainbow" }),
];

export const TRAIT_MAP: Readonly<Record<string, TraitDef>> = Object.fromEntries(TRAITS.map((x) => [x.id, x]));
export const RARITY_ORDER: readonly Rarity[] = ["common", "rare", "epic", "legendary"];

// ---- Tier, quality, mutation tables ----

/** Tier names. Base prices and the climb chance q live in config.ts (DEFAULT_PARAMS), not here. */
export const TIERS: readonly { id: TierId; name: string }[] = [
  { id: "common", name: "Common" },
  { id: "uncommon", name: "Uncommon" },
  { id: "rare", name: "Rare" },
  { id: "epic", name: "Epic" },
  { id: "legendary", name: "Legendary" },
  { id: "mythic", name: "Mythic" },
];

/** priceTenths: price multiplier x10 (Poor x0.6 -> 6) so prices stay integer. */
export const QUALITIES: readonly { id: QualityId; name: string; priceTenths: number }[] = [
  { id: "poor", name: "Poor", priceTenths: 6 },
  { id: "normal", name: "Normal", priceTenths: 10 },
  { id: "silver", name: "Silver", priceTenths: 16 },
  { id: "gold", name: "Gold", priceTenths: 30 },
  { id: "iridium", name: "Iridium", priceTenths: 80 },
];

/** Order matters: it is the draw index (salt j) in the harvest. The first four are weather mutations. */
export const MUTATIONS: readonly { id: MutationId; name: string; multiplier: number }[] = [
  { id: "wet", name: "Wet", multiplier: 2 },
  { id: "frozen", name: "Frozen", multiplier: 3 },
  { id: "golden", name: "Golden", multiplier: 5 },
  { id: "starlit", name: "Starlit", multiplier: 10 },
  { id: "rainbow", name: "Rainbow", multiplier: 25 },
];

// ---- 8 base lines (chain line ids 1..8 in this order) ----

interface BaseSpec {
  id: string;
  name: string;
  tree: [string, string];
  leaf: [string, string];
  fruitShape: [string, string];
  fruitColor: [string, string];
  pattern: [string, string];
  genes: Genes;
  h2: number; // permille
  signature: [string, string];
  soil: string;
}

const BASE_SPECS: readonly BaseSpec[] = [
  { id: "apple", name: "Apple", tree: ["round", "droop"], leaf: ["leaf", "purple"], fruitShape: ["round", "round"], fruitColor: ["red", "red"], pattern: ["plain", "plain"], genes: { V: 5, B: 5, L: 5 }, h2: 700, signature: ["glossy", "twin_fruit"], soil: "Loam" },
  { id: "pear", name: "Pear", tree: ["tall", "tall"], leaf: ["lime", "lime"], fruitShape: ["pear", "pear"], fruitColor: ["lime", "gold"], pattern: ["plain", "golden_spiral"], genes: { V: 4, B: 7, L: 4 }, h2: 600, signature: ["big_leaves", "perennial"], soil: "Clay" },
  { id: "plum", name: "Plum", tree: ["droop", "droop"], leaf: ["forest", "forest"], fruitShape: ["round", "star"], fruitColor: ["purple", "purple"], pattern: ["ripple", "ripple"], genes: { V: 5, B: 4, L: 6 }, h2: 400, signature: ["weeping", "dewy"], soil: "Loam" },
  { id: "pine_berry", name: "Pine Berry", tree: ["cone", "palm"], leaf: ["teal", "silver"], fruitShape: ["cluster", "cluster"], fruitColor: ["blue", "blue"], pattern: ["bands", "bands"], genes: { V: 7, B: 4, L: 4 }, h2: 500, signature: ["mossy", "thick_trunk"], soil: "Sand" },
  { id: "fig", name: "Fig", tree: ["spreading", "spreading"], leaf: ["olive", "purple"], fruitShape: ["pear", "pear"], fruitColor: ["black", "black"], pattern: ["rings", "mosaic"], genes: { V: 3, B: 7, L: 5 }, h2: 600, signature: ["freckled", "evergreen"], soil: "Clay" },
  { id: "lemon", name: "Lemon", tree: ["spiky", "spiky"], leaf: ["leaf", "leaf"], fruitShape: ["oval", "oval"], fruitColor: ["yellow", "gold"], pattern: ["plain", "golden_spiral"], genes: { V: 7, B: 5, L: 3 }, h2: 700, signature: ["striped_fruit", "curly"], soil: "Sand" },
  { id: "peach", name: "Peach", tree: ["bush", "droop"], leaf: ["leaf", "leaf"], fruitShape: ["round", "star"], fruitColor: ["pink", "pink"], pattern: ["plain", "mosaic"], genes: { V: 4, B: 5, L: 6 }, h2: 500, signature: ["blossoming", "heart_fruit"], soil: "Ash" },
  { id: "moon_lychee", name: "Moon Lychee", tree: ["tall", "palm"], leaf: ["silver", "silver"], fruitShape: ["cluster", "cluster"], fruitColor: ["white_pearl", "white_pearl"], pattern: ["lace", "lace"], genes: { V: 3, B: 3, L: 9 }, h2: 300, signature: ["glowing_fruit", "variegated"], soil: "Ash" },
];

function baseLine(s: BaseSpec, index: number): LineDef {
  const pairs: AllelePair[] = LOCUS_IDS.map((locus) => {
    const [x, y] = s[locus];
    return [alleleIndex(locus, x), alleleIndex(locus, y)] as const;
  });
  return {
    id: s.id,
    name: s.name,
    isBase: true,
    depth: 0,
    parents: null,
    mu: { ...s.genes },
    h2: s.h2,
    signatureTraits: s.signature,
    soil: s.soil,
    w0g: 200,
    signaturePart: 0,
    alleles: pairs,
    chainId: index + 1,
  };
}

export const BASE_LINES: readonly LineDef[] = BASE_SPECS.map(baseLine);
export const BASE_LINE_IDS: readonly string[] = BASE_LINES.map((l) => l.id);

/** A fresh registry with only the 8 base lines. Discoveries add to a copy (see registerLine). */
export function baseRegistry(): Registry {
  return { lines: Object.fromEntries(BASE_LINES.map((l) => [l.id, l])) };
}
