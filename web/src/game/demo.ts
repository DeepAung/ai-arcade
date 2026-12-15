// Browser demo of Blocks 3-4 (docs/PIXEL_GROVE_REQUIREMENTS.md, sections 4-5): daily quests, the daily contest,
// showcase fruit NFTs and the player market. Pure functions over GroveState, saved in this browser only. Nothing
// here is on chain: "NFT" and "USDT" are stand-ins, rivals are simulated and the buyer is a button.

import { keccak256, toUtf8Bytes } from "ethers";
import { rollTier } from "./spec/harvest.ts";
import {
  BASE_LINES,
  DEFAULT_PARAMS,
  MUTATIONS,
  NEW_STREAK,
  QUALITIES,
  TIERS,
  auctionSettlement,
  claimStreak,
  dailyOrders,
  dayIndex,
  fillOrder,
  harvest,
  makeSeed,
  orderDaySeed,
  pickN,
  type BuffId,
  type Fruit,
  type Order,
  type Registry,
  type Seed,
  type StreakReward,
  type StreakState,
} from "./spec/index.ts";
import type { BasketFruit, GroveState } from "./grove.ts";

export interface DemoNft {
  id: number;
  /** The showcase fruit itself, or the fruit that won the cup. */
  fruit: BasketFruit;
  /** "#1/50" for a showcase fruit, "1st · Heaviest for its line" for a cup. */
  label: string;
  cup: boolean;
  /** Asking price in demo USDT cents, null = not for sale. */
  price: number | null;
}

export interface ContestResult {
  day: number;
  place: number;
  prize: number;
  score: number;
}

export interface DemoState {
  /** Days added by the "Next day" demo button. */
  dayOffset: number;
  /** Today's quests, fixed when the day starts: a new seed in the bag does not change them. */
  board: { day: number; orders: Order[]; done: string[] } | null;
  streak: StreakState;
  contest: ContestResult | null;
  nfts: DemoNft[];
  /** Showcase fruit minted this season, by "line:tier". */
  minted: Record<string, number>;
  lastMintDay: number | null;
  /** Fruit listed for coins. A listed fruit is out of the basket. */
  listings: { fruit: BasketFruit; price: number }[];
  usdtCents: number;
}

export const NEW_DEMO: DemoState = {
  dayOffset: 0,
  board: null,
  streak: NEW_STREAK,
  contest: null,
  nfts: [],
  minted: {},
  lastMintDay: null,
  listings: [],
  usdtCents: 0,
};

const patch = (state: GroveState, demo: Partial<DemoState>): GroveState => ({ ...state, demo: { ...state.demo, ...demo } });
const takeFruit = (state: GroveState, id: number) => state.fruits.filter((f) => f.id !== id);

export const demoDay = (state: GroveState, now: number): number => dayIndex(now) + state.demo.dayOffset;

/** Puts up the quests of a new day, from lines the player can grow (seeds in the bag and plants in the pots). */
export function startDay(state: GroveState, now: number): GroveState {
  const day = demoDay(state, now);
  if (state.demo.board?.day === day) return state;
  const growable = [...state.seeds.map((s) => s.seed.line), ...state.pots.flatMap((p) => (p.plant ? [p.plant.seed.line] : []))];
  const lines = [...new Set(growable)].sort();
  return patch(state, { board: { day, orders: dailyOrders(day, orderDaySeed(day), lines.length > 0 ? { lines } : {}), done: [] } });
}

export const nextDay = (state: GroveState, now: number): GroveState => startDay(patch(state, { dayOffset: state.demo.dayOffset + 1 }), now);

/** Delivers a quest: the cheapest fruit that fit go, coins come, plus one seed of a line already discovered (if any). */
export function deliverQuest(state: GroveState, orderId: string): { state: GroveState; seedLine: string | null } | null {
  const board = state.demo.board;
  const order = board?.orders.find((o) => o.id === orderId);
  if (!board || !order || board.done.includes(orderId)) return null;
  const fill = fillOrder(order, state.fruits);
  if (!fill.complete) return null;
  const hybrids = Object.values(state.registry.lines).filter((l) => !l.isBase && l.finderConfirmed); // not one still hidden in a sealed pot
  const line = hybrids.length > 0 ? hybrids[pickN(BigInt(keccak256(toUtf8Bytes(`PixelGrove.questSeed|${orderId}`))), 0n, hybrids.length)] : null;
  const seed: Seed | null = line && {
    line: line.id,
    depth: line.depth,
    parents: line.parents,
    genes: { V: Math.round(line.mu.V), B: Math.round(line.mu.B), L: Math.round(line.mu.L) },
    traits: [],
    starter: false,
  };
  return {
    seedLine: line?.id ?? null,
    state: patch(
      {
        ...state,
        coins: state.coins + order.reward,
        fruits: state.fruits.filter((_, i) => !fill.use.includes(i)),
        seeds: seed ? [...state.seeds, { id: state.nextId, seed }] : state.seeds,
        nextId: state.nextId + (seed ? 1 : 0),
      },
      { board: { ...board, done: [...board.done, orderId] } },
    ),
  };
}

