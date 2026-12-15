import {
  FRUIT_COLORS,
  LEAF_COLORS,
  MUTATION_CONFIG,
  POT_UNLOCK_COSTS,
  QUALITY_CONFIG,
  SPECIES_MAP,
  TIER_CONFIG,
  TRAITS,
  TRAIT_MAP,
  WEATHER_CONFIG,
  findRecipe,
} from "./data";
import type {
  GameState,
  HarvestedFruit,
  MutationType,
  PotState,
  QualityStars,
  SeedGenome,
  SeedStack,
  Tier,
  WeatherType,
} from "./types";

export const STORAGE_KEY = "pixel-grove-state-v1";

export function encodeSeedKey(g: SeedGenome): string {
  if (g.heritageTokenId !== undefined) {
    return `H:${g.heritageTokenId}`;
  }
  const t = [...g.traits].sort().join(",");
  return `S:${g.speciesId}|${g.v}|${g.b}|${g.l}|${g.leafColor}|${g.fruitColor}|${t}`;
}

export function getTierFromSpecies(speciesId: string): Tier {
  return SPECIES_MAP[speciesId]?.tier ?? "Common";
}

export function computeSpliceFee(speciesA: string, speciesB: string): number {
  const rpA = SPECIES_MAP[speciesA]?.rp ?? 1;
  const rpB = SPECIES_MAP[speciesB]?.rp ?? 1;
  return 10 + 2 * (rpA + rpB);
}

export function computeGrowDurationMs(
  tier: Tier,
  vGene: number,
  arcadeMode: boolean,
  harvestsDone = 0
): number {
  const cfg = TIER_CONFIG[tier];
  const baseSec = arcadeMode ? cfg.arcadeGrowSec : cfg.specGrowSec;
  const vFactor = Math.max(0.7, 1 - 0.03 * Math.min(10, Math.max(0, vGene)));
  const roundFactor = harvestsDone > 0 ? 0.6 : 1.0; // Epic+ round 2-3 = 60% time (PDF p.7)
  return Math.max(2000, Math.round(baseSec * vFactor * roundFactor * 1000));
}

export function computeTraitBonusPct(traits: string[]): number {
  const raw = traits.reduce((sum, id) => sum + (TRAIT_MAP[id]?.bonusPct ?? 0), 0);
  return Math.min(50, raw); // capped at +50% per PDF p.5
}

