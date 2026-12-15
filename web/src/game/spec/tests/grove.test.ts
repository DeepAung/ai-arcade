import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PARAMS, BASE_LINES, makeSeed, type Seed } from "../index.ts";
import {
  LOCAL_ROLLS,
  bestUntil,
  breedSeeds,
  buyBuff,
  buyStarter,
  clearPot,
  createGrove,
  fastGrow,
  harvestPot,
  lineName,
  loadGrove,
  nameLine,
  plantSeed,
  random256,
  sellToMerchant,
  setWeather,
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

test("breeding: the child goes to the bag, starting parents stay, a bred parent is used up; a discovery adds a line", () => {
  let g = createGrove(NOW);
  const same = breedSeeds(g, 1, 1, { rng: rev("same") });
  assert.equal(same.result.outcome, "same");
  assert.equal(same.state.seeds.length, 5, "apple x apple: both parents stay, one child arrives");
  assert.equal(same.newLineId, null);
  assert.equal(same.state.totalBreeds, 1);

  // Apple x Fig until a line is discovered.
  let done = breedSeeds(g, 1, 4, { rng: rev("b0") });
  for (let i = 1; !done.newLineId && i < 200; i++) done = breedSeeds(g, 1, 4, { rng: rev(`b${i}`) });
  assert.ok(done.newLineId, "a new pair discovers a line within 200 tries");
  const id = done.newLineId!;
  assert.ok(done.state.registry.lines[id], "the line is registered");
  assert.equal(lineName(done.state.registry, id), id, "unnamed lines show their id");
  const named = nameLine(done.state, id, "Dusk Pear");
  assert.equal(lineName(named.registry, id), "Dusk Pear");
  assert.equal(lineName(nameLine(done.state, id, "Super Extra Long Name That Will Not Fit").registry, id), "Super Extra", "clipped to 14 characters at a word");
  assert.equal(nameLine(done.state, id, "   "), done.state, "an empty name changes nothing");
  assert.equal(lineName(nameLine(done.state, id, "Supercalifragilistic").registry, id), "Supercalifragi", "no word to cut at: a hard cut at 14");
  const line9 = done.state.registry.lines[id];
  const names = suggestLineNames(done.state.registry, line9, ["Apple", "Nike Tree", "Dusk Pear", "dusk pear"]);
  assert.equal(names.length, 3);
  assert.equal(names[0], "Dusk Pear", "AI ideas first; taken names, brands and repeats are dropped");
  assert.ok(names.every((n) => n.length <= 14));
  assert.equal(nameLine(done.state, id, "apple"), done.state, "a name another line has is refused");
  assert.equal(nameLine(done.state, id, "Holy Shit"), done.state, "a blocked word is refused");
  assert.equal(nameLine(named, id, "Second Name"), named, "a name is permanent");
  assert.equal(lineName(g.registry, id), id, "the old state is not changed");

  // The bred child as a parent: used up by the breed.
  const childId = done.childId;
  const again = breedSeeds(done.state, childId, 2, { rng: rev("b-child") });
  assert.equal(again.state.seeds.some((s) => s.id === childId), false);
  assert.equal(again.state.seeds.some((s) => s.id === 2), true, "the pear starter stays");
  assert.throws(() => breedSeeds(done.state, childId, childId, { rng: rev(1) }), "one bred seed cannot be both parents");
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

test("First Finder: the first harvest of a discovered line confirms it, once; base lines have none", () => {
  let done = breedSeeds(createGrove(NOW), 1, 4, { rng: rev("b0") });
  for (let i = 1; !done.newLineId; i++) done = breedSeeds(createGrove(NOW), 1, 4, { rng: rev(`b${i}`) });
  const id = done.newLineId;
  assert.equal(done.state.registry.lines[id].finderConfirmed, undefined, "only reserved at the breed");
  const h = harvestPot(ripe(plant(done.state, done.childId)), 0, rev(1), 1, NOW)!;
  assert.equal(h.confirmedLine, id);
  assert.equal(h.state.registry.lines[id].finderConfirmed, true);
  const base = harvestPot(ripe(plant(done.state, 1)), 0, rev(1), 1, NOW)!;
  assert.equal(base.confirmedLine, null);
});

test("a v2 save keeps everything: fruit colours move to the new order, buffs and affixes start empty", () => {
  let done = breedSeeds(createGrove(NOW), 2, 3, { rng: rev("b0") }); // Pear x Plum
  for (let i = 1; !done.newLineId; i++) done = breedSeeds(createGrove(NOW), 2, 3, { rng: rev(`b${i}`) });
  const now3 = plant(done.state, 1);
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
