"use client";

// Seed market (PixelGroveMarket): bred seeds for USDT, escrowed in the contract until sold or cancelled.
// Reads go through Multicall3 (one eth_call); writes are legacy txs through grove.ts sendTx.

import { BrowserProvider, Contract, Interface, formatUnits, parseUnits } from "ethers";
import { chainLineKey, seedFromChain, type ChainSeed, type Registry, type Seed } from "@/game/spec";
import { ERC20_ABI, MARKET_ABI } from "./abi";
import { CONTRACTS } from "./config";
import { type OnTx, multicall, nftIface, readRegistry, sendTx } from "./grove";
import { getReadProvider } from "./rpc";

const marketIface = new Interface(MARKET_ABI);
const erc20Iface = new Interface(ERC20_ABI);

/** First page only: the demo market stays small, and one Multicall reads it all. */
export const MARKET_PAGE = 50;

export interface MarketListing {
  tokenId: number;
  seller: string;
  /** USDT base units (6 decimals). */
  price: bigint;
  seed: Seed;
}

export function marketConfigured(): boolean {
  return Boolean(CONTRACTS.groveMarket);
}

export function formatUsdt(raw: bigint): string {
  return Number(formatUnits(raw, 6)).toFixed(2);
}

/** Active listings with their seeds. Reloads the registry when a listed seed's line is newer than `registry`. */
export async function readListings(registry: Registry): Promise<MarketListing[]> {
  if (!marketConfigured()) return [];
  const market = new Contract(CONTRACTS.groveMarket, marketIface, getReadProvider());
  const rows: { tokenId: bigint; seller: string; price: bigint }[] = await market.listings(0, MARKET_PAGE);
  if (rows.length === 0) return [];
  const res = await multicall(rows.map((r) => ({ target: CONTRACTS.groveNft, iface: nftIface, fn: "getSeed", args: [r.tokenId] })));
  const chainSeeds = res.map((x) => x![0] as unknown as ChainSeed);
  const reg = chainSeeds.some((s) => !registry.lines[chainLineKey(s.line)]) ? await readRegistry() : registry;
  return rows.map((r, i) => ({
    tokenId: Number(r.tokenId),
    seller: r.seller,
    price: BigInt(r.price),
    seed: seedFromChain(chainSeeds[i], reg, r.tokenId),
  }));
}

/** Lists a seed at `priceUsdt` (e.g. "2.50"). Approves the market for all seeds once, then escrows this one. */
export async function txListSeed(provider: BrowserProvider, tokenId: number, priceUsdt: string, onTx?: OnTx): Promise<{ hash: string }> {
  const signer = await provider.getSigner();
  const me = await signer.getAddress();
  const nft = new Contract(CONTRACTS.groveNft, nftIface, signer);
  if (!(await nft.isApprovedForAll(me, CONTRACTS.groveMarket))) {
    await sendTx("Allow the market to hold listed seeds", (gas) => nft.setApprovalForAll(CONTRACTS.groveMarket, true, gas), onTx);
  }
  const market = new Contract(CONTRACTS.groveMarket, marketIface, signer);
  const price = parseUnits(priceUsdt, 6);
  await market.list.staticCall(tokenId, price);
  const rc = await sendTx(`List seed #${tokenId}`, (gas) => market.list(tokenId, price, gas), onTx);
  return { hash: rc.hash };
}

export async function txCancelListing(provider: BrowserProvider, tokenId: number, onTx?: OnTx): Promise<{ hash: string }> {
  const market = new Contract(CONTRACTS.groveMarket, marketIface, await provider.getSigner());
  const rc = await sendTx(`Cancel listing #${tokenId}`, (gas) => market.cancel(tokenId, gas), onTx);
  return { hash: rc.hash };
}

/** check balance -> approve exactly the price (Tether: reset a non-zero allowance to 0 first) -> buy at the shown price. */
export async function txBuyListing(provider: BrowserProvider, listing: MarketListing, onTx?: OnTx): Promise<{ hash: string }> {
  const signer = await provider.getSigner();
  const me = await signer.getAddress();
  const usdtRead = new Contract(CONTRACTS.usdt, erc20Iface, getReadProvider());
  const [bal, allowance]: [bigint, bigint] = await Promise.all([
    usdtRead.balanceOf(me),
    usdtRead.allowance(me, CONTRACTS.groveMarket),
  ]);
  if (bal < listing.price) throw new Error(`Not enough USDT: need ${formatUsdt(listing.price)}`);
  const usdt = new Contract(CONTRACTS.usdt, erc20Iface, signer);
  if (allowance < listing.price) {
    if (allowance > 0n) await sendTx("Reset USDT allowance", (gas) => usdt.approve(CONTRACTS.groveMarket, 0n, gas), onTx);
    await sendTx("Approve USDT", (gas) => usdt.approve(CONTRACTS.groveMarket, listing.price, gas), onTx);
  }
  const market = new Contract(CONTRACTS.groveMarket, marketIface, signer);
  await market.buy.staticCall(listing.tokenId, listing.price);
  const rc = await sendTx(`Buy seed #${listing.tokenId}`, (gas) => market.buy(listing.tokenId, listing.price, gas), onTx);
  return { hash: rc.hash };
}
