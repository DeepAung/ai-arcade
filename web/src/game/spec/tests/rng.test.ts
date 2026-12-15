import test from "node:test";
import assert from "node:assert/strict";
import { AbiCoder, encodeBytes32String, keccak256 } from "ethers";
import { D, expFp, FP, normalFp, pick, salt, Z_SCALE } from "../index.ts";
import { near, rev } from "./helpers.ts";

test("pick matches Solidity EntropyLib.pick (vectors produced by the real contract, solc 0.8.24 istanbul)", () => {
  const vectors: [bigint, bigint, bigint, bigint][] = [
    [12345n, 1n, 1000n, 379n],
    [2n ** 255n + 7n, 84083201n, 46n, 35n],
    [2n ** 256n - 1n, 100663298n, 2n ** 192n, 4650383445254263812770344294950805825571382425623174115261n],
    [0n, 0n, 100n, 96n],
  ];
  for (const [r, s, m, want] of vectors) assert.equal(pick(r, s, m), want);
  // salt layout used by the vectors above
  assert.equal(salt(5, 3, 2, 1), 84083201n);
  assert.equal(salt(6, 0, 0, 2), 100663298n);
});

test("pick equals keccak256(abi.encode(bytes32 tag, r, salt)) % max via the ABI coder", () => {
  const coder = AbiCoder.defaultAbiCoder();
  for (let i = 0; i < 20; i++) {
    const r = rev(i);
    const s = BigInt(i * 977);
    const h = BigInt(keccak256(coder.encode(["bytes32", "uint256", "uint256"], [encodeBytes32String("DurianEntropy.pick"), r, s])));
    assert.equal(pick(r, s, 1000n), h % 1000n);
  }
});

test("pick rejects max 0 and out of range r", () => {
  assert.throws(() => pick(1n, 1n, 0n));
  assert.throws(() => pick(2n ** 256n, 1n, 5n));
});

test("pick is uniform enough and independent per salt", () => {
  const counts = new Array(10).fill(0);
  for (let i = 0; i < 5000; i++) counts[Number(pick(rev("u"), BigInt(i), 10n))]++;
  for (const c of counts) near(c, 500, 80, "bucket");
  assert.notEqual(pick(rev(1), 1n, 1n << 64n), pick(rev(1), 2n, 1n << 64n));
});

test("salt keeps domains apart and rejects overflow", () => {
  assert.notEqual(salt(D.ALLELE, 1, 0), salt(D.GENE, 1, 0));
  assert.notEqual(salt(D.ALLELE, 1, 2), salt(D.ALLELE, 2, 1));
  assert.throws(() => salt(1, 256));
});

test("expFp tracks Math.exp within 1e-4 relative", () => {
  for (let x = -1_800_000; x <= 1_800_000; x += 37_000) {
    const want = Math.exp(x / FP);
    near(expFp(x) / FP / want, 1, 1e-4, `x=${x}`);
  }
  assert.equal(expFp(0), FP);
});

test("normalFp is a standard normal: mean 0, sd 1, max about 6 sigma", () => {
  const n = 4000;
  let sum = 0;
  let sq = 0;
  let max = 0;
  for (let i = 0; i < n; i++) {
    const z = normalFp(rev("n"), BigInt(i)) / Z_SCALE;
    sum += z;
    sq += z * z;
    max = Math.max(max, Math.abs(z));
  }
  near(sum / n, 0, 0.06, "mean");
  near(Math.sqrt(sq / n), 1, 0.05, "sd");
  assert.ok(max < 6.01);
});
