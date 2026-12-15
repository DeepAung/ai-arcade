import type {
  ColorPalette,
  MutationType,
  QualityStars,
  RecipeDef,
  SpeciesDef,
  Tier,
  TraitDef,
  WeatherType,
} from "./types";

export const TIER_ORDER: Tier[] = [
  "Common",
  "Uncommon",
  "Rare",
  "Epic",
  "Legendary",
  "Mythic",
];

export interface TierConfig {
  tier: Tier;
  minRp: number;
  maxRp: number;
  specGrowSec: number;
  arcadeGrowSec: number;
  spliceSuccessRate: number; // 0..1
  baseFruitPrice: number;
  minFruits: number;
  maxFruits: number;
  seedReturnChance: number;
  seedReturnMax: number;
  maxHarvests: number;
  mintFeeCoins: number;
  badgeClass: string;
  glowHex: string;
}

export const TIER_CONFIG: Record<Tier, TierConfig> = {
  Common: {
    tier: "Common",
    minRp: 1,
    maxRp: 4,
    specGrowSec: 5 * 60,
    arcadeGrowSec: 4,
    spliceSuccessRate: 1.0,
    baseFruitPrice: 5,
    minFruits: 3,
    maxFruits: 5,
    seedReturnChance: 0.85,
    seedReturnMax: 2,
    maxHarvests: 1,
    mintFeeCoins: 200,
    badgeClass: "bg-stone-700 text-stone-200 border-stone-500",
    glowHex: "#a8a29e",
  },
  Uncommon: {
    tier: "Uncommon",
    minRp: 5,
    maxRp: 9,
    specGrowSec: 30 * 60,
    arcadeGrowSec: 6,
    spliceSuccessRate: 0.9,
    baseFruitPrice: 12,
    minFruits: 3,
    maxFruits: 4,
    seedReturnChance: 0.5,
    seedReturnMax: 1,
    maxHarvests: 1,
    mintFeeCoins: 300,
    badgeClass: "bg-emerald-900/90 text-emerald-200 border-emerald-500",
    glowHex: "#34d399",
  },
  Rare: {
    tier: "Rare",
    minRp: 10,
    maxRp: 19,
    specGrowSec: 2 * 3600,
    arcadeGrowSec: 8,
    spliceSuccessRate: 0.7,
    baseFruitPrice: 40,
    minFruits: 2,
    maxFruits: 4,
    seedReturnChance: 0.25,
    seedReturnMax: 1,
    maxHarvests: 1,
    mintFeeCoins: 450,
    badgeClass: "bg-sky-900/90 text-sky-200 border-sky-400",
    glowHex: "#38bdf8",
  },
  Epic: {
    tier: "Epic",
    minRp: 20,
    maxRp: 39,
    specGrowSec: 8 * 3600,
    arcadeGrowSec: 11,
    spliceSuccessRate: 0.5,
    baseFruitPrice: 150,
    minFruits: 2,
    maxFruits: 3,
    seedReturnChance: 0.1,
    seedReturnMax: 1,
    maxHarvests: 3,
    mintFeeCoins: 700,
    badgeClass: "bg-purple-900/90 text-purple-200 border-purple-400",
    glowHex: "#c084fc",
  },
  Legendary: {
    tier: "Legendary",
    minRp: 40,
    maxRp: 79,
    specGrowSec: 24 * 3600,
    arcadeGrowSec: 14,
    spliceSuccessRate: 0.3,
    baseFruitPrice: 600,
    minFruits: 1,
    maxFruits: 2,
    seedReturnChance: 0.03,
    seedReturnMax: 1,
    maxHarvests: 3,
    mintFeeCoins: 1150,
    badgeClass: "bg-amber-900/90 text-amber-200 border-amber-400",
    glowHex: "#fbbf24",
  },
  Mythic: {
    tier: "Mythic",
    minRp: 80,
    maxRp: 999,
    specGrowSec: 72 * 3600,
    arcadeGrowSec: 18,
    spliceSuccessRate: 0.15,
    baseFruitPrice: 2500,
    minFruits: 1,
    maxFruits: 1,
    seedReturnChance: 0.0,
    seedReturnMax: 0,
    maxHarvests: 3,
    mintFeeCoins: 3200,
    badgeClass: "bg-rose-950/95 text-rose-200 border-rose-400",
    glowHex: "#fb7185",
  },
};

