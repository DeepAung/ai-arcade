import { id } from "ethers";
import { BASE_LINES, baseRegistry, makeSeed, type LineDef, type Registry, type Seed } from "../index.ts";

/** Deterministic reveal number i (a stand-in for a Durian Entropy roll). */
export function rev(i: number | string): bigint {
  return BigInt(id(`pixel-grove-test-${i}`));
}

export const REG = baseRegistry();
export const line = (lineId: string): LineDef => BASE_LINES.find((l) => l.id === lineId)!;
export const seedOf = (lineId: string): Seed => makeSeed(line(lineId));
export const ZERO_MUT = { mutationPermille: 0 };

export function near(actual: number, expected: number, tol: number, msg = ""): void {
  if (Math.abs(actual - expected) > tol) throw new Error(`${msg} expected ${expected} +- ${tol}, got ${actual}`);
}

/** A registry with one extra bred line built from `base` (for harvest and growth tests). */
export function withBredLine(id: string, base = "apple", over: Partial<LineDef> = {}): Registry {
  return { lines: { ...REG.lines, [id]: { ...line(base), id, name: id, isBase: false, depth: 1, parents: ["apple", "fig"], ...over } } };
}
