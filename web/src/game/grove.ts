// Local grove: the browser game on spec rev 2 rules. Pure functions over one immutable GroveState, so the
// components only call them. Rules, odds and prices come from ./spec; nothing is re-derived here.
//
// The one seam to the chain is RollSource. The demo rolls a local 256-bit number; the chain layer (web/src/lib/kub)
// returns the stored rngOf(rollId) instead and, for a breed, the chain's own verdict. The same functions then
// recompute exactly what the contract settled.

import {
  DEFAULT_PARAMS,
  LOCI,
  baseRegistry,
  breed,
  expressLine,
  harvest,
  harvestCycles,
  isSeedConsumed,
  makeSeed,
  registerLine,
  seedPrice,
  sellOptions,
  growRng,
  growSeconds,
  type BreedResult,
  type BreedVerdict,
  type Fruit,
  type LineDef,
  type Registry,
  type Seed,
} from "./spec/index.ts";

export type Weather = "Clear" | "Rain" | "Snow" | "Golden" | "Meteor" | "Rainbow";

/** Demo weather rotation (Block 4 does not fix weather timing yet): one draw when the current weather ends. */
const WEATHER_POOL: readonly Weather[] = ["Clear", "Clear", "Clear", "Clear", "Rain", "Rain", "Snow", "Golden", "Meteor", "Rainbow"];
export const WEATHER_MS = 75_000;

/** Pot unlock prices in coins, by pot index. The first four pots are free. */
export const POT_COSTS = [0, 0, 0, 0, 150, 300, 600, 1200];
export const START_COINS = 450;
const STARTER_LINES = ["apple", "pear", "plum", "fig"];
export const STORAGE_KEY = "pixel-grove:v2";
/** Line names are 1-14 characters on chain (nameLine). */
export const MAX_LINE_NAME = 14;

export interface OwnedSeed {
  id: number;
  seed: Seed;
}

export interface PlantPot {
  /** The seed that was planted. A starting seed also stays in the bag (it is never used up). */
  seed: Seed;
  /** Hex reveal the countdown is computed from: growSeconds(seed, growRng(growRoll, cycle)). */
  growRoll: string;
  /** Harvest cycles already used (bred plants 1-3; starting seeds always 0, like the chain). */
  cycle: number;
  plantedAt: number;
  readyAt: number;
  /** Rainbow events seen while this cycle was growing (5% each at harvest). */
  rainbow: number;
}

export interface Pot {
  id: number;
  unlocked: boolean;
  plant: PlantPot | null;
}

export interface BasketFruit extends Fruit {
  id: number;
}

export interface GroveState {
  v: 2;
  /** Every line the grove knows: the 8 base lines plus each discovered one, with its name. */
  registry: Registry;
  seeds: OwnedSeed[];
  pots: Pot[];
  fruits: BasketFruit[];
  coins: number;
  totalHarvests: number;
  totalBreeds: number;
  heaviestG: number;
  heaviestName: string;
  weather: Weather;
  weatherUntil: number;
  nextId: number;
  /** Lines whose Codex trophy was taken (once per line). */
  codexTrophies: string[];
  // Chain bookkeeping, read by the wallet panel.
  unclaimedOnChainCoins: number;
  kubTxHistory: { hash: string; label: string; timestamp: number }[];
  solanaTxHistory: { sig: string; label: string; timestamp: number }[];
}

export function createGrove(now = Date.now()): GroveState {
  const registry = baseRegistry();
  return {
    v: 2,
    registry,
    seeds: STARTER_LINES.map((id, i) => ({ id: i + 1, seed: makeSeed(registry.lines[id]) })),
    pots: POT_COSTS.map((cost, id) => ({ id, unlocked: cost === 0, plant: null })),
    fruits: [],
    coins: START_COINS,
    totalHarvests: 0,
    totalBreeds: 0,
    heaviestG: 0,
    heaviestName: "",
    weather: "Clear",
    weatherUntil: now + WEATHER_MS,
    nextId: STARTER_LINES.length + 1,
    codexTrophies: [],
    unclaimedOnChainCoins: 0,
    kubTxHistory: [],
    solanaTxHistory: [],
  };
}

