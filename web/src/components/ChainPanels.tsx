"use client";

import React, { useEffect, useState } from "react";
import type { BrowserProvider } from "ethers";
import {
  ArrowRightLeft,
  Coins,
  ExternalLink,
  Flame,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { SPECIES_MAP, TIER_CONFIG } from "@/game/data";
import { isHeritageEligible } from "@/game/engine";
import type { GameState, SeedGenome } from "@/game/types";
import {
  CONTRACTS,
  IS_MAINNET,
  KUB_NET,
  explorerAddressUrl,
  explorerTxUrl,
} from "@/lib/kub/config";
import type { KubBalances, OnChainSeed } from "@/lib/kub/kubClient";
import {
  quoteKubToUsdt,
  txBurnToBreed,
  txBuyUsdtBooster,
  txClaimGroveCoins,
  txClaimSolanaSunberryOnKub,
  txFaucetTestUsdt,
  txMintHeritageSeed,
  txStampSolanaPassportOnKub,
  txSwapKubToUsdt,
} from "@/lib/kub/kubClient";
import {
  SOLANA_CLUSTER,
  solscanTxUrl,
  txSolanaStampPassport,
  txSolanaSummonSunberry,
} from "@/lib/solana/solanaClient";
import { PixelSeedIcon } from "./PixelArt";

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
      detail: `${IS_MAINNET ? "Durian Entropy" : "On-chain RNG"} roll: Rare → Mythic Heritage Seed NFT`,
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
      <div className="flex items-center justify-between gap-2">
        <h3 className="panel-title flex items-center gap-1.5">
          {icon}
          {title}
        </h3>
        {aside}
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
  onMintedSeed: (seedKey: string, tokenId: number, hash: string) => void;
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
  onMintedSeed,
  onAddSeedFromChain,
  onSolanaSummoned,
  onAddKubTx,
  onAddSolanaTx,
  pushToast,
}: ChainHubPanelProps) {
  const [breedA, setBreedA] = useState<number>(0);
  const [breedB, setBreedB] = useState<number>(0);
  const [lastSolSig, setLastSolSig] = useState<string>("");

  const ownedNfts: OnChainSeed[] = balances?.ownedSeeds ?? [];
  const mintableBagSeeds = state.seeds.filter(
    (s) => s.genome.heritageTokenId === undefined && isHeritageEligible(s.genome).eligible
  );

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

  const handleMintSeed = async (seedKey: string, genome: SeedGenome) => {
    if (!kubProvider) return onConnectKub();
    const sp = SPECIES_MAP[genome.speciesId];
    if (!sp) return;
    try {
      setBusyMsg(`Minting ${genome.cultivarName ?? sp.name} Heritage NFT on ${KUB_NET.name}...`);
      const { hash, tokenId } = await txMintHeritageSeed(
        kubProvider,
        genome,
        sp.tier,
        genome.cultivarName ?? sp.name
      );
      onMintedSeed(seedKey, tokenId, hash);
      await onRefreshBalances();
      pushToast(
        `Heritage NFT #${tokenId} Minted!`,
        `Genome & AI name saved on ${KUB_NET.name}.`,
        "rare"
      );
    } catch (e) {
      pushToast("Mint Failed", e instanceof Error ? e.message : "Tx rejected", "warn");
    } finally {
      setBusyMsg("");
    }
  };

  const handleBurnToBreed = async () => {
    if (!kubProvider) return onConnectKub();
    if (!breedA || !breedB || breedA === breedB) {
      pushToast("Select 2 Different NFTs", "Pick Parent A and Parent B.", "warn");
      return;
    }
    try {
      const { hash, mintedTokenId } = await txBurnToBreed(
        kubProvider,
        breedA,
        breedB,
        "Entropy Heritage",
        (m) => setBusyMsg(m)
      );
      onAddKubTx(hash, `Burn-to-Breed #${breedA} + #${breedB} → #${mintedTokenId}`);
      setBreedA(0);
      setBreedB(0);
      await onRefreshBalances();
      if (mintedTokenId) await onAddSeedFromChain(mintedTokenId);
      pushToast(
        `Burn-to-Breed Complete (#${mintedTokenId})!`,
        "Provably-fair child NFT minted on KUB Chain.",
        "rare"
      );
    } catch (e) {
      pushToast("Burn-to-Breed Failed", e instanceof Error ? e.message : "Tx failed", "warn");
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

  const handleStampPassport = async (nft: OnChainSeed) => {
    if (!solanaAddress) return onConnectSolana();
    try {
      setBusyMsg(`Stamping KUB NFT #${nft.tokenId} onto Solana ${SOLANA_CLUSTER}...`);
      const { signature } = await txSolanaStampPassport({
        kubNftAddress: CONTRACTS.groveNft,
        tokenId: nft.tokenId,
        speciesId: nft.genome.speciesId,
        cultivarName:
          nft.genome.cultivarName ??
          SPECIES_MAP[nft.genome.speciesId]?.name ??
          "Heritage",
        v: nft.genome.v,
        b: nft.genome.b,
        l: nft.genome.l,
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
              Optional — connect to claim GROVE, mint Heritage NFTs and use USDT.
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

      {/* Mint Heritage Seed NFT */}
      <SectionCard icon={<ShieldCheck className="h-4 w-4" aria-hidden />} title="Heritage seed NFTs">
        {mintableBagSeeds.length === 0 ? (
          <p className="text-xs text-ink-soft">
            Splice 2 seeds and harvest a hybrid to unlock minting.
          </p>
        ) : (
          <div className="space-y-1.5">
            {mintableBagSeeds.slice(0, 4).map((stack) => {
              const sp = SPECIES_MAP[stack.genome.speciesId];
              if (!sp) return null;
              return (
                <div key={stack.key} className="tile flex items-center justify-between gap-2 p-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <PixelSeedIcon genome={stack.genome} size={28} />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold">{stack.genome.cultivarName ?? sp.name}</div>
                      <div className="text-[10px] text-ink-soft">
                        {sp.tier} · V{stack.genome.v} B{stack.genome.b} L{stack.genome.l}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleMintSeed(stack.key, stack.genome)}
                    disabled={busy}
                    className="btn btn-sm btn-gold shrink-0"
                  >
                    Mint
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Burn-to-Breed */}
      <SectionCard
        icon={<Flame className="h-4 w-4 text-harvest-dark" aria-hidden />}
        title="Burn-to-breed"
        aside={<span className="text-[11px] text-ink-soft">{ownedNfts.length} NFTs</span>}
      >
        <p className="text-[11px] text-ink-soft">
          Burn 2 Heritage NFTs for a provably-fair child ({IS_MAINNET ? "Durian Entropy V2.1" : "testnet commit-reveal"}).
        </p>
        {ownedNfts.length >= 2 && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              {ownedNfts.map((n) => {
                const sp = SPECIES_MAP[n.genome.speciesId];
                const isA = breedA === n.tokenId;
                const isB = breedB === n.tokenId;
                return (
                  <div
                    key={n.tokenId}
                    className={`tile p-2 text-[11px] ${isA || isB ? "!border-harvest bg-[#fff1df]" : ""}`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (isA) setBreedA(0);
                        else if (isB) setBreedB(0);
                        else if (!breedA) setBreedA(n.tokenId);
                        else setBreedB(n.tokenId);
                      }}
                      aria-pressed={isA || isB}
                      className="w-full text-left"
                    >
                      <span className="flex items-center justify-between font-bold">
                        <span className="truncate">
                          #{n.tokenId} {sp?.name}
                        </span>
                        {(isA || isB) && (
                          <span className="font-pixel text-[10px] text-harvest-dark">{isA ? "A" : "B"}</span>
                        )}
                      </span>
                      <span className="block text-[10px] text-ink-soft">
                        {sp ? TIER_CONFIG[sp.tier].tier : ""} · V{n.genome.v} B{n.genome.b} L{n.genome.l}
                      </span>
                    </button>
                    <div className="mt-1">
                      {n.genome.solanaPassportTx ? (
                        <a
                          href={solscanTxUrl(n.genome.solanaPassportTx)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[10px] font-semibold text-violet-700 underline"
                        >
                          Solana passport ✓
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleStampPassport(n)}
                          disabled={busy}
                          className="text-[10px] font-semibold text-violet-700 underline disabled:opacity-50"
                        >
                          Stamp on Solana
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <button
              type="button"
              onClick={handleBurnToBreed}
              disabled={!breedA || !breedB || breedA === breedB || busy}
              className="btn w-full"
            >
              Burn #{breedA || "?"} + #{breedB || "?"} → roll child
            </button>
          </>
        )}
      </SectionCard>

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
