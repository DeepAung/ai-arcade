// Block 1: breeding (docs/PIXEL_GROVE_REQUIREMENTS.md, section 2). Pure functions, no React, no I/O. Every random draw comes from the one uint256 `r`
// (see rng.ts for the salt of each draw). The chain (PixelGroveGameBase._applyBreed) settles a breed with the same
// draws; this file mirrors it so the browser can preview, test, and verify. After a real breed, read the child
// from the chain (seedFromChain / lineFromChain) instead of keeping genomes locally.
//
// Rev 2 rules:
// - Same line: that line. A pair with a recipe: its line, always (p_known = 1.0, no draw). A new pair: p_disc 0.4
//   creates a line, else 50/50 back to a parent line. With a chain verdict, the verdict decides (never re-derived).
// - Looks belong to the LINE, drawn once (Mendel from the parent LINES + 1% per allele mutation) when the line is
//   created, then locked. A registered line is never overwritten; later breeders get the stored line.
// - Child = line + numeric genes V/B/L + up to 2 traits.
// - Only a starting seed (mintBaseSeed; `starter`) is never used up. Every bred seed is, whatever its line.
// - Parent A/B is the call order of breed(seedA, seedB), exactly like the contract's draws. The recipe (line pair)
//   is order free: sorted line ids.

import { keccak256, toBeHex, toUtf8Bytes } from "ethers";
import { DEFAULT_PARAMS, type Params } from "./config.ts";
import { LOCI, LOCUS_COUNT, RARITY_ORDER, SIGNATURE_PARTS, TRAITS } from "./data.ts";
import { D, floorDiv, noiseMilli, pickN, salt } from "./rng.ts";
import type { AllelePair, BreedOutcome, BreedResult, BreedVerdict, Genes, LineDef, Look, Registry, Seed } from "./types.ts";

const RANK = { D: 0, I: 1, R: 2 } as const;
const GENE_KEYS = ["V", "B", "L"] as const;

/** Offline id of the line made by a pair: "(a+b)" with the two parent line ids sorted. Chain lines use chainLineKey. */
export function pairLineId(lineA: string, lineB: string): string {
  return lineA <= lineB ? `(${lineA}+${lineB})` : `(${lineB}+${lineA})`;
}

/** Sorted recipe key of a line pair, "a|b". Same in both orders. */
export function recipeKey(lineA: string, lineB: string): string {
  return lineA <= lineB ? `${lineA}|${lineB}` : `${lineB}|${lineA}`;
}

/** The line a pair of different lines already makes (by its sorted parents), or undefined. */
export function recipeLine(registry: Registry, lineA: string, lineB: string): LineDef | undefined {
  if (lineA === lineB) return undefined;
  const key = recipeKey(lineA, lineB);
  for (const l of Object.values(registry.lines)) if (l.parents && recipeKey(l.parents[0], l.parents[1]) === key) return l;
  return undefined;
}

/** True when this pair of different lines already has a recipe. */
export function isKnownPair(registry: Registry, lineA: string, lineB: string): boolean {
  return recipeLine(registry, lineA, lineB) !== undefined;
}

/**
 * Returns a registry with `line` added. Never overwrites: if the id, or a line with the same parent pair, is
 * already registered, the registry is returned unchanged (first discoverer wins, like the chain).
 */
export function registerLine(registry: Registry, line: LineDef): Registry {
  if (registry.lines[line.id]) return registry;
  if (line.parents && recipeLine(registry, line.parents[0], line.parents[1])) return registry;
  return { lines: { ...registry.lines, [line.id]: line } };
}

/** A starting seed of a base line: the line's centre genes and its FIRST signature trait (rev 2). */
export function makeSeed(line: LineDef): Seed {
  if (!line.isBase) throw new Error(`line ${line.id} is not a base line; breed it or read it from the chain`);
  return {
    line: line.id,
    depth: line.depth,
    parents: line.parents,
    genes: { ...line.mu },
    traits: line.signatureTraits.length > 0 ? [line.signatureTraits[0]] : [],
    starter: true,
  };
}

