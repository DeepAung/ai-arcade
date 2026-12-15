import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PARAMS, BASE_LINES, makeSeed, pairLineId, type LineDef, type Seed } from "../index.ts";
import {
  LOCAL_ROLLS,
  bestUntil,
  awaitsName,
  canKeepSeed,
  buyBuff,
  buyStarter,
  clearPot,
  createGrove,
  crossInPot,
  fastGrow,
  harvestPot,
  keepSeed,
  lineName,
  loadGrove,
  nameLine,
  openPot,
  openRegistry,
  plantSeed,
  random256,
  sellToMerchant,
  setWeather,
  syncNames,
  suggestLineNames,
  takeTrophy,
  unlockPot,
  type BasketFruit,
  type GroveState,
} from "../../grove.ts";
import { line, rev } from "./helpers.ts";

const NOW = 1_000_000;
const plant = (g: GroveState, seedId: number, potId = 0, speed = 1) => plantSeed(g, seedId, potId, rev(`p${seedId}${potId}`), speed, NOW);
const ripe = (g: GroveState, potId = 0) => fastGrow(g, potId, NOW);
const cross = (g: GroveState, ids: [number, number], rng: bigint, potId = 0, shared?: LineDef) => crossInPot(g, ids, potId, { rng }, 1, NOW, [], shared);
/** Crosses two starters with one roll after the other until a new line comes out (or, with `made` false, until none does). */
function roll(g: GroveState, ids: [number, number], made = true, potId = 0): GroveState {
  for (let i = 0; i < 200; i++) {
    const next = cross(g, ids, rev(`b${i}`), potId);
    if (!g.registry.lines[next.pots[potId].plant!.seed.line] === made) return next;
  }
  throw new Error("no such roll within 200");
}
const OTHER = "0x9990000000000000000000000000000000000009";

test("a new grove: 4 starting seeds, 4 free pots, 450 coins; nothing is lost in a save/load round trip", () => {
  const g = createGrove(NOW);
  assert.deepEqual(g.seeds.map((s) => s.seed.line), ["apple", "pear", "plum", "fig"]);
  assert.ok(g.seeds.every((s) => s.seed.starter));
  assert.equal(g.pots.filter((p) => p.unlocked).length, 4);
  assert.equal(g.coins, 450);
  assert.deepEqual(loadGrove(JSON.stringify(g)), g);
  assert.equal(loadGrove('{"coins":450,"pots":[],"seeds":[]}'), null, "an old save (rev 1) is not a grove");
  assert.equal(loadGrove("nope"), null);
  // A save that names a line the registry lost would crash the art: start over instead.
  const orphan = { ...g, fruits: [{ id: 1, line: "ghost" }] };
  assert.equal(loadGrove(JSON.stringify(orphan)), null);
});

test("planting: a starting seed stays in the bag and is never used up; a bred seed becomes the plant", async () => {
  let g = plant(createGrove(NOW), 1);
  assert.equal(g.seeds.length, 4, "the starter is still in the bag");
  assert.equal(g.pots[0].plant?.seed.line, "apple");
  assert.equal(plant(g, 2).pots[0].plant?.seed.line, "apple", "an occupied pot is left alone");
  g = clearPot(g, 0);
  assert.equal(g.pots[0].plant, null);

  const bred: Seed = { ...makeSeed(line("apple")), starter: false };
  const withBred: GroveState = { ...g, seeds: [...g.seeds, { id: 99, seed: bred }] };
  const p = plant(withBred, 99, 1);
  assert.equal(p.seeds.some((s) => s.id === 99), false, "the bred seed left the bag");
  assert.equal(clearPot(p, 1), p, "a bred plant is not cleared for free");
  // A real random reveal is a 256-bit number, different each time.
  assert.notEqual(await LOCAL_ROLLS.plant(bred), random256());
});

test("crossing in a pot: the child is the plant, starting parents stay, a bred parent is used up", () => {
  const g = createGrove(NOW);
  const same = cross(g, [1, 1], rev("same"));
  assert.equal(same.pots[0].plant!.seed.line, "apple");
  assert.equal(same.pots[0].plant!.cross!.sealed, false, "apple x apple has nothing to hide");
  assert.deepEqual([same.seeds.length, same.totalBreeds], [4, 1]);
  assert.equal(cross(same, [1, 2], rev("busy")), same, "an occupied pot is left alone");
  assert.equal(crossInPot(g, [1, 2], 0, { rng: 1n }, 1, NOW, ["bloom_feed"]), g, "a buff you do not own crosses nothing");

  const bred: GroveState = { ...g, seeds: [...g.seeds, { id: 99, seed: { ...makeSeed(line("apple")), starter: false } }] };
  assert.deepEqual(cross(bred, [99, 2], rev("b")).seeds.map((x) => x.id), [1, 2, 3, 4]);
  assert.throws(() => cross(bred, [99, 99], rev(1)), "one bred seed cannot be both parents");
});

