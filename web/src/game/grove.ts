// Local grove: the browser game on the rules of docs/PIXEL_GROVE_REQUIREMENTS.md. Pure functions over one immutable GroveState, so the
// components only call them. Rules, odds and prices come from ./spec; nothing is re-derived here.
//
// The one seam to the chain is RollSource. The demo rolls a local 256-bit number; the chain layer (web/src/lib/kub)
// returns the stored rngOf(rollId) instead and, for a breed, the chain's own verdict. The same functions then
// recompute exactly what the contract settled.

import {
  BUFF_PRICES,
  DEFAULT_PARAMS,
  LOCI,
  SIGNATURE_PARTS,
  baseRegistry,
  breed,
  expressLine,
  harvest,
  harvestCycles,
  harvestWindowSeconds,
  isSeedConsumed,
  recipeLine,
  makeSeed,
  registerLine,
  seedPrice,
  sellOptions,
  signaturePartOf,
  growSeconds,
  type BreedVerdict,
  type BuffId,
  type Fruit,
  type LineDef,
  type Registry,
  type Seed,
} from "./spec/index.ts";
import { NEW_DEMO, startDay, type DemoState } from "./demo.ts";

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
  /** Hex reveal the countdown is computed from: growSeconds(seed, growRoll). Every round takes the same T. */
  growRoll: string;
  /** Harvest rounds already used by this planting (0, 1, 2). */
  cycle: number;
  /** Buffs put on the plant; they last until the pot is empty. */
  buffs: BuffId[];
  plantedAt: number;
  readyAt: number;
  /** Rainbow events seen while this cycle was growing (5% each at harvest). */
  rainbow: number;
  /** Set while the plant was crossed in this pot and not harvested yet. */
  cross?: Cross;
}

export interface Cross {
  /** The two parent lines, in the order they were picked. */
  parents: readonly [string, string];
  /** The player has not seen what came out (openPot). A pair with a known result is never sealed. */
  sealed: boolean;
  /** The latest this plant can be ripe, whatever came out: the countdown of a sealed plant. */
  latestAt: number;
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
  v: 3;
  /** Every line the grove knows: the 8 base lines plus each discovered one, with its name. */
  registry: Registry;
  seeds: OwnedSeed[];
  pots: Pot[];
  fruits: BasketFruit[];
  coins: number;
  /** Buff items in the bag. */
  buffs: Record<BuffId, number>;
  totalHarvests: number;
  totalBreeds: number;
  heaviestG: number;
  heaviestName: string;
  weather: Weather;
  weatherUntil: number;
  nextId: number;
  /** Lines whose Codex trophy was taken (once per line). */
  codexTrophies: string[];
  /** Quests, contest, showcase NFTs and market: a browser demo (demo.ts). */
  demo: DemoState;
  // Chain bookkeeping, read by the wallet panel.
  kubTxHistory: { hash: string; label: string; timestamp: number }[];
  solanaTxHistory: { sig: string; label: string; timestamp: number }[];
}

const NO_BUFFS: Record<BuffId, number> = { growth_tonic: 0, bloom_feed: 0, rich_compost: 0, lucky_charm: 0 };

export function createGrove(now = Date.now()): GroveState {
  const registry = baseRegistry();
  return {
    v: 3,
    registry,
    seeds: STARTER_LINES.map((id, i) => ({ id: i + 1, seed: makeSeed(registry.lines[id]) })),
    pots: POT_COSTS.map((cost, id) => ({ id, unlocked: cost === 0, plant: null })),
    fruits: [],
    coins: START_COINS,
    buffs: { ...NO_BUFFS },
    totalHarvests: 0,
    totalBreeds: 0,
    heaviestG: 0,
    heaviestName: "",
    weather: "Clear",
    weatherUntil: now + WEATHER_MS,
    nextId: STARTER_LINES.length + 1,
    codexTrophies: [],
    demo: NEW_DEMO,
    kubTxHistory: [],
    solanaTxHistory: [],
  };
}

