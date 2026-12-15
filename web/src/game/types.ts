export type Tier =
  | "Common"
  | "Uncommon"
  | "Rare"
  | "Epic"
  | "Legendary"
  | "Mythic";

export type ElementType =
  | "Sun"
  | "Moon"
  | "Forest"
  | "Frost"
  | "Ember"
  | "Cosmic";

export type WeatherType =
  | "Clear"
  | "Rain"
  | "Snow"
  | "Meteor"
  | "SolarFlare";

export type MutationType =
  | "None"
  | "Wet"
  | "Frozen"
  | "Starlit"
  | "Golden"
  | "Rainbow";

export type QualityStars = 1 | 2 | 3 | 4 | 5;

export type TraitRarity = "Common" | "Rare" | "Epic" | "Legendary";

export interface TraitDef {
  id: string;
  name: string;
  rarity: TraitRarity;
  bonusPct: number; // e.g., 5, 10, 20, 40 (total capped at 50)
  badgeColor: string;
  effectHint: string;
}

export interface SpeciesDef {
  id: string;
  name: string;
  rp: number;
  tier: Tier;
  element: ElementType;
  shopPrice?: number; // only Common seeds are sold in the seed shop
  canopyShape: "round" | "pine" | "palm" | "crystal" | "weeping" | "lotus";
  fruitShape: "berry" | "round" | "pear" | "star" | "spiky" | "pod";
  defaultLeaf: number;
  defaultFruit: number;
  originChain?: "KUB" | "Solana";
  lore: string;
}

export interface RecipeDef {
  parents: [string, string];
  result: string;
}

export interface ColorPalette {
  id: number;
  name: string;
  light: string;
  main: string;
  dark: string;
}

export interface SeedGenome {
  speciesId: string;
  v: number; // Vigor 0-10 (-3% grow time per pt)
  b: number; // Bounty 0-10 (+1 fruit per 5 pts, +0.03kg avg weight per pt)
  l: number; // Luster 0-10 (+4% quality upgrade chance per pt)
  leafColor: number; // 0-5
  fruitColor: number; // 0-5
  traits: string[]; // 0-2 trait IDs
  generation: number;
  parentSpecies?: [string, string];
  cultivarName?: string;
  heritageTokenId?: number; // set once minted on KUB Mainnet
  heritageTxHash?: string;
  solanaPassportTx?: string;
  originChain?: "KUB" | "Solana";
}

export interface SeedStack {
  key: string; // S:species|V|B|L|leaf|fruit|t1,t2 or H:<tokenId>
  genome: SeedGenome;
  count: number;
}

export interface PotState {
  id: number;
  unlocked: boolean;
  mode: "empty" | "growing" | "ready" | "withered";
  isHybrid: boolean;
  genome?: SeedGenome;
  refundSeed?: SeedGenome; // returned if splice withered at 25%
  recipeMatched?: boolean;
  spliceSucceeded?: boolean;
  plantedAt: number;
  durationMs: number;
  harvestsDone: number;
  maxHarvests: number;
  mutation: MutationType;
  witheredChecked?: boolean;
}

export interface HarvestedFruit {
  id: string;
  speciesId: string;
  tier: Tier;
  quality: QualityStars;
  mutation: MutationType;
  weightKg: number;
  traitBonusPct: number;
  sellValue: number;
  leafColor: number;
  fruitColor: number;
  traits: string[];
  cultivarName?: string;
  harvestedAt: number;
}

export interface DiscoveryRecord {
  key: string; // `${speciesId}::${primaryTrait || "base"}`
  speciesId: string;
  traitId?: string;
  cultivarName: string;
  discoveredAt: number;
  onChainTx?: string;
}

export interface PendingNaming {
  discoveryKey: string;
  speciesId: string;
  traitId?: string;
  genome: SeedGenome;
  suggestions: string[];
  loading: boolean;
  source?: "ai" | "local";
}

export interface HarvestToast {
  id: string;
  title: string;
  detail: string;
  tone: "good" | "rare" | "warn" | "chain";
}

export interface GameState {
  coins: number;
  unclaimedOnChainCoins: number;
  totalHarvests: number;
  totalSplices: number;
  arcadeMode: boolean; // true = fast 4-18s demo timers; false = spec timers
  weather: WeatherType;
  weatherUntil: number;
  pots: PotState[];
  seeds: SeedStack[];
  fruits: HarvestedFruit[];
  merchantSoldBySpecies: Record<string, number>;
  discoveries: Record<string, DiscoveryRecord>;
  discoveredRecipes: string[]; // sorted `a+b=result`
  heaviestFruitKg: number;
  heaviestFruitName: string;
  solanaUnlocked: boolean;
  solanaTxHistory: { sig: string; label: string; timestamp: number }[];
  kubTxHistory: { hash: string; label: string; timestamp: number }[];
  usdtSpentTotal: number;
}