test("a sealed plant tells nothing: its line is hidden, the countdown is the longest one, it cannot be harvested", () => {
  const g = roll(createGrove(NOW), [1, 4]);
  const plant = g.pots[0].plant!;
  const id = plant.seed.line;
  assert.equal(plant.cross!.sealed, true);
  assert.equal(openRegistry(g.registry).lines[id], undefined, "not in the Codex, names or quests yet");
  assert.equal(openRegistry(createGrove(NOW).registry).lines.apple.id, "apple");
  for (const made of [true, false]) {
    const p = roll(createGrove(NOW), [1, 4], made).pots[0].plant!;
    assert.ok(p.cross!.sealed && p.readyAt <= p.cross!.latestAt, "ripe at the latest when the countdown ends");
  }
  assert.equal(harvestPot(ripe(g), 0, rev(1), 1, NOW), null, "open it first");
  const sealed = ripe(g);
  assert.equal(keepSeed(sealed, 0, NOW), sealed, "nor dug up");
  assert.equal(openPot(g, 0, NOW), null, "not ripe");
  assert.deepEqual(loadGrove(JSON.stringify(g)), g, "a reload keeps the secret");
});

test("opening a new line makes this player its First Finder, who names it; then the same pair always gives it", () => {
  const g = ripe(roll(createGrove(NOW), [1, 4]));
  const { state, lineId: id, outcome } = openPot(g, 0, NOW)!;
  assert.deepEqual([outcome, id, state.registry.lines[id].finderConfirmed], ["new", "(apple+fig)", true]);
  assert.equal(openPot(state, 0, NOW), null, "only once");
  assert.ok(awaitsName(state.registry.lines[id]));
  assert.equal(lineName(state.registry, id), id, "unnamed lines show their id");
  assert.equal(nameLine(g, id, "Too Early"), g, "no name before the reveal");

  const named = nameLine(state, id, "Dusk Pear");
  assert.equal(lineName(named.registry, id), "Dusk Pear");
  assert.equal(lineName(nameLine(state, id, "Super Extra Long Name That Will Not Fit").registry, id), "Super Extra", "clipped to 14 characters at a word");
  assert.equal(nameLine(state, id, "   "), state, "an empty name changes nothing");
  assert.equal(lineName(nameLine(state, id, "Supercalifragilistic").registry, id), "Supercalifragi", "no word to cut at: a hard cut at 14");
  const names = suggestLineNames(state.registry, state.registry.lines[id], ["Apple", "Nike Tree", "Dusk Pear", "dusk pear"]);
  assert.equal(names.length, 3);
  assert.equal(names[0], "Dusk Pear", "AI ideas first; taken names, brands and repeats are dropped");
  assert.ok(names.every((n) => n.length <= 14));
  assert.equal(nameLine(state, id, "apple"), state, "a name another line has is refused");
  assert.equal(nameLine(state, id, "Holy Shit"), state, "a blocked word is refused");
  assert.equal(nameLine(named, id, "Second Name"), named, "a name is permanent");

  const again = cross(named, [4, 1], rev("again"), 1);
  assert.deepEqual([again.pots[1].plant!.seed.line, again.pots[1].plant!.cross!.sealed], [id, false]);
});

test("a cross that makes no new line opens as a parent; a second pot with the same new line opens as known", () => {
  const dud = openPot(ripe(roll(createGrove(NOW), [1, 4], false)), 0, NOW)!;
  assert.equal(dud.outcome, "parent");
  assert.ok(["apple", "fig"].includes(dud.lineId));

  let g = ripe(cross(roll(createGrove(NOW), [1, 4]), [1, 4], rev("second"), 1), 1);
  assert.equal(g.pots[1].plant!.cross!.sealed, true, "the first one is still a secret, so this one is too");
  const second = openPot(g, 1, NOW)!;
  assert.equal(second.outcome, "new", "whichever pot is opened first is the discovery");
  g = ripe(second.state, 0);
  assert.equal(openPot(g, 0, NOW)!.outcome, "known");
});

