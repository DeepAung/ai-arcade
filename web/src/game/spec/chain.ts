// Chain adapters (contract interface rev 2). Build Registry lines and plants straight from the contract views:
//   game.lines(lineId) -> (parentA, parentB, depth, genotype, muV, muB, muL, h2, sig1, sig2, w0g, part, discoverer, discoveredAt, finderConfirmed, name)
//   nft.getSeed(tokenId) -> (line, v, b, l, trait1, trait2, harvestsUsed, parentA, parentB, cloneOf, rollId, breeder)
// Pass the ethers Result as is (named fields work) or a plain object with those names. Numbers may be bigint,
// number or decimal string.

import { BASE_LINES, LOCUS_COUNT, TRAITS } from "./data.ts";
import type { AllelePair, LineDef, Registry, Seed } from "./types.ts";

export type ChainNum = bigint | number | string;

export interface ChainLine {
  parentA: ChainNum;
  parentB: ChainNum;
  depth: ChainNum;
  genotype: ChainNum;
  muV: ChainNum;
  muB: ChainNum;
  muL: ChainNum;
  h2: ChainNum;
  sig1: ChainNum;
  sig2: ChainNum;
  w0g: ChainNum;
  part: ChainNum;
  discoverer?: string;
  discoveredAt?: ChainNum;
  finderConfirmed?: boolean;
  name?: string;
}

export interface ChainSeed {
  line: ChainNum;
  v: ChainNum;
  b: ChainNum;
  l: ChainNum;
  trait1: ChainNum;
  trait2: ChainNum;
  harvestsUsed: ChainNum;
  parentA: ChainNum;
  parentB: ChainNum;
  cloneOf: ChainNum;
  rollId: ChainNum;
  breeder?: string;
}

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

const num = (x: ChainNum): number => {
  const n = Number(BigInt(x));
  if (!Number.isSafeInteger(n)) throw new Error(`chain number out of range: ${x}`);
  return n;
};

/** Registry id of a chain line id: 1..8 are the base slugs (apple ... moon_lychee), others "line-<id>". */
export function chainLineKey(lineId: ChainNum): string {
  const n = num(lineId);
  if (n <= 0) throw new Error(`line id ${n} is not a line`);
  return n <= BASE_LINES.length ? BASE_LINES[n - 1].id : `line-${n}`;
}

/** Chain line id of a registry id (inverse of chainLineKey), or null for offline ids such as "(apple+fig)". */
export function chainLineId(key: string): number | null {
  const base = BASE_LINES.findIndex((l) => l.id === key);
  if (base >= 0) return base + 1;
  const m = /^line-(\d+)$/.exec(key);
  return m ? Number(m[1]) : null;
}

/** Trait id string of a chain trait id 1..22 (TRAITS order; Perennial 11, Evergreen 18). 0 = none. */
export function traitFromChain(id: ChainNum): string | null {
  const n = num(id);
  if (n === 0) return null;
  const t = TRAITS[n - 1];
  if (!t) throw new Error(`unknown chain trait id ${n}`);
  return t.id;
}

/** Chain trait id 1..22 of a trait id string. */
export function traitToChain(id: string): number {
  const i = TRAITS.findIndex((t) => t.id === id);
  if (i < 0) throw new Error(`unknown trait ${id}`);
  return i + 1;
}

/** alleleOf(genotype, locus, side) of the contract: nibble (locus * 2 + side), an index into LOCI[locus].alleles. */
export function alleleOf(genotype: ChainNum, locus: number, side: number): number {
  return Number((BigInt(genotype) >> BigInt(8 * locus + 4 * side)) & 0xfn);
}

/** The 5 allele pairs packed in a line genotype. */
export function decodeGenotype(genotype: ChainNum): AllelePair[] {
  const out: AllelePair[] = [];
  for (let l = 0; l < LOCUS_COUNT; l++) out.push([alleleOf(genotype, l, 0), alleleOf(genotype, l, 1)]);
  return out;
}

