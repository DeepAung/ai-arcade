"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, Store } from "lucide-react";
import { TRAIT_MAP, type Seed } from "@/game/spec";
import { CONTRACTS, explorerAddressUrl } from "@/lib/kub/config";
import { type MarketListing, formatUsdt, marketConfigured, readListings } from "@/lib/kub/market";
import type { GroveChain } from "@/lib/kub/useGroveChain";

type Toast = (title: string, detail: string, tone?: "good" | "rare" | "warn" | "chain") => void;

function seedLabel(chain: GroveChain, seed: Seed): string {
  const traits = seed.traits.map((t) => TRAIT_MAP[t]?.name ?? t);
  const line = chain.registry.lines[seed.line]?.name ?? seed.line;
  return [line, `V${seed.genes.V} B${seed.genes.B} L${seed.genes.L}`, ...traits].join(" · ");
}

/** Player-to-player seed market: bred seeds for USDT on KUB, 5% fee to the treasury. */
export function MarketPanel({ chain, pushToast }: { chain: GroveChain; pushToast: Toast }) {
  const [listings, setListings] = useState<MarketListing[] | null>(null);
  const [sellId, setSellId] = useState(0);
  const [sellPrice, setSellPrice] = useState("1.00");
  const { registry } = chain;

  const reload = useCallback(async () => {
    try {
      setListings(await readListings(registry));
    } catch (e) {
      pushToast("Market unavailable", e instanceof Error ? e.message : String(e), "warn");
    }
  }, [registry, pushToast]);

  useEffect(() => {
    if (marketConfigured()) void reload();
  }, [reload]);

  if (!marketConfigured()) {
    return (
      <div className="panel space-y-1.5 p-3">
        <h3 className="panel-title flex items-center gap-1.5">
          <Store className="h-4 w-4" aria-hidden /> Seed market (USDT)
        </h3>
        <p className="text-xs text-ink-soft">
          No market contract on this network yet (deploy PixelGroveMarket or set NEXT_PUBLIC_GROVE_MARKET_ADDRESS).
        </p>
      </div>
    );
  }

  // Bred seeds (not starters), not planted, no harvest waiting: the contract's own listing rule.
  const sellable = chain.seeds.filter((s) => !s.seed.starter && !s.harvestPending && (s.seed.chain?.harvestsUsed ?? 0) === 0);
  const me = chain.address.toLowerCase();

  const act = async (fn: () => Promise<unknown>, ok: [string, string]) => {
    try {
      await fn();
      pushToast(ok[0], ok[1], "chain");
      await reload();
    } catch (e) {
      pushToast("Market tx failed", e instanceof Error ? e.message : String(e), "warn");
    }
  };

  return (
    <div className="panel space-y-2.5 p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="panel-title flex items-center gap-1.5">
          <Store className="h-4 w-4" aria-hidden /> Seed market (USDT)
        </h3>
        <button type="button" onClick={() => void reload()} className="btn btn-sm btn-soft !px-1.5" aria-label="Refresh listings" title="Refresh listings">
          <RefreshCw className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
      <p className="text-[11px] text-ink-soft">
        Sell bred seeds to other players for USDT. A listed seed waits in the market contract until it sells; the seller
        gets 95%, 5% goes to the grove.{" "}
        <a href={explorerAddressUrl(CONTRACTS.groveMarket)} target="_blank" rel="noreferrer" className="font-semibold text-forest underline">
          Contract
        </a>
      </p>

      {listings === null ? (
        <p className="text-xs text-ink-soft">Loading listings…</p>
      ) : listings.length === 0 ? (
        <p className="text-xs text-ink-soft">No seeds for sale yet.</p>
      ) : (
        <div className="space-y-1.5">
          {listings.map((l) => {
            const mine = l.seller.toLowerCase() === me;
            return (
              <div key={l.tokenId} className="tile flex items-center justify-between gap-2 p-2">
                <div className="min-w-0">
                  <div className="truncate text-xs font-bold">
                    #{l.tokenId} {seedLabel(chain, l.seed)}
                  </div>
                  <div className="text-[10px] text-ink-soft">
                    {mine ? "Your listing" : `Seller ${l.seller.slice(0, 6)}…${l.seller.slice(-4)}`}
                  </div>
                </div>
                {mine ? (
                  <button
                    type="button"
                    disabled={chain.busy}
                    onClick={() => void act(() => chain.cancelListing(l.tokenId), ["Listing cancelled", `Seed #${l.tokenId} is back in your wallet.`])}
                    className="btn btn-sm btn-soft shrink-0"
                  >
                    Cancel
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={chain.busy || !chain.connected}
                    onClick={() => void act(() => chain.buyListing(l), [`Bought seed #${l.tokenId}`, `Paid ${formatUsdt(l.price)} USDT on KUB.`])}
                    className="btn btn-sm btn-sky shrink-0"
                  >
                    Buy {formatUsdt(l.price)} USDT
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="tile space-y-2 p-2.5">
        <div className="text-[11px] font-bold">Sell a bred seed</div>
        {!chain.connected ? (
          <p className="text-[11px] text-ink-soft">Connect a KUB wallet to sell.</p>
        ) : sellable.length === 0 ? (
          <p className="text-[11px] text-ink-soft">Only bred seeds you have not planted can be sold. Starting seeds are free for everyone.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <select value={sellId} onChange={(e) => setSellId(Number(e.target.value))} aria-label="Seed to sell" className="field min-w-0 flex-1">
              <option value={0}>Choose a seed…</option>
              {sellable.map((s) => (
                <option key={s.tokenId} value={s.tokenId}>
                  #{s.tokenId} {seedLabel(chain, s.seed)}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={sellPrice}
              onChange={(e) => setSellPrice(e.target.value)}
              aria-label="Price in USDT"
              className="field w-24"
            />
            <button
              type="button"
              disabled={chain.busy || !sellId}
              onClick={() =>
                void act(() => chain.listSeed(sellId, sellPrice), [`Seed #${sellId} listed`, `${sellPrice} USDT on the market.`]).then(() => setSellId(0))
              }
              className="btn btn-sm btn-forest"
            >
              List
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