test("fruit or seed: a crossed plant can be dug up as one seed until its first harvest", () => {
  const { state: g } = openPot(ripe(roll(createGrove(NOW), [1, 4])), 0, NOW)!;
  const plant = g.pots[0].plant!;
  assert.ok(canKeepSeed(plant));
  const kept = keepSeed(g, 0, NOW);
  assert.equal(kept.pots[0].plant, null);
  assert.deepEqual([kept.seeds.length, kept.seeds.at(-1)!.seed, kept.fruits.length], [5, plant.seed, 0]);
  assert.equal(cross(kept, [kept.seeds.at(-1)!.id, 2], rev("next")).seeds.length, 4, "and crossed again: gen 2");

  const picked = harvestPot(g, 0, rev("h"), 1, NOW)!.state;
  assert.ok(picked.fruits.length >= 1);
  assert.equal(keepSeed(picked, 0, NOW), picked);
  const evergreen = { ...g, pots: g.pots.map((p) => (p.id === 0 ? { ...p, plant: { ...plant, seed: { ...plant.seed, traits: ["evergreen"] } } } : p)) };
  const round2 = ripe(harvestPot(evergreen, 0, rev("h"), 1, NOW)!.state);
  assert.equal(canKeepSeed(round2.pots[0].plant!), false, "not both: after a harvest the seed is spent");
  const planted = ripe(plantSeed(createGrove(NOW), 1, 0, 1n, 1, NOW));
  assert.equal(keepSeed(planted, 0, NOW), planted, "a plant from a single seed is only for fruit");
});

test("two players, one new line: the one who is second on chain gets the same line, no name to pick, and a credit", () => {
  const id = pairLineId("apple", "fig");
  const mine = ripe(roll(createGrove(NOW), [1, 4]));
  const theirs: LineDef = { ...mine.registry.lines[id], name: "Figgy", w0g: 777, discoverer: OTHER };

  // Both crossed before either result was on chain; theirs settled first. I learn it at the reveal.
  const late = openPot(mine, 0, NOW, theirs)!;
  assert.equal(late.outcome, "taken");
  assert.deepEqual([lineName(late.state.registry, id), late.state.registry.lines[id].w0g], ["Figgy", 777], "one line, one definition");
  assert.equal(awaitsName(late.state.registry.lines[id]), false);
  assert.equal(nameLine(late.state, id, "My Name"), late.state);
  assert.ok(harvestPot(late.state, 0, rev(1), 1, NOW), "the plant is still mine");

  // They found it before I crossed: the recipe is the server's, so every roll gives their line.
  for (let i = 0; i < 20; i++) assert.equal(cross(createGrove(NOW), [1, 4], rev(i), 0, theirs).pots[0].plant!.seed.line, id);
  assert.equal(openPot(ripe(cross(createGrove(NOW), [1, 4], rev(0), 0, theirs)), 0, NOW, theirs)!.outcome, "taken");

  // They have not picked the name yet: mine fills in when they do, and nobody else is asked.
  const waiting = openPot(mine, 0, NOW, { ...theirs, name: id })!.state;
  assert.equal(lineName(waiting.registry, id), "Unnamed line");
  assert.equal(nameLine(waiting, id, "My Name"), waiting);
  assert.equal(syncNames(waiting, new Map([[id, { ...theirs, name: id }]])), waiting);
  assert.equal(lineName(syncNames(waiting, new Map([[id, theirs]])).registry, id), "Figgy");

  // A line I opened first in this browser stays mine here.
  const opened = openPot(mine, 0, NOW)!.state;
  assert.equal(syncNames(opened, new Map([[id, theirs]])), opened);
});

