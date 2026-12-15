"use client";

import React, { useEffect, useState } from "react";
import type { BrowserProvider } from "ethers";
import {
  ArrowRightLeft,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  Sparkles,
  Sprout,
  Wallet,
} from "lucide-react";
import type { GameState } from "@/game/types";
import { BASE_LINES, TRAIT_MAP, harvest as specHarvest, harvestsLeft, type HarvestResult, type Seed } from "@/game/spec";
import { CLAIM_RECORD } from "@/lib/kub/abi";
import {
  CONTRACTS,
  IS_MAINNET,
  KUB_NET,
  explorerAddressUrl,
  explorerTokenUrl,
  explorerTxUrl,
} from "@/lib/kub/config";
import type { KubBalances } from "@/lib/kub/kubClient";
import {
  quoteKubToUsdt,
  quoteUsdtToKub,
  txBuyUsdtBooster,
  txFaucetTestUsdt,
  txSwapKubToUsdt,
  txSwapUsdtToKub,
} from "@/lib/kub/kubClient";
import type { ChainSeedEntry } from "@/lib/kub/grove";
import type { GroveChain } from "@/lib/kub/useGroveChain";
import { lineNameChoices } from "@/lib/lineNames";
import { solscanTxUrl } from "@/lib/solana/pass";
import { isShowpiece, rareCard } from "./RareFx";
import { shortAddress } from "./ui";
import { MarketPanel } from "./MarketPanel";
import { SolanaPassPanel } from "./SolanaPassPanel";

type SwapDir = "kubToUsdt" | "usdtToKub";

interface UsdtShopPanelProps {
  kubProvider: BrowserProvider | null;
  kubAddress: string;
  balances: KubBalances | null;
  busyMsg: string;
  setBusyMsg: (m: string) => void;
  onConnectKub: () => void;
  onRefreshBalances: () => Promise<void>;
  onAddKubTx: (hash: string, label: string) => void;
  onUsdtStarlit: () => void;
  onUsdtUnlockPot: () => void;
  onAddSeedFromChain: (tokenId: number) => Promise<void>;
  pushToast: (title: string, detail: string, tone?: "good" | "rare" | "warn" | "chain") => void;
}

