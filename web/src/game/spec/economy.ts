// Economy: shop prices and sell rules. Numbers from the Research Desk price brief (15 Dec 2026),
// adopted by the team. All values are estimates from the spec formulas, not measured from players.
//
// SECURITY: these are browser-side numbers ("roll on chain, compute in browser"). Never pay coins on chain
// or on a server from a price the client reports; recompute it from (r, plant) on the paying side.

import { DEFAULT_PARAMS, type Params } from "./config.ts";

/**
 * Seed shop prices in coins for the 8 base lines. Rev 2: base seeds are never used up, so this is a one-time
 * unlock per line (price brief v2), not a per-cycle cost.
 */
export const SEED_PRICES: Readonly<Record<string, number>> = {
  apple: 40,
  pear: 40,
  fig: 40,
  peach: 40,
  lemon: 35,
  moon_lychee: 30,
  plum: 20,
  pine_berry: 20,
};

export type BuffId = "growth_tonic" | "bloom_feed" | "rich_compost" | "lucky_charm";

/**
 * Buff items, bought with coins; prices are set from their marginal value.
 * `implemented: false` = the effect is not in the logic yet. The UI should hide or disable these until wired.
 */
export const BUFFS: readonly { id: BuffId; name: string; price: number; effect: string; implemented: boolean }[] = [
  { id: "growth_tonic", name: "Growth Tonic", price: 25, effect: "Grow time x0.8", implemented: false },
  { id: "bloom_feed", name: "Bloom Feed", price: 40, effect: "+1 fruit per harvest", implemented: false },
  { id: "rich_compost", name: "Rich Compost", price: 10, effect: "+10% chance to step quality up", implemented: false },
  { id: "lucky_charm", name: "Lucky Charm", price: 15, effect: "Affix chance 25% -> 35%", implemented: false },
];

export const BUFF_PRICES: Readonly<Record<BuffId, number>> = Object.fromEntries(BUFFS.map((b) => [b.id, b.price])) as Record<BuffId, number>;

/** Seed price for a line, or null when the shop does not sell it (bred lines). */
export function seedPrice(lineId: string): number | null {
  return Object.prototype.hasOwnProperty.call(SEED_PRICES, lineId) ? SEED_PRICES[lineId] : null;
}

export interface SellOptions {
  /** What the merchant pays now, or null when the fruit is above the merchant cap. */
  merchant: number | null;
  /** True when the fruit can only be sold at auction (or to the Codex). */
  auctionOnly: boolean;
  /** Flat Codex trophy buyout: only for fruit above the merchant cap, and only once (see SellContext). */
  codexTrophy: number | null;
}

export interface SellContext {
  /**
   * True when the Codex trophy for this fruit was already claimed. Never a repeat faucet.
   * TODO(spec): rev 2's Codex counts LINES only, so the trophy is probably once per LINE (price brief v2 says so);
   * not decided by the lead yet. The caller decides the scope; this function only reads the flag.
   */
  trophyClaimed?: boolean;
}

/**
 * Where a fruit worth `price` coins can be sold. Fruit up to the cap (16,000) sells whole to the merchant;
 * that covers an average-weight Mythic + Iridium up to B = 8 (B 9-10 goes to auction).
 */
export function sellOptions(price: number, params: Params = DEFAULT_PARAMS, ctx: SellContext = {}): SellOptions {
  const over = price > params.merchantCapCoins;
  return {
    merchant: over ? null : price,
    auctionOnly: over,
    codexTrophy: over && !ctx.trophyClaimed ? params.codexTrophyCoins : null,
  };
}

/** Auction settlement: the fee (rounded down) is burned, the seller gets the rest. */
export function auctionSettlement(salePrice: number, params: Params = DEFAULT_PARAMS): { fee: number; sellerGets: number } {
  const sale = Math.max(0, Math.floor(salePrice));
  const fee = Math.floor((sale * params.auctionFeePct) / 100);
  return { fee, sellerGets: sale - fee };
}
