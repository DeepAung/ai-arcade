// Economy: shop prices and sell rules. Numbers from the Research Desk price brief (15 Dec 2026),
// adopted by the team. All values are estimates from the spec formulas, not measured from players.

import { DEFAULT_PARAMS, type Params } from "./config.ts";

/** Seed shop prices in coins for the 8 base lines (about 50% of one cycle's gross). */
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

/** Buff items, bought with coins. Effects are applied by the game; prices are set from their marginal value. */
export const BUFFS: readonly { id: BuffId; name: string; price: number; effect: string }[] = [
  { id: "growth_tonic", name: "Growth Tonic", price: 25, effect: "Grow time x0.8" },
  { id: "bloom_feed", name: "Bloom Feed", price: 40, effect: "+1 fruit per harvest" },
  { id: "rich_compost", name: "Rich Compost", price: 10, effect: "+10% chance to step quality up" },
  { id: "lucky_charm", name: "Lucky Charm", price: 15, effect: "Affix chance 25% -> 35%" },
];

export const BUFF_PRICES: Readonly<Record<BuffId, number>> = Object.fromEntries(BUFFS.map((b) => [b.id, b.price])) as Record<BuffId, number>;

/** Seed price for a line, or null when the shop does not sell it (bred lines). */
export function seedPrice(lineId: string): number | null {
  return SEED_PRICES[lineId] ?? null;
}

export interface SellOptions {
  /** What the merchant pays now, or null when the fruit is above the merchant cap. */
  merchant: number | null;
  /** True when the fruit can only be sold at auction (or to the Codex). */
  auctionOnly: boolean;
  /** Flat Codex trophy buyout, offered only for fruit above the merchant cap. */
  codexTrophy: number | null;
}

/** Where a fruit worth `price` coins can be sold. Fruit up to the cap sells whole to the merchant. */
export function sellOptions(price: number, params: Params = DEFAULT_PARAMS): SellOptions {
  const over = price > params.merchantCapCoins;
  return {
    merchant: over ? null : price,
    auctionOnly: over,
    codexTrophy: over ? params.codexTrophyCoins : null,
  };
}

/** Auction settlement: the fee (rounded down) is burned, the seller gets the rest. */
export function auctionSettlement(salePrice: number, params: Params = DEFAULT_PARAMS): { fee: number; sellerGets: number } {
  const sale = Math.max(0, Math.floor(salePrice));
  const fee = Math.floor((sale * params.auctionFeePct) / 100);
  return { fee, sellerGets: sale - fee };
}
