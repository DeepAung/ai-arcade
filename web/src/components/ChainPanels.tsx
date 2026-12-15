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

  return (
    <div className="space-y-3 rounded-xl border border-teal-400/35 bg-teal-950/35 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-teal-200">
            USDT Greenhouse Shop (+250 Bonus)
          </h3>
          <p className="text-[10px] text-teal-100/75">
            {IS_MAINNET
              ? "Real Bridged USDT (6 dec) on KUB Mainnet"
              : "6-dec Tether-exact MockUSDT on KUB Testnet"}
          </p>
        </div>
        {kubAddress ? (
          <div className="rounded-full border border-teal-400/40 bg-teal-500/20 px-2.5 py-0.5 text-xs font-bold text-teal-100">
            {balances?.usdt ?? "0.00"} USDT
          </div>
        ) : (
          <button
            onClick={onConnectKub}
            className="pixel-btn rounded-lg bg-teal-400 px-2.5 py-1 text-[11px] font-extrabold text-slate-950"
          >
            Connect KUB
          </button>
        )}
      </div>

      {/* KUB -> USDT Quick Swap (Mainnet) OR Test USDT Faucet (Testnet) */}
      <div className="rounded-lg border border-white/10 bg-slate-950/70 p-2.5">
        {IS_MAINNET ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1 font-bold text-emerald-200">
                <ArrowRightLeft className="h-3.5 w-3.5" />
                KUBLERX 1-Click Swap (KUB → USDT)
              </span>
              {quotedUsdt && (
                <span className="text-teal-300">≈ {quotedUsdt} USDT</span>
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                min="0.1"
                step="0.1"
                value={swapKub}
                onChange={(e) => setSwapKub(e.target.value)}
                className="w-24 rounded-lg border border-white/15 bg-slate-900 px-2 py-1 text-xs text-white"
              />
              <button
                onClick={handleSwap}
                disabled={Boolean(busyMsg)}
                className="pixel-btn flex-1 rounded-lg bg-emerald-400 px-3 py-1 text-xs font-extrabold text-slate-950 disabled:opacity-40"
              >
                Swap {swapKub} KUB → USDT
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] text-teal-100/80">
              Testing on KUB Testnet? Grab free 6-dec Test USDT:
            </div>
            <button
              onClick={handleFaucet}
              disabled={Boolean(busyMsg)}
              className="pixel-btn shrink-0 rounded-lg bg-teal-400 px-3 py-1 text-[11px] font-extrabold text-slate-950 disabled:opacity-40"
            >
              +10 Test USDT
            </button>
          </div>
        )}
      </div>

      {/* 3 Real USDT Boosters */}
      <div className="space-y-2">
        <button
          onClick={() => handleBuy(1)}
          disabled={Boolean(busyMsg)}
          className="pixel-btn flex w-full items-center justify-between rounded-xl border border-purple-400/35 bg-purple-950/40 px-3 py-2 text-left hover:bg-purple-900/40 disabled:opacity-40"
        >
          <div>
            <div className="text-xs font-bold text-white">
              🌠 Summon Meteor Shower (×10 Starlit)
            </div>
            <div className="text-[10px] text-purple-200/75">
              Triggers Starlit Weather immediately on your grove
            </div>
          </div>
          <span className="rounded-lg bg-teal-400 px-2 py-1 text-[11px] font-extrabold text-slate-950">
            0.05 USDT
          </span>
        </button>

        <button
          onClick={() => handleBuy(3)}
          disabled={Boolean(busyMsg)}
          className="pixel-btn flex w-full items-center justify-between rounded-xl border border-amber-400/40 bg-amber-950/35 px-3 py-2 text-left hover:bg-amber-900/35 disabled:opacity-40"
        >
          <div>
            <div className="text-xs font-bold text-white">
              🎲 Mystery Rare Seed Pod ({IS_MAINNET ? "Durian Entropy" : "On-Chain RNG"})
            </div>
            <div className="text-[10px] text-amber-200/80">
              Provably-fair roll: Rare → Mythic Heritage Seed NFT!
            </div>
          </div>
          <span className="rounded-lg bg-amber-400 px-2 py-1 text-[11px] font-extrabold text-slate-950">
            0.05 USDT
          </span>
        </button>

        <button
          onClick={() => handleBuy(2)}
          disabled={Boolean(busyMsg)}
          className="pixel-btn flex w-full items-center justify-between rounded-xl border border-emerald-400/30 bg-emerald-950/35 px-3 py-2 text-left hover:bg-emerald-900/35 disabled:opacity-40"
        >
          <div>
            <div className="text-xs font-bold text-white">
              🪴 Unlock Next Garden Pot
            </div>
            <div className="text-[10px] text-emerald-200/75">
              Instantly expands your grove capacity with USDT
            </div>
          </div>
          <span className="rounded-lg bg-teal-400 px-2 py-1 text-[11px] font-extrabold text-slate-950">
            0.10 USDT
          </span>
        </button>
      </div>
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

  return (
    <div className="space-y-3.5">
      {busyMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-3 py-2 text-xs font-semibold text-amber-100">
          <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
          <span>{busyMsg}</span>
        </div>
      )}

      {/* 1. KUB WALLET & ECONOMY */}
      <div className="rounded-xl border border-emerald-400/30 bg-emerald-950/35 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-200">
              KUB Chain ({KUB_NET.name} · ID {KUB_NET.id})
            </div>
            {kubAddress && (
              <div className="text-[10px] font-mono text-emerald-300/80">
                {kubWalletName}: {kubAddress.slice(0, 6)}…{kubAddress.slice(-4)}
              </div>
            )}
          </div>
          {kubAddress ? (
            <button
              onClick={onRefreshBalances}
              className="rounded-lg border border-white/15 bg-white/5 p-1.5 text-emerald-200 hover:bg-white/10"
              title="Refresh on-chain balances"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        {!kubAddress ? (
          <div className="flex gap-2">
            <button
              onClick={onConnectKub}
              className="pixel-btn flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-400 py-2 text-xs font-extrabold text-slate-950"
            >
              <Wallet className="h-3.5 w-3.5" />
              Connect MetaMask / EVM
            </button>
            {process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID && (
              <button
                onClick={onConnectKubWC}
                className="pixel-btn rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200"
              >
                KUB Wallet QR
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
              <div className="rounded-lg bg-slate-950/70 p-1.5">
                <div className="text-[9px] text-slate-400">{KUB_NET.symbol}</div>
                <div className="font-bold text-white">{balances?.kub ?? "—"}</div>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-1.5">
                <div className="text-[9px] text-slate-400">GROVE</div>
                <div className="font-bold text-amber-300">{balances?.grove ?? "—"}</div>
              </div>
              <div className="rounded-lg bg-slate-950/70 p-1.5">
                <div className="text-[9px] text-slate-400">Heritage NFTs</div>
                <div className="font-bold text-emerald-300">{balances?.nftCount ?? 0}</div>
              </div>
            </div>

            <button
              onClick={handleClaimGrove}
              disabled={Boolean(busyMsg)}
              className="pixel-btn flex w-full items-center justify-center gap-1.5 rounded-xl bg-amber-400 py-2 text-xs font-extrabold text-slate-950 disabled:opacity-40"
            >
              <Coins className="h-3.5 w-3.5" />
              Claim {Math.max(250, state.unclaimedOnChainCoins)} GROVE On-Chain
            </button>

            {CONTRACTS.groveGame && (
              <a
                href={explorerAddressUrl(CONTRACTS.groveGame)}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1 text-[10px] text-emerald-300/80 hover:underline"
              >
                View Game Contract on KubScan <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </>
        )}
      </div>

      {/* 2. MINT ELIGIBLE HYBRID AS HERITAGE SEED NFT */}
      <div className="rounded-xl border border-amber-400/25 bg-slate-900/65 p-3 space-y-2">
        <div className="text-xs font-bold text-amber-200">
          Mint Heritage Seed NFT (On-Chain Genome + AI Name)
        </div>
        {mintableBagSeeds.length === 0 ? (
          <p className="text-[11px] text-slate-400">
            Splice 2 seeds in a pot and harvest a hybrid to unlock Heritage NFT minting!
          </p>
        ) : (
          <div className="space-y-1.5">
            {mintableBagSeeds.slice(0, 4).map((stack) => {
              const sp = SPECIES_MAP[stack.genome.speciesId];
              if (!sp) return null;
              return (
                <div
                  key={stack.key}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-slate-950/70 p-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <PixelSeedIcon genome={stack.genome} size={28} />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">
                        {stack.genome.cultivarName ?? sp.name}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {sp.tier} · V{stack.genome.v} B{stack.genome.b} L{stack.genome.l}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => handleMintSeed(stack.key, stack.genome)}
                    disabled={Boolean(busyMsg)}
                    className="pixel-btn shrink-0 rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-slate-950 disabled:opacity-40"
                  >
                    Mint NFT
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. BURN-TO-BREED (DURIAN ENTROPY V2.1) */}
      <div className="rounded-xl border border-orange-400/30 bg-orange-950/25 p-3 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold text-orange-200">
            <Flame className="h-3.5 w-3.5 text-orange-400" />
            Burn-to-Breed ({IS_MAINNET ? "Durian Entropy V2.1" : "Testnet Commit-Reveal"})
          </div>
          <span className="text-[10px] text-orange-200/70">
            {ownedNfts.length} NFTs owned
          </span>
        </div>
        {ownedNfts.length < 2 ? (
          <p className="text-[11px] text-orange-100/70">
            Mint at least 2 Heritage Seed NFTs (or open Mystery Pods) to Burn-to-Breed a provably-fair upgraded child NFT!
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2">
              {ownedNfts.map((n) => {
                const sp = SPECIES_MAP[n.genome.speciesId];
                const isA = breedA === n.tokenId;
                const isB = breedB === n.tokenId;
                return (
                  <div
                    key={n.tokenId}
                    onClick={() => {
                      if (isA) setBreedA(0);
                      else if (isB) setBreedB(0);
                      else if (!breedA) setBreedA(n.tokenId);
                      else setBreedB(n.tokenId);
                    }}
                    className={`cursor-pointer rounded-lg border p-2 text-[11px] ${
                      isA || isB
                        ? "border-orange-400 bg-orange-500/20"
                        : "border-white/10 bg-slate-950/70 hover:border-orange-400/50"
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold text-white">
                      <span>#{n.tokenId} {sp?.name}</span>
                      {(isA || isB) && (
                        <span className="text-[9px] text-orange-300">
                          {isA ? "A" : "B"}
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-300">
                      {sp ? TIER_CONFIG[sp.tier].tier : ""} · V{n.genome.v} B{n.genome.b} L{n.genome.l}
                    </div>
                    <div className="mt-1 flex items-center justify-between">
                      {n.genome.solanaPassportTx ? (
                        <a
                          href={solscanTxUrl(n.genome.solanaPassportTx)}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-[9px] text-fuchsia-300 underline"
                        >
                          Solana Passport ✓
                        </a>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleStampPassport(n);
                          }}
                          disabled={Boolean(busyMsg)}
                          className="rounded bg-fuchsia-500/25 px-1.5 py-0.5 text-[9px] font-bold text-fuchsia-200 hover:bg-fuchsia-500/40"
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
              onClick={handleBurnToBreed}
              disabled={!breedA || !breedB || breedA === breedB || Boolean(busyMsg)}
              className="pixel-btn w-full rounded-xl bg-gradient-to-r from-orange-400 to-rose-400 py-2 text-xs font-extrabold text-slate-950 disabled:opacity-40"
            >
              🔥 Burn #{breedA || "?"} + #{breedB || "?"} → Roll Child NFT
            </button>
          </>
        )}
      </div>

      {/* 4. SOLANA CROSS-CHAIN PORTAL (+250 BONUS) */}
      <div className="rounded-xl border border-fuchsia-400/35 bg-fuchsia-950/30 p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-fuchsia-200">
              <Sparkles className="h-3.5 w-3.5 text-fuchsia-300" />
              Solana Cross-Chain Portal (+250 Bonus)
            </div>
            <div className="text-[10px] text-fuchsia-200/75">
              Cluster: <strong>{SOLANA_CLUSTER}</strong> · Phantom / Solflare
            </div>
          </div>
          {solanaAddress ? (
            <span className="rounded-full bg-fuchsia-500/25 px-2 py-0.5 font-mono text-[10px] text-fuchsia-100">
              {solanaAddress.slice(0, 4)}…{solanaAddress.slice(-4)} ({solanaBalance} SOL)
            </span>
          ) : (
            <button
              onClick={onConnectSolana}
              className="pixel-btn rounded-lg bg-fuchsia-400 px-2.5 py-1 text-[11px] font-extrabold text-slate-950"
            >
              Connect Phantom
            </button>
          )}
        </div>

        <p className="text-[11px] text-fuchsia-100/80">
          Send a verified Solana Memo tx to summon the exclusive{" "}
          <strong>Solana Sunberry</strong> + <strong>Solar Flare Weather (×10)</strong> into your KUB grove — then mint it as a KUB NFT!
        </p>

        <div className="flex flex-col gap-2">
          <button
            onClick={handleSolanaSummon}
            disabled={Boolean(busyMsg)}
            className="pixel-btn w-full rounded-xl bg-gradient-to-r from-fuchsia-400 to-purple-400 py-2 text-xs font-extrabold text-slate-950 disabled:opacity-40"
          >
            ☀️ Summon Solana Sunberry + Solar Flare (Phantom)
          </button>

          {lastSolSig && (
            <button
              onClick={handleMintSunberryOnKub}
              disabled={Boolean(busyMsg)}
              className="pixel-btn flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 py-2 text-xs font-bold text-emerald-100 hover:bg-emerald-500/30"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-300" />
              Bridge Proof → Mint Solana Sunberry NFT on KUB
            </button>
          )}
        </div>
      </div>

      {/* 5. LIVE ON-CHAIN TX PROOFS (FOR JUDGES & SUBMISSION) */}
      {(state.kubTxHistory.length > 0 || state.solanaTxHistory.length > 0) && (
        <div className="rounded-xl border border-white/10 bg-slate-950/75 p-3 space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
            Session On-Chain Proofs (KubScan & Solscan)
          </div>
          {state.kubTxHistory.slice(0, 5).map((tx) => (
            <a
              key={tx.hash}
              href={explorerTxUrl(tx.hash)}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded bg-emerald-500/10 px-2 py-1 text-[10px] text-emerald-200 hover:bg-emerald-500/20"
            >
              <span className="truncate">KUB · {tx.label}</span>
              <span className="ml-2 flex shrink-0 items-center gap-1 font-mono">
                {tx.hash.slice(0, 8)}… <ExternalLink className="h-3 w-3" />
              </span>
            </a>
          ))}
          {state.solanaTxHistory.slice(0, 5).map((tx) => (
            <a
              key={tx.sig}
              href={solscanTxUrl(tx.sig)}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between rounded bg-fuchsia-500/10 px-2 py-1 text-[10px] text-fuchsia-200 hover:bg-fuchsia-500/20"
            >
              <span className="truncate">SOL · {tx.label}</span>
              <span className="ml-2 flex shrink-0 items-center gap-1 font-mono">
                {tx.sig.slice(0, 8)}… <ExternalLink className="h-3 w-3" />
              </span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