/**
 * Rev 2: only a starting seed is not used up, by planting or breeding (config flag). Every bred seed is used up,
 * also a fallback child that landed on a base line: it is a property of the seed, never of its line.
 */
export function isSeedConsumed(seed: Seed, params: Params = DEFAULT_PARAMS): boolean {
  return !(seed.starter && params.baseSeedsReusable);
}

/** What one locus shows for an allele pair: D > I > R; on a tie two-tone for colours, else the higher table entry. */
export function expressLocus(locusIndex: number, pair: AllelePair): Look {
  const locus = LOCI[locusIndex];
  const [x, y] = pair;
  if (x === y) return { allele: x };
  const rx = RANK[locus.alleles[x].dom];
  const ry = RANK[locus.alleles[y].dom];
  if (rx < ry) return { allele: x };
  if (ry < rx) return { allele: y };
  const hi = Math.min(x, y);
  const lo = Math.max(x, y);
  return locus.twoTone ? { allele: hi, second: lo } : { allele: hi };
}

/** The 5 visible looks of a line, in LOCI order (tree, leaf, fruitShape, fruitColor, pattern). */
export function expressLine(line: LineDef): Look[] {
  return line.alleles.map((pair, i) => expressLocus(i, pair));
}

/** The looks of a seed = the looks of its line (rev 2). */
export function expressSeed(seed: Seed, registry: Registry): Look[] {
  const line = registry.lines[seed.line];
  if (!line) throw new Error(`line ${seed.line} missing from registry`);
  return expressLine(line);
}

/** Name of an expressed look, e.g. "Red" or "Olive/Purple" for two-tone. */
export function lookName(locusIndex: number, look: Look): string {
  const al = LOCI[locusIndex].alleles;
  return look.second === undefined ? al[look.allele].name : `${al[look.allele].name}/${al[look.second].name}`;
}

/** Look code of a line, e.g. "round.lime/olive.round.red.plain" (sprite and palette key). */
export function lookCode(line: LineDef): string {
  return expressLine(line)
    .map((lk, i) => {
      const al = LOCI[i].alleles;
      return lk.second === undefined ? al[lk.allele].id : `${al[lk.allele].id}/${al[lk.second].id}`;
    })
    .join(".");
}

/**
 * Cultivar code = line + traits (sorted, so trait order never matters). Looks are the line's, so they are not part
 * of it. The Codex counts LINES only; this is for display and grouping. Example: "apple|glossy+twin_fruit".
 */
export function cultivarCode(seed: Seed): string {
  return `${seed.line}|${[...seed.traits].sort().join("+")}`;
}

function roundHalfUpDiv(a: number, b: number): number {
  return floorDiv(2 * a + b, 2 * b);
}

function lineOf(registry: Registry, id: string): LineDef {
  const l = registry.lines[id];
  if (!l) throw new Error(`line ${id} missing from registry`);
  return l;
}

interface Resolved {
  line: LineDef;
  outcome: BreedOutcome;
  newLine: LineDef | null;
}

/** Line verdict with no chain input: same line, recipe (always), or one p_disc draw with a 50/50 fallback. */
function resolveLocal(a: Seed, b: Seed, r: bigint, registry: Registry, params: Params): Resolved {
  if (a.line === b.line) return { line: lineOf(registry, a.line), outcome: "same", newLine: null };
  const known = recipeLine(registry, a.line, b.line);
  if (known) return { line: known, outcome: "known", newLine: null };
  if (pickN(r, salt(D.LINE, 0), 1000) < params.pDiscPermille) {
    const nl = createLine(a, b, r, pairLineId(a.line, b.line), registry, params);
    return { line: nl, outcome: "discovered", newLine: nl };
  }
  return pickN(r, salt(D.LINE, 1), 2) === 0
    ? { line: lineOf(registry, a.line), outcome: "parentA", newLine: null }
    : { line: lineOf(registry, b.line), outcome: "parentB", newLine: null };
}