/** Today's login reward, or null when it is already claimed. */
export function claimLogin(state: GroveState, now: number): { state: GroveState; reward: StreakReward } | null {
  const claim = claimStreak(state.demo.streak, demoDay(state, now));
  if (!claim.reward) return null;
  const buffs = { ...state.buffs };
  for (const id of claim.reward.items) buffs[id as BuffId]++;
  return { reward: claim.reward, state: patch({ ...state, coins: state.coins + claim.reward.coins, buffs }, { streak: claim.state }) };
}

// ---------------------------------------------------------------------------------------------------------------
// Contest: one theme a day, judged by skill (weight, quality, weather), never by tier.

const weightPct = (f: Fruit, registry: Registry): number => Math.round((f.weightG * 100) / registry.lines[f.line].w0g);

export const CONTEST_THEMES: readonly { name: string; hint: string; score: (f: Fruit, r: Registry) => number }[] = [
  { name: "Heaviest for its line", hint: "Weight against the line's usual weight. Breed for B.", score: weightPct },
  {
    name: "Finest quality",
    hint: "Quality first, weight breaks ties. Breed for L and pick in time.",
    score: (f, r) => QUALITIES.findIndex((q) => q.id === f.quality) * 1000 + weightPct(f, r),
  },
  {
    name: "Touched by the weather",
    hint: "Weather mutation first, weight breaks ties. Harvest in rain, snow or meteors.",
    score: (f, r) => (MUTATIONS.find((m) => m.id === f.mutation)?.multiplier ?? 0) * 1000 + weightPct(f, r),
  },
];

const RIVALS = 7;
const PRIZE_PCT = [50, 30, 20];
export const contestTheme = (day: number) => CONTEST_THEMES[day % CONTEST_THEMES.length];

/** Coins for 1st to 3rd place: every entry fee, less the burned part. */
export function contestPrizes(): number[] {
  const pool = Math.floor(((RIVALS + 1) * DEFAULT_PARAMS.contestEntryCoins * (100 - DEFAULT_PARAMS.contestBurnPct)) / 100);
  return PRIZE_PCT.map((pct) => Math.floor((pool * pct) / 100));
}

/** The simulated rivals' scores: each shows the best fruit of one real harvest of a base starter, in the rain. */
export function rivalScores(day: number, registry: Registry): number[] {
  const { score } = contestTheme(day);
  return Array.from({ length: RIVALS }, (_, i) => {
    const r = BigInt(keccak256(toUtf8Bytes(`PixelGrove.contest|s1|${day}|${i}`)));
    const { fruits } = harvest(makeSeed(BASE_LINES[pickN(r, 0n, BASE_LINES.length)]), r, { wet: true }, registry);
    return Math.max(...fruits.map((f) => score(f, registry)));
  });
}

const ORDINAL = ["1st", "2nd", "3rd"];

