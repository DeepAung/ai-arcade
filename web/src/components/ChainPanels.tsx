"use client";

import React, { useEffect, useState } from "react";
import type { BrowserProvider } from "ethers";
import {
  ArrowRightLeft,
  Check,
  Coins,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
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
  txBuyUsdtBooster,
  txClaimGroveCoins,
  txClaimSolanaSunberryOnKub,
  txFaucetTestUsdt,
  txStampSolanaPassportOnKub,
  txSwapKubToUsdt,
} from "@/lib/kub/kubClient";
import type { ChainSeedEntry } from "@/lib/kub/grove";
import type { GroveChain } from "@/lib/kub/useGroveChain";
import {
  SOLANA_CLUSTER,
  solscanTxUrl,
  txSolanaStampPassport,
  txSolanaSummonSunberry,
} from "@/lib/solana/solanaClient";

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
  const [swapKub, setSwapKub] = useState("0.5");
  const [quotedUsdt, setQuotedUsdt] = useState<string>("");

  useEffect(() => {
    let active = true;
    const n = Number(swapKub);
    if (!Number.isFinite(n) || n <= 0) {
      setQuotedUsdt("");
      return;
    }
    quoteKubToUsdt(swapKub)
      .then((q) => {
        if (active) setQuotedUsdt(q);
      })
      .catch(() => {
        if (active) setQuotedUsdt("");
      });
    return () => {
      active = false;
    };
  }, [swapKub]);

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
      setBusyMsg(`Swapping ${swapKub} KUB → USDT on KUBLERX...`);
      const hash = await txSwapKubToUsdt(kubProvider, swapKub);
      onAddKubTx(hash, `KUBLERX Swap ${swapKub} KUB → USDT`);
      await onRefreshBalances();
      pushToast("KUBLERX Swap Confirmed!", "USDT added to your wallet.", "chain");
    } catch (e) {
      pushToast("Swap Failed", e instanceof Error ? e.message : "Tx rejected", "warn");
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
              <span className="flex items-center gap-1 font-bold">
                <ArrowRightLeft className="h-3.5 w-3.5 text-forest" aria-hidden />
                KUBLERX swap (KUB → USDT)
              </span>
              {quotedUsdt && <span className="text-ink-soft">≈ {quotedUsdt} USDT</span>}
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                min="0.1"
                step="0.1"
                value={swapKub}
                onChange={(e) => setSwapKub(e.target.value)}
                aria-label="KUB amount to swap"
                className="field w-24"
              />
              <button
                type="button"
                onClick={handleSwap}
                disabled={busy}
                className="btn btn-sm btn-forest flex-1"
              >
                Swap {swapKub} KUB
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-ink-soft">Testing? Grab free Test USDT.</span>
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
  state: GameState;
  kubProvider: BrowserProvider | null;
  kubAddress: string;
  kubWalletName: string;
  balances: KubBalances | null;
  solanaAddress: string;
  solanaBalance: string;
  busyMsg: string;
  setBusyMsg: (m: string) => void;
  onConnectKub: () => void;
  onConnectKubWC: () => void;
  onConnectSolana: () => void;
  onRefreshBalances: () => Promise<void>;
  onClaimedGrove: (hash: string) => void;
  /** Rev 1 Heritage mint is gone; kept optional so callers still compile. */
  onMintedSeed?: (seedKey: string, tokenId: number, hash: string) => void;
  /** Rev 2 chain layer (useGroveChain()). When set, the hub shows the seed panel: mint, breed, harvest, name. */
  chain?: GroveChain;
  onAddSeedFromChain: (tokenId: number) => Promise<void>;
  onSolanaSummoned: (sig: string) => void;
  onAddKubTx: (hash: string, label: string) => void;
  onAddSolanaTx: (sig: string, label: string) => void;
  pushToast: (title: string, detail: string, tone?: "good" | "rare" | "warn" | "chain") => void;
}

