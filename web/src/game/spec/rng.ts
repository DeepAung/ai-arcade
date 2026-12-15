// RNG that ports to Solidity. One 256-bit reveal `r` (one Durian Entropy roll) drives every draw.
// There is NO state: each draw is keccak256(abi.encode("DurianEntropy.pick", r, salt)) % max,
// the exact scheme of EntropyLib.pick(r, salt, max). One roll per breed and one per harvest (the contract stores
// it in rngOf(rollId)). Grow time reuses the roll that minted the seed: r = rngOf(seed.rollId) + cycle (see growth.ts).
// Domains 1-9 and 15 are drawn ON CHAIN by PixelGroveGameBase (same salts); the browser mirrors them.
// Domains 10-14 are browser-only (grow time, fruit). Domain 16 is off-chain only (daily order board, day seed).
//
// Salt layout (uint256): salt = (domain << 24) | (i << 16) | (j << 8) | k, each of i,j,k < 256.
// Solidity: uint256 salt = (uint256(domain) << 24) | (uint256(i) << 16) | (uint256(j) << 8) | k;
//
//  domain  name          i              j            k   draw (max)
//  1       LINE          0              -            -   line outcome roll (1000)
//                        1              -            -   parent A or B when falling back (2)
//  2       LINE_SIG      0 / 1          -            -   signature trait from parent A / B line (n traits)
//  3       LINE_W0       0              -            -   new line W0 factor 900..1100 (201)
//  4       LINE_PART     0              -            -   signature part from pair hash (library size)
//  5       ALLELE        locus 0..4     0            -   side taken from parent A's LINE (2); new line only
//                                       1            -   side taken from parent B's LINE (2)
//                                       2            -   mutation roll, allele from A (1000)
//                                       3            -   mutation target, allele from A (n alleles)
//                                       4            -   mutation roll, allele from B (1000)
//                                       5            -   mutation target, allele from B (n alleles)
//  6       GENE          0=V 1=B 2=L    -            -   N(0,0.8) noise, 192 bit draw (see normalFp)
//  7       TRAIT_INH     parent 0/1     slot 0/1     -   inherit this parent trait (1000)
//  8       TRAIT_NEW     0              -            -   new trait roll (1000)
//                        1              -            -   rarity tier (sum of rarity weights = 100)
//                        2              -            -   trait inside tier (weighted, signature x3)
//                                                            parent A/B = CALL order of breed(seedA, seedB), like the chain
//  9       TRAIT_TRIM    iteration      -            -   index to drop while > 2 traits (current length)
// 10       GROW_X        0              -            -   LogNormal(0,0.15) grow-time factor, 192 bit (r = seed roll + cycle)
// 11       FRUIT_TIER    fruit          step 0..4    -   climb to the next tier (1000)
// 12       FRUIT_QUAL    fruit          0            -   base quality roll (100)
//                                       1            -   L step-up roll (100)
// 13       FRUIT_WEIGHT  fruit          -            -   LogNormal(0,0.25) weight factor, 192 bit
// 14       FRUIT_MUT     fruit          mutation 0..4 -  mutation roll (1000000), weather active at harvest
// 15       SEED_RETURN   0              -            -   seed back this cycle (100), bred lines only
// 16       ORDER         order 0..4     field        -   daily order board (off chain, r = day seed)
//
// Normal draw (Irwin-Hall): v = pick(r, salt, 2^192); 12 chunks of 16 bits (chunk k = (v >> 16k) & 0xffff);
// sum S of the 12 chunks has mean 393210 and sd ~65536; z (in 1/131072 of a sigma) = 2*S - 786420.
// Log-normal: exp(sigma * z) with expFp (range reduction by 16, Taylor 6 terms, 4 squarings), all 1e6 fixed point.

import { concat, encodeBytes32String, keccak256, toBeHex } from "ethers";

export const D = {
  LINE: 1,
  LINE_SIG: 2,
  LINE_W0: 3,
  LINE_PART: 4,
  ALLELE: 5,
  GENE: 6,
  TRAIT_INH: 7,
  TRAIT_NEW: 8,
  TRAIT_TRIM: 9,
  GROW_X: 10,
  FRUIT_TIER: 11,
  FRUIT_QUAL: 12,
  FRUIT_WEIGHT: 13,
  FRUIT_MUT: 14,
  SEED_RETURN: 15,
  ORDER: 16,
} as const;

/** bytes32("DurianEntropy.pick"): left aligned, zero padded, like the Solidity constant. */
const D_PICK = encodeBytes32String("DurianEntropy.pick");

export const MASK_256 = (1n << 256n) - 1n;
export const Z_SCALE = 131072; // normal z fixed point: 1.0 sigma = 131072
export const FP = 1_000_000; // 1e6 fixed point for exp

export function salt(domain: number, i = 0, j = 0, k = 0): bigint {
  if (i > 255 || j > 255 || k > 255) throw new Error("salt index out of range");
  return (BigInt(domain) << 24n) | (BigInt(i) << 16n) | (BigInt(j) << 8n) | BigInt(k);
}

/** EntropyLib.pick(r, salt, max): a value in [0, max). */
export function pick(r: bigint, s: bigint, max: bigint | number): bigint {
  const m = BigInt(max);
  if (m <= 0n) throw new Error("max=0");
  if (r < 0n || r > MASK_256) throw new Error("r must be a uint256");
  const h = keccak256(concat([D_PICK, toBeHex(r, 32), toBeHex(s, 32)]));
  return BigInt(h) % m;
}

/** (a + b) mod 2^256, like an unchecked uint256 add. */
export function addMod256(a: bigint, b: bigint | number): bigint {
  return (a + BigInt(b)) & MASK_256;
}

/** pick() for small ranges, as a number. */
export function pickN(r: bigint, s: bigint, max: number): number {
  return Number(pick(r, s, max));
}

/** Floor division on integers (rounds toward minus infinity, like a careful Solidity int256 helper). */
export function floorDiv(a: number, b: number): number {
  return Math.floor(a / b);
}

/** Rounds a/b to the nearest integer, halves up. */
export function roundDiv(a: number, b: number): number {
  return Math.floor((2 * a + b) / (2 * b));
}

/** A standard normal draw as z * 131072 (about +-6 sigma at most). One keccak. */
export function normalFp(r: bigint, s: bigint): number {
  const v = pick(r, s, 1n << 192n);
  let sum = 0;
  for (let k = 0n; k < 12n; k++) sum += Number((v >> (16n * k)) & 0xffffn);
  return 2 * sum - 786420;
}

/** exp(x / 1e6) * 1e6 for small |x| (relative error below 3e-5 for |x| <= 1.8e6). Rounds to nearest at every step. */
export function expFp(x: number): number {
  const y = roundDiv(x, 16);
  let term = FP;
  let sum = FP;
  for (let k = 1; k <= 6; k++) {
    term = roundDiv(term * y, FP * k);
    sum += term;
  }
  for (let n = 0; n < 4; n++) sum = roundDiv(sum * sum, FP);
  return sum;
}

/** N(0, sigma) in 1/1000 units, sigma given in 1/1000. */
export function noiseMilli(r: bigint, s: bigint, sigmaMilli: number): number {
  return floorDiv(normalFp(r, s) * sigmaMilli, Z_SCALE);
}

/** LogNormal(0, sigma) as 1e6 fixed point (1.0 = 1_000_000), sigma given in ppm. */
export function logNormalFp(r: bigint, s: bigint, sigmaPpm: number): number {
  return expFp(floorDiv(normalFp(r, s) * sigmaPpm, Z_SCALE));
}
