// Block 2: harvest. One reveal `r` per harvest drives every fruit (see rng.ts for salts).
// Today's slice leaves out: affixes, buffs, the golden harvest window. Sell rules live in economy.ts.

import { DEFAULT_PARAMS, type Params } from "./config.ts";
import { MUTATIONS, QUALITIES, TIERS, TRAIT_MAP } from "./data.ts";
import { D, FP, floorDiv, logNormalFp, pickN, roundDiv, salt } from "./rng.ts";
import type { Fruit, HarvestResult, MutationId, Registry, Seed, WeatherHours } from "./types.ts";

/** Harvest cycles: none = 1, Perennial = 2, Evergreen = 3 (the highest wins, so both = 3). */
export function harvestCycles(traits: readonly string[]): number {
  return traits.reduce((best, id) => Math.max(best, TRAIT_MAP[id]?.cycles ?? 1), 1);
}

/** Fruit per cycle: 1 + floor(B / 5). */
export function fruitCount(B: number, params: Params = DEFAULT_PARAMS): number {
  return 1 + Math.floor(B / params.fruitPerB);
}

/** Chance (ppm) of a mutation after `hours` hours at `ratePpm` per hour: 1 - (1 - r)^hours. Integer, floor steps. */
export function mutationChancePpm(ratePpm: number, hours: number): number {
  const rate = Math.max(0, Math.min(FP, ratePpm));
  const n = Math.max(0, Math.floor(hours));
  let survive = FP;
  for (let i = 0; i < n && survive > 0; i++) survive = floorDiv(survive * (FP - rate), FP);
  return FP - survive;
}

export function rollTier(r: bigint, fruit: number, params: Params): number {
  let t = 0;
  while (t < 5 && pickN(r, salt(D.FRUIT_TIER, fruit, t), 1000) < params.tierStepPermille[t]) t++;
  return t;
}

export function rollQuality(r: bigint, fruit: number, L: number, params: Params): number {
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
  const chance = Math.min(100, L * params.qualityStepPctPerL);
  if (pickN(r, salt(D.FRUIT_QUAL, fruit, 1), 100) < chance) level = Math.min(QUALITIES.length - 1, level + 1);
  return level;
}

function rollMutation(r: bigint, fruit: number, seed: Seed, weather: WeatherHours, params: Params): number {
  let best = -1;
  MUTATIONS.forEach((m, j) => {
    const boosted = seed.traits.some((id) => TRAIT_MAP[id]?.mutationBoost === m.id);
    const rate = params.mutationRatePpm[m.id] * (boosted ? params.mutationBoostMul : 1);
    const chance = mutationChancePpm(rate, weather[m.id] ?? 0);
    const hit = pickN(r, salt(D.FRUIT_MUT, fruit, j), FP) < chance;
    if (hit && (best < 0 || m.multiplier > MUTATIONS[best].multiplier)) best = j;
  });
  return best;
}

/**
 * Price in coins = tierBase x qualityMult x mutationMult x min(W / W0, 1.5) (rounded to the nearest coin).
 * The weight factor is capped (params.weightPriceCapPct); records and the Codex still use the real weight.
 * W0 is the line's own base weight, so a heavy line does not pay more just for being heavy.
 */
export function fruitPrice(
  tier: number,
  quality: number,
  mutation: number,
  weightG: number,
  w0g: number,
  params: Params = DEFAULT_PARAMS,
): number {
  const mult = mutation < 0 ? 1 : MUTATIONS[mutation].multiplier;
  const base = params.tierBasePrices[tier] * QUALITIES[quality].priceTenths * mult;
  // Exact cap: compare W*100 with W0*cap% so odd W0 values still cap at exactly x1.5.
  if (weightG * 100 > w0g * params.weightPriceCapPct) return roundDiv(base * params.weightPriceCapPct, 10 * 100);
  return roundDiv(base * weightG, 10 * w0g);
}

/**
 * Harvests one cycle with one reveal. `weather` = hours spent in each condition while growing (rainbow = events).
 * Fruit count 1 + floor(B/5); each fruit rolls tier, quality, weight and mutation independently.
 */
export function harvest(
  plant: Seed,
  r: bigint,
  weather: WeatherHours,
  registry: Registry,
  params: Params = DEFAULT_PARAMS,
): HarvestResult {
  const line = registry.lines[plant.line];
  if (!line) throw new Error(`line ${plant.line} missing from registry`);
  const fruits: Fruit[] = [];
  const count = fruitCount(plant.genes.B, params);
  for (let i = 0; i < count; i++) {
    const tier = rollTier(r, i, params);
    const quality = rollQuality(r, i, plant.genes.L, params);
    const ln = logNormalFp(r, salt(D.FRUIT_WEIGHT, i), params.weightSigmaPpm);
    const weightG = floorDiv(line.w0g * (100 + params.weightPctPerB * plant.genes.B) * ln, 100 * FP);
    const mut = rollMutation(r, i, plant, weather, params);
    fruits.push({
      tier: TIERS[tier].id,
      quality: QUALITIES[quality].id,
      weightG,
      mutation: mut < 0 ? null : (MUTATIONS[mut].id as MutationId),
      price: fruitPrice(tier, quality, mut, weightG, line.w0g, params),
    });
  }
  const returnPct = line.isBase ? params.baseSeedReturnPct : params.bredSeedReturnPct;
  const seedReturned = pickN(r, salt(D.SEED_RETURN, 0), 100) < returnPct;
  return { fruits, seedReturned, cycles: harvestCycles(plant.traits) };
}
