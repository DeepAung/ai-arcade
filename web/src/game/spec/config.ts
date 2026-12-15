// All tunable numbers live here (docs/PIXEL_GROVE_REQUIREMENTS.md, section 7). Everything is an integer so the same maths matches the contract.
// "Seasonal" values may change per season; the rest are fixed by the spec. Values the contract hardcodes are
// marked [chain]: changing them here makes the browser disagree with the chain.

export interface Params {
  // Breeding
  pDiscPermille: number; // [chain] new pair -> new line (0.4). A known recipe always gives its line (p_known = 1.0, no draw).
  mutationPermille: number; // [chain] per allele, only when a new line is created (1%)
  newTraitPermille: number; // new trait per breeding (3%)
  traitInheritPermille: number; // each parent trait passes on (50%)
  maxTraits: number;
  geneNoiseSigmaMilli: number; // eps ~ N(0, 0.8) -> 800
  rarityWeights: readonly [number, number, number, number]; // [chain] common, rare, epic, legendary (the draw max is their sum)
  signatureWeightMul: number; // signature traits weigh x3
  // Grow time
  growBaseSeconds: number; // 20 min
  growDepthMulNum: number; // 1.8 as 18/10
  growDepthMulDen: number;
  growCapSeconds: number; // 24 h
  growPctPerV: number; // 3% faster per V point
  growXSigmaPpm: number; // LogNormal(0, 0.15)
  growXMinPpm: number; // 0.75
  growXMaxPpm: number; // 1.5
  growthTonicPct: number; // Growth Tonic: grow time x0.8
  // Harvest
  fruitPerB: number; // 1 + floor(B/5)
  /** Chance to climb each tier step, permille. [OPEN] lower Legendary/Mythic odds are proposed: change them here. */
  tierStepPermille: readonly [number, number, number, number, number];
  /** Base price in coins per tier, Common..Mythic. */
  tierBasePrices: readonly [number, number, number, number, number, number];
  qualityBasePct: readonly [number, number, number, number, number]; // poor..iridium (sum 100)
  qualityStepPctPerL: number; // 4% per L
  richCompostPct: number; // Rich Compost: +10% chance to step quality up
  /** Best harvest window after ripening: max(20% of T, 180 min). Later = quality -1. */
  harvestWindowPct: number;
  harvestWindowMinSeconds: number;
  affixPct: number; // chance per fruit for each trait's affix
  luckyCharmAffixPct: number; // the same with Lucky Charm
  comboPct: number; // chance per fruit for a pair affix when the plant has both traits
  maxAffixes: number; // the highest bonuses are kept
  affixCapPct: number; // cap on the total affix price bonus
  weightSigmaPpm: number; // LogNormal(0, 0.25)
  weightPctPerB: number; // +3% per B
  baseW0g: number; // 0.2 kg
  /** Rev 2: starting (base) seeds are never used up, by planting or breeding. The lead may change this. */
  baseSeedsReusable: boolean;
  bredSeedReturnPct: number; // [chain] bred plant: chance per harvest cycle to return a seed (10%)
  /** Mutation chance in ppm: per fruit at harvest while that weather is active; rainbow = per event seen while growing. */
  mutationRatePpm: Readonly<Record<"wet" | "frozen" | "golden" | "starlit" | "rainbow", number>>;
  mutationBoostMul: number; // a boosting trait doubles the chance
  // Economy (Research Desk price brief, 15 Dec 2026; Block 4 numbers are [OPEN])
  /** Most the merchant pays for one fruit. Fruit worth more can only go to auction (or the Codex trophy). */
  merchantCapCoins: number;
  /** Auction fee in percent of the sale price; the fee is burned (a coin sink). */
  auctionFeePct: number;
  /** Flat Codex trophy buyout for a fruit above the merchant cap (plus a permanent Codex display). */
  codexTrophyCoins: number;
  // Goals (goals.ts): daily order board and login streak. Off chain, all seasonal.
  /** Orders per day: min..max (inclusive). */
  orderCount: readonly [number, number];
  /** Order reward in percent of the goods' merchant value: min..max (inclusive). Stardew pays 3x; brief: 2-3x. */
  orderRewardPct: readonly [number, number];
  /** Minimum tier asked: weights for Common, Uncommon, Rare. */
  orderTierWeights: readonly [number, number, number];
  /** Minimum quality asked: weights for Poor, Normal, Silver, Gold, Iridium. */
  orderQualityWeights: readonly [number, number, number, number, number];
  /** Fruit count asked, min..max, per minimum tier (Common, Uncommon, Rare). */
  orderFruitCount: readonly [readonly [number, number], readonly [number, number], readonly [number, number]];
  /** Login streak rewards for days 1..7 (day 7 is the capstone). A week = 120 (Bloom Feed at 40), under 2 base harvests (~130). */
  streakRewards: readonly { coins: number; items: readonly string[] }[];
  // Showcase fruit NFTs [LOCKED]. Only the browser demo (game/demo.ts) mints so far; a contract must read these too.
  nftCapPerLinePerSeason: Readonly<Record<"mythic" | "legendary", number>>;
  showcaseMintPerDay: number; // per player
  /** [OPEN] placeholders for the demo: the owner has not set these prices. */
  showcaseMintFeeCoins: number;
  contestEntryCoins: number;
  contestBurnPct: number; // part of the entry fees that is burned (doc: 10%)
}