export const LEAF_COLORS: ColorPalette[] = [
  { id: 0, name: "Emerald", light: "#6ee7b7", main: "#10b981", dark: "#065f46" },
  { id: 1, name: "Moss", light: "#bef264", main: "#65a30d", dark: "#365314" },
  { id: 2, name: "Sakura", light: "#fbcfe8", main: "#f472b6", dark: "#9d174d" },
  { id: 3, name: "Glacier", light: "#bae6fd", main: "#38bdf8", dark: "#075985" },
  { id: 4, name: "Autumn", light: "#fde68a", main: "#f59e0b", dark: "#92400e" },
  { id: 5, name: "Twilight", light: "#ddd6fe", main: "#8b5cf6", dark: "#4c1d95" },
];

export const FRUIT_COLORS: ColorPalette[] = [
  { id: 0, name: "Ruby", light: "#fda4af", main: "#f43f5e", dark: "#881337" },
  { id: 1, name: "Sunburst", light: "#fef08a", main: "#facc15", dark: "#a16207" },
  { id: 2, name: "Tangerine", light: "#fed7aa", main: "#fb923c", dark: "#9a3412" },
  { id: 3, name: "Amethyst", light: "#e9d5ff", main: "#a855f7", dark: "#581c87" },
  { id: 4, name: "Azure", light: "#a5f3fc", main: "#06b6d4", dark: "#155e75" },
  { id: 5, name: "Jade", light: "#bbf7d0", main: "#22c55e", dark: "#166534" },
];

export const TRAITS: TraitDef[] = [
  // 10 Common (+5%)
  { id: "glossy", name: "Glossy", rarity: "Common", bonusPct: 5, badgeColor: "#94a3b8", effectHint: "Polished sheen" },
  { id: "freckled", name: "Freckled", rarity: "Common", bonusPct: 5, badgeColor: "#a8a29e", effectHint: "Dotted skin" },
  { id: "curly", name: "Curly", rarity: "Common", bonusPct: 5, badgeColor: "#84cc16", effectHint: "Swirled leaves" },
  { id: "mossy", name: "Mossy", rarity: "Common", bonusPct: 5, badgeColor: "#4ade80", effectHint: "Velvet bark" },
  { id: "twin_fruit", name: "Twin Fruit", rarity: "Common", bonusPct: 5, badgeColor: "#f97316", effectHint: "Paired yield" },
  { id: "velvet", name: "Velvet", rarity: "Common", bonusPct: 5, badgeColor: "#f472b6", effectHint: "Soft bloom" },
  { id: "speckled", name: "Speckled", rarity: "Common", bonusPct: 5, badgeColor: "#eab308", effectHint: "Star dust dots" },
  { id: "striped", name: "Striped", rarity: "Common", bonusPct: 5, badgeColor: "#22c55e", effectHint: "Banded rind" },
  { id: "petite", name: "Petite", rarity: "Common", bonusPct: 5, badgeColor: "#38bdf8", effectHint: "Bonsai silhouette" },
  { id: "ribbed", name: "Ribbed", rarity: "Common", bonusPct: 5, badgeColor: "#fb923c", effectHint: "Fluted crown" },
  // 6 Rare (+10%)
  { id: "variegated", name: "Variegated", rarity: "Rare", bonusPct: 10, badgeColor: "#34d399", effectHint: "Two-tone marbled leaves" },
  { id: "twisted", name: "Twisted", rarity: "Rare", bonusPct: 10, badgeColor: "#60a5fa", effectHint: "Spiral trunk" },
  { id: "heart", name: "Heart", rarity: "Rare", bonusPct: 10, badgeColor: "#fb7185", effectHint: "Heart-shaped fruit" },
  { id: "weeping", name: "Weeping", rarity: "Rare", bonusPct: 10, badgeColor: "#818cf8", effectHint: "Cascading vines" },
  { id: "dewy", name: "Dewy", rarity: "Rare", bonusPct: 10, badgeColor: "#22d3ee", effectHint: "Perpetual droplets" },
  { id: "frosted", name: "Frosted", rarity: "Rare", bonusPct: 10, badgeColor: "#bae6fd", effectHint: "Rime-tipped canopy" },
  // 3 Epic (+20%)
  { id: "albino", name: "Albino", rarity: "Epic", bonusPct: 20, badgeColor: "#f8fafc", effectHint: "Ghost-white foliage" },
  { id: "glowing_fruit", name: "Glowing Fruit", rarity: "Epic", bonusPct: 20, badgeColor: "#facc15", effectHint: "Bioluminescent core" },
  { id: "crystal_veins", name: "Crystal Veins", rarity: "Epic", bonusPct: 20, badgeColor: "#c084fc", effectHint: "Prismatic leaf veins" },
  // 1 Legendary (+40%)
  { id: "shimmering", name: "Shimmering", rarity: "Legendary", bonusPct: 40, badgeColor: "#fbbf24", effectHint: "Iridescent mythic aura" },
];