export function isHeritageEligible(genome: SeedGenome): {
  eligible: boolean;
  reason: string;
  mintCost: number;
} {
  const tier = getTierFromSpecies(genome.speciesId);
  const hasLegTrait = genome.traits.some(
    (t) => TRAIT_MAP[t]?.rarity === "Legendary"
  );
  if (tier === "Mythic") {
    return { eligible: true, reason: "Mythic Seed", mintCost: 3200 };
  }
  if (tier === "Legendary") {
    return { eligible: true, reason: "Legendary Seed", mintCost: 1150 };
  }
  if (hasLegTrait) {
    return { eligible: true, reason: "Legendary Trait (Shimmering)", mintCost: 1150 };
  }
  // In hackathon mode, Rare & Epic hybrids can also be minted so players can demo KUB NFTs fast!
  if (tier === "Epic" || tier === "Rare" || genome.generation > 0) {
    return {
      eligible: true,
      reason: `${tier} Hybrid (Demo Mint Enabled)`,
      mintCost: TIER_CONFIG[tier].mintFeeCoins,
    };
  }
  return {
    eligible: false,
    reason: "Splice to create a hybrid or reach Rare+ first",
    mintCost: 0,
  };
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

function inheritGene(a: number, b: number): number {
  const deltaPool = [-1, 0, 1, 2];
  const delta = deltaPool[Math.floor(Math.random() * deltaPool.length)];
  return clamp(Math.round((a + b) / 2) + delta, 0, 10);
}

function inheritColor(a: number, b: number, count: number): number {
  const r = Math.random();
  if (r < 0.45) return a;
  if (r < 0.9) return b;
  return Math.floor(Math.random() * count);
}

const TRAIT_RARITY_RANK = { Common: 1, Rare: 2, Epic: 3, Legendary: 4 };

function rollRandomTrait(): string {
  const r = Math.random();
  let rarity: "Common" | "Rare" | "Epic" | "Legendary" = "Common";
  if (r < 0.01) rarity = "Legendary";
  else if (r < 0.1) rarity = "Epic";
  else if (r < 0.4) rarity = "Rare";
  const pool = TRAITS.filter((t) => t.rarity === rarity);
  return pool[Math.floor(Math.random() * pool.length)].id;
}

function inheritTraits(
  a: string[],
  b: string[],
  arcadeMode: boolean,
  weather: WeatherType
): string[] {
  const inherited = new Set<string>();
  for (const t of [...a, ...b]) {
    if (Math.random() < 0.5) inherited.add(t);
  }
  // Spec: 3% chance for new trait mutation; Arcade Demo boosts to 16% (25% in SolarFlare) so judges see discoveries!
  const newTraitChance =
    weather === "SolarFlare" ? 0.25 : arcadeMode ? 0.16 : 0.03;
  if (Math.random() < newTraitChance) {
    inherited.add(rollRandomTrait());
  }
  const list = [...inherited].sort((x, y) => {
    const rx = TRAIT_RARITY_RANK[TRAIT_MAP[x]?.rarity ?? "Common"];
    const ry = TRAIT_RARITY_RANK[TRAIT_MAP[y]?.rarity ?? "Common"];
    return ry - rx; // keep rarer if > 2 (PDF p.4)
  });
  return list.slice(0, 2);
}

export function createSplicePot(
  potId: number,
  seedA: SeedGenome,
  seedB: SeedGenome,
  arcadeMode: boolean,
  weather: WeatherType
): {
  pot: PotState;
  recipeMatched: boolean;
  resultSpeciesId: string;
  succeeded: boolean;
} {
  const matchedResult = findRecipe(seedA.speciesId, seedB.speciesId);
  const childV = inheritGene(seedA.v, seedB.v);
  const childB = inheritGene(seedA.b, seedB.b);
  const childL = inheritGene(seedA.l, seedB.l);
  const leafColor = inheritColor(
    seedA.leafColor,
    seedB.leafColor,
    LEAF_COLORS.length
  );
  const fruitColor = inheritColor(
    seedA.fruitColor,
    seedB.fruitColor,
    FRUIT_COLORS.length
  );
  const traits = inheritTraits(seedA.traits, seedB.traits, arcadeMode, weather);
  const generation = Math.max(seedA.generation, seedB.generation) + 1;

  if (matchedResult) {
    const targetTier = getTierFromSpecies(matchedResult);
    const rate = TIER_CONFIG[targetTier].spliceSuccessRate;
    // Slight +10% luck boost in SolarFlare cross-chain weather
    const effectiveRate = Math.min(
      0.98,
      rate + (weather === "SolarFlare" ? 0.1 : 0)
    );
    const succeeded = Math.random() < effectiveRate;
    const durationMs = computeGrowDurationMs(targetTier, childV, arcadeMode, 0);

    if (succeeded) {
      const childGenome: SeedGenome = {
        speciesId: matchedResult,
        v: childV,
        b: childB,
        l: childL,
        leafColor,
        fruitColor,
        traits,
        generation,
        parentSpecies: [seedA.speciesId, seedB.speciesId],
      };
      return {
        pot: {
          id: potId,
          unlocked: true,
          mode: "growing",
          isHybrid: true,
          genome: childGenome,
          recipeMatched: true,
          spliceSucceeded: true,
          plantedAt: Date.now(),
          durationMs,
          harvestsDone: 0,
          maxHarvests: TIER_CONFIG[targetTier].maxHarvests,
          mutation: "None",
        },
        recipeMatched: true,
        resultSpeciesId: matchedResult,
        succeeded: true,
      };
    } else {
      // Recipe matched but failed roll -> withers at 25% of grow time, refunds 1 parent seed (PDF p.3)
      const refundSeed = Math.random() < 0.5 ? seedA : seedB;
      const witherDuration = Math.max(2000, Math.round(durationMs * 0.25));
      return {
        pot: {
          id: potId,
          unlocked: true,
          mode: "growing",
          isHybrid: true,
          genome: {
            speciesId: matchedResult,
            v: childV,
            b: childB,
            l: childL,
            leafColor,
            fruitColor,
            traits,
            generation,
            parentSpecies: [seedA.speciesId, seedB.speciesId],
          },
          refundSeed,
          recipeMatched: true,
          spliceSucceeded: false,
          plantedAt: Date.now(),
          durationMs: witherDuration,
          harvestsDone: 0,
          maxHarvests: 1,
          mutation: "None",
        },
        recipeMatched: true,
        resultSpeciesId: matchedResult,
        succeeded: false,
      };
    }
  }

  // No recipe: 50/50 parent species with upgraded V/B/L & newly rolled traits (PDF p.3: no wasted splice!)
  const chosenParent = Math.random() < 0.5 ? seedA.speciesId : seedB.speciesId;
  const chosenTier = getTierFromSpecies(chosenParent);
  const childGenome: SeedGenome = {
    speciesId: chosenParent,
    v: childV,
    b: childB,
    l: childL,
    leafColor,
    fruitColor,
    traits,
    generation,
    parentSpecies: [seedA.speciesId, seedB.speciesId],
  };
  return {
    pot: {
      id: potId,
      unlocked: true,
      mode: "growing",
      isHybrid: true,
      genome: childGenome,
      recipeMatched: false,
      spliceSucceeded: true,
      plantedAt: Date.now(),
      durationMs: computeGrowDurationMs(chosenTier, childV, arcadeMode, 0),
      harvestsDone: 0,
      maxHarvests: TIER_CONFIG[chosenTier].maxHarvests,
      mutation: "None",
    },
    recipeMatched: false,
    resultSpeciesId: chosenParent,
    succeeded: true,
  };
}

export function createPlantPot(
  potId: number,
  seed: SeedGenome,
  arcadeMode: boolean
): PotState {
  const tier = getTierFromSpecies(seed.speciesId);
  return {
    id: potId,
    unlocked: true,
    mode: "growing",
    isHybrid: false,
    genome: seed,
    plantedAt: Date.now(),
    durationMs: computeGrowDurationMs(tier, seed.v, arcadeMode, 0),
    harvestsDone: 0,
    maxHarvests: TIER_CONFIG[tier].maxHarvests,
    mutation: "None",
  };
}

function rollNormal(mean: number, std: number): number {
  const u1 = Math.max(1e-7, Math.random());
  const u2 = Math.random();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * std;
}

function rollQuality(lGene: number): QualityStars {
  const r = Math.random();
  let q: QualityStars = 1;
  if (r < 0.02) q = 5;
  else if (r < 0.11) q = 4;
  else if (r < 0.3) q = 3;
  else if (r < 0.62) q = 2;
  else q = 1;

  // Gene L: +4% chance per point to bump quality +1 star (PDF p.4)
  if (q < 5 && Math.random() < lGene * 0.04) {
    q = (q + 1) as QualityStars;
  }
  return q;
}

export function rollMutationForWeather(weather: WeatherType): MutationType {
  // Rainbow 0.3% (1.5% in SolarFlare), Golden 2% (6% in SolarFlare)
  const r = Math.random();
  const rainbowChance = weather === "SolarFlare" ? 0.015 : 0.003;
  const goldenChance = weather === "SolarFlare" ? 0.06 : 0.02;
  if (r < rainbowChance) return "Rainbow";
  if (r < rainbowChance + goldenChance) return "Golden";

  const wCfg = WEATHER_CONFIG[weather];
  if (wCfg.mutation !== "None" && Math.random() < wCfg.chance) {
    return wCfg.mutation;
  }
  return "None";
}

export function harvestPot(
  pot: PotState,
  weather: WeatherType,
  merchantSoldBySpecies: Record<string, number>,
  arcadeMode: boolean
): {
  fruits: HarvestedFruit[];
  returnedSeeds: SeedGenome[];
  nextPot: PotState;
} {
  if (!pot.genome) {
    return { fruits: [], returnedSeeds: [], nextPot: { ...pot, mode: "empty" } };
  }
  const g = pot.genome;
  const tier = getTierFromSpecies(g.speciesId);
  const cfg = TIER_CONFIG[tier];

  // Fruit count = random in [min, max] + floor(B / 5) (PDF p.4)
  const baseCount =
    cfg.minFruits +
    Math.floor(Math.random() * (cfg.maxFruits - cfg.minFruits + 1));
  const totalCount = baseCount + Math.floor(g.b / 5);

  const mutation =
    pot.mutation !== "None" ? pot.mutation : rollMutationForWeather(weather);
  const traitBonusPct = computeTraitBonusPct(g.traits);
  const soldBefore = merchantSoldBySpecies[g.speciesId] ?? 0;
  // Merchant demand decay: -3% per same species sold, floor 40% (PDF p.5)
  const demandMult = Math.max(0.4, 1 - 0.03 * soldBefore);

  const fruits: HarvestedFruit[] = [];
  for (let i = 0; i < totalCount; i++) {
    const quality = rollQuality(g.l);
    const weightKg = Number(
      clamp(rollNormal(1.0 + 0.03 * g.b, 0.12), 0.8, 1.6).toFixed(2)
    );
    const rawVal =
      cfg.baseFruitPrice *
      QUALITY_CONFIG[quality].mult *
      MUTATION_CONFIG[mutation].mult *
      (1 + traitBonusPct / 100) *
      demandMult;
    fruits.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      speciesId: g.speciesId,
      tier,
      quality,
      mutation,
      weightKg,
      traitBonusPct,
      sellValue: Math.max(1, Math.round(rawVal)),
      leafColor: g.leafColor,
      fruitColor: g.fruitColor,
      traits: g.traits,
      cultivarName: g.cultivarName,
      harvestedAt: Date.now(),
    });
  }

  // Seed returns: hybrid tree ALWAYS gives 1 guaranteed seed on first harvest + standard return chance (PDF p.3 & p.6)
  const returnedSeeds: SeedGenome[] = [];
  const nextHarvestsDone = pot.harvestsDone + 1;
  if (pot.isHybrid && pot.harvestsDone === 0) {
    returnedSeeds.push({ ...g, heritageTokenId: undefined });
  }
  if (cfg.seedReturnChance > 0 && Math.random() < cfg.seedReturnChance) {
    const extraCount =
      cfg.seedReturnMax > 1 && Math.random() < 0.4 ? 2 : 1;
    for (let i = 0; i < extraCount; i++) {
      returnedSeeds.push({ ...g, heritageTokenId: undefined });
    }
  }

  // Epic+ trees can be harvested 3 times (round 2-3 = 60% time)
  let nextPot: PotState;
  if (nextHarvestsDone < pot.maxHarvests) {
    nextPot = {
      ...pot,
      mode: "growing",
      plantedAt: Date.now(),
      durationMs: computeGrowDurationMs(
        tier,
        g.v,
        arcadeMode,
        nextHarvestsDone
      ),
      harvestsDone: nextHarvestsDone,
      mutation: "None",
    };
  } else {
    nextPot = {
      id: pot.id,
      unlocked: true,
      mode: "empty",
      isHybrid: false,
      plantedAt: 0,
      durationMs: 0,
      harvestsDone: 0,
      maxHarvests: 1,
      mutation: "None",
    };
  }

  return { fruits, returnedSeeds, nextPot };
}