test("harvest: every plant gives 1 round (Evergreen 3) then the pot is empty; a starting seed stays in the bag to plant again", () => {
  let g = ripe(plant(createGrove(NOW), 1));
  for (let i = 0; i < 3; i++) {
    const h = harvestPot(g, 0, rev(`h${i}`), 1, NOW)!;
    assert.ok(h.fruits.length >= 1);
    assert.ok(h.fruits.every((f) => f.line === "apple" && f.price >= 0 && f.weightG > 0));
    assert.equal(h.seedReturned, false, "a starting seed never returns a seed");
    assert.equal(h.state.pots[0].plant, null, "one round: the pot is empty");
    g = ripe(plant(h.state, 1));
    assert.equal(g.seeds.length, 4, "the starter is never used up");
  }
  assert.equal(harvestPot(plant(createGrove(NOW), 1), 0, rev(1), 1, NOW), null, "not ready yet: nothing");

  const one: Seed = { ...makeSeed(line("apple")), starter: false };
  const three: Seed = { ...one, traits: ["evergreen"] };
  let b: GroveState = { ...createGrove(NOW), seeds: [{ id: 1, seed: one }, { id: 2, seed: three }] };
  b = plantSeed(b, 1, 0, rev("b1"), 1, NOW);
  b = plantSeed(b, 2, 1, rev("b2"), 1, NOW);
  let h = harvestPot(ripe(b), 0, rev("bh1"), 1, NOW)!;
  assert.equal(h.state.pots[0].plant, null, "one cycle, then used up");
  h = harvestPot(ripe(h.state, 1), 1, rev("bh2"), 1, NOW)!;
  assert.equal(h.state.pots[1].plant?.cycle, 1);
  h = harvestPot(ripe(h.state, 1), 1, rev("bh3"), 1, NOW)!;
  assert.equal(h.state.pots[1].plant?.cycle, 2);
  h = harvestPot(ripe(h.state, 1), 1, rev("bh4"), 1, NOW)!;
  assert.equal(h.state.pots[1].plant, null, "Evergreen: three cycles, then used up");
  assert.equal(h.state.totalHarvests, 4);
});

test("rounds: every round of a plant takes the same T, with its buffs", () => {
  let g: GroveState = { ...createGrove(NOW), seeds: [{ id: 1, seed: { ...makeSeed(line("apple")), traits: ["evergreen"] } }], buffs: { growth_tonic: 1, bloom_feed: 1, rich_compost: 0, lucky_charm: 0 } };
  const bare = plantSeed(g, 1, 0, rev("same-T"), 1, NOW).pots[0].plant!;
  g = plantSeed(g, 1, 0, rev("same-T"), 1, NOW, ["growth_tonic", "bloom_feed"]);
  const T = g.pots[0].plant!.readyAt - NOW;
  assert.ok(T < bare.readyAt - NOW, "Growth Tonic");
  assert.deepEqual(g.buffs, { growth_tonic: 0, bloom_feed: 0, rich_compost: 0, lucky_charm: 0 }, "the buffs are used up");
  let now = NOW + T;
  for (const round of [1, 2]) {
    const h = harvestPot(g, 0, rev(round), 1, now)!;
    assert.equal(h.fruits.length, 3, "B 5 gives 2, Bloom Feed +1");
    assert.equal(h.state.pots[0].plant!.readyAt - now, T, `round ${round + 1}`);
    g = h.state;
    now += T;
  }
  assert.equal(harvestPot(g, 0, rev(3), 1, now)!.state.pots[0].plant, null);
  assert.equal(plantSeed(createGrove(NOW), 1, 0, 1n, 1, NOW, ["bloom_feed"]).pots[0].plant, null, "a buff you do not own plants nothing");
  const bought = buyBuff(createGrove(NOW), "bloom_feed");
  assert.deepEqual([bought.coins, bought.buffs.bloom_feed], [410, 1]);
  const broke = { ...createGrove(NOW), coins: 39 };
  assert.equal(buyBuff(broke, "bloom_feed"), broke);
});

test("a harvest after the best window is late; right at its end it is not", () => {
  const g = plant(createGrove(NOW), 1);
  const p = g.pots[0].plant!;
  assert.equal(bestUntil(p), p.readyAt + 180 * 60_000);
  assert.equal(harvestPot(g, 0, rev("late"), 1, bestUntil(p))!.late, false);
  assert.equal(harvestPot(g, 0, rev("late"), 1, bestUntil(p) + 1)!.late, true);
});

test("a save from before crosses grew in pots: its lines were all seen, so they are found", () => {
  const g = openPot(ripe(roll(createGrove(NOW), [1, 4])), 0, NOW)!.state;
  const old = JSON.parse(JSON.stringify(keepSeed(g, 0, NOW)));
  delete old.registry.lines["(apple+fig)"].finderConfirmed;
  assert.equal(loadGrove(JSON.stringify(old))!.registry.lines["(apple+fig)"].finderConfirmed, true);
});