export const TRAIT_MAP: Record<string, TraitDef> = Object.fromEntries(
  TRAITS.map((t) => [t.id, t])
);

export const SPECIES: SpeciesDef[] = [
  // Common (6 — purchasable in shop)
  { id: "sun_sprout", name: "Sun Sprout", rp: 2, tier: "Common", element: "Sun", shopPrice: 20, canopyShape: "round", fruitShape: "berry", defaultLeaf: 1, defaultFruit: 1, lore: "Warm grove starter that drinks morning rays." },
  { id: "dew_berry", name: "Dew Berry", rp: 2, tier: "Common", element: "Forest", shopPrice: 20, canopyShape: "round", fruitShape: "berry", defaultLeaf: 0, defaultFruit: 4, lore: "Plump droplets gather under every leaf." },
  { id: "moss_plum", name: "Moss Plum", rp: 3, tier: "Common", element: "Forest", shopPrice: 25, canopyShape: "weeping", fruitShape: "round", defaultLeaf: 1, defaultFruit: 3, lore: "Soft emerald sapling found on old stone walls." },
  { id: "frost_mint", name: "Frost Mint", rp: 3, tier: "Common", element: "Frost", shopPrice: 25, canopyShape: "pine", fruitShape: "berry", defaultLeaf: 3, defaultFruit: 4, lore: "Crisp chill radiates from its silver needles." },
  { id: "ember_fig", name: "Ember Fig", rp: 3, tier: "Common", element: "Ember", shopPrice: 30, canopyShape: "round", fruitShape: "pear", defaultLeaf: 4, defaultFruit: 0, lore: "Sweet smoky fruit that glows faintly at dusk." },
  { id: "moon_pea", name: "Moon Pea", rp: 4, tier: "Common", element: "Moon", shopPrice: 35, canopyShape: "weeping", fruitShape: "pod", defaultLeaf: 5, defaultFruit: 3, lore: "Opens its pale pods only under starlight." },

  // Uncommon (7)
  { id: "sun_peach", name: "Sun Peach", rp: 5, tier: "Uncommon", element: "Sun", canopyShape: "round", fruitShape: "round", defaultLeaf: 0, defaultFruit: 2, lore: "Fragrant golden blush prized by grove apprentices." },
  { id: "honey_lime", name: "Honey Lime", rp: 5, tier: "Uncommon", element: "Forest", canopyShape: "round", fruitShape: "round", defaultLeaf: 1, defaultFruit: 5, lore: "Zesty nectar bursts on the very first bite." },
  { id: "mist_cherry", name: "Mist Cherry", rp: 6, tier: "Uncommon", element: "Frost", canopyShape: "weeping", fruitShape: "berry", defaultLeaf: 2, defaultFruit: 0, lore: "Cool petals drift whenever the breeze passes." },
  { id: "cinder_pear", name: "Cinder Pear", rp: 6, tier: "Uncommon", element: "Ember", canopyShape: "pine", fruitShape: "pear", defaultLeaf: 4, defaultFruit: 2, lore: "Caramelized skin straight off the branch." },
  { id: "lunar_grape", name: "Lunar Grape", rp: 7, tier: "Uncommon", element: "Moon", canopyShape: "weeping", fruitShape: "berry", defaultLeaf: 5, defaultFruit: 3, lore: "Clusters hum softly during waxing moons." },
  { id: "amber_melon", name: "Amber Melon", rp: 8, tier: "Uncommon", element: "Sun", canopyShape: "palm", fruitShape: "round", defaultLeaf: 4, defaultFruit: 1, lore: "Heavy, honeyed orb treasured in summer markets." },
  { id: "jade_apple", name: "Jade Apple", rp: 9, tier: "Uncommon", element: "Forest", canopyShape: "round", fruitShape: "round", defaultLeaf: 0, defaultFruit: 5, lore: "Crystalline crunch with an emerald core." },

  // Rare (6)
  { id: "moon_lychee", name: "Moon Lychee", rp: 11, tier: "Rare", element: "Moon", canopyShape: "round", fruitShape: "spiky", defaultLeaf: 5, defaultFruit: 0, lore: "Translucent pearl flesh steeped in lunar mist." },
  { id: "glacier_kiwi", name: "Glacier Kiwi", rp: 12, tier: "Rare", element: "Frost", canopyShape: "pine", fruitShape: "round", defaultLeaf: 3, defaultFruit: 5, lore: "Chilled emerald core encased in rime." },
  { id: "solar_mango", name: "Solar Mango", rp: 13, tier: "Rare", element: "Sun", canopyShape: "palm", fruitShape: "pear", defaultLeaf: 1, defaultFruit: 1, lore: "Tropical Thai crown jewel bursting with sunlight." },
  { id: "phoenix_chili", name: "Phoenix Chili", rp: 15, tier: "Rare", element: "Ember", canopyShape: "crystal", fruitShape: "pod", defaultLeaf: 4, defaultFruit: 0, lore: "Sparks dance off its blazing scarlet pods." },
  { id: "emerald_pomelo", name: "Emerald Pomelo", rp: 16, tier: "Rare", element: "Forest", canopyShape: "round", fruitShape: "round", defaultLeaf: 0, defaultFruit: 5, lore: "Giant jade citrus favored in weight contests." },
  { id: "nebula_plum", name: "Nebula Plum", rp: 18, tier: "Rare", element: "Cosmic", canopyShape: "crystal", fruitShape: "round", defaultLeaf: 5, defaultFruit: 3, lore: "Swirling stardust ripples beneath its skin." },

  // Epic (5)
  { id: "starfruit", name: "Starfruit", rp: 23, tier: "Epic", element: "Cosmic", canopyShape: "crystal", fruitShape: "star", defaultLeaf: 4, defaultFruit: 1, lore: "Five-pointed celestial lantern hanging from the boughs." },
  { id: "frost_durian", name: "Frost Durian", rp: 25, tier: "Epic", element: "Frost", canopyShape: "pine", fruitShape: "spiky", defaultLeaf: 3, defaultFruit: 4, lore: "Spiky cryo-king of the grove — fragrant even frozen." },
  { id: "crimson_dragon", name: "Crimson Dragonfruit", rp: 29, tier: "Epic", element: "Ember", canopyShape: "palm", fruitShape: "spiky", defaultLeaf: 2, defaultFruit: 0, lore: "Flame-scaled cactus crown prized across KUB realms." },
  { id: "eclipse_guava", name: "Eclipse Guava", rp: 32, tier: "Epic", element: "Moon", canopyShape: "weeping", fruitShape: "round", defaultLeaf: 5, defaultFruit: 0, lore: "Halved between shadow rind and radiant magenta heart." },
  { id: "prism_citrus", name: "Prism Citrus", rp: 36, tier: "Epic", element: "Sun", canopyShape: "crystal", fruitShape: "star", defaultLeaf: 1, defaultFruit: 2, lore: "Refracts noon light into seven fragrant beams." },

  // Legendary (4)
  { id: "aurora_mangosteen", name: "Aurora Mangosteen", rp: 48, tier: "Legendary", element: "Cosmic", canopyShape: "lotus", fruitShape: "round", defaultLeaf: 5, defaultFruit: 3, lore: "Queen of fruits crowned in northern-light petals." },
  { id: "celestial_rambutan", name: "Celestial Rambutan", rp: 55, tier: "Legendary", element: "Ember", canopyShape: "palm", fruitShape: "spiky", defaultLeaf: 2, defaultFruit: 0, lore: "Comet-whiskered jewel humming with solar wind." },
  { id: "void_pomegranate", name: "Void Pomegranate", rp: 64, tier: "Legendary", element: "Moon", canopyShape: "crystal", fruitShape: "round", defaultLeaf: 5, defaultFruit: 0, lore: "Each crimson aril holds a miniature starfield." },
  { id: "crystal_durian", name: "Crystal Durian", rp: 72, tier: "Legendary", element: "Frost", canopyShape: "crystal", fruitShape: "spiky", defaultLeaf: 3, defaultFruit: 1, lore: "Born from Durian Entropy itself — pure crystalline spikes." },

  // Mythic (2)
  { id: "worldtree_coconut", name: "Worldtree Coconut", rp: 91, tier: "Mythic", element: "Forest", canopyShape: "palm", fruitShape: "round", defaultLeaf: 0, defaultFruit: 5, lore: "Ancient seed of the First Grove; roots anchor the chain." },
  { id: "aether_lotus", name: "Aether Lotus", rp: 104, tier: "Mythic", element: "Cosmic", canopyShape: "lotus", fruitShape: "star", defaultLeaf: 2, defaultFruit: 4, lore: "Blossoms across chains — pinnacle of all breeding lineages." },

  // Solana Cross-Chain Exclusive (1)
  { id: "sol_sunberry", name: "Solana Sunberry", rp: 24, tier: "Epic", element: "Cosmic", canopyShape: "lotus", fruitShape: "star", defaultLeaf: 5, defaultFruit: 4, originChain: "Solana", lore: "Summoned across chains from Solana! Splices with KUB Epics into Legendaries." },
];

