// Public API of the Pixel Grove spec logic (docs/PIXEL_GROVE_REQUIREMENTS.md, Blocks 1-2). Import from "@/game/spec".
export * from "./types.ts";
export * from "./config.ts";
export * from "./data.ts";
export { pick, pickN, salt, D, expFp, normalFp, logNormalFp, noiseMilli, Z_SCALE, FP } from "./rng.ts";
export {
  breed,
  makeSeed,
  isSeedConsumed,
  expressLocus,
  expressLine,
  expressSeed,
  lookName,
  lookCode,
  cultivarCode,
  pairLineId,
  recipeKey,
  recipeLine,
  isKnownPair,
  registerLine,
  drawLineAlleles,
  signaturePartOf,
  rollNewTrait,
} from "./breeding.ts";
export {
  lineFromChain,
  seedFromChain,
  registryFromChain,
  chainLineKey,
  chainLineId,
  traitFromChain,
  traitToChain,
  alleleOf,
  decodeGenotype,
  encodeGenotype,
  type ChainLine,
  type ChainSeed,
  type ChainNum,
} from "./chain.ts";
export { growSeconds, harvestWindowSeconds, baseGrowSeconds, growFactorFp } from "./growth.ts";
export { harvest, harvestCycles, harvestsLeft, fruitCount, fruitPrice, rollAffixes, mutationChancePpm, fruitMutationChancePpm } from "./harvest.ts";
export { SEED_PRICES, BUFFS, BUFF_PRICES, seedPrice, sellOptions, auctionSettlement, type SellOptions, type SellContext } from "./economy.ts";
export {
  dayIndex,
  orderDaySeed,
  dailyOrders,
  orderMatches,
  fillOrder,
  claimStreak,
  streakStatus,
  streakWeekValue,
  NEW_STREAK,
  DEFAULT_TZ_OFFSET_MINUTES,
  type Order,
  type OrderOptions,
  type OrderFill,
  type StreakState,
  type StreakReward,
  type StreakClaim,
} from "./goals.ts";