export function addSeedToBag(
  seeds: SeedStack[],
  genome: SeedGenome,
  qty = 1
): SeedStack[] {
  const key = encodeSeedKey(genome);
  const existing = seeds.find((s) => s.key === key);
  if (existing) {
    return seeds.map((s) =>
      s.key === key ? { ...s, count: s.count + qty } : s
    );
  }
  return [...seeds, { key, genome, count: qty }];
}

export function removeSeedFromBag(
  seeds: SeedStack[],
  key: string,
  qty = 1
): SeedStack[] {
  return seeds
    .map((s) => (s.key === key ? { ...s, count: s.count - qty } : s))
    .filter((s) => s.count > 0);
}

export function makeStarterSeed(
  speciesId: string,
  overrides?: Partial<SeedGenome>
): SeedGenome {
  const sp = SPECIES_MAP[speciesId];
  return {
    speciesId,
    v: 1,
    b: 1,
    l: 1,
    leafColor: sp?.defaultLeaf ?? 0,
    fruitColor: sp?.defaultFruit ?? 0,
    traits: [],
    generation: 0,
    ...overrides,
  };
}

export function createEmptyPot(id: number, unlocked = true): PotState {
  return {
    id,
    unlocked,
    mode: "empty",
    isHybrid: false,
    plantedAt: 0,
    durationMs: 0,
    harvestsDone: 0,
    maxHarvests: 1,
    mutation: "None",
  };
}

