// Block 2: harvest (docs/PIXEL_GROVE_REQUIREMENTS.md, section 3). One reveal `r` per harvest (HarvestResolved.rng) drives every fruit (rng.ts salts).
// Mutations roll per fruit AT HARVEST from the weather active then; Rainbow comes from rainbow events seen while
// growing. Buffs and a late harvest come in as HarvestCare. Sell rules live in economy.ts.

import { isSeedConsumed } from "./breeding.ts";
import { DEFAULT_PARAMS, type Params } from "./config.ts";
import { COMBOS, MUTATIONS, QUALITIES, TIERS, TRAITS, TRAIT_MAP } from "./data.ts";
import { D, FP, floorDiv, logNormalFp, pickN, roundDiv, salt } from "./rng.ts";
import type { BuffId, Fruit, HarvestCare, HarvestResult, HarvestWeather, MutationId, Registry, Seed } from "./types.ts";

/** Harvest cycles: none = 1, Perennial = 2, Evergreen = 3 (the highest wins, so both = 3). */
export function harvestCycles(traits: readonly string[]): number {
  return traits.reduce((best, id) => Math.max(best, TRAIT_MAP[id]?.cycles ?? 1), 1);
}

/** Fruit per cycle: 1 + floor(B / 5), +1 with Bloom Feed. */
export function fruitCount(B: number, buffs: readonly BuffId[] = [], params: Params = DEFAULT_PARAMS): number {
  return 1 + Math.floor(B / params.fruitPerB) + (buffs.includes("bloom_feed") ? 1 : 0);
}

/**
 * Harvests left for a SEED on chain: starting seeds are never used up (Infinity); every bred plant has
 * cycles - harvestsUsed (harvestsUsed from the chain, 0 if unknown), also on a base line.
 */
export function harvestsLeft(plant: Seed, params: Params = DEFAULT_PARAMS): number {
  if (!isSeedConsumed(plant, params)) return Infinity;
  return Math.max(0, harvestCycles(plant.traits) - (plant.chain?.harvestsUsed ?? 0));
}

/** Chance (ppm) after `events` independent tries at `ratePpm` each: 1 - (1 - r)^events. Integer, floor steps. */
export function mutationChancePpm(ratePpm: number, events: number): number {
  const rate = Math.max(0, Math.min(FP, ratePpm));
  const n = Math.max(0, Math.floor(events));
  let survive = FP;
  for (let i = 0; i < n && survive > 0; i++) survive = floorDiv(survive * (FP - rate), FP);
  return FP - survive;
}

export function rollTier(r: bigint, fruit: number, params: Params): number {
  let t = 0;
  while (t < 5 && pickN(r, salt(D.FRUIT_TIER, fruit, t), 1000) < params.tierStepPermille[t]) t++;
  return t;
}

export function rollQuality(r: bigint, fruit: number, L: number, params: Params, { buffs = [], late = false }: HarvestCare = {}): number {
  const roll = pickN(r, salt(D.FRUIT_QUAL, fruit, 0), 100);
  let acc = 0;
  let level = QUALITIES.length - 1;
  for (let i = 0; i < params.qualityBasePct.length; i++) {
    acc += params.qualityBasePct[i];
    if (roll < acc) {
      level = i;
      break;
    }
  }
  const chance = Math.min(100, L * params.qualityStepPctPerL + (buffs.includes("rich_compost") ? params.richCompostPct : 0));
  if (pickN(r, salt(D.FRUIT_QUAL, fruit, 1), 100) < chance) level = Math.min(QUALITIES.length - 1, level + 1);
  return late ? Math.max(0, level - 1) : level;
}

/**
 * Chance (ppm) per fruit of one mutation for this plant and weather. Wet/Frozen/Golden/Starlit: the rate when that
 * weather is active at harvest, else 0. Rainbow: 1 - (1 - 5%)^events. A boosting trait doubles the chance
 * (Rainbow: doubles the per-event chance). Capped at 100%.
 */
export function fruitMutationChancePpm(
  mutation: MutationId,
  traits: readonly string[],
  weather: HarvestWeather,
  params: Params = DEFAULT_PARAMS,
): number {
  const boosted = traits.some((id) => TRAIT_MAP[id]?.mutationBoost === mutation);
  const rate = Math.min(FP, params.mutationRatePpm[mutation] * (boosted ? params.mutationBoostMul : 1));
  if (mutation === "rainbow") return mutationChancePpm(rate, weather.rainbow ?? 0);
  return weather[mutation] ? rate : 0;
}