test("a v2 save keeps everything: fruit colours move to the new order, buffs and affixes start empty", () => {
  const opened = openPot(ripe(roll(createGrove(NOW), [2, 3])), 0, NOW)!.state; // Pear x Plum
  const now3 = plant(keepSeed(opened, 0, NOW), 1);
  // The same grove as v2 wrote it: Teal was fruit colour 6, everything from Blue on one higher; parts were 0..15.
  const was = (i: number) => (i === 11 ? 6 : i >= 6 ? i + 1 : i);
  const v2 = JSON.parse(JSON.stringify(now3));
  v2.v = 2;
  delete v2.buffs;
  delete v2.pots[0].plant.buffs;
  for (const l of Object.values<any>(v2.registry.lines)) {
    l.alleles[3] = l.alleles[3].map(was);
    l.signaturePart = 13;
  }
  v2.fruits = [{ id: 77, line: "apple", tier: "common", quality: "normal", weightG: 200, mutation: null, price: 5 }];
  const got = loadGrove(JSON.stringify(v2));
  assert.deepEqual(got, { ...now3, fruits: [{ ...v2.fruits[0], affixes: [] }] });
});

test("seed return: a bred plant returns a fresh seed on the 10% draw; a starting plant never does", () => {
  // Find a reveal that returns a seed: the draw is salt SEED_RETURN on a bred plant.
  let g: GroveState = { ...createGrove(NOW), seeds: [{ id: 1, seed: { ...makeSeed(line("apple")), starter: false, chain: { rollId: 1n, harvestsUsed: 0, parentA: 7, parentB: 8, cloneOf: 0, tokenId: 5 } } }] };
  g = plantSeed(g, 1, 0, rev("g1"), 1, NOW);
  let h = harvestPot(ripe(g), 0, rev(0), 1, NOW)!;
  for (let i = 1; !h.seedReturned && i < 400; i++) h = harvestPot(ripe(g), 0, rev(i), 1, NOW)!;
  assert.ok(h.seedReturned, "a 10% draw shows up within 400 reveals");
  const back = h.state.seeds.at(-1)!.seed;
  assert.equal(back.starter, false);
  assert.equal(back.chain, undefined, "the returned seed is a new seed, not the plant's token");
  assert.deepEqual([back.line, back.genes, back.traits], ["apple", g.pots[0].plant!.seed.genes, g.pots[0].plant!.seed.traits]);
  assert.equal(h.state.pots[0].plant, null, "one cycle without a cycle trait: the plant is used up");
});

test("selling: the merchant pays up to the cap; fruit above it stays and gets the Codex trophy once per line", () => {
  const cap = DEFAULT_PARAMS.merchantCapCoins;
  const f = (id: number, price: number, ln = "apple"): BasketFruit => ({ id, line: ln, tier: "rare", quality: "normal", weightG: 200, mutation: null, affixes: [], price });
  const g: GroveState = { ...createGrove(NOW), fruits: [f(1, 100), f(2, cap), f(3, cap + 1), f(4, 999_999), f(5, 5, "pear")] };
  const sold = sellToMerchant(g);
  assert.equal(sold.earned, 100 + cap + 5);
  assert.deepEqual(sold.state.fruits.map((x) => x.id), [3, 4]);
  assert.equal(sold.state.coins, g.coins + sold.earned);
  const t1 = takeTrophy(sold.state, 3);
  assert.equal(t1.coins, DEFAULT_PARAMS.codexTrophyCoins);
  assert.deepEqual(t1.state.fruits.map((x) => x.id), [4]);
  const t2 = takeTrophy(t1.state, 4);
  assert.equal(t2.coins, 0, "the apple trophy was taken already");
  assert.equal(t2.state, t1.state);
  assert.equal(sellToMerchant(sold.state).earned, 0);
});

test("weather: a rainbow that ends counts one event for plants still growing; pots and seeds can be bought", () => {
  let g = plant(createGrove(NOW), 1, 0);
  g = ripe(plant(g, 2, 1), 1);
  g = setWeather(g, "Rainbow", NOW);
  g = setWeather(g, "Rain", NOW + 1000);
  assert.equal(g.pots[0].plant?.rainbow, 1, "was growing: saw it");
  assert.equal(g.pots[1].plant?.rainbow, 0, "was ready: did not");
  assert.equal(g.weatherUntil, NOW + 1000 + 75_000);

  const poor = createGrove(NOW);
  assert.equal(unlockPot({ ...poor, coins: 10 }, 4).pots[4].unlocked, false, "not enough coins");
  const unlocked = unlockPot(poor, 4);
  assert.equal(unlocked.pots[4].unlocked, true);
  assert.equal(unlocked.coins, 450 - 150);
  assert.deepEqual(buyStarter(poor, "lemon").seeds.at(-1)?.seed, makeSeed(BASE_LINES.find((l) => l.id === "lemon")!));
  assert.equal(buyStarter({ ...poor, coins: 0 }, "lemon").seeds.length, 4);
  assert.equal(buyStarter(poor, "(apple+fig)").seeds.length, 4, "bred lines are not sold");
});