/** Line verdict taken from the chain (BreedResolved.line / .known). Nothing about known/new is re-derived. */
function resolveVerdict(a: Seed, b: Seed, r: bigint, v: BreedVerdict, registry: Registry, params: Params): Resolved {
  if (v.known) return { line: lineOf(registry, v.line), outcome: a.line === b.line ? "same" : "known", newLine: null };
  if (v.line === a.line) return { line: lineOf(registry, a.line), outcome: "parentA", newLine: null };
  if (v.line === b.line) return { line: lineOf(registry, b.line), outcome: "parentB", newLine: null };
  // A discovery. If the line was already loaded from the chain, use the stored line (never overwrite it).
  const stored = registry.lines[v.line];
  if (stored) return { line: stored, outcome: "discovered", newLine: null };
  const nl = createLine(a, b, r, v.line, registry, params);
  return { line: nl, outcome: "discovered", newLine: nl };
}

/** Mendel once, at line creation: per locus one allele from each parent LINE (50/50), then 1% per allele mutation. */
export function drawLineAlleles(la: LineDef, lb: LineDef, r: bigint, params: Params = DEFAULT_PARAMS): AllelePair[] {
  const out: AllelePair[] = [];
  for (let l = 0; l < LOCUS_COUNT; l++) {
    const n = LOCI[l].alleles.length;
    let fromA = la.alleles[l][pickN(r, salt(D.ALLELE, l, 0), 2)];
    let fromB = lb.alleles[l][pickN(r, salt(D.ALLELE, l, 1), 2)];
    if (pickN(r, salt(D.ALLELE, l, 2), 1000) < params.mutationPermille) fromA = pickN(r, salt(D.ALLELE, l, 3), n);
    if (pickN(r, salt(D.ALLELE, l, 4), 1000) < params.mutationPermille) fromB = pickN(r, salt(D.ALLELE, l, 5), n);
    out.push([fromA, fromB]);
  }
  return out;
}

/**
 * Signature part = hash(recipe key) % 8. Chain lines hash the contract's pairKey (min id << 16 | max id) as one
 * 32-byte word, so both sides agree; offline lines have no chain id and hash the text key.
 */
export function signaturePartOf(la: LineDef, lb: LineDef): number {
  const key =
    la.chainId && lb.chainId
      ? toBeHex((BigInt(Math.min(la.chainId, lb.chainId)) << 16n) | BigInt(Math.max(la.chainId, lb.chainId)), 32)
      : toUtf8Bytes(recipeKey(la.id, lb.id));
  return Number(BigInt(keccak256(key)) % BigInt(SIGNATURE_PARTS.length));
}

function createLine(a: Seed, b: Seed, r: bigint, id: string, registry: Registry, params: Params): LineDef {
  const la = lineOf(registry, a.line);
  const lb = lineOf(registry, b.line);
  const mean = (x: number, y: number) => roundHalfUpDiv(x + y, 2);
  const mu: Genes = { V: mean(a.genes.V, b.genes.V), B: mean(a.genes.B, b.genes.B), L: mean(a.genes.L, b.genes.L) };
  const sigA = la.signatureTraits[pickN(r, salt(D.LINE_SIG, 0), la.signatureTraits.length)];
  const sigB = lb.signatureTraits[pickN(r, salt(D.LINE_SIG, 1), lb.signatureTraits.length)];
  const w0Mean = floorDiv(la.w0g + lb.w0g, 2);
  const w0g = floorDiv(w0Mean * (900 + pickN(r, salt(D.LINE_W0, 0), 201)), 1000);
  return {
    id,
    name: id,
    isBase: false,
    depth: Math.max(la.depth, lb.depth) + 1,
    parents: a.line <= b.line ? [a.line, b.line] : [b.line, a.line],
    alleles: drawLineAlleles(la, lb, r, params),
    mu,
    h2: roundHalfUpDiv(la.h2 + lb.h2, 20) * 10, // mean of the parents, rounded to 2 decimals
    signatureTraits: sigA === sigB ? [sigA] : [sigA, sigB],
    w0g,
    signaturePart: signaturePartOf(la, lb),
  };
}