/** Enters one fruit (once a day, the fruit stays yours). Judged at once; the top 3 get coins and a cup. */
export function enterContest(state: GroveState, fruitId: number, now: number): { state: GroveState; result: ContestResult } | null {
  const day = demoDay(state, now);
  const fruit = state.fruits.find((f) => f.id === fruitId);
  const fee = DEFAULT_PARAMS.contestEntryCoins;
  if (!fruit || state.demo.contest?.day === day || state.coins < fee) return null;
  const theme = contestTheme(day);
  const score = theme.score(fruit, state.registry);
  const place = 1 + rivalScores(day, state.registry).filter((s) => s > score).length;
  const prize = contestPrizes()[place - 1] ?? 0;
  const result = { day, place, prize, score };
  const cup: DemoNft[] = place <= 3 ? [{ id: state.nextId, fruit, label: `${ORDINAL[place - 1]} · ${theme.name}`, cup: true, price: null }] : [];
  return {
    result,
    state: patch(
      { ...state, coins: state.coins - fee + prize, nextId: state.nextId + cup.length },
      { contest: result, nfts: [...cup, ...state.demo.nfts] },
    ),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Showcase fruit: only Legendary and Mythic, capped per line and season, one mint a day, the fruit leaves the game.

const capOf = (tier: string): number | undefined => (DEFAULT_PARAMS.nftCapPerLinePerSeason as Record<string, number>)[tier];
export const canShowcase = (fruit: Fruit): boolean => capOf(fruit.tier) !== undefined;

/** Why this fruit cannot be minted now, or null when it can. */
export function mintBlock(state: GroveState, fruit: Fruit, now: number): string | null {
  const cap = capOf(fruit.tier);
  if (cap === undefined) return "Only Legendary and Mythic fruit";
  if ((state.demo.minted[`${fruit.line}:${fruit.tier}`] ?? 0) >= cap) return `All ${cap} of this season are minted`;
  // shortcut: one mint a day like the [LOCKED] rule; make it a count if showcaseMintPerDay ever goes above 1.
  if (state.demo.lastMintDay === demoDay(state, now)) return "One mint a day: come back tomorrow";
  if (state.coins < DEFAULT_PARAMS.showcaseMintFeeCoins) return `Needs ${DEFAULT_PARAMS.showcaseMintFeeCoins} coins`;
  return null;
}

export function mintShowcase(state: GroveState, fruitId: number, now: number): { state: GroveState; nft: DemoNft } | null {
  const fruit = state.fruits.find((f) => f.id === fruitId);
  if (!fruit || mintBlock(state, fruit, now) !== null) return null;
  const key = `${fruit.line}:${fruit.tier}`;
  const serial = (state.demo.minted[key] ?? 0) + 1;
  const nft: DemoNft = { id: state.nextId, fruit, label: `#${serial}/${capOf(fruit.tier)}`, cup: false, price: null };
  return {
    nft,
    state: patch(
      { ...state, coins: state.coins - DEFAULT_PARAMS.showcaseMintFeeCoins, fruits: takeFruit(state, fruitId), nextId: state.nextId + 1 },
      { nfts: [nft, ...state.demo.nfts], minted: { ...state.demo.minted, [key]: serial }, lastMintDay: demoDay(state, now) },
    ),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Market: fruit sells for coins, NFTs for demo USDT (never the other way round: coins cannot become money).

/** Most a fruit may be listed for: the demo buyer always pays, so an open price would print coins. */
export const maxFruitPrice = (fruit: Fruit): number => Math.max(1, fruit.price * 2);
/** 0.01 to 10,000 USDT, like PixelGroveMarket. */
const MAX_NFT_CENTS = 1_000_000;

export function listFruit(state: GroveState, fruitId: number, price: number): GroveState {
  const fruit = state.fruits.find((f) => f.id === fruitId);
  if (!fruit || !Number.isInteger(price) || price < 1 || price > maxFruitPrice(fruit)) return state;
  return patch({ ...state, fruits: takeFruit(state, fruitId) }, { listings: [{ fruit, price }, ...state.demo.listings] });
}

/** Closes a fruit listing: sold (less the 5% tax, burned) or taken back to the basket. */
export function closeListing(state: GroveState, fruitId: number, sold: boolean): GroveState {
  const listing = state.demo.listings.find((l) => l.fruit.id === fruitId);
  if (!listing) return state;
  const next = sold
    ? { ...state, coins: state.coins + auctionSettlement(listing.price).sellerGets }
    : { ...state, fruits: [listing.fruit, ...state.fruits] };
  return patch(next, { listings: state.demo.listings.filter((l) => l !== listing) });
}

/** Sets the asking price of an NFT in USDT cents; null takes it off the market. */
export function priceNft(state: GroveState, nftId: number, cents: number | null): GroveState {
  if (cents !== null && (!Number.isInteger(cents) || cents < 1 || cents > MAX_NFT_CENTS)) return state;
  return patch(state, { nfts: state.demo.nfts.map((n) => (n.id === nftId ? { ...n, price: cents } : n)) });
}

export function sellNft(state: GroveState, nftId: number): GroveState {
  const nft = state.demo.nfts.find((n) => n.id === nftId);
  if (!nft || nft.price === null) return state;
  return patch(state, {
    nfts: state.demo.nfts.filter((n) => n !== nft),
    usdtCents: state.demo.usdtCents + auctionSettlement(nft.price).sellerGets,
  });
}

/** Demo tool: a Legendary or Mythic apple. A real harvest, rolled again until the tier comes up. */
export function giftShowpiece(state: GroveState, tier: "legendary" | "mythic", roll: () => bigint): GroveState {
  const wanted = TIERS.findIndex((t) => t.id === tier);
  let r = roll();
  while (rollTier(r, 0, DEFAULT_PARAMS) !== wanted) r = roll();
  const [fruit] = harvest(makeSeed(BASE_LINES[0]), r, {}, state.registry).fruits;
  return { ...state, fruits: [{ ...fruit, id: state.nextId }, ...state.fruits], nextId: state.nextId + 1 };
}