/**
 * A v2 save on the current tables. Teal moved from fruit colour 6 to the end (11), the signature part became a hash
 * of the parent pair, and base lines come from the spec again. Everything the player owns stays.
 */
function migrateV2(g: GroveState): GroveState {
  const color = (i: number) => (i === 6 ? 11 : i > 6 ? i - 1 : i);
  const old = g.registry.lines;
  const bred = Object.values(old).filter((l) => !l.isBase && l.parents);
  return {
    ...g,
    v: 3,
    registry: {
      lines: {
        ...baseRegistry().lines,
        ...Object.fromEntries(
          bred.map((l) => [
            l.id,
            {
              ...l,
              alleles: l.alleles.map(([a, b], locus) => (LOCI[locus].id === "fruitColor" ? [color(a), color(b)] as const : [a, b] as const)),
              signaturePart: signaturePartOf(old[l.parents![0]], old[l.parents![1]]),
            },
          ]),
        ),
      },
    },
    buffs: { ...NO_BUFFS },
    pots: g.pots.map((p) => (p.plant ? { ...p, plant: { ...p.plant, buffs: [] } } : p)),
    fruits: g.fruits.map((f) => ({ ...f, affixes: [] })),
  };
}

/** A saved grove, or null when there is none, it is from another rules version, or it names a line the registry lost. */
export function loadGrove(raw: string | null): GroveState | null {
  try {
    const saved = raw ? (JSON.parse(raw) as Omit<GroveState, "v"> & { v: number }) : null;
    const parsed = saved?.v === 2 ? migrateV2(saved as GroveState) : (saved as GroveState | null);
    if (!parsed || parsed.v !== 3 || !parsed.registry?.lines || !Array.isArray(parsed.pots) || !Array.isArray(parsed.seeds) || !Array.isArray(parsed.fruits)) return null;
    const lines = [
      ...parsed.seeds.map((s) => s.seed.line),
      ...parsed.pots.flatMap((p) => (p.plant ? [p.plant.seed.line] : [])),
      ...parsed.fruits.map((f) => f.line),
    ];
    if (!lines.every((line) => parsed.registry.lines[line])) return null;
    // Before crosses grew in pots a new line was seen at once and confirmed by a harvest: those are all found now.
    const sealed = new Set(parsed.pots.filter((p) => p.plant?.cross?.sealed).map((p) => p.plant!.seed.line));
    for (const l of Object.values(parsed.registry.lines)) if (!l.isBase && !sealed.has(l.id)) l.finderConfirmed = true;
    return { ...parsed, demo: { ...NEW_DEMO, ...parsed.demo } }; // saves from before the demo have none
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

function newPlant(seed: Seed, growRoll: string, cycle: number, buffs: BuffId[], demoSpeed: number, now: number): PlantPot {
  const readyAt = now + growSeconds(seed, BigInt(growRoll), demoSpeed, buffs) * 1000;
  return { seed, growRoll, cycle, buffs, plantedAt: now, readyAt, rainbow: 0 };
}

/** End of the best harvest window: picked later, every fruit loses one quality step. The 180 min floor is real time, also in demo speed. */
export const bestUntil = (plant: PlantPot): number => plant.readyAt + harvestWindowSeconds((plant.readyAt - plant.plantedAt) / 1000) * 1000;

/** Takes one of each picked buff out of the bag; null when one is missing. */
function spendBuffs(state: GroveState, buffs: readonly BuffId[]): { picked: BuffId[]; left: Record<BuffId, number> } | null {
  const picked = [...new Set(buffs)];
  if (picked.some((id) => state.buffs[id] < 1)) return null;
  const left = { ...state.buffs };
  for (const id of picked) left[id]--;
  return { picked, left };
}

/** Plants a seed, with any buffs from the bag (one of each). A starting seed stays in the bag; a bred seed is used up. */
export function plantSeed(state: GroveState, seedId: number, potId: number, growRoll: bigint, demoSpeed: number, now: number, buffs: readonly BuffId[] = []): GroveState {
  const owned = state.seeds.find((s) => s.id === seedId);
  const pot = state.pots.find((p) => p.id === potId);
  const paid = spendBuffs(state, buffs);
  if (!owned || !pot || !pot.unlocked || pot.plant || !paid) return state;
  return {
    ...state,
    buffs: paid.left,
    seeds: isSeedConsumed(owned.seed) ? state.seeds.filter((s) => s.id !== seedId) : state.seeds,
    pots: replacePot(state, potId, newPlant(owned.seed, hex(growRoll), 0, paid.picked, demoSpeed, now)),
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

/**
 * Crosses two seeds from the bag in an empty pot: the child is the plant, it never passes through the bag. Bred
 * parents are used up; starting parents stay. The draw happens now, so whoever crosses a pair first is its First
 * Finder; the player sees the result when the plant is ripe (openPot). `shared` is the line another player already
 * has for this pair on chain: a recipe belongs to the whole server, so the cross gives that line.
 */
export function crossInPot(
  state: GroveState,
  [aId, bId]: readonly [number, number],
  potId: number,
  roll: { rng: bigint; verdict?: BreedVerdict },
  demoSpeed: number,
  now: number,
  buffs: readonly BuffId[] = [],
  shared?: LineDef,
): GroveState {
  const a = state.seeds.find((s) => s.id === aId)?.seed;
  const b = state.seeds.find((s) => s.id === bId)?.seed;
  if (!a || !b || (aId === bId && isSeedConsumed(a))) throw new Error("pick two seeds you own");
  const pot = state.pots.find((p) => p.id === potId);
  const paid = spendBuffs(state, buffs);
  if (!pot || !pot.unlocked || pot.plant || !paid) return state;

  const taken = shared && a.line !== b.line && !recipeLine(state.registry, a.line, b.line) ? shared : undefined;
  const known = taken ? registerLine(state.registry, taken) : state.registry;
  const { child, newLine } = breed(a, b, roll.rng, known, DEFAULT_PARAMS, roll.verdict ?? (taken && { line: taken.id, known: true }));
  const plant = newPlant(child, hex(roll.rng), 0, paid.picked, demoSpeed, now);
  // A new line grows slower than its parents, so the real countdown would give the result away: show the longest one.
  const slowest = { ...child, depth: Math.max(a.depth, b.depth) + 1, genes: { ...child.genes, V: 0 } };
  const cross: Cross = {
    parents: [a.line, b.line],
    sealed: a.line !== b.line && !recipeLine(openRegistry(state.registry), a.line, b.line),
    latestAt: now + growSeconds(slowest, roll.rng, demoSpeed, paid.picked) * 1000,
  };
  return {
    ...state,
    buffs: paid.left,
    registry: newLine ? registerLine(known, newLine) : known,
    seeds: state.seeds.filter((s) => (s.id !== aId && s.id !== bId) || !isSeedConsumed(s.seed)),
    pots: replacePot(state, potId, { ...plant, cross }),
    totalBreeds: state.totalBreeds + 1,
  };
}

/** A line that was drawn but that nobody has seen yet: its plant is still sealed. */
const isHidden = (line: LineDef): boolean => !line.isBase && !line.finderConfirmed;

/** The registry without lines that still wait in a sealed pot. Everything the player sees reads this one. */
export function openRegistry(registry: Registry): Registry {
  if (!Object.values(registry.lines).some(isHidden)) return registry;
  return { lines: Object.fromEntries(Object.entries(registry.lines).filter(([, l]) => !isHidden(l))) };
}

/**
 * new: this player is the First Finder and names the line. taken: another player crossed the pair first
 * (Co-discoverer). parent: no new line, it took after a parent. known: a line the player has already.
 */
export type CrossOutcome = "new" | "taken" | "parent" | "known";

/**
 * Opens a ripe sealed plant and confirms its line. `shared` is that line on chain at this moment: when another
 * player's cross got there while this plant was growing, theirs is the line (looks, name and First Finder).
 */
export function openPot(state: GroveState, potId: number, now: number, shared?: LineDef): { state: GroveState; lineId: string; outcome: CrossOutcome } | null {
  const plant = state.pots.find((p) => p.id === potId)?.plant;
  if (!plant?.cross?.sealed || now < plant.readyAt) return null;
  const own = state.registry.lines[plant.seed.line];
  const line = isHidden(own) && shared ? shared : own;
  const pots = replacePot(state, potId, { ...plant, cross: { ...plant.cross, sealed: false } });
  return {
    lineId: own.id,
    outcome: plant.cross.parents.includes(own.id) ? "parent" : !isHidden(own) ? "known" : line.discoverer ? "taken" : "new",
    state: {
      ...state,
      pots,
      registry: isHidden(own) ? { lines: { ...state.registry.lines, [own.id]: { ...line, finderConfirmed: true } } } : state.registry,
    },
  };
}

/** A crossed plant gives its fruit or itself as a seed: the choice is open until its first harvest. */
export const canKeepSeed = (plant: PlantPot): boolean => plant.cross !== undefined && !plant.cross.sealed && plant.cycle === 0;

/** Digs up a ripe crossed plant as one seed, with no fruit. The pot is empty. */
export function keepSeed(state: GroveState, potId: number, now: number): GroveState {
  const plant = state.pots.find((p) => p.id === potId)?.plant;
  if (!plant || !canKeepSeed(plant) || now < plant.readyAt) return state;
  return { ...state, pots: replacePot(state, potId, null), seeds: [...state.seeds, { id: state.nextId, seed: plant.seed }], nextId: state.nextId + 1 };
}

/** True for a line this player found and has not named yet. A line found by someone else is named by them. */
export const awaitsName = (line: LineDef): boolean => !line.isBase && !isHidden(line) && !line.discoverer && line.name === line.id;

/** Takes over the names other players gave their lines since the last look (`shared`: chain lines by recipe id). */
export function syncNames(state: GroveState, shared: ReadonlyMap<string, LineDef>): GroveState {
  const late = Object.values(state.registry.lines).filter((l) => l.discoverer && l.name === l.id && (shared.get(l.id)?.name ?? l.id) !== l.id);
  if (late.length === 0) return state;
  return { ...state, registry: { lines: { ...state.registry.lines, ...Object.fromEntries(late.map((l) => [l.id, { ...l, name: shared.get(l.id)!.name }])) } } };
}

/** One name as the chain takes it: 1-14 characters, cut at a word. */
const clip = (name: string): string => {
  const s = name.replace(/\s+/g, " ").trim();
  if (s.length <= MAX_LINE_NAME) return s;
  const cut = s.slice(0, MAX_LINE_NAME);
  const space = cut.lastIndexOf(" ");
  return (space > 3 ? cut.slice(0, space) : cut).trim();
};

// shortcut: a short word list, not a moderation service; grow it or use one before names are public to everyone.
const BLOCKED_NAMES =
  /\b(ass|cum|tits?|sex|rape|dick|cock|nazi)\b|fuck|shit|bitch|cunt|nigg|faggot|porn|whore|slut|coca.?cola|pepsi|nike|adidas|disney|pok[eé]mon|pikachu|nintendo|mario|zelda|minecraft|roblox|stardew|starbucks|marvel|lego|tesla|google/i;

/** A line name must be free (ignoring case, like the chain), clean, and not a brand. */
const nameAllowed = (registry: Registry, name: string): boolean =>
  name.length > 0 && !BLOCKED_NAMES.test(name) && !Object.values(registry.lines).some((l) => l.name.toLowerCase() === name.toLowerCase());

/** Names a line, once and for good. Unchanged state = refused (already named, another player's line, taken or blocked). Clipped to 14 characters. */
export function nameLine(state: GroveState, lineId: string, name: string): GroveState {
  const line = state.registry.lines[lineId];
  const clean = clip(name);
  if (!line || !awaitsName(line) || !nameAllowed(state.registry, clean)) return state;
  return { ...state, registry: { lines: { ...state.registry.lines, [lineId]: { ...line, name: clean } } } };
}

/** Display name of a line, or its id. */
export function lineName(registry: Registry, lineId: string): string {
  const line = registry.lines[lineId];
  if (line?.discoverer && line.name === line.id) return "Unnamed line"; // its First Finder is still choosing
  return line?.name || lineId;
}

/**
 * The 3 names the discoverer picks from: the AI's ideas first, then names built from the line's locked looks, its
 * signature part and its parents. Taken and blocked names are dropped; always returns 3.
 */
export function suggestLineNames(registry: Registry, line: LineDef, ai: readonly string[] = []): string[] {
  const [tree, leaf, shape, color] = expressLine(line).map((look, locus) => LOCI[locus].alleles[look.allele].name);
  const [a, b] = (line.parents ?? []).map((id) => lineName(registry, id));
  const ideas = [...ai, `${color} ${shape}`, `${leaf} ${tree}`, SIGNATURE_PARTS[line.signaturePart ?? 0], `${color} ${a}`, `${leaf} ${b}`];
  const out: string[] = [];
  for (let n = 0; out.length < 3; n++) {
    const name = clip(ideas[n] ?? `Grove ${n}`);
    if (nameAllowed(registry, name) && !out.some((x) => x.toLowerCase() === name.toLowerCase())) out.push(name);
  }
  return out;
}

export interface HarvestDone {
  state: GroveState;
  fruits: BasketFruit[];
  seedReturned: boolean;
  /** Picked after the best window: every fruit lost one quality step. */
  late: boolean;
}

/** Harvests one cycle when the plant is ready (and opened, when it was crossed here). Weather mutations roll per fruit from the weather active now. */
export function harvestPot(state: GroveState, potId: number, rng: bigint, demoSpeed: number, now: number): HarvestDone | null {
  const pot = state.pots.find((p) => p.id === potId);
  const plant = pot?.plant;
  if (!plant || plant.cross?.sealed || now < plant.readyAt) return null;
  const w = state.weather;
  const late = now > bestUntil(plant);
  const result = harvest(
    plant.seed,
    rng,
    { wet: w === "Rain", frozen: w === "Snow", golden: w === "Golden", starlit: w === "Meteor", rainbow: plant.rainbow },
    state.registry,
    { buffs: plant.buffs, late },
  );
  const fruits = result.fruits.map((f, i) => ({ ...f, id: state.nextId + i }));
  const heaviest = fruits.reduce((best, f) => (f.weightG > best.weightG ? f : best), { weightG: state.heaviestG, line: "" });
  // Every plant gives 1-3 rounds by its traits, then the pot is empty (a starting seed is still in the bag).
  const next = plant.cycle + 1 < harvestCycles(plant.seed.traits) ? newPlant(plant.seed, plant.growRoll, plant.cycle + 1, plant.buffs, demoSpeed, now) : null;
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
    late,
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

/** Called by the tick loop: puts up a new day's quests and rotates the weather when the current one ends. */
export function tick(prev: GroveState, now: number): GroveState {
  const state = startDay(prev, now);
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

/** Buys one buff item. */
export function buyBuff(state: GroveState, id: BuffId): GroveState {
  const price = BUFF_PRICES[id];
  if (state.coins < price) return state;
  return { ...state, coins: state.coins - price, buffs: { ...state.buffs, [id]: state.buffs[id] + 1 } };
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
    state: { ...state, fruits, coins: state.coins + earned },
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
