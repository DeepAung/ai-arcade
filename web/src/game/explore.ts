// The player's exploration map: every line they bred, joined to the two lines it came from. Pure, for CodexMap.tsx.
// It merges the browser grove with the lines this wallet bred on chain. A recipe is the same line on both sides, so
// lines match by recipe; the first wallet to breed it on chain is its founder, everyone else still explored it.

import { pairLineId, type LineDef, type Registry } from "./spec/index.ts";

/** confirmed / reserved = this player is (or will be, after one harvest on chain) the First Finder; other = someone else is. */
export type Founder = "base" | "confirmed" | "reserved" | "other";

export interface ExploreNode {
  /** Recipe id: a base slug, or "(a+b)" of the parents' recipe ids. */
  key: string;
  line: LineDef;
  name: string;
  parents: readonly [string, string] | null;
  children: string[];
  /** False for a line on the way that the player never bred (its seed was bought, for example). */
  explored: boolean;
  founder: Founder;
  /** Wallet of the First Finder on chain, when it is somebody else. */
  finder?: string;
  /** Name on chain, when it differs from the one shown. */
  chainName?: string;
  /** Column = generation; row in node heights, can be a fraction. */
  column: number;
  row: number;
}

export interface ExploreMap {
  nodes: ReadonlyMap<string, ExploreNode>;
  columns: number;
  rows: number;
}

/** Recipe id of every line in a registry. Chain ids ("line-9") and browser ids ("(apple+fig)") meet here. */
function recipeIds(registry: Registry): Map<string, string> {
  const ids = new Map<string, string>();
  const idOf = (id: string): string => {
    let key = ids.get(id);
    if (key === undefined) {
      const parents = registry.lines[id]?.parents;
      key = parents ? pairLineId(idOf(parents[0]), idOf(parents[1])) : id;
      ids.set(id, key);
    }
    return key;
  };
  Object.keys(registry.lines).forEach(idOf);
  return ids;
}

const named = (line: LineDef | undefined): string | undefined => (line && line.name !== line.id ? line.name : undefined);

/**
 * Chain lines by recipe id, written the way the browser grove writes its lines. `discoverer` stays only when it is
 * somebody else, so the grove can tell "another player has this line" from "this is mine".
 */
export function sharedLines(chain: Registry, wallet: string): Map<string, LineDef> {
  const ids = recipeIds(chain);
  const out = new Map<string, LineDef>();
  for (const [id, key] of ids) {
    const line = chain.lines[id];
    if (line.isBase || !line.parents) continue;
    const [a, b] = line.parents.map((p) => ids.get(p)!).sort();
    const mine = wallet !== "" && line.discoverer?.toLowerCase() === wallet.toLowerCase();
    out.set(key, { ...line, id: key, name: named(line) ?? key, parents: [a, b], discoverer: mine ? undefined : line.discoverer, finderConfirmed: undefined });
  }
  return out;
}

/**
 * @param local the browser grove's registry: every bred line in it is the player's own find
 * @param chain all lines on chain, from everybody
 * @param bredOnChain chain line ids this wallet bred (useGroveChain().bredLines)
 */
export function exploreMap(local: Registry, chain: Registry, bredOnChain: readonly string[], wallet: string): ExploreMap {
  const localLines = new Map([...recipeIds(local)].map(([id, key]) => [key, local.lines[id]]));
  const chainIds = recipeIds(chain);
  const chainLines = new Map([...chainIds].map(([id, key]) => [key, chain.lines[id]]));
  const me = wallet.toLowerCase();

  const explored = new Set(localLines.keys());
  for (const id of bredOnChain) if (chainIds.has(id)) explored.add(chainIds.get(id)!);
  if (me) for (const [key, l] of chainLines) if (l.discoverer?.toLowerCase() === me) explored.add(key);

  const nodes = new Map<string, ExploreNode>();
  const add = (key: string): void => {
    if (nodes.has(key)) return;
    const mine = localLines.get(key);
    const onChain = chainLines.get(key);
    const line = mine ?? onChain;
    if (!line) return;
    const ids = mine ? null : chainIds;
    const parents = line.parents ? ([ids?.get(line.parents[0]) ?? line.parents[0], ids?.get(line.parents[1]) ?? line.parents[1]] as const) : null;
    parents?.forEach(add);
    const found = onChain?.discoverer;
    const founder: Founder = line.isBase ? "base" : found && found.toLowerCase() !== me ? "other" : (found ? onChain : mine)?.finderConfirmed ? "confirmed" : "reserved";
    const name = named(mine) ?? named(onChain) ?? "Unnamed line";
    const chainName = named(onChain);
    nodes.set(key, {
      key,
      line,
      name: line.isBase ? line.name : name,
      parents,
      children: [],
      explored: explored.has(key),
      founder,
      finder: founder === "other" ? found : undefined,
      chainName: chainName !== name && !line.isBase ? chainName : undefined,
      column: line.depth,
      row: 0,
    });
    parents?.forEach((p) => nodes.get(p)?.children.push(key));
  };
  explored.forEach(add);

  // Base lines from the top; every later line next to the middle of its parents, pushed down where it would overlap.
  let rows = 0;
  const columns = Math.max(0, ...[...nodes.values()].map((n) => n.column)) + 1;
  for (let c = 0; c < columns; c++) {
    const wanted = (n: ExploreNode) => (n.parents ? (nodes.get(n.parents[0])!.row + nodes.get(n.parents[1])!.row) / 2 : 0);
    const column = [...nodes.values()].filter((n) => n.column === c).map((n) => ({ n, at: wanted(n) }));
    if (c > 0) column.sort((a, b) => a.at - b.at || (a.n.key < b.n.key ? -1 : 1));
    let free = 0;
    for (const { n, at } of column) {
      n.row = Math.max(free, at);
      free = n.row + 1;
      rows = Math.max(rows, free);
    }
  }
  return { nodes, columns, rows };
}

/** A line and everything it was bred from, back to the base lines: the path that unlocked it. */
export function pathTo(map: ExploreMap, key: string): Set<string> {
  const path = new Set<string>();
  const walk = (k: string) => {
    if (path.has(k)) return;
    path.add(k);
    map.nodes.get(k)?.parents?.forEach(walk);
  };
  walk(key);
  return path;
}