export const SPECIES_MAP: Record<string, SpeciesDef> = Object.fromEntries(
  SPECIES.map((s) => [s.id, s])
);

export const RECIPES: RecipeDef[] = [
  // Common + Common -> Uncommon
  { parents: ["sun_sprout", "ember_fig"], result: "sun_peach" },
  { parents: ["sun_sprout", "dew_berry"], result: "honey_lime" },
  { parents: ["dew_berry", "frost_mint"], result: "mist_cherry" },
  { parents: ["ember_fig", "moss_plum"], result: "cinder_pear" },
  { parents: ["moon_pea", "dew_berry"], result: "lunar_grape" },
  { parents: ["sun_sprout", "moon_pea"], result: "amber_melon" },
  { parents: ["moss_plum", "frost_mint"], result: "jade_apple" },
  { parents: ["ember_fig", "moon_pea"], result: "lunar_grape" },

  // Uncommon + Uncommon -> Rare
  { parents: ["lunar_grape", "mist_cherry"], result: "moon_lychee" },
  { parents: ["mist_cherry", "jade_apple"], result: "glacier_kiwi" },
  { parents: ["sun_peach", "amber_melon"], result: "solar_mango" },
  { parents: ["sun_peach", "cinder_pear"], result: "phoenix_chili" },
  { parents: ["honey_lime", "jade_apple"], result: "emerald_pomelo" },
  { parents: ["lunar_grape", "amber_melon"], result: "nebula_plum" },
  { parents: ["cinder_pear", "amber_melon"], result: "solar_mango" },

  // Rare + Rare -> Epic
  { parents: ["moon_lychee", "solar_mango"], result: "starfruit" },
  { parents: ["glacier_kiwi", "emerald_pomelo"], result: "frost_durian" },
  { parents: ["solar_mango", "phoenix_chili"], result: "crimson_dragon" },
  { parents: ["moon_lychee", "nebula_plum"], result: "eclipse_guava" },
  { parents: ["emerald_pomelo", "nebula_plum"], result: "prism_citrus" },
  { parents: ["glacier_kiwi", "phoenix_chili"], result: "frost_durian" },

  // Epic + Epic -> Legendary
  { parents: ["starfruit", "eclipse_guava"], result: "aurora_mangosteen" },
  { parents: ["crimson_dragon", "prism_citrus"], result: "celestial_rambutan" },
  { parents: ["eclipse_guava", "crimson_dragon"], result: "void_pomegranate" },
  { parents: ["frost_durian", "starfruit"], result: "crystal_durian" },
  { parents: ["frost_durian", "prism_citrus"], result: "crystal_durian" },
  // Cross-chain Solana Sunberry recipes!
  { parents: ["sol_sunberry", "starfruit"], result: "aurora_mangosteen" },
  { parents: ["sol_sunberry", "frost_durian"], result: "crystal_durian" },
  { parents: ["sol_sunberry", "crimson_dragon"], result: "celestial_rambutan" },
  { parents: ["sol_sunberry", "eclipse_guava"], result: "void_pomegranate" },

  // Legendary + Legendary -> Mythic
  { parents: ["aurora_mangosteen", "crystal_durian"], result: "worldtree_coconut" },
  { parents: ["celestial_rambutan", "void_pomegranate"], result: "aether_lotus" },
  { parents: ["aurora_mangosteen", "void_pomegranate"], result: "aether_lotus" },
  { parents: ["celestial_rambutan", "crystal_durian"], result: "worldtree_coconut" },
];

