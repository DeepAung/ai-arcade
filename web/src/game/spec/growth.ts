// Grow time: T = min(20 min x 1.8^depth, 24 h) x (1 - 0.03 V) x X, X ~ LogNormal(0, 0.15) clamped, / demo speed.
// The chain does not gate grow time. X comes from r = rngOf(seed.rollId) + cycle (0, 1, 2), so every cycle of a
// plant has its own countdown and anyone can recompute it from the chain.

import { DEFAULT_PARAMS, type Params } from "./config.ts";
import { D, FP, addMod256, floorDiv, logNormalFp, salt } from "./rng.ts";
import type { Seed } from "./types.ts";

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

/** The grow-time reveal of one cycle: (rngOf(seed.rollId) + cycle) mod 2^256. cycle = seed.harvestsUsed (0, 1, 2). */
export function growRng(seedRollRng: bigint, cycle: number): bigint {
  if (!Number.isInteger(cycle) || cycle < 0) throw new Error("cycle must be a whole number >= 0");
  return addMod256(seedRollRng, cycle);
}

/**
 * Seconds until the plant is ready. `r` = growRng(rngOf(seed.rollId), cycle). `demoSpeed` divides the time
 * (60 = a minute per second); get it from getDemoSpeed() after mount. At least 1 second.
 */
export function growSeconds(seed: Seed, r: bigint, demoSpeed = 1, params: Params = DEFAULT_PARAMS): number {
  const base = baseGrowSeconds(seed.depth, params);
  const t = floorDiv(base * (100 - params.growPctPerV * seed.genes.V) * growFactorFp(r, params), 100 * FP);
  const speed = Math.max(1, Math.floor(demoSpeed));
  return Math.max(1, floorDiv(t, speed));
}