export function createInitialState(): GameState {
  const pots = POT_UNLOCK_COSTS.map((cost, idx) => createEmptyPot(idx, cost === 0));

  let seeds: SeedStack[] = [];
  seeds = addSeedToBag(seeds, makeStarterSeed("sun_sprout", { v: 2 }), 3);
  seeds = addSeedToBag(seeds, makeStarterSeed("ember_fig", { b: 2 }), 3);
  seeds = addSeedToBag(seeds, makeStarterSeed("dew_berry", { l: 2 }), 3);
  seeds = addSeedToBag(seeds, makeStarterSeed("frost_mint"), 2);
  seeds = addSeedToBag(seeds, makeStarterSeed("moon_pea", { l: 3 }), 2);
  seeds = addSeedToBag(seeds, makeStarterSeed("moss_plum"), 2);

  return {
    coins: 450,
    unclaimedOnChainCoins: 0,
    totalHarvests: 0,
    totalSplices: 0,
    arcadeMode: true,
    weather: "Clear",
    weatherUntil: Date.now() + 90_000,
    pots,
    seeds,
    fruits: [],
    merchantSoldBySpecies: {},
    discoveries: {},
    discoveredRecipes: [],
    heaviestFruitKg: 0,
    heaviestFruitName: "",
    solanaUnlocked: false,
    solanaTxHistory: [],
    kubTxHistory: [],
    usdtSpentTotal: 0,
  };
}

/** Brings pots from older saves in line with the current shelf layout. */
export function normalizePots(pots: PotState[]): PotState[] {
  return POT_UNLOCK_COSTS.map((cost, idx) => {
    const saved = pots[idx];
    if (!saved) return createEmptyPot(idx, cost === 0);
    return cost === 0 && !saved.unlocked ? { ...saved, unlocked: true } : saved;
  });
}