export function ChainHubPanel({
  state,
  kubProvider,
  kubAddress,
  kubWalletName,
  balances,
  solanaAddress,
  solanaBalance,
  busyMsg,
  setBusyMsg,
  onConnectKub,
  onConnectKubWC,
  onConnectSolana,
  onRefreshBalances,
  onClaimedGrove,
  onAddSeedFromChain,
  onSolanaSummoned,
  onAddKubTx,
  onAddSolanaTx,
  pushToast,
  chain,
}: ChainHubPanelProps) {
  const [lastSolSig, setLastSolSig] = useState<string>("");

  const handleClaimGrove = async () => {
    if (!kubProvider) return onConnectKub();
    const amt = Math.max(250, state.unclaimedOnChainCoins);
    try {
      setBusyMsg(`Claiming ${amt} GROVE ERC-20 tokens on ${KUB_NET.name}...`);
      const hash = await txClaimGroveCoins(kubProvider, amt);
      onClaimedGrove(hash);
      await onRefreshBalances();
      pushToast(`Claimed ${amt} GROVE!`, "Minted on KUB Chain.", "chain");
    } catch (e) {
      pushToast("Claim Failed", e instanceof Error ? e.message : "Tx rejected", "warn");
    } finally {
      setBusyMsg("");
    }
  };

  const handleSolanaSummon = async () => {
    if (!solanaAddress) return onConnectSolana();
    try {
      setBusyMsg(`Sending Solana ${SOLANA_CLUSTER} summon tx via Phantom...`);
      const { signature } = await txSolanaSummonSunberry(kubAddress || undefined);
      setLastSolSig(signature);
      onAddSolanaTx(signature, "Summon Solana Sunberry + Solar Flare");
      onSolanaSummoned(signature);
      pushToast(
        "Solana Sunberry Summoned!",
        "Solar Flare weather active! You can now mint it on KUB too.",
        "rare"
      );
    } catch (e) {
      pushToast("Solana Tx Failed", e instanceof Error ? e.message : "Rejected", "warn");
    } finally {
      setBusyMsg("");
    }
  };

  const handleMintSunberryOnKub = async () => {
    if (!kubProvider) return onConnectKub();
    if (!lastSolSig) return;
    try {
      setBusyMsg("Minting cross-chain Solana Sunberry NFT on KUB...");
      const { hash, tokenId } = await txClaimSolanaSunberryOnKub(
        kubProvider,
        lastSolSig
      );
      onAddKubTx(hash, `Cross-Chain Solana Sunberry NFT #${tokenId}`);
      await onRefreshBalances();
      if (tokenId) await onAddSeedFromChain(tokenId);
      setLastSolSig("");
      pushToast(
        `Solana Sunberry #${tokenId} Minted on KUB!`,
        "Solana proof permanently linked on-chain.",
        "rare"
      );
    } catch (e) {
      pushToast("KUB Claim Failed", e instanceof Error ? e.message : "Rejected", "warn");
    } finally {
      setBusyMsg("");
    }
  };

  const handleStampPassport = async (nft: ChainSeedEntry) => {
    if (!solanaAddress) return onConnectSolana();
    try {
      setBusyMsg(`Stamping KUB NFT #${nft.tokenId} onto Solana ${SOLANA_CLUSTER}...`);
      const { signature } = await txSolanaStampPassport({
        kubNftAddress: CONTRACTS.groveNft,
        tokenId: nft.tokenId,
        speciesId: nft.seed.line,
        cultivarName: chain?.registry.lines[nft.seed.line]?.name ?? nft.seed.line,
        v: nft.seed.genes.V,
        b: nft.seed.genes.B,
        l: nft.seed.genes.L,
      });
      onAddSolanaTx(signature, `Passport Stamp KUB #${nft.tokenId}`);

      if (kubProvider) {
        setBusyMsg("Linking Solscan signature back onto KUB NFT...");
        const kubHash = await txStampSolanaPassportOnKub(
          kubProvider,
          nft.tokenId,
          signature
        );
        onAddKubTx(kubHash, `Linked Solana Passport to #${nft.tokenId}`);
        await onRefreshBalances();
        await chain?.refresh();
      }
      pushToast(
        `Passport Stamped (#${nft.tokenId})!`,
        "KubScan & Solscan now point to each other!",
        "rare"
      );
    } catch (e) {
      pushToast("Passport Failed", e instanceof Error ? e.message : "Rejected", "warn");
    } finally {
      setBusyMsg("");
    }
  };

  const busy = Boolean(busyMsg);

  return (
    <div className="space-y-3">
      {busy && <BusyNote msg={busyMsg} />}

      {/* KUB wallet & GROVE claim */}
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
              Optional — connect to mint seed NFTs, breed and harvest on chain, claim GROVE and use USDT.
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
                { label: "GROVE", value: balances?.grove ?? "—" },
                { label: "NFTs", value: String(balances?.nftCount ?? 0) },
              ].map((b) => (
                <div key={b.label} className="tile px-1 py-1.5">
                  <div className="text-sm font-bold tabular-nums">{b.value}</div>
                  <div className="font-pixel text-[9px] text-ink-soft">{b.label}</div>
                </div>
              ))}
            </div>
            <button type="button" onClick={handleClaimGrove} disabled={busy} className="btn w-full">
              <Coins className="h-4 w-4" aria-hidden />
              Claim {Math.max(250, state.unclaimedOnChainCoins)} GROVE
            </button>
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

      {/* Rev 2 seeds on chain: mint, breed, harvest, name */}
      {chain && (
        <GroveChainPanel
          chain={chain}
          onStampPassport={solanaAddress || kubProvider ? handleStampPassport : undefined}
          pushToast={pushToast}
        />
      )}

      {/* Solana cross-chain portal */}
      <SectionCard
        icon={<Sparkles className="h-4 w-4 text-violet-600" aria-hidden />}
        title="Solana portal"
        aside={
          solanaAddress ? (
            <span className="chip px-1.5 py-0.5 font-mono text-[10px]">
              {solanaAddress.slice(0, 4)}…{solanaAddress.slice(-4)} · {solanaBalance} SOL
            </span>
          ) : (
            <button type="button" onClick={onConnectSolana} className="btn btn-sm btn-soft">
              Connect Phantom
            </button>
          )
        }
      >
        <p className="text-[11px] text-ink-soft">
          A Solana memo tx ({SOLANA_CLUSTER}) summons the <b className="text-ink">Solana Sunberry</b> and
          Solar Flare weather (×10) — then mint it on KUB.
        </p>
        <button type="button" onClick={handleSolanaSummon} disabled={busy} className="btn btn-sky w-full">
          Summon Solana Sunberry
        </button>
        {lastSolSig && (
          <button
            type="button"
            onClick={handleMintSunberryOnKub}
            disabled={busy}
            className="btn btn-forest w-full"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden />
            Mint Sunberry NFT on KUB
          </button>
        )}
      </SectionCard>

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
  onStampPassport,
  pushToast,
}: {
  chain: GroveChain;
  /** Optional Solana passport stamp for a seed (the hub passes its own handler). */
  onStampPassport?: (seed: ChainSeedEntry) => void | Promise<void>;
  pushToast?: Toast;
}) {
  const [pick, setPick] = useState<number[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [lastHarvest, setLastHarvest] = useState<LastHarvest | null>(null);
  const [lastBreed, setLastBreed] = useState<{ tokenId: number; line: string; known: boolean; hash: string } | null>(null);
  const toast: Toast = pushToast ?? (() => {});
  const busy = chain.busy;
  const lineName = (key: string) => chain.registry.lines[key]?.name ?? key;

  // Every action throws on failure; the error is already in chain.error and chain.txs.
  const act = async <T,>(fn: () => Promise<T>, ok?: (r: T) => void) => {
    try {
      const r = await fn();
      ok?.(r);
    } catch (e) {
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
    return act(
      () => chain.breed(a, b),
      (r) => {
        setPick([]);
        setLastBreed({ tokenId: r.tokenId, line: r.lineKey, known: r.known, hash: r.hash });
        toast(`Bred seed #${r.tokenId}`, `${r.known ? "Known line" : "New roll"}: ${r.lineKey}`, "rare");
      },
    );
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
                        {s.solanaPassport ? (
                          <span className="text-[10px] font-semibold text-violet-700" title={s.solanaPassport}>
                            SOL ✓
                          </span>
                        ) : (
                          onStampPassport && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void onStampPassport(s)}
                              className="text-[10px] font-semibold text-violet-700 underline disabled:opacity-50"
                            >
                              SOL
                            </button>
                          )
                        )}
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
                Breed → seed #{lastBreed.tokenId} · {lineName(lastBreed.line)} {lastBreed.known ? "" : "(discovery roll)"}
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
                  <div key={i} className="flex items-center justify-between gap-2">
                    <span>
                      Fruit {i + 1}: {f.weightG} g · {f.tier} · {f.quality}
                      {f.mutation ? ` · ${f.mutation}` : ""} · {f.price} coins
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
            <form
              key={l.id}
              className="flex gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                const name = (names[l.id] ?? "").trim();
                if (!name) return;
                void act(() => chain.nameLine(l.chainId!, name), () => toast("Line named", name, "rare"));
              }}
            >
              <input
                value={names[l.id] ?? ""}
                onChange={(e) => setNames((n) => ({ ...n, [l.id]: e.target.value }))}
                maxLength={28}
                placeholder={`${l.id}: 1-14 characters`}
                aria-label={`Name for ${l.id}`}
                className="min-w-0 flex-1 rounded-[5px] border-2 border-ink/20 px-2 py-1 text-xs"
              />
              <button type="submit" disabled={busy || ![...(names[l.id] ?? "").trim()].length} className="btn btn-sm">
                Name
              </button>
            </form>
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