export function UsdtShopPanel({
  kubProvider,
  kubAddress,
  balances,
  busyMsg,
  setBusyMsg,
  onConnectKub,
  onRefreshBalances,
  onAddKubTx,
  onUsdtStarlit,
  onUsdtUnlockPot,
  onAddSeedFromChain,
  pushToast,
}: UsdtShopPanelProps) {
  const [dir, setDir] = useState<SwapDir>("kubToUsdt");
  const [amount, setAmount] = useState("0.5");
  const [quote, setQuote] = useState("");
  const inSym = dir === "kubToUsdt" ? "KUB" : "USDT";
  const outSym = dir === "kubToUsdt" ? "USDT" : "KUB";

  useEffect(() => {
    if (!IS_MAINNET) return; // the KKUB/USDT pool exists on mainnet only
    let active = true;
    const n = Number(amount);
    if (!Number.isFinite(n) || n <= 0) {
      setQuote("");
      return;
    }
    (dir === "kubToUsdt" ? quoteKubToUsdt(amount) : quoteUsdtToKub(amount)).then(
      (q) => active && setQuote(q),
      () => active && setQuote(""),
    );
    return () => {
      active = false;
    };
  }, [amount, dir]);

  const handleFaucet = async () => {
    if (!kubProvider) return onConnectKub();
    try {
      setBusyMsg("Requesting 10 Test USDT from MockUSDT faucet...");
      const hash = await txFaucetTestUsdt(kubProvider);
      onAddKubTx(hash, "Faucet 10 Test USDT");
      await onRefreshBalances();
      pushToast("Got 10 Test USDT!", "Ready to buy Greenhouse Boosters.", "chain");
    } catch (e) {
      pushToast("Faucet Failed", e instanceof Error ? e.message : "Tx rejected", "warn");
    } finally {
      setBusyMsg("");
    }
  };

  const handleSwap = async () => {
    if (!kubProvider) return onConnectKub();
    try {
      if (dir === "kubToUsdt") {
        setBusyMsg(`Swapping ${amount} KUB → USDT on KUBLERX...`);
        const hash = await txSwapKubToUsdt(kubProvider, amount);
        onAddKubTx(hash, `KUBLERX swap ${amount} KUB → USDT`);
        pushToast("Swap confirmed", "USDT added to your wallet.", "chain");
      } else {
        const res = await txSwapUsdtToKub(kubProvider, amount, setBusyMsg);
        res.hashes.forEach((h, i) => onAddKubTx(h, i === 0 ? `KUBLERX swap ${amount} USDT → KKUB` : "Unwrap KKUB → KUB"));
        pushToast(
          "Swap confirmed",
          res.unwrapped
            ? `${Number(res.kkubOut).toFixed(4)} KUB added to your wallet.`
            : `Your wallet cannot take KUB from the unwrapper (smart account), so you hold ${Number(res.kkubOut).toFixed(4)} KKUB (1:1 KUB).`,
          "chain",
        );
      }
      await onRefreshBalances();
    } catch (e) {
      pushToast("Swap failed", e instanceof Error ? e.message : "Tx rejected", "warn");
    } finally {
      setBusyMsg("");
    }
  };

  const handleBuy = async (itemType: 1 | 2 | 3) => {
    if (!kubProvider) return onConnectKub();
    try {
      const res = await txBuyUsdtBooster(kubProvider, itemType, (m) =>
        setBusyMsg(m)
      );
      const label =
        itemType === 1
          ? "USDT Starlit Weather (0.05 USDT)"
          : itemType === 2
          ? "USDT Extra Pot (0.10 USDT)"
          : "USDT Mystery Rare Pod (0.05 USDT)";
      onAddKubTx(res.hash, label);
      await onRefreshBalances();
      if (itemType === 1) {
        onUsdtStarlit();
        pushToast("Meteor Shower Summoned!", "Paid 0.05 USDT on KUB Chain.", "rare");
      } else if (itemType === 2) {
        onUsdtUnlockPot();
        pushToast("Extra Pot Unlocked!", "Paid 0.10 USDT on KUB Chain.", "rare");
      } else if (res.mintedTokenId) {
        await onAddSeedFromChain(res.mintedTokenId);
        pushToast(
          `Mystery Pod Opened (#${res.mintedTokenId})!`,
          "Provably-fair Heritage Seed minted on KUB Chain!",
          "rare"
        );
      }
    } catch (e) {
      pushToast("USDT Purchase Failed", e instanceof Error ? e.message : "Tx failed", "warn");
    } finally {
      setBusyMsg("");
    }
  };

  const busy = Boolean(busyMsg);
  const boosters = [
    {
      type: 1 as const,
      title: "Summon meteor shower",
      detail: "Starlit weather now — ×10 fruit mutations",
      price: "0.05",
    },
    {
      type: 3 as const,
      title: `Mystery rare seed pod`,
      detail: `${IS_MAINNET ? "Durian Entropy" : "On-chain RNG"} roll: a random starting seed NFT`,
      price: "0.05",
    },
    {
      type: 2 as const,
      title: "Unlock next garden pot",
      detail: "Adds a pot to your shelves",
      price: "0.10",
    },
  ];

  return (
    <div className="panel space-y-2.5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="panel-title">USDT greenhouse</h3>
          <p className="mt-0.5 text-[11px] text-ink-soft">
            {IS_MAINNET ? "Bridged USDT on KUB Mainnet" : "Test USDT on KUB Testnet"}
          </p>
        </div>
        {kubAddress ? (
          <span className="chip px-2 py-0.5 text-xs font-bold tabular-nums">
            {balances?.usdt ?? "0.00"} USDT
          </span>
        ) : (
          <button type="button" onClick={onConnectKub} className="btn btn-sm btn-soft">
            <Wallet className="h-3.5 w-3.5" aria-hidden />
            Connect
          </button>
        )}
      </div>

      {busy && <BusyNote msg={busyMsg} />}

      <div className="tile p-2.5">
        {IS_MAINNET ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setDir(dir === "kubToUsdt" ? "usdtToKub" : "kubToUsdt");
                  setQuote("");
                }}
                className="flex items-center gap-1 font-bold"
                title="Flip direction"
              >
                <ArrowRightLeft className="h-3.5 w-3.5 text-forest" aria-hidden />
                KUBLERX swap ({inSym} → {outSym})
              </button>
              {quote && (
                <span className="text-ink-soft">
                  ≈ {quote} {outSym}
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                min="0.01"
                step="0.1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-label={`${inSym} amount to swap`}
                className="field w-24"
              />
              <button
                type="button"
                onClick={handleSwap}
                disabled={busy}
                className="btn btn-sm btn-forest flex-1"
              >
                Swap {amount} {inSym}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-ink-soft">Testnet has no KUB/USDT pool. Grab free Test USDT.</span>
            <button
              type="button"
              onClick={handleFaucet}
              disabled={busy}
              className="btn btn-sm btn-forest shrink-0"
            >
              +10 Test USDT
            </button>
          </div>
        )}
      </div>

      <div className="space-y-1.5">
        {boosters.map((b) => (
          <button
            key={b.type}
            type="button"
            onClick={() => handleBuy(b.type)}
            disabled={busy}
            className="tile flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition hover:border-leaf disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span className="min-w-0">
              <span className="block text-[13px] font-bold">{b.title}</span>
              <span className="block text-[11px] text-ink-soft">{b.detail}</span>
            </span>
            <span className="btn btn-sm btn-sky pointer-events-none shrink-0">{b.price} USDT</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function BusyNote({ msg }: { msg: string }) {
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-[5px] border-2 border-sky bg-[#eaf6fc] px-3 py-2 text-xs font-semibold text-[#173f55]"
    >
      <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
      <span>{msg}</span>
    </div>
  );
}

function SectionCard({
  icon,
  title,
  aside,
  children,
}: {
  icon?: React.ReactNode;
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="panel space-y-2.5 p-3">
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h3 className="panel-title flex min-w-0 items-center gap-1.5">
          {icon}
          {title}
        </h3>
        {aside && <div className="ml-auto max-w-full overflow-hidden">{aside}</div>}
      </div>
      {children}
    </div>
  );
}

interface ChainHubPanelProps {
  /** The fields this panel reads from the app state (web/src/game/grove.ts). */
  state: Pick<GameState, "kubTxHistory" | "solanaTxHistory">;
  kubAddress: string;
  kubWalletName: string;
  balances: KubBalances | null;
  solanaAddress: string;
  solanaBalance: string;
  busyMsg: string;
  onConnectKub: () => void;
  onConnectKubWC: () => void;
  onConnectSolana: (walletName: string) => void;
  onRefreshBalances: () => Promise<void>;
  /** Rev 1 Heritage mint is gone; kept optional so callers still compile. */
  onMintedSeed?: (seedKey: string, tokenId: number, hash: string) => void;
  /** Rev 2 chain layer (useGroveChain()). When set, the hub shows the seed panel, the seed market and the Solana pass. */
  chain?: GroveChain;
  /** Greenhouse Pass perk: Rainbow weather on demand. */
  onSummonPassWeather: () => void;
  onAddSolanaTx: (sig: string, label: string) => void;
  pushToast: (title: string, detail: string, tone?: "good" | "rare" | "warn" | "chain") => void;
}

export function ChainHubPanel({
  state,
  kubAddress,
  kubWalletName,
  balances,
  solanaAddress,
  solanaBalance,
  busyMsg,
  onConnectKub,
  onConnectKubWC,
  onConnectSolana,
  onRefreshBalances,
  onSummonPassWeather,
  onAddSolanaTx,
  pushToast,
  chain,
}: ChainHubPanelProps) {
  const busy = Boolean(busyMsg);

  return (
    <div className="space-y-3">
      {busy && <BusyNote msg={busyMsg} />}

      {/* KUB wallet */}
      <SectionCard
        icon={<Wallet className="h-4 w-4" aria-hidden />}
        title="KUB wallet"
        aside={
          <span className="chip px-1.5 py-0.5 text-[11px] font-semibold">
            <span
              className={`h-2 w-2 rounded-full ${kubAddress ? "bg-leaf" : "bg-stone-300"}`}
              aria-hidden
            />
            {KUB_NET.name} · {KUB_NET.id}
          </span>
        }
      >
        {!kubAddress ? (
          <>
            <p className="text-xs text-ink-soft">
              Optional — connect to own seed NFTs, breed and harvest on chain, trade seeds for USDT and use the
              Solana pass. MetaMask can hold KUB and Solana in one wallet.
            </p>
            <div className="flex gap-2">
              <button type="button" onClick={onConnectKub} className="btn flex-1">
                <Wallet className="h-4 w-4" aria-hidden />
                Connect wallet
              </button>
              {process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID && (
                <button type="button" onClick={onConnectKubWC} className="btn btn-soft">
                  KUB Wallet QR
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate font-mono text-ink-soft">
                {kubWalletName}: {kubAddress.slice(0, 6)}…{kubAddress.slice(-4)}
              </span>
              <button
                type="button"
                onClick={onRefreshBalances}
                className="btn btn-sm btn-soft !px-1.5"
                aria-label="Refresh balances"
                title="Refresh balances"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5 text-center">
              {[
                { label: KUB_NET.symbol, value: balances?.kub ?? "—" },
                { label: "USDT", value: balances?.usdt ?? "—" },
                { label: "NFTs", value: String(balances?.nftCount ?? 0) },
              ].map((b) => (
                <div key={b.label} className="tile px-1 py-1.5">
                  <div className="text-sm font-bold tabular-nums">{b.value}</div>
                  <div className="font-pixel text-[9px] text-ink-soft">{b.label}</div>
                </div>
              ))}
            </div>
            {CONTRACTS.groveGame && (
              <a
                href={explorerAddressUrl(CONTRACTS.groveGame)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1 text-[11px] font-semibold text-forest hover:underline"
              >
                Game contract on KubScan <ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            )}
          </>
        )}
      </SectionCard>

      {/* Rev 2 seeds on chain: mint, breed, harvest, name; then the market and the Solana pass */}
      {chain && <GroveChainPanel chain={chain} pushToast={pushToast} />}
      {chain && <MarketPanel chain={chain} pushToast={pushToast} />}
      {chain && (
        <SolanaPassPanel
          chain={chain}
          solanaAddress={solanaAddress}
          solanaBalance={solanaBalance}
          onConnectSolana={onConnectSolana}
          onAddSolanaTx={onAddSolanaTx}
          onSummonPassWeather={onSummonPassWeather}
          pushToast={pushToast}
        />
      )}

      {/* On-chain proofs */}
      {(state.kubTxHistory.length > 0 || state.solanaTxHistory.length > 0) && (
        <SectionCard title="Transactions">
          <div className="space-y-1">
            {state.kubTxHistory.slice(0, 5).map((tx) => (
              <a
                key={tx.hash}
                href={explorerTxUrl(tx.hash)}
                target="_blank"
                rel="noreferrer"
                className="tile flex items-center justify-between px-2 py-1 text-[11px] hover:border-leaf"
              >
                <span className="truncate">KUB · {tx.label}</span>
                <span className="ml-2 flex shrink-0 items-center gap-1 font-mono text-ink-soft">
                  {tx.hash.slice(0, 8)}… <ExternalLink className="h-3 w-3" aria-hidden />
                </span>
              </a>
            ))}
            {state.solanaTxHistory.slice(0, 5).map((tx) => (
              <a
                key={tx.sig}
                href={solscanTxUrl(tx.sig)}
                target="_blank"
                rel="noreferrer"
                className="tile flex items-center justify-between px-2 py-1 text-[11px] hover:border-leaf"
              >
                <span className="truncate">SOL · {tx.label}</span>
                <span className="ml-2 flex shrink-0 items-center gap-1 font-mono text-ink-soft">
                  {tx.sig.slice(0, 8)}… <ExternalLink className="h-3 w-3" aria-hidden />
                </span>
              </a>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------
// Rev 2 seed panel: connect, my seed NFTs, mint / breed / harvest / name, tx status with KubScan links.
// Self-contained: give it useGroveChain() and it works on its own.
// ---------------------------------------------------------------------------------------------------------------

type Toast = (title: string, detail: string, tone?: "good" | "rare" | "warn" | "chain") => void;

interface LastHarvest {
  seedId: number;
  rollId: bigint;
  hash: string;
  seedReturned: number;
  result: HarvestResult;
  line: string;
}

const PHASE_LABEL: Record<string, string> = {
  wallet: "Confirm in wallet",
  mining: "Mining",
  rolling: "Rolling",
  settling: "Revealing",
  done: "Done",
  error: "Failed",
};

function shortHash(h: string) {
  return `${h.slice(0, 8)}…`;
}

/** Copies a full tx hash (for the hackathon submission form); flashes a check when copied. */
function CopyHash({ hash }: { hash: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      title={hash}
      aria-label={`Copy transaction hash ${hash}`}
      onClick={() =>
        void navigator.clipboard.writeText(hash).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        })
      }
      className="shrink-0 text-ink-soft hover:text-forest"
    >
      {copied ? <Check className="h-3 w-3 text-forest" aria-hidden /> : <Copy className="h-3 w-3" aria-hidden />}
    </button>
  );
}

function traitNames(seed: Seed) {
  return seed.traits.map((t) => TRAIT_MAP[t]?.name ?? t).join(", ");
}

export function GroveChainPanel({
  chain,
  pushToast,
}: {
  chain: GroveChain;
  pushToast?: Toast;
}) {
  const [pick, setPick] = useState<number[]>([]);
  const [names, setNames] = useState<Record<string, string[]>>({});
  const [lastHarvest, setLastHarvest] = useState<LastHarvest | null>(null);
  const [lastBreed, setLastBreed] = useState<{ tokenId: number; line: string; known: boolean; parents: string[]; hash: string } | null>(null);
  const toast: Toast = pushToast ?? (() => {});
  const busy = chain.busy;
  const lineName = (key: string) => chain.registry.lines[key]?.name ?? key;

  // Every action throws on failure; the error is already in chain.error and chain.txs.
  const act = async <T,>(fn: () => Promise<T>, ok?: (r: T) => void, failed?: () => void) => {
    try {
      const r = await fn();
      ok?.(r);
    } catch (e) {
      failed?.();
      toast("Chain action failed", e instanceof Error ? e.message : String(e), "warn");
    }
  };

  const togglePick = (id: number) =>
    setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id].slice(-2)));

  const doHarvest = (entry: ChainSeedEntry) =>
    act(
      () => chain.harvest(entry.tokenId),
      (r) => {
        // Fruit from the chain's reveal with the spec rules (weather is the game's; none here).
        const result = specHarvest(entry.seed, r.rng, {}, chain.registry);
        setLastHarvest({ seedId: entry.tokenId, rollId: r.rollId, hash: r.hash, seedReturned: r.seedReturned, result, line: entry.seed.line });
        toast(
          `Harvested #${entry.tokenId}`,
          `${result.fruits.length} fruit${r.seedReturned ? ` + seed #${r.seedReturned} returned` : ""}`,
          "chain",
        );
      },
    );

  const doBreed = () => {
    const [a, b] = pick;
    const parents = picked.map((s) => s.seed.line);
    return act(
      () => chain.breed(a, b),
      (r) => {
        setPick([]);
        setLastBreed({ tokenId: r.tokenId, line: r.lineKey, known: r.known, parents, hash: r.hash });
        toast(`Bred seed #${r.tokenId}`, "See what came out under Last rolls.", "rare");
      },
    );
  };

  /**
   * What a breed came to. The contract settles one breed after the other: the first one of a pair creates the line
   * and is its First Finder, every later one gets that same line, so two players never own or name it twice.
   */
  const breedNews = ({ line: key, known, parents }: { line: string; known: boolean; parents: string[] }): string => {
    const line = chain.registry.lines[key];
    if (!line) return "Reading the new line from KUB…";
    const name = line.name === line.id ? "an unnamed line" : line.name;
    if (parents.includes(key)) return parents[0] === parents[1] ? `${name}, like both parents` : `No new line: it took after ${name}`;
    if (!known) return line.name === line.id ? "New line! You are the First Finder: name it below" : `New line! You are the First Finder of ${name}`;
    if (!line.discoverer || line.discoverer.toLowerCase() === chain.address.toLowerCase()) return `${name}, your own line`;
    const by = shortAddress(line.discoverer);
    return line.name === line.id ? `Co-discoverer: ${by} settled this pair first and is still choosing the name` : `Co-discoverer of ${name}: ${by} settled this pair first`;
  };

  const recordFor = (lineKey: string) => chain.records.find((r) => r.lineKey === lineKey);

  if (!chain.configured) {
    return (
      <SectionCard icon={<Sprout className="h-4 w-4" aria-hidden />} title="Seeds on chain">
        <p className="text-xs text-ink-soft">
          {IS_MAINNET
            ? "Pixel Grove is not deployed on KUB Mainnet yet — the game contracts go live at the mainnet release. Testnet stays available in the meantime."
            : "No game contract set for this network. Set NEXT_PUBLIC_GROVE_GAME_ADDRESS and NEXT_PUBLIC_GROVE_NFT_ADDRESS."}
        </p>
      </SectionCard>
    );
  }

  const picked = pick.map((id) => chain.seeds.find((s) => s.tokenId === id)).filter(Boolean) as ChainSeedEntry[];
  const breedBlocked = picked.some((s) => s.seed.chain?.harvestsUsed || s.harvestPending);

  return (
    <div className="space-y-3">
      <SectionCard
        icon={<Sprout className="h-4 w-4" aria-hidden />}
        title="Seeds on chain"
        aside={
          <span className="chip flex max-w-full items-center truncate px-1.5 py-0.5 text-[11px] font-semibold">
            <span className={`h-2 w-2 shrink-0 rounded-full ${chain.connected ? "bg-leaf" : "bg-stone-300"}`} aria-hidden />
            <span className="truncate">
              {KUB_NET.name} · {KUB_NET.id}
            </span>
          </span>
        }
      >
        {!chain.connected ? (
          <>
            <div className="flex gap-2">
              <button type="button" onClick={() => act(() => chain.connect())} className="btn flex-1">
                <Wallet className="h-4 w-4" aria-hidden />
                Connect wallet
              </button>
              {IS_MAINNET && process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID && (
                <button type="button" onClick={() => act(() => chain.connect("walletconnect"))} className="btn btn-soft">
                  KUB Wallet QR
                </button>
              )}
            </div>
            <p className="text-[10px] text-ink-soft">
              KUB Wallet (QR, mainnet only) is a smart account: it sends transactions, it never signs messages.
            </p>
          </>
        ) : (
          <div className="flex items-center justify-between gap-2 text-xs">
            <a
              href={explorerAddressUrl(chain.address)}
              target="_blank"
              rel="noreferrer"
              className="truncate font-mono text-ink-soft hover:underline"
            >
              {chain.walletName ? `${chain.walletName}: ` : ""}
              {chain.address.slice(0, 6)}…{chain.address.slice(-4)}
            </a>
            <span className="flex shrink-0 items-center gap-2 tabular-nums">
              {chain.balances && (
                <span className="text-ink-soft">
                  {chain.balances.kub} {KUB_NET.symbol} · {chain.balances.usdt} USDT
                </span>
              )}
              <button
                type="button"
                onClick={() => void chain.refresh()}
                className="btn btn-sm btn-soft !px-1.5"
                aria-label="Refresh seeds"
                title="Refresh seeds"
                disabled={chain.loading}
              >
                <RefreshCw className={`h-3.5 w-3.5 ${chain.loading ? "animate-spin" : ""}`} aria-hidden />
              </button>
            </span>
          </div>
        )}

        {chain.wrongNetwork && (
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-[5px] border-2 border-harvest bg-[#fff1df] px-2 py-1 text-[11px]">
            <span className="text-harvest-dark">
              Wallet is on another network — this app runs on {KUB_NET.name} (chain {KUB_NET.id}).
            </span>
            <button type="button" onClick={() => act(() => chain.switchNetwork())} className="btn btn-sm btn-soft shrink-0">
              <ArrowRightLeft className="h-3 w-3" aria-hidden />
              Switch to {KUB_NET.name}
            </button>
          </div>
        )}

        {chain.error && (
          <p role="alert" className="rounded-[5px] border-2 border-harvest bg-[#fff1df] px-2 py-1 text-[11px] text-harvest-dark">
            {chain.error}
          </p>
        )}

        {/* Mint a free starting seed */}
        <div>
          <div className="mb-1 text-[11px] font-semibold text-ink-soft">Mint a free starting seed</div>
          <div className="grid grid-cols-4 gap-1">
            {BASE_LINES.map((l) => (
              <button
                key={l.id}
                type="button"
                disabled={!chain.connected || busy}
                onClick={() => act(() => chain.mintBaseSeed(l.chainId!), (r) => toast(`Minted seed #${r.tokenId}`, l.name, "chain"))}
                className="btn btn-sm btn-soft !px-1 text-[10px]"
              >
                {l.name}
              </button>
            ))}
          </div>
        </div>
      </SectionCard>

      {/* My seeds */}
      {chain.connected && (
        <SectionCard
          title="My seed NFTs"
          aside={<span className="text-[11px] text-ink-soft">{chain.seeds.length} seeds · pick 2 to breed</span>}
        >
          {chain.seeds.length === 0 ? (
            <p className="text-xs text-ink-soft">{chain.loading ? "Loading…" : "No seeds yet: mint one above."}</p>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              {chain.seeds.map((s) => {
                const slot = pick.indexOf(s.tokenId);
                const left = harvestsLeft(s.seed);
                const planted = (s.seed.chain?.harvestsUsed ?? 0) > 0;
                return (
                  <div key={s.tokenId} className={`tile p-2 text-[11px] ${slot >= 0 ? "!border-harvest bg-[#fff1df]" : ""}`}>
                    <button type="button" onClick={() => togglePick(s.tokenId)} aria-pressed={slot >= 0} className="w-full text-left">
                      <span className="flex items-center justify-between font-bold">
                        <span className="truncate">
                          #{s.tokenId} {lineName(s.seed.line)}
                        </span>
                        {slot >= 0 && <span className="font-pixel text-[10px] text-harvest-dark">{slot === 0 ? "A" : "B"}</span>}
                      </span>
                      <span className="block text-[10px] text-ink-soft">
                        V{s.seed.genes.V} B{s.seed.genes.B} L{s.seed.genes.L} · {s.seed.starter ? "starter" : "bred"}
                        {Number.isFinite(left) ? ` · ${left} harvest${left === 1 ? "" : "s"} left` : ""}
                      </span>
                      {s.seed.traits.length > 0 && <span className="block truncate text-[10px] text-ink-soft">{traitNames(s.seed)}</span>}
                    </button>
                    <div className="mt-1 flex items-center justify-between gap-1">
                      <button
                        type="button"
                        disabled={busy || s.harvestPending || left === 0}
                        onClick={() => doHarvest(s)}
                        className="btn btn-sm !px-1.5 text-[10px]"
                      >
                        {s.harvestPending ? "Pending…" : planted ? "Harvest again" : "Harvest"}
                      </button>
                      <span className="flex items-center gap-1.5">
                        <a
                          href={explorerTokenUrl(chain.contracts.nft, s.tokenId)}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Seed #${s.tokenId} on KubScan`}
                          className="text-forest"
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden />
                        </a>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          <button
            type="button"
            onClick={doBreed}
            disabled={pick.length !== 2 || busy || breedBlocked}
            className="btn w-full"
          >
            Breed #{pick[0] ?? "?"} × #{pick[1] ?? "?"}
            {breedBlocked ? " (planted seeds cannot breed)" : ""}
          </button>
          <p className="text-[10px] text-ink-soft">
            Starting seeds are never used up; a bred seed burns when bred. Each breed and harvest is a{" "}
            {IS_MAINNET ? "Durian Entropy" : "testnet commit-reveal"} roll.
          </p>
        </SectionCard>
      )}

      {/* Results */}
      {(lastBreed || lastHarvest) && (
        <SectionCard title="Last rolls">
          {lastBreed && (
            <div className="tile flex items-center justify-between p-2 text-[11px]">
              <span>
                Breed → seed #{lastBreed.tokenId} · <b>{breedNews(lastBreed)}</b>
              </span>
              <span className="flex items-center gap-1.5">
                <CopyHash hash={lastBreed.hash} />
                <a href={explorerTxUrl(lastBreed.hash)} target="_blank" rel="noreferrer" className="text-forest">
                  <ExternalLink className="h-3 w-3" aria-hidden />
                </a>
              </span>
            </div>
          )}
          {lastHarvest && (
            <div className="tile space-y-1 p-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="font-bold">
                  Harvest #{lastHarvest.seedId} · {lineName(lastHarvest.line)}
                  {lastHarvest.seedReturned ? ` · seed #${lastHarvest.seedReturned} returned` : ""}
                </span>
                <span className="flex items-center gap-1.5">
                  <CopyHash hash={lastHarvest.hash} />
                  <a href={explorerTxUrl(lastHarvest.hash)} target="_blank" rel="noreferrer" className="text-forest">
                    <ExternalLink className="h-3 w-3" aria-hidden />
                  </a>
                </span>
              </div>
              {lastHarvest.result.fruits.map((f, i) => {
                const rec = recordFor(lastHarvest.line);
                const beats = !rec || f.weightG > rec.weightG;
                return (
                  <div key={i} className={`flex items-center justify-between gap-2 ${isShowpiece(f.tier) ? `rounded border px-1.5 py-1 ${rareCard(f.tier)}` : ""}`}>
                    <span>
                      Fruit {i + 1}: {f.weightG} g · {f.tier} · {f.quality}
                      {f.mutation ? ` · ${f.mutation}` : ""}
                      {f.affixes.length > 0 ? ` · ${f.affixes.join(", ")}` : ""} · {f.price} coins
                    </span>
                    {CLAIM_RECORD && beats && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          act(
                            () => chain.claimRecord(lastHarvest.rollId, i),
                            (r) => toast(r.broken ? "World record!" : "Record claimed", `${f.weightG} g`, "rare"),
                          )
                        }
                        className="btn btn-sm btn-gold !px-1.5 text-[10px]"
                      >
                        Claim record
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      )}

      {/* Name lines I discovered */}
      {chain.unnamedLines.length > 0 && (
        <SectionCard icon={<Sparkles className="h-4 w-4 text-violet-600" aria-hidden />} title="Name your new line">
          {chain.unnamedLines.map((l) => (
            <div key={l.id} className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-ink-soft">{l.id}: pick one, it is permanent</span>
              {names[l.id] ? (
                names[l.id].map((name) => (
                  <button
                    key={name}
                    type="button"
                    disabled={busy}
                    // A name is unique on chain. When another finder took it a moment ago, offer 3 others.
                    onClick={() => act(() => chain.nameLine(l.chainId!, name), () => toast("Line named", name, "rare"), () => setNames((n) => Object.fromEntries(Object.entries(n).filter(([id]) => id !== l.id))))}
                    className="btn btn-sm btn-soft"
                  >
                    {name}
                  </button>
                ))
              ) : (
                <button
                  type="button"
                  onClick={() => act(() => lineNameChoices(chain.registry, l), (choices) => setNames((n) => ({ ...n, [l.id]: choices })))}
                  className="btn btn-sm"
                >
                  Suggest 3 names
                </button>
              )}
            </div>
          ))}
        </SectionCard>
      )}

      {/* Tx status */}
      {chain.txs.length > 0 && (
        <SectionCard title="Chain activity">
          <div className="space-y-1">
            {chain.txs.slice(0, 6).map((t) => (
              <div key={t.id} className="tile px-2 py-1 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-semibold">{t.label}</span>
                  <span
                    className={`shrink-0 font-pixel text-[9px] ${
                      t.phase === "error" ? "text-harvest-dark" : t.phase === "done" ? "text-forest" : "text-sky"
                    }`}
                  >
                    {t.phase !== "done" && t.phase !== "error" && <Loader2 className="mr-1 inline h-3 w-3 animate-spin" aria-hidden />}
                    {PHASE_LABEL[t.phase] ?? t.phase}
                  </span>
                </div>
                {t.phase !== "done" && <div className="truncate text-[10px] text-ink-soft">{t.message}</div>}
                <div className="flex gap-2 font-mono text-[10px]">
                  {t.hash && (
                    <>
                      <a href={explorerTxUrl(t.hash)} target="_blank" rel="noreferrer" className="text-forest hover:underline">
                        tx {shortHash(t.hash)}
                      </a>
                      <CopyHash hash={t.hash} />
                    </>
                  )}
                  {t.settleHash && (
                    <>
                      <a href={explorerTxUrl(t.settleHash)} target="_blank" rel="noreferrer" className="text-forest hover:underline">
                        reveal {shortHash(t.settleHash)}
                      </a>
                      <CopyHash hash={t.settleHash} />
                    </>
                  )}
                  {t.rollId && <span className="text-ink-soft">roll {t.rollId}</span>}
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}
