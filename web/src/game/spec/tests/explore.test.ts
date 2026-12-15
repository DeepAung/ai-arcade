import test from "node:test";
import assert from "node:assert/strict";
import { baseRegistry, type LineDef, type Registry } from "../index.ts";
import { exploreMap, pathTo, sharedLines } from "../../explore.ts";

const ME = "0xAbC0000000000000000000000000000000000001";
const OTHER = "0x9990000000000000000000000000000000000009";
const base = baseRegistry();
/** A bred line for these tests: only id, parents, depth and the finder fields matter here. */
const bred = (id: string, parents: [string, string], depth: number, over: Partial<LineDef> = {}): LineDef => ({ ...base.lines.apple, id, name: id, isBase: false, parents, depth, signaturePart: 0, ...over });
const registry = (...lines: LineDef[]): Registry => ({ lines: { ...base.lines, ...Object.fromEntries(lines.map((l) => [l.id, l])) } });

const AF = "(apple+fig)";
const AFP = "(" + AF + "+pear)";

test("only the player's own lines are on the map: other players' finds stay hidden", () => {
  const chain = registry(bred("line-9", ["lemon", "peach"], 1, { discoverer: OTHER }));
  const map = exploreMap(base, chain, [], ME);
  assert.equal(map.nodes.size, 8);
  assert.equal(map.columns, 1);
  assert.ok([...map.nodes.values()].every((n) => n.founder === "base" && n.explored));
});

test("a browser line: reserved, then confirmed, and 'other' when somebody found the recipe on chain first", () => {
  const founder = (local: Registry, chain: Registry, wallet = ME) => exploreMap(local, chain, [], wallet).nodes.get(AF)!;
  assert.equal(founder(registry(bred(AF, ["apple", "fig"], 1)), base).founder, "reserved");
  const local = registry(bred(AF, ["apple", "fig"], 1, { finderConfirmed: true, name: "Mine" }));
  assert.equal(founder(local, base).founder, "confirmed");
  const taken = founder(local, registry(bred("line-9", ["apple", "fig"], 1, { discoverer: OTHER, finderConfirmed: true, name: "Theirs" })));
  assert.deepEqual([taken.founder, taken.finder, taken.explored, taken.name, taken.chainName], ["other", OTHER, true, "Mine", "Theirs"]);
  const own = registry(bred("line-9", ["apple", "fig"], 1, { discoverer: ME.toLowerCase(), finderConfirmed: true }));
  assert.equal(founder(local, own).founder, "confirmed", "my own wallet, whatever the letter case");
  assert.equal(founder(local, own, "").founder, "other", "without a wallet the app cannot know it is mine");
});

test("chain lines: what this wallet bred is explored also when it is not the founder; a parent it never bred is marked", () => {
  const chain = registry(bred("line-9", ["apple", "fig"], 1, { discoverer: OTHER, name: "Figgy" }), bred("line-10", ["pear", "line-9"], 2, { discoverer: OTHER }));
  const map = exploreMap(base, chain, ["line-10", "line-99"], ME);
  const top = map.nodes.get(AFP)!;
  assert.deepEqual([top.explored, top.founder, top.name], [true, "other", "Unnamed line"]);
  assert.deepEqual([...top.parents!].sort(), [AF, "pear"].sort());
  assert.equal(map.nodes.get(AF)!.explored, false);
  assert.deepEqual(map.nodes.get(AF)!.children, [AFP]);
});

test("the same recipe in the browser and on chain is one plant", () => {
  const local = registry(bred(AF, ["apple", "fig"], 1), bred(AFP, [AF, "pear"], 2));
  const chain = registry(bred("line-9", ["apple", "fig"], 1, { discoverer: ME }), bred("line-10", ["pear", "line-9"], 2, { discoverer: ME }));
  assert.equal(exploreMap(local, chain, ["line-9", "line-10"], ME).nodes.size, 10);
});

test("the path of a line is itself and all its ancestors", () => {
  const map = exploreMap(registry(bred(AF, ["apple", "fig"], 1), bred(AFP, [AF, "pear"], 2), bred("(lemon+peach)", ["lemon", "peach"], 1)), base, [], "");
  assert.deepEqual([...pathTo(map, AFP)].sort(), [AF, AFP, "apple", "fig", "pear"].sort());
  assert.deepEqual([...pathTo(map, "apple")], ["apple"]);
});

test("no two plants overlap and children stand to the right of both parents, also with all 28 base pairs", () => {
  const ids = Object.keys(base.lines);
  const lines: LineDef[] = [];
  ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => lines.push(bred(a < b ? `(${a}+${b})` : `(${b}+${a})`, a < b ? [a, b] : [b, a], 1))));
  lines.push(bred(AFP, [AF, "pear"], 2));
  const map = exploreMap(registry(...lines), base, [], "");
  const nodes = [...map.nodes.values()];
  assert.equal(nodes.length, 8 + 28 + 1);
  for (const n of nodes) {
    assert.ok(n.row >= 0 && n.row + 1 <= map.rows && n.column < map.columns);
    for (const m of nodes) if (m !== n && m.column === n.column) assert.ok(Math.abs(m.row - n.row) >= 1, `${m.key} and ${n.key}`);
    for (const p of n.parents ?? []) assert.ok(map.nodes.get(p)!.column < n.column);
  }
});

test("sharedLines: chain lines under the browser's ids; the finder is kept only when it is somebody else", () => {
  const chain = registry(bred("line-9", ["apple", "fig"], 1, { discoverer: OTHER, finderConfirmed: true, name: "Figgy" }), bred("line-10", ["pear", "line-9"], 2, { discoverer: ME }));
  const shared = sharedLines(chain, ME.toLowerCase());
  assert.deepEqual([...shared.keys()].sort(), [AF, AFP].sort(), "no base lines");
  const [theirs, mine] = [shared.get(AF)!, shared.get(AFP)!];
  assert.deepEqual([theirs.id, theirs.name, theirs.discoverer, theirs.finderConfirmed], [AF, "Figgy", OTHER, undefined]);
  assert.deepEqual([mine.id, mine.name, mine.discoverer, mine.parents], [AFP, AFP, undefined, [AF, "pear"]]);
  assert.equal(sharedLines(chain, "").get(AFP)!.discoverer, ME, "without a wallet the app cannot know it is mine");
});