export const QUALITY_CONFIG: Record<
  QualityStars,
  { label: string; mult: number; baseChance: number; color: string }
> = {
  1: { label: "Bruised", mult: 0.6, baseChance: 0.38, color: "#a8a29e" },
  2: { label: "Fresh", mult: 1.0, baseChance: 0.32, color: "#4ade80" },
  3: { label: "Fine", mult: 1.6, baseChance: 0.19, color: "#38bdf8" },
  4: { label: "Excellent", mult: 3.0, baseChance: 0.09, color: "#c084fc" },
  5: { label: "Perfect", mult: 8.0, baseChance: 0.02, color: "#fbbf24" },
};

export const MUTATION_CONFIG: Record<
  MutationType,
  { label: string; mult: number; color: string; emoji: string }
> = {
  None: { label: "Normal", mult: 1, color: "#94a3b8", emoji: "" },
  Wet: { label: "Wet", mult: 2, color: "#38bdf8", emoji: "💧" },
  Frozen: { label: "Frozen", mult: 3, color: "#bae6fd", emoji: "❄️" },
  Golden: { label: "Golden", mult: 5, color: "#fbbf24", emoji: "✨" },
  Starlit: { label: "Starlit", mult: 10, color: "#c084fc", emoji: "🌠" },
  Rainbow: { label: "Rainbow", mult: 25, color: "#f472b6", emoji: "🌈" },
};