/** g = round(mu + h2 * (parentMean - mu) + eps), eps ~ N(0, 0.8), clamped to 0..10. Integer maths in 1/1000. */
function rollGenes(a: Seed, b: Seed, line: LineDef, r: bigint, params: Params): Genes {
  const out: Genes = { V: 0, B: 0, L: 0 };
  GENE_KEYS.forEach((k, i) => {
    const mu = line.mu[k] * 1000;
    const parentMean = (a.genes[k] + b.genes[k]) * 500;
    const eps = noiseMilli(r, salt(D.GENE, i), params.geneNoiseSigmaMilli);
    const v = mu + floorDiv(line.h2 * (parentMean - mu), 1000) + eps;
    out[k] = Math.max(0, Math.min(10, floorDiv(v + 500, 1000)));
  });
  return out;
}

/** A brand-new trait: rarity first (60/30/9/1; the draw max is the weight sum), then a trait inside it, signature x3. */
export function rollNewTrait(r: bigint, line: LineDef, params: Params): string {
  const weightSum = params.rarityWeights.reduce((s, w) => s + w, 0);
  const tierRoll = pickN(r, salt(D.TRAIT_NEW, 1), weightSum);
  let acc = 0;
  let rarityIdx = RARITY_ORDER.length - 1;
  for (let i = 0; i < params.rarityWeights.length; i++) {
    acc += params.rarityWeights[i];
    if (tierRoll < acc) {
      rarityIdx = i;
      break;
    }
  }
  const pool = TRAITS.filter((x) => x.rarity === RARITY_ORDER[rarityIdx]);
  const weight = (id: string) => (line.signatureTraits.includes(id) ? params.signatureWeightMul : 1);
  const total = pool.reduce((s, x) => s + weight(x.id), 0);
  let w = pickN(r, salt(D.TRAIT_NEW, 2), total);
  for (const x of pool) {
    w -= weight(x.id);
    if (w < 0) return x.id;
  }
  return pool[pool.length - 1].id;
}

function rollTraits(a: Seed, b: Seed, line: LineDef, r: bigint, params: Params): string[] {
  const list: string[] = [];
  const add = (id: string) => {
    if (!list.includes(id)) list.push(id);
  };
  [a, b].forEach((parent, p) => {
    parent.traits.forEach((id, slot) => {
      if (pickN(r, salt(D.TRAIT_INH, p, slot), 1000) < params.traitInheritPermille) add(id);
    });
  });
  if (pickN(r, salt(D.TRAIT_NEW, 0), 1000) < params.newTraitPermille) add(rollNewTrait(r, line, params));
  for (let it = 0; list.length > params.maxTraits; it++) {
    list.splice(pickN(r, salt(D.TRAIT_TRIM, it), list.length), 1);
  }
  return list;
}

/**
 * Breeds two seeds with one reveal `r` (parent order = call order of the contract's breed(seedA, seedB)).
 * Pass the chain's `verdict` (BreedResolved.line as a registry id, BreedResolved.known) to take the chain's
 * decision; without it the rules decide locally (offline demo, tests). Does not change the registry: when
 * `newLine` is set, store it with registerLine.
 */
export function breed(
  parentA: Seed,
  parentB: Seed,
  r: bigint,
  registry: Registry,
  params: Params = DEFAULT_PARAMS,
  verdict?: BreedVerdict,
): BreedResult {
  const { line, outcome, newLine } = verdict
    ? resolveVerdict(parentA, parentB, r, verdict, registry, params)
    : resolveLocal(parentA, parentB, r, registry, params);
  const child: Seed = {
    line: line.id,
    depth: line.depth,
    parents: line.parents,
    genes: rollGenes(parentA, parentB, line, r, params),
    traits: rollTraits(parentA, parentB, line, r, params),
    starter: false,
  };
  return { child, outcome, newLine };
}
