// Pixel Grove spec types (Block 1 breeding + Block 2 harvest). Pure data, no React.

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
export type TierId = "common" | "uncommon" | "rare" | "epic" | "legendary" | "mythic";
export type QualityId = "poor" | "normal" | "silver" | "gold" | "iridium";

export interface TraitDef {
  id: string;
  name: string;
  rarity: Rarity;
  /** Harvest cycles this trait grants (Perennial 2, Evergreen 3). */
  cycles?: number;
  /** Mutation whose rate doubles when the plant has this trait. */
  mutationBoost?: MutationId;
  /** Affix this trait unlocks (Affixes are OUT of today's slice; name kept for later). */
  affix: string;
}

export interface Genes {
  V: number;
  B: number;
  L: number;
}

/** One allele pair per locus; each value is an index into LOCI[locus].alleles. */
export type AllelePair = readonly [number, number];

/** A seed or a plant: the same genome. Hidden alleles are in `alleles`. */
export interface Seed {
  line: string;
  depth: number;
  parents: readonly [string, string] | null;
  /** 5 loci, in LOCI order: tree, leaf, fruitShape, fruitColor, pattern. */
  alleles: readonly AllelePair[];
  genes: Genes;
  /** At most 2 trait ids. */
  traits: readonly string[];
}

export interface LineDef {
  /** Base lines use the slug (apple). Bred lines use "(a+b)" of the sorted parent line ids. */
  id: string;
  /** Display name. Bred lines are named by AI once, outside this module; defaults to the id. */
  name: string;
  isBase: boolean;
  depth: number;
  parents: readonly [string, string] | null;
  /** Gene centre mu for V/B/L. */
  mu: Genes;
  /** Heritability h² in permille (700 = 0.7). */
  h2: number;
  /** Signature traits (weight x3 when a new trait rolls). */
  signatureTraits: readonly string[];
  soil?: string;
  /** Base fruit weight W0 in grams. */
  w0g: number;
  /** Signature visual part picked from the pair hash (bred lines only). */
  signaturePart?: number;
  /** Base lines only: the true allele pairs of the starting seed. */
  baseAlleles?: readonly AllelePair[];
}

/** The discovered-line list (on-chain later). Base lines plus every discovered recipe. */
export interface Registry {
  lines: Readonly<Record<string, LineDef>>;
}

/** What one locus shows. `second` is set only for two-tone leaf/fruit colour. */
export interface Look {
  allele: number;
  second?: number;
}

export type BreedOutcome = "same" | "discovered" | "known" | "parentA" | "parentB";

export interface BreedResult {
  child: Seed;
  outcome: BreedOutcome;
  /** Set only when this pairing discovered a new line (add it with registerLine). */
  newLine: LineDef | null;
}

/** Hours (events for rainbow) the plant spent in each condition while growing. */
export type WeatherHours = Partial<Record<MutationId, number>>;

export interface Fruit {
  tier: TierId;
  quality: QualityId;
  weightG: number;
  mutation: MutationId | null;
  /** Coins, integer. */
  price: number;
}

export interface HarvestResult {
  fruits: Fruit[];
  /** True when a seed of this plant's line is returned this cycle. */
  seedReturned: boolean;
  /** Total harvest cycles this plant gives (1-3). */
  cycles: number;
}