function rollMutation(r: bigint, fruit: number, seed: Seed, weather: HarvestWeather, params: Params): number {
  let best = -1;
  MUTATIONS.forEach((m, j) => {
    const chance = fruitMutationChancePpm(m.id, seed.traits, weather, params);
    const hit = pickN(r, salt(D.FRUIT_MUT, fruit, j), FP) < chance;
    if (hit && (best < 0 || m.multiplier > MUTATIONS[best].multiplier)) best = j;
  });
  return best;
}

/**
 * Affixes of one fruit. A complete trait pair rolls its combo first; traits a combo used do not roll again. Every
 * other trait rolls its own affix. The highest bonuses are kept. Salted by trait, so trait order does not matter.
 */
export function rollAffixes(r: bigint, fruit: number, traits: readonly string[], params: Params = DEFAULT_PARAMS, buffs: readonly BuffId[] = []): { names: string[]; bonusPct: number } {
  const got: { affix: string; affixPct: number }[] = [];
  const used = new Set<string>();
  COMBOS.forEach((c, i) => {
    if (c.traits.some((id) => used.has(id) || !traits.includes(id))) return;
    if (pickN(r, salt(D.FRUIT_AFFIX, fruit, 32 + i), 100) >= params.comboPct) return;
    got.push(c);
    c.traits.forEach((id) => used.add(id));
  });
  const chance = buffs.includes("lucky_charm") ? params.luckyCharmAffixPct : params.affixPct;
  TRAITS.forEach((t, i) => {
    if (!traits.includes(t.id) || used.has(t.id)) return;
    if (pickN(r, salt(D.FRUIT_AFFIX, fruit, i), 100) < chance) got.push(t);
  });
  const kept = got.sort((x, y) => y.affixPct - x.affixPct).slice(0, params.maxAffixes);
  return { names: kept.map((x) => x.affix), bonusPct: Math.min(params.affixCapPct, kept.reduce((s, x) => s + x.affixPct, 0)) };
}

/**
 * Price in coins = tierBase x qualityMult x mutationMult x (W / W0) x (1 + affix bonus), rounded to the nearest coin.
 * W0 is the line's own base weight, so a heavy line does not pay more just for being heavy.
 */
export function fruitPrice(
  tier: number,
  quality: number,
  mutation: number,
  weightG: number,
  w0g: number,
  affixBonusPct = 0,
  params: Params = DEFAULT_PARAMS,
): number {
  const mult = mutation < 0 ? 1 : MUTATIONS[mutation].multiplier;
  const base = params.tierBasePrices[tier] * QUALITIES[quality].priceTenths * mult;
  return roundDiv(base * weightG * (100 + affixBonusPct), 10 * w0g * 100);
}

/**
 * Harvests one cycle with one reveal (HarvestResolved.rng). `weather` = what is active at harvest, plus rainbow
 * events seen while growing; `care` = the plant's buffs and whether it is picked late (quality -1). Each fruit rolls
 * tier, quality, weight, mutation and affixes independently. When several mutations hit, the highest multiplier wins.
 */
export function harvest(
  plant: Seed,
  r: bigint,
  weather: HarvestWeather,
  registry: Registry,
  care: HarvestCare = {},
  params: Params = DEFAULT_PARAMS,
): HarvestResult {
  const line = registry.lines[plant.line];
  if (!line) throw new Error(`line ${plant.line} missing from registry`);
  const fruits: Fruit[] = [];
  const count = fruitCount(plant.genes.B, care.buffs, params);
  for (let i = 0; i < count; i++) {
    const tier = rollTier(r, i, params);
    const quality = rollQuality(r, i, plant.genes.L, params, care);
    const ln = logNormalFp(r, salt(D.FRUIT_WEIGHT, i), params.weightSigmaPpm);
    const weightG = floorDiv(line.w0g * (100 + params.weightPctPerB * plant.genes.B) * ln, 100 * FP);
    const mut = rollMutation(r, i, plant, weather, params);
    const affixes = rollAffixes(r, i, plant.traits, params, care.buffs);
    fruits.push({
      line: plant.line,
      tier: TIERS[tier].id,
      quality: QUALITIES[quality].id,
      weightG,
      mutation: mut < 0 ? null : (MUTATIONS[mut].id as MutationId),
      affixes: affixes.names,
      price: fruitPrice(tier, quality, mut, weightG, line.w0g, affixes.bonusPct, params),
    });
  }
  // Mirrors the chain: only a plant that can be used up (not a starting seed) returns a seed, one draw per cycle.
  const seedReturned = isSeedConsumed(plant, params) && pickN(r, salt(D.SEED_RETURN, 0), 100) < params.bredSeedReturnPct;
  return { fruits, seedReturned, cycles: harvestCycles(plant.traits) };
}
