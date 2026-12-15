// Grow time: T = min(20 min x 1.8^depth, 24 h) x (1 - 0.03 V) x tonic x X, X ~ LogNormal(0, 0.15) clamped, / demo
// speed. The chain does not gate grow time. X comes from r = rngOf(seed.rollId): every round of a plant takes the
// same T, and anyone can recompute it from the chain.

import { DEFAULT_PARAMS, type Params } from "./config.ts";
import { D, FP, floorDiv, logNormalFp, salt } from "./rng.ts";
import type { BuffId, Seed } from "./types.ts";

/** Deterministic part: min(20 min x 1.8^depth, 24 h) in seconds, floor. */
export function baseGrowSeconds(depth: number, params: Params = DEFAULT_PARAMS): number {
  const d = BigInt(Math.max(0, Math.min(depth, 40)));
  const raw = (BigInt(params.growBaseSeconds) * BigInt(params.growDepthMulNum) ** d) / BigInt(params.growDepthMulDen) ** d;
  return Number(raw > BigInt(params.growCapSeconds) ? BigInt(params.growCapSeconds) : raw);
}

/** X ~ LogNormal(0, 0.15) clamped to 0.75..1.5, as 1e6 fixed point. Drawn once when planting. */
export function growFactorFp(r: bigint, params: Params = DEFAULT_PARAMS): number {
  const x = logNormalFp(r, salt(D.GROW_X, 0), params.growXSigmaPpm);
  return Math.max(params.growXMinPpm, Math.min(params.growXMaxPpm, x));
}

/** Best harvest window in seconds after ripening, for a plant that took `grow` seconds: max(20% of T, 180 min). */
export function harvestWindowSeconds(grow: number, params: Params = DEFAULT_PARAMS): number {
  return Math.max(floorDiv(grow * params.harvestWindowPct, 100), params.harvestWindowMinSeconds);
}

/**
 * Seconds until the plant is ready. `r` = rngOf(seed.rollId). `demoSpeed` divides the time
 * (60 = a minute per second); get it from getDemoSpeed() after mount. At least 1 second.
 */
export function growSeconds(seed: Seed, r: bigint, demoSpeed = 1, buffs: readonly BuffId[] = [], params: Params = DEFAULT_PARAMS): number {
  const base = baseGrowSeconds(seed.depth, params);
  const tonic = buffs.includes("growth_tonic") ? params.growthTonicPct : 100;
  const t = floorDiv(floorDiv(base * (100 - params.growPctPerV * seed.genes.V) * growFactorFp(r, params), 100 * FP) * tonic, 100);
  const speed = Math.max(1, Math.floor(demoSpeed));
  return Math.max(1, floorDiv(t, speed));
}