/** Packs 5 allele pairs the way the contract does (inverse of decodeGenotype). */
export function encodeGenotype(alleles: readonly AllelePair[]): bigint {
  let g = 0n;
  alleles.forEach(([a, b], l) => {
    if (a > 15 || b > 15 || a < 0 || b < 0) throw new Error("allele index must fit 4 bits");
    g |= (BigInt(a) | (BigInt(b) << 4n)) << BigInt(8 * l);
  });
  return g;
}

/** Builds a registry LineDef from game.lines(lineId). Base lines keep their slug id and soil. */
export function lineFromChain(lineId: ChainNum, s: ChainLine): LineDef {
  const id = chainLineKey(lineId);
  const depth = num(s.depth);
  const pa = num(s.parentA);
  const pb = num(s.parentB);
  const sigs = [traitFromChain(s.sig1), traitFromChain(s.sig2)].filter((x): x is string => x !== null);
  const base = depth === 0 ? BASE_LINES.find((l) => l.id === id) : undefined;
  const line: LineDef = {
    id,
    name: s.name && s.name.length > 0 ? s.name : id,
    isBase: depth === 0,
    depth,
    parents: pa === 0 || pb === 0 ? null : [chainLineKey(pa), chainLineKey(pb)],
    alleles: decodeGenotype(s.genotype),
    mu: { V: num(s.muV), B: num(s.muB), L: num(s.muL) },
    h2: num(s.h2),
    signatureTraits: sigs,
    w0g: num(s.w0g),
    signaturePart: depth === 0 ? null : num(s.part),
    chainId: num(lineId),
  };
  if (base?.soil) line.soil = base.soil;
  if (s.discoverer && s.discoverer !== ZERO_ADDRESS) line.discoverer = s.discoverer;
  if (s.discoveredAt !== undefined && num(s.discoveredAt) > 0) line.discoveredAt = num(s.discoveredAt);
  if (s.finderConfirmed) line.finderConfirmed = true;
  return line;
}

/**
 * Builds the plant from nft.getSeed(tokenId). The seed's line must be in `registry` (load it with lineFromChain
 * first): depth and parent lines come from it. Traits keep the chain slot order (trait1, trait2).
 */
export function seedFromChain(s: ChainSeed, registry: Registry, tokenId?: ChainNum): Seed {
  const lineKey = chainLineKey(s.line);
  const line = registry.lines[lineKey];
  if (!line) throw new Error(`line ${lineKey} missing from registry; load it with lineFromChain first`);
  const traits = [traitFromChain(s.trait1), traitFromChain(s.trait2)].filter((x): x is string => x !== null);
  const seed: Seed = {
    line: lineKey,
    depth: line.depth,
    parents: line.parents,
    genes: { V: num(s.v), B: num(s.b), L: num(s.l) },
    traits,
    // Only mintBaseSeed leaves both parents 0; a bred seed (or a returned copy of one) carries its parents.
    starter: num(s.parentA) === 0 && num(s.parentB) === 0,
    chain: {
      rollId: BigInt(s.rollId),
      harvestsUsed: num(s.harvestsUsed),
      parentA: num(s.parentA),
      parentB: num(s.parentB),
      cloneOf: num(s.cloneOf),
    },
  };
  if (tokenId !== undefined) seed.chain!.tokenId = num(tokenId);
  if (s.breeder && s.breeder !== ZERO_ADDRESS) seed.chain!.breeder = s.breeder;
  return seed;
}

/** A registry built from chain lines (pairs of [lineId, lines(lineId)]), e.g. ids 1..lineCount()-1. */
export function registryFromChain(entries: Iterable<readonly [ChainNum, ChainLine]>): Registry {
  const lines: Record<string, LineDef> = {};
  for (const [id, s] of entries) {
    const l = lineFromChain(id, s);
    if (!lines[l.id]) lines[l.id] = l; // never overwrite
  }
  return { lines };
}