export const WEATHER_CONFIG: Record<
  WeatherType,
  { label: string; desc: string; mutation: MutationType; chance: number; bgClass: string }
> = {
  Clear: {
    label: "Sunny Clear",
    desc: "Calm breeze — Golden (2%) or Rainbow (0.3%)",
    mutation: "None",
    chance: 0,
    bgClass: "from-emerald-950 via-teal-950 to-slate-950",
  },
  Rain: {
    label: "Monsoon Rain",
    desc: "40% Wet mutation (×2 value)",
    mutation: "Wet",
    chance: 0.4,
    bgClass: "from-sky-950 via-slate-900 to-emerald-950",
  },
  Snow: {
    label: "Frostfall",
    desc: "35% Frozen mutation (×3 value)",
    mutation: "Frozen",
    chance: 0.35,
    bgClass: "from-cyan-950 via-slate-900 to-indigo-950",
  },
  Meteor: {
    label: "Meteor Shower",
    desc: "30% Starlit mutation (×10 value!)",
    mutation: "Starlit",
    chance: 0.3,
    bgClass: "from-indigo-950 via-purple-950 to-slate-950",
  },
  SolarFlare: {
    label: "Solana Solar Flare",
    desc: "55% Starlit (×10) + boosted Golden/Rainbow!",
    mutation: "Starlit",
    chance: 0.55,
    bgClass: "from-fuchsia-950 via-violet-950 to-teal-950",
  },
};

export const POT_UNLOCK_COSTS = [0, 0, 0, 120, 400, 1200];

export function findRecipe(speciesA: string, speciesB: string): string | null {
  for (const r of RECIPES) {
    if (
      (r.parents[0] === speciesA && r.parents[1] === speciesB) ||
      (r.parents[0] === speciesB && r.parents[1] === speciesA)
    ) {
      return r.result;
    }
  }
  return null;
}
