// Public API of the Pixel Grove spec logic. Import from "@/game/spec".
export * from "./types.ts";
export * from "./config.ts";
export * from "./data.ts";
export { pick, pickN, salt, D, expFp, normalFp, logNormalFp, noiseMilli, Z_SCALE, FP } from "./rng.ts";
export {
  breed,
  makeSeed,
  expressLocus,
  expressSeed,
  lookName,
  cultivarCode,
  pairLineId,
  isKnownPair,
  registerLine,
  rollNewTrait,
} from "./breeding.ts";
export { growSeconds, baseGrowSeconds, growFactorFp } from "./growth.ts";
export { harvest, harvestCycles, fruitCount, fruitPrice, mutationChancePpm } from "./harvest.ts";
export { SEED_PRICES, BUFFS, BUFF_PRICES, seedPrice, sellOptions, auctionSettlement, type BuffId, type SellOptions, type SellContext } from "./economy.ts";
