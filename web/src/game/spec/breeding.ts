// Block 1: breeding. Pure functions, no React, no I/O. Every random draw comes from the one uint256 `r`
// (see rng.ts for the salt of each draw).

import { DEFAULT_PARAMS, type Params } from "./config.ts";
import { LOCI, LOCUS_COUNT, RARITY_ORDER, TRAITS } from "./data.ts";
import { D, floorDiv, noiseMilli, pickN, salt } from "./rng.ts";
import type { AllelePair, BreedOutcome, BreedResult, Genes, LineDef, Look, Registry, Seed } from "./types.ts";

const RANK = { D: 0, I: 1, R: 2 } as const;
const GENE_KEYS = ["V", "B", "L"] as const;

/** Id of the line made by a pair: "(a+b)" with the two parent line ids sorted. Same pair, same id, both orders. */
export function pairLineId(lineA: string, lineB: string): string {
  return lineA <= lineB ? `(${lineA}+${lineB})` : `(${lineB}+${lineA})`;
}

/** The starting seed of a line: the true allele pairs and the line's mu genes, no traits. */
export function makeSeed(line: LineDef): Seed {
  if (!line.baseAlleles) throw new Error(`line ${line.id} has no base alleles; breed it instead`);
  return {
    line: line.id,
    depth: line.depth,
    parents: line.parents,
    alleles: line.baseAlleles,
    genes: { ...line.mu },
    traits: [],
  };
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

/** The 5 visible looks of a seed, in LOCI order (tree, leaf, fruitShape, fruitColor, pattern). */
export function expressSeed(seed: Seed): Look[] {
  return seed.alleles.map((pair, i) => expressLocus(i, pair));
}

/** Name of an expressed look, e.g. "Red" or "Olive/Purple" for two-tone. */
export function lookName(locusIndex: number, look: Look): string {
  const al = LOCI[locusIndex].alleles;
  return look.second === undefined ? al[look.allele].name : `${al[look.allele].name}/${al[look.second].name}`;
}

/**
 * Cultivar code = line + 5 expressed looks + traits (sorted). Hidden alleles are not part of it, so two plants
 * that look the same are the same cultivar. Example: "apple|round.leaf.round.red.plain|glossy+twin_fruit".
 */
export function cultivarCode(seed: Seed): string {
  const looks = expressSeed(seed).map((lk, i) => {
    const al = LOCI[i].alleles;
    return lk.second === undefined ? al[lk.allele].id : `${al[lk.allele].id}/${al[lk.second].id}`;
  });
  return `${seed.line}|${looks.join(".")}|${[...seed.traits].sort().join("+")}`;
}

/** True when this pair of lines already has a recipe. */
export function isKnownPair(registry: Registry, lineA: string, lineB: string): boolean {
  return registry.lines[pairLineId(lineA, lineB)] !== undefined;
}

/** Returns a copy of the registry with a discovered line added. */
export function registerLine(registry: Registry, line: LineDef): Registry {
  return { lines: { ...registry.lines, [line.id]: line } };
}

function roundHalfUpDiv(a: number, b: number): number {
  return floorDiv(2 * a + b, 2 * b);
}

function resolveLine(
  a: Seed,
  b: Seed,
  r: bigint,
  registry: Registry,
  params: Params,
): { lineId: string; outcome: BreedOutcome; isNew: boolean } {
  if (a.line === b.line) return { lineId: a.line, outcome: "same", isNew: false };
  const zId = pairLineId(a.line, b.line);
  const known = registry.lines[zId] !== undefined;
  const p = known ? params.pKnownPermille : params.pDiscPermille;
  const roll = pickN(r, salt(D.LINE, 0), 1000);
  if (roll < p) return { lineId: zId, outcome: known ? "known" : "discovered", isNew: !known };
  return pickN(r, salt(D.LINE, 1), 2) === 0
    ? { lineId: a.line, outcome: "parentA", isNew: false }
    : { lineId: b.line, outcome: "parentB", isNew: false };
}

function createLine(a: Seed, b: Seed, r: bigint, registry: Registry, params: Params): LineDef {
  const la = registry.lines[a.line];
  const lb = registry.lines[b.line];
  if (!la || !lb) throw new Error("parent line missing from registry");
  const mean = (x: number, y: number) => roundHalfUpDiv(x + y, 2);
  const mu: Genes = { V: mean(a.genes.V, b.genes.V), B: mean(a.genes.B, b.genes.B), L: mean(a.genes.L, b.genes.L) };
  const sigA = la.signatureTraits[pickN(r, salt(D.LINE_SIG, 0), la.signatureTraits.length)];
  const sigB = lb.signatureTraits[pickN(r, salt(D.LINE_SIG, 1), lb.signatureTraits.length)];
  const w0Mean = floorDiv(la.w0g + lb.w0g, 2);
  const w0g = floorDiv(w0Mean * (900 + pickN(r, salt(D.LINE_W0, 0), 201)), 1000);
  const id = pairLineId(a.line, b.line);
  return {
    id,
    name: id,
    isBase: false,
    depth: Math.max(la.depth, lb.depth) + 1,
    parents: a.line <= b.line ? [a.line, b.line] : [b.line, a.line],
    mu,
    h2: floorDiv(la.h2 + lb.h2, 2),
    signatureTraits: sigA === sigB ? [sigA] : [sigA, sigB],
    w0g,
    signaturePart: pickN(r, salt(D.LINE_PART, 0), params.partLibrarySize),
  };
}

function rollAlleles(a: Seed, b: Seed, r: bigint, params: Params): AllelePair[] {
  const out: AllelePair[] = [];
  for (let l = 0; l < LOCUS_COUNT; l++) {
    const n = LOCI[l].alleles.length;
    let fromA = a.alleles[l][pickN(r, salt(D.ALLELE, l, 0), 2)];
    let fromB = b.alleles[l][pickN(r, salt(D.ALLELE, l, 1), 2)];
    if (pickN(r, salt(D.ALLELE, l, 2), 1000) < params.mutationPermille) fromA = pickN(r, salt(D.ALLELE, l, 3), n);
    if (pickN(r, salt(D.ALLELE, l, 4), 1000) < params.mutationPermille) fromB = pickN(r, salt(D.ALLELE, l, 5), n);
    out.push([fromA, fromB]);
  }
  return out;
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

/** A brand-new trait: rarity first (60/30/9/1), then a trait inside it, signature traits x3. */
export function rollNewTrait(r: bigint, line: LineDef, params: Params): string {
  const tierRoll = pickN(r, salt(D.TRAIT_NEW, 1), 100);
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
 * Breeds two seeds with one reveal `r`. `registry` is the discovered-line list (base lines + recipes).
 * Does not change the registry: when `newLine` is set, store it with registerLine (on chain later).
 */
export function breed(
  parentA: Seed,
  parentB: Seed,
  r: bigint,
  registry: Registry,
  params: Params = DEFAULT_PARAMS,
): BreedResult {
  const { lineId, outcome, isNew } = resolveLine(parentA, parentB, r, registry, params);
  const newLine = isNew ? createLine(parentA, parentB, r, registry, params) : null;
  const line = newLine ?? registry.lines[lineId];
  if (!line) throw new Error(`line ${lineId} missing from registry`);
  const child: Seed = {
    line: line.id,
    depth: line.depth,
    parents: [parentA.line, parentB.line],
    alleles: rollAlleles(parentA, parentB, r, params),
    genes: rollGenes(parentA, parentB, line, r, params),
    traits: rollTraits(parentA, parentB, line, r, params),
  };
  return { child, outcome, newLine };
}