/** A saved grove, or null when there is none, it is from another rules version, or it names a line the registry lost. */
export function loadGrove(raw: string | null): GroveState | null {
  try {
    const parsed = raw ? (JSON.parse(raw) as GroveState) : null;
    if (!parsed || parsed.v !== 2 || !parsed.registry?.lines || !Array.isArray(parsed.pots) || !Array.isArray(parsed.seeds) || !Array.isArray(parsed.fruits)) return null;
    const lines = [
      ...parsed.seeds.map((s) => s.seed.line),
      ...parsed.pots.flatMap((p) => (p.plant ? [p.plant.seed.line] : [])),
      ...parsed.fruits.map((f) => f.line),
    ];
    if (!lines.every((line) => parsed.registry.lines[line])) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * The one seam to the chain. The demo rolls locally; a chain implementation sends the transaction, waits for the
 * resolved event and returns rngOf(rollId) (and BreedResolved's verdict), so nothing else in the game changes.
 */
export interface RollSource {
  breed(a: Seed, b: Seed): Promise<{ rng: bigint; verdict?: BreedVerdict }>;
  harvest(seed: Seed): Promise<{ rng: bigint }>;
  /** The roll that minted the seed: grow time is computed from rngOf(seed.rollId). */
  plant(seed: Seed): Promise<bigint>;
}

/** A local stand-in for a Durian Entropy reveal. */
export function random256(): bigint {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return BigInt("0x" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(""));
}

export const LOCAL_ROLLS: RollSource = {
  breed: async () => ({ rng: random256() }),
  harvest: async () => ({ rng: random256() }),
  plant: async () => random256(),
};

const hex = (r: bigint) => "0x" + r.toString(16);
const replacePot = (state: GroveState, potId: number, plant: PlantPot | null): Pot[] =>
  state.pots.map((p) => (p.id === potId ? { ...p, plant } : p));

function newPlant(seed: Seed, growRoll: string, cycle: number, demoSpeed: number, now: number): PlantPot {
  const plant: PlantPot = { seed, growRoll, cycle, plantedAt: now, readyAt: 0, rainbow: 0 };
  plant.readyAt = now + growSeconds(seed, growRng(BigInt(growRoll), cycle), demoSpeed) * 1000;
  return plant;
}

/** True while a bred plant still has a cycle left after the one it is on. */
const growsAgain = (plant: PlantPot): boolean =>
  !isSeedConsumed(plant.seed) || harvestCycles(plant.seed.traits) - plant.cycle > 1;

/** Plants a seed. A starting seed stays in the bag; a bred seed becomes the plant and is used up with it. */
export function plantSeed(state: GroveState, seedId: number, potId: number, growRoll: bigint, demoSpeed: number, now: number): GroveState {
  const owned = state.seeds.find((s) => s.id === seedId);
  const pot = state.pots.find((p) => p.id === potId);
  if (!owned || !pot || !pot.unlocked || pot.plant) return state;
  return {
    ...state,
    seeds: isSeedConsumed(owned.seed) ? state.seeds.filter((s) => s.id !== seedId) : state.seeds,
    pots: replacePot(state, potId, newPlant(owned.seed, hex(growRoll), 0, demoSpeed, now)),
  };
}

/** Empties a pot that holds a starting seed (the seed is still in the bag). */
export function clearPot(state: GroveState, potId: number): GroveState {
  const pot = state.pots.find((p) => p.id === potId);
  if (!pot?.plant || isSeedConsumed(pot.plant.seed)) return state;
  return { ...state, pots: replacePot(state, potId, null) };
}

/** Demo shortcut: the plant is ready now. */
export function fastGrow(state: GroveState, potId: number, now: number): GroveState {
  return {
    ...state,
    pots: state.pots.map((p) => (p.id === potId && p.plant ? { ...p, plant: { ...p.plant, readyAt: now } } : p)),
  };
}

export interface BreedDone {
  state: GroveState;
  result: BreedResult;
  childId: number;
  /** Set when this breed created a line the grove did not know. */
  newLineId: string | null;
}

/** Breeds two seeds from the bag. Bred parents are used up; starting parents stay. The child goes to the bag. */
export function breedSeeds(state: GroveState, aId: number, bId: number, roll: { rng: bigint; verdict?: BreedVerdict }): BreedDone {
  const a = state.seeds.find((s) => s.id === aId)?.seed;
  const b = state.seeds.find((s) => s.id === bId)?.seed;
  if (!a || !b || (aId === bId && isSeedConsumed(a))) throw new Error("pick two seeds you own");
  const result = breed(a, b, roll.rng, state.registry, DEFAULT_PARAMS, roll.verdict);
  const childId = state.nextId;
  return {
    result,
    childId,
    newLineId: result.newLine ? result.newLine.id : null,
    state: {
      ...state,
      registry: result.newLine ? registerLine(state.registry, result.newLine) : state.registry,
      seeds: [...state.seeds.filter((s) => (s.id !== aId && s.id !== bId) || !isSeedConsumed(s.seed)), { id: childId, seed: result.child }],
      nextId: childId + 1,
      totalBreeds: state.totalBreeds + 1,
    },
  };
}

/** One name as the chain takes it: 1-14 characters, cut at a word. */
const clip = (name: string): string => {
  const s = name.replace(/\s+/g, " ").trim();
  if (s.length <= MAX_LINE_NAME) return s;
  const cut = s.slice(0, MAX_LINE_NAME);
  const space = cut.lastIndexOf(" ");
  return (space > 3 ? cut.slice(0, space) : cut).trim();
};

/** Names a line (the discoverer picks one of the suggestions or types one). Long names are clipped to 14 characters. */
export function nameLine(state: GroveState, lineId: string, name: string): GroveState {
  const line = state.registry.lines[lineId];
  const clean = clip(name);
  if (!line || !clean) return state;
  return { ...state, registry: { lines: { ...state.registry.lines, [lineId]: { ...line, name: clean } } } };
}

/** Display name of a line, or its id. */
export function lineName(registry: Registry, lineId: string): string {
  const line = registry.lines[lineId];
  return line?.name || lineId;
}

/** 3 short names for a new line, from its locked looks and its parents (used when the AI route has no answer). */
export function suggestLineNames(line: LineDef): string[] {
  const [tree, leaf, shape, color] = expressLine(line);
  const word = (locus: number, allele: number) => LOCI[locus].alleles[allele].name;
  const shapeWord = word(2, shape.allele);
  const a = line.parents?.[0] ?? "Grove";
  const b = line.parents?.[1] ?? "Grove";
  const out = [`${word(3, color.allele)} ${shapeWord}`, `${word(1, leaf.allele)} ${word(0, tree.allele)}`, `${word(3, color.allele)} ${a} ${b}`]
    .map(clip)
    .filter((n) => n.length > 0);
  return [...new Set(out)].slice(0, 3);
}

export interface HarvestDone {
  state: GroveState;
  fruits: BasketFruit[];
  seedReturned: boolean;
}

/** Harvests one cycle when the plant is ready. Weather mutations roll per fruit from the weather active now. */
export function harvestPot(state: GroveState, potId: number, rng: bigint, demoSpeed: number, now: number): HarvestDone | null {
  const pot = state.pots.find((p) => p.id === potId);
  const plant = pot?.plant;
  if (!plant || now < plant.readyAt) return null;
  const w = state.weather;
  const result = harvest(
    plant.seed,
    rng,
    { wet: w === "Rain", frozen: w === "Snow", golden: w === "Golden", starlit: w === "Meteor", rainbow: plant.rainbow },
    state.registry,
  );
  const fruits = result.fruits.map((f, i) => ({ ...f, id: state.nextId + i }));
  const heaviest = fruits.reduce((best, f) => (f.weightG > best.weightG ? f : best), { weightG: state.heaviestG, line: "" });
  const consumed = isSeedConsumed(plant.seed);
  // A starting seed grows again from cycle 0; a bred plant continues with its next cycle until they run out.
  const next = growsAgain(plant) ? newPlant(plant.seed, plant.growRoll, consumed ? plant.cycle + 1 : 0, demoSpeed, now) : null;
  let seeds = state.seeds;
  let nextId = state.nextId + fruits.length;
  if (result.seedReturned) {
    // The returned seed copies the plant's genes and traits. It is a new seed: no starter flag, no chain record.
    const { line, depth, parents, genes, traits } = plant.seed;
    seeds = [...seeds, { id: nextId++, seed: { line, depth, parents, genes, traits, starter: false } }];
  }
  return {
    fruits,
    seedReturned: result.seedReturned,
    state: {
      ...state,
      seeds,
      nextId,
      fruits: [...fruits, ...state.fruits].slice(0, 60),
      pots: replacePot(state, potId, next),
      totalHarvests: state.totalHarvests + 1,
      heaviestG: heaviest.weightG,
      heaviestName: heaviest.weightG > state.heaviestG ? `${lineName(state.registry, heaviest.line)} (${heaviest.weightG} g)` : state.heaviestName,
    },
  };
}

/** One line about what the weather active now does to a harvest (chances from the spec params). */
export function weatherEffect(state: GroveState): string {
  const m = DEFAULT_PARAMS.mutationRatePpm;
  const pct = (ppm: number) => `${Math.round((ppm / 1e6) * 100)}%`;
  switch (state.weather) {
    case "Rain":
      return `Wet fruit ${pct(m.wet)} (x2)`;
    case "Snow":
      return `Frozen fruit ${pct(m.frozen)} (x3)`;
    case "Golden":
      return `Golden fruit ${pct(m.golden)} (x5)`;
    case "Meteor":
      return `Starlit fruit ${pct(m.starlit)} (x10)`;
    case "Rainbow":
      return `Plants growing now count a rainbow event`;
    default:
      return "Calm sky, no weather bonus";
  }
}

/** Switches the weather. When a rainbow ends, every plant still growing has seen one event. */
export function setWeather(state: GroveState, weather: Weather, now: number): GroveState {
  const sawRainbow =
    state.weather === "Rainbow"
      ? state.pots.map((p) => (p.plant && now < p.plant.readyAt ? { ...p, plant: { ...p.plant, rainbow: p.plant.rainbow + 1 } } : p))
      : state.pots;
  return { ...state, weather, weatherUntil: now + WEATHER_MS, pots: sawRainbow };
}

/** Called by the tick loop: rotates the weather when the current one ends. */
export function tick(state: GroveState, now: number): GroveState {
  if (now >= state.weatherUntil) return setWeather(state, WEATHER_POOL[Math.floor(Math.random() * WEATHER_POOL.length)], now);
  return state;
}

export function unlockPot(state: GroveState, potId: number): GroveState {
  const pot = state.pots.find((p) => p.id === potId);
  const cost = POT_COSTS[potId];
  if (!pot || pot.unlocked || state.coins < cost) return state;
  return { ...state, coins: state.coins - cost, pots: state.pots.map((p) => (p.id === potId ? { ...p, unlocked: true } : p)) };
}

/** Buys a starting seed of a base line (a one-time unlock: it is never used up). */
export function buyStarter(state: GroveState, lineId: string): GroveState {
  const price = seedPrice(lineId);
  const line = state.registry.lines[lineId];
  if (price === null || !line || state.coins < price) return state;
  return { ...state, coins: state.coins - price, seeds: [...state.seeds, { id: state.nextId, seed: makeSeed(line) }], nextId: state.nextId + 1 };
}

/** What the merchant pays for a fruit: the price under the cap, else nothing (auction or Codex trophy only). */
export const merchantPay = (fruit: Fruit): number | null => sellOptions(fruit.price).merchant;

/** Sells every fruit the merchant takes. Fruit above the cap stays in the basket. */
export function sellToMerchant(state: GroveState): { state: GroveState; earned: number } {
  const earned = state.fruits.reduce((sum, f) => sum + (merchantPay(f) ?? 0), 0);
  if (earned === 0) return { state, earned };
  const fruits = state.fruits.filter((f) => merchantPay(f) === null);
  return {
    earned,
    state: { ...state, fruits, coins: state.coins + earned, unclaimedOnChainCoins: state.unclaimedOnChainCoins + earned },
  };
}

/** Codex trophy: the flat buyout for a fruit above the merchant cap, once per line. */
export function takeTrophy(state: GroveState, fruitId: number): { state: GroveState; coins: number } {
  const fruit = state.fruits.find((f) => f.id === fruitId);
  const coins = fruit ? sellOptions(fruit.price, DEFAULT_PARAMS, { trophyClaimed: state.codexTrophies.includes(fruit.line) }).codexTrophy : null;
  if (!fruit || coins === null) return { state, coins: 0 };
  return {
    coins,
    state: {
      ...state,
      coins: state.coins + coins,
      fruits: state.fruits.filter((f) => f.id !== fruitId),
      codexTrophies: [...state.codexTrophies, fruit.line],
    },
  };
}