export const DEFAULT_PARAMS: Params = {
  pDiscPermille: 400,
  mutationPermille: 10,
  newTraitPermille: 30,
  traitInheritPermille: 500,
  maxTraits: 2,
  geneNoiseSigmaMilli: 800,
  rarityWeights: [60, 30, 9, 1],
  signatureWeightMul: 3,
  growBaseSeconds: 1200,
  growDepthMulNum: 18,
  growDepthMulDen: 10,
  growCapSeconds: 86400,
  growPctPerV: 3,
  growXSigmaPpm: 150000,
  growXMinPpm: 750000,
  growXMaxPpm: 1500000,
  growthTonicPct: 80,
  fruitPerB: 5,
  tierStepPermille: [300, 300, 300, 300, 300],
  tierBasePrices: [5, 12, 40, 150, 600, 2500],
  qualityBasePct: [38, 32, 19, 9, 2],
  qualityStepPctPerL: 4,
  richCompostPct: 10,
  harvestWindowPct: 20,
  harvestWindowMinSeconds: 10800,
  affixPct: 25,
  luckyCharmAffixPct: 35,
  comboPct: 10,
  maxAffixes: 2,
  affixCapPct: 150,
  weightSigmaPpm: 250000,
  weightPctPerB: 3,
  baseW0g: 200,
  baseSeedsReusable: true,
  bredSeedReturnPct: 10,
  mutationRatePpm: { wet: 150000, frozen: 100000, golden: 50000, starlit: 30000, rainbow: 50000 },
  mutationBoostMul: 2,
  merchantCapCoins: 16000,
  auctionFeePct: 5,
  codexTrophyCoins: 25000,
  orderCount: [3, 5],
  orderRewardPct: [200, 300],
  orderTierWeights: [60, 30, 10],
  orderQualityWeights: [0, 40, 40, 20, 0],
  orderFruitCount: [[2, 4], [1, 2], [1, 1]],
  streakRewards: [
    { coins: 5, items: [] },
    { coins: 5, items: [] },
    { coins: 10, items: [] },
    { coins: 10, items: [] },
    { coins: 10, items: [] },
    { coins: 10, items: [] },
    { coins: 30, items: ["bloom_feed"] },
  ],
  nftCapPerLinePerSeason: { mythic: 10, legendary: 50 },
  showcaseMintPerDay: 1,
  showcaseMintFeeCoins: 100,
  contestEntryCoins: 20,
  contestBurnPct: 10,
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

function envDemoSpeed(): string | undefined {
  try {
    return process.env.NEXT_PUBLIC_DEMO_SPEED;
  } catch {
    return undefined;
  }
}

/**
 * Render-safe demo speed: the build-time env only (same on server and client, so no hydration mismatch).
 * Use it for the first render, then switch to getDemoSpeed() after mount.
 */
export function getInitialDemoSpeed(): number {
  return resolveDemoSpeed(null, envDemoSpeed());
}

/**
 * Demo speed with the browser URL (?demo=N) taken into account. It reads `location`, so call it AFTER mount
 * (in useEffect or an event handler), never during render: the server has no URL and React would report a
 * hydration mismatch. Example: `const [speed, setSpeed] = useState(getInitialDemoSpeed);
 * useEffect(() => setSpeed(getDemoSpeed()), []);`
 */
export function getDemoSpeed(): number {
  const search = typeof globalThis !== "undefined" && "location" in globalThis ? (globalThis as { location?: { search?: string } }).location?.search : undefined;
  return resolveDemoSpeed(search, envDemoSpeed());
}
