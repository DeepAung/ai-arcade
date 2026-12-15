// All tunable numbers live here. Everything is an integer so the same maths can move into Solidity.
// "Seasonal" values may change per season; the rest are fixed by the spec.

export interface Params {
  // Breeding
  pDiscPermille: number; // new pair -> new line (0.4)
  pKnownPermille: number; // known recipe -> its line (0.9)
  mutationPermille: number; // per allele received (1%)
  newTraitPermille: number; // new trait per breeding (3%)
  traitInheritPermille: number; // each parent trait passes on (50%)
  maxTraits: number;
  geneNoiseSigmaMilli: number; // eps ~ N(0, 0.8) -> 800
  rarityWeights: readonly [number, number, number, number]; // common, rare, epic, legendary (sum 100)
  signatureWeightMul: number; // signature traits weigh x3
  partLibrarySize: number; // signature part library for bred lines
  // Grow time
  growBaseSeconds: number; // 20 min
  growDepthMulNum: number; // 1.8 as 18/10
  growDepthMulDen: number;
  growCapSeconds: number; // 24 h
  growPctPerV: number; // 3% faster per V point
  growXSigmaPpm: number; // LogNormal(0, 0.15)
  growXMinPpm: number; // 0.75
  growXMaxPpm: number; // 1.5
  // Harvest
  fruitPerB: number; // 1 + floor(B/5)
  /** Chance to climb each tier step, permille. Last entry = Legendary -> Mythic (Mythic odds are still being researched). */
  tierStepPermille: readonly [number, number, number, number, number];
  /** Base price in coins per tier, Common..Mythic. Spec original: 5/12/40/150/600/2500. Default = Research Desk option B. */
  tierBasePrices: readonly [number, number, number, number, number, number];
  qualityBasePct: readonly [number, number, number, number, number]; // poor..iridium (sum 100)
  qualityStepPctPerL: number; // 4% per L
  weightSigmaPpm: number; // LogNormal(0, 0.25)
  weightPctPerB: number; // +3% per B
  baseW0g: number; // 0.2 kg
  baseSeedReturnPct: number;
  bredSeedReturnPct: number;
  /** Mutation chance per hour (rainbow: per event), in ppm. */
  mutationRatePpm: Readonly<Record<"wet" | "frozen" | "golden" | "starlit" | "rainbow", number>>;
  mutationBoostMul: number; // trait doubles the rate
  // Economy (Research Desk price brief, 15 Dec 2026; adopted by the team)
  /** Cap on the weight price factor W/W0, in percent (150 = x1.5). The weight itself is not capped. */
  weightPriceCapPct: number;
  /** Most the merchant pays for one fruit. Fruit worth more can only go to auction (or the Codex trophy). */
  merchantCapCoins: number;
  /** Auction fee in percent of the sale price; the fee is burned (a coin sink). */
  auctionFeePct: number;
  /** Flat Codex trophy buyout for a fruit above the merchant cap (plus a permanent Codex display). */
  codexTrophyCoins: number;
}

/** Price table from the first spec draft (Block 2), kept for reference and for switching back. */
export const SPEC_V1_TIER_PRICES = [5, 12, 40, 150, 600, 2500] as const;

export const DEFAULT_PARAMS: Params = {
  pDiscPermille: 400,
  pKnownPermille: 900,
  mutationPermille: 10,
  newTraitPermille: 30,
  traitInheritPermille: 500,
  maxTraits: 2,
  geneNoiseSigmaMilli: 800,
  rarityWeights: [60, 30, 9, 1],
  signatureWeightMul: 3,
  partLibrarySize: 16,
  growBaseSeconds: 1200,
  growDepthMulNum: 18,
  growDepthMulDen: 10,
  growCapSeconds: 86400,
  growPctPerV: 3,
  growXSigmaPpm: 150000,
  growXMinPpm: 750000,
  growXMaxPpm: 1500000,
  fruitPerB: 5,
  tierStepPermille: [300, 300, 300, 300, 300],
  /** Base price in coins per tier, Common..Mythic. Spec original: 5/12/40/150/600/2500. Default = Research Desk option B. */
  tierBasePrices: [5, 12, 40, 200, 900, 1600],
  qualityBasePct: [38, 32, 19, 9, 2],
  qualityStepPctPerL: 4,
  weightSigmaPpm: 250000,
  weightPctPerB: 3,
  baseW0g: 200,
  baseSeedReturnPct: 100,
  bredSeedReturnPct: 10,
  mutationRatePpm: { wet: 30000, frozen: 20000, golden: 10000, starlit: 20000, rainbow: 50000 },
  mutationBoostMul: 2,
  weightPriceCapPct: 150,
  merchantCapCoins: 16000,
  auctionFeePct: 5,
  codexTrophyCoins: 25000,
};

/** Highest accepted demo multiplier. */
export const MAX_DEMO_SPEED = 100000;

/**
 * Demo speed-up: 1 = real time, 60 = a 17 minute plant is ready in about 17 seconds.
 * The URL param (?demo=N) wins over NEXT_PUBLIC_DEMO_SPEED. Invalid values give 1.
 * Pure, so it can be tested: pass the search string and env value.
 */
export function resolveDemoSpeed(search?: string | null, envValue?: string | null): number {
  const parse = (v: string | null | undefined): number | null => {
    if (v == null || v.trim() === "" || !/^\d+$/.test(v.trim())) return null;
    const n = parseInt(v.trim(), 10);
    return n >= 1 ? Math.min(n, MAX_DEMO_SPEED) : null;
  };
  let fromUrl: string | null = null;
  if (search) {
    try {
      fromUrl = new URLSearchParams(search).get("demo");
    } catch {
      fromUrl = null;
    }
  }
  return parse(fromUrl) ?? parse(envValue) ?? 1;
}

/** Reads the browser URL and the build-time env. Call it where you plant. */
export function getDemoSpeed(): number {
  let env: string | undefined;
  try {
    env = process.env.NEXT_PUBLIC_DEMO_SPEED;
  } catch {
    env = undefined;
  }
  const search = typeof globalThis !== "undefined" && "location" in globalThis ? (globalThis as { location?: { search?: string } }).location?.search : undefined;
  return resolveDemoSpeed(search, env);
}
