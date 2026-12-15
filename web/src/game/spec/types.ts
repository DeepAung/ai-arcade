// Pixel Grove spec types (Block 1 breeding + Block 2 harvest, spec rev 2). Pure data, no React.

export type Dominance = "D" | "I" | "R";

export interface AlleleDef {
  id: string;
  name: string;
  dom: Dominance;
}

export type LocusId = "tree" | "leaf" | "fruitShape" | "fruitColor" | "pattern";

export interface LocusDef {
  id: LocusId;
  name: string;
  /** Leaf and fruit colour show two tones when two different alleles tie on dominance. */
  twoTone: boolean;
  alleles: readonly AlleleDef[];
}

export type Rarity = "common" | "rare" | "epic" | "legendary";
export type MutationId = "wet" | "frozen" | "golden" | "starlit" | "rainbow";
export type WeatherMutationId = Exclude<MutationId, "rainbow">;
export type TierId = "common" | "uncommon" | "rare" | "epic" | "legendary" | "mythic";
export type BuffId = "growth_tonic" | "bloom_feed" | "rich_compost" | "lucky_charm";
export type QualityId = "poor" | "normal" | "silver" | "gold" | "iridium";

export interface TraitDef {
  id: string;
  name: string;
  rarity: Rarity;
  /** Harvest cycles this trait grants (Perennial 2, Evergreen 3). */
  cycles?: number;
  /** Mutation whose chance doubles when the plant has this trait. */
  mutationBoost?: MutationId;
  /** Affix this trait unlocks on its fruit, and its price bonus in percent. */
  affix: string;
  affixPct: number;
}

export interface Genes {
  V: number;
  B: number;
  L: number;
}

/** One allele pair per locus; each value is an index into LOCI[locus].alleles. */
export type AllelePair = readonly [number, number];

/** Chain bookkeeping of a seed NFT (getSeed). Absent for seeds made locally (tests, offline demo). */
export interface SeedChainInfo {
  tokenId?: number;
  /** The roll that minted this seed (0 for minted starting seeds). Grow time uses rngOf(rollId). */
  rollId: bigint;
  /** Harvest cycles already used (the chain records it for bred plants only, also on a base line). */
  harvestsUsed: number;
  /** Parent token ids (0 for starting seeds: the chain's mark of a seed that is never used up). */
  parentA: number;
  parentB: number;
  /** Token id this seed was returned from (0 if none). */
  cloneOf: number;
  breeder?: string;
}

/**
 * A seed or a plant (the same thing). Rev 2: looks belong to the LINE (LineDef.alleles), so a seed has no alleles;
 * plants of one line differ only by V/B/L and up to 2 traits.
 */
export interface Seed {
  line: string;
  depth: number;
  /** The line's parent lines (sorted), null for base lines. */
  parents: readonly [string, string] | null;
  genes: Genes;
  /** At most 2 trait ids, in chain slot order (trait1, trait2). Breeding draws use the slot, nothing else does. */
  traits: readonly string[];
  /** True for a starting seed (mintBaseSeed, makeSeed). Only a starting seed is never used up; absent or false = a bred seed. */
  starter?: boolean;
  chain?: SeedChainInfo;
}

export interface LineDef {
  /** Base lines use the slug (apple). Chain lines use chainLineKey(n) ("line-9"); offline discoveries "(a+b)". */
  id: string;
  /** Display name. Bred lines are named once by the discoverer (nameLine); defaults to the id. */
  name: string;
  isBase: boolean;
  depth: number;
  /** Sorted parent line ids, null for base lines. */
  parents: readonly [string, string] | null;
  /** The line's locked allele pairs, 5 loci in LOCI order. Every plant of the line shows these looks. */
  alleles: readonly AllelePair[];
  /** Gene centre mu for V/B/L. */
  mu: Genes;
  /** Heritability h² in permille (700 = 0.7). */
  h2: number;
  /** Signature traits (weight x3 when a new trait rolls). Base seeds carry the FIRST one. */
  signatureTraits: readonly string[];
  soil?: string;
  /** Base fruit weight W0 in grams. */
  w0g: number;
  /** Index into SIGNATURE_PARTS (hash of the parent pair), null for base lines. */
  signaturePart: number | null;
  /** On-chain line id (1..8 = base lines in data.ts order). */
  chainId?: number;
  discoverer?: string;
  /** Unix seconds. */
  discoveredAt?: number;
  /** First Finder is reserved at the breed. Confirmed when the ripe cross is opened (browser) or first harvested (contract). */
  finderConfirmed?: boolean;
}

/** The discovered-line list (the chain's `lines`). Base lines plus every discovered line. */
export interface Registry {
  lines: Readonly<Record<string, LineDef>>;
}

/** What one locus shows. `second` is set only for two-tone leaf/fruit colour. */
export interface Look {
  allele: number;
  second?: number;
}

export type BreedOutcome = "same" | "discovered" | "known" | "parentA" | "parentB";

/** The contract's verdict from BreedResolved: the child's line and whether the pair resolved without a draw. */
export interface BreedVerdict {
  /** Registry id of the child's line (use chainLineKey(event.line)). */
  line: string;
  known: boolean;
}

export interface BreedResult {
  child: Seed;
  outcome: BreedOutcome;
  /** Set only when this breed created a line that was not in the registry (add it with registerLine). */
  newLine: LineDef | null;
}

/**
 * Weather active at the moment of harvest. Wet/Frozen/Golden/Starlit roll per fruit when active.
 * `rainbow` = rainbow events the plant saw while growing (5% each).
 */
export interface HarvestWeather {
  wet?: boolean;
  frozen?: boolean;
  golden?: boolean;
  starlit?: boolean;
  rainbow?: number;
}

/** What the player did for this harvest: the buffs on the plant, and whether it was picked after the best window. */
export interface HarvestCare {
  buffs?: readonly BuffId[];
  late?: boolean;
}

export interface Fruit {
  /** Line of the plant that gave this fruit. */
  line: string;
  tier: TierId;
  quality: QualityId;
  weightG: number;
  mutation: MutationId | null;
  /** Affix names, highest bonus first (at most 2). */
  affixes: readonly string[];
  /** Coins, integer. */
  price: number;
}

export interface HarvestResult {
  fruits: Fruit[];
  /** True when the chain mints a returned seed this cycle (bred plants only, 10%; never a starting seed). Mirrors HarvestResolved.seedReturned != 0. */
  seedReturned: boolean;
  /** Harvest cycles one planting gives (1-3). */
  cycles: number;
}
