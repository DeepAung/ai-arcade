"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { BrowserProvider } from "ethers";
import {
  BookOpen,
  CloudRain,
  Coins,
  FlaskConical,
  Link2,
  Package,
  RotateCcw,
  ShoppingBag,
  Snowflake,
  Sparkles,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  Wallet,
  Zap,
} from "lucide-react";
import {
  connectInjectedKubWallet,
  connectWalletConnectKub,
  fetchKubBalances,
  type KubBalances,
} from "@/lib/kub/kubClient";
import { KUB_NET } from "@/lib/kub/config";
import { connectSolanaWallet } from "@/lib/solana/solanaClient";
import { ChainHubPanel, UsdtShopPanel } from "./ChainPanels";
import {
  FRUIT_COLORS,
  LEAF_COLORS,
  MUTATION_CONFIG,
  POT_UNLOCK_COSTS,
  QUALITY_CONFIG,
  RECIPES,
  SPECIES,
  SPECIES_MAP,
  TIER_CONFIG,
  TRAIT_MAP,
  WEATHER_CONFIG,
  findRecipe,
} from "@/game/data";
import {
  STORAGE_KEY,
  addSeedToBag,
  computeSpliceFee,
  computeTraitBonusPct,
  createInitialState,
  createPlantPot,
  createSplicePot,
  encodeSeedKey,
  getTierFromSpecies,
  harvestPot,
  isHeritageEligible,
  makeStarterSeed,
  removeSeedFromBag,
  rollMutationForWeather,
} from "@/game/engine";
import { isSfxMuted, setSfxMuted, sfx } from "@/game/sfx";
import type {
  GameState,
  HarvestToast,
  PendingNaming,
  PotState,
  SeedGenome,
  WeatherType,
} from "@/game/types";
import { PixelFruitIcon, PixelSeedIcon, PixelTree } from "./PixelArt";

type TabId = "splice" | "bag" | "shop" | "almanac" | "chain";

const WEATHER_POOL: WeatherType[] = ["Clear", "Clear", "Rain", "Snow", "Meteor"];

function formatRemaining(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const remS = s % 60;
  if (m < 60) return `${m}m ${remS}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

function WeatherIcon({ weather }: { weather: WeatherType }) {
  if (weather === "Rain") return <CloudRain className="h-4 w-4 text-sky-300" />;
  if (weather === "Snow") return <Snowflake className="h-4 w-4 text-cyan-200" />;
  if (weather === "Meteor" || weather === "SolarFlare") {
    return <Sparkles className="h-4 w-4 text-fuchsia-300" />;
  }
  return <Sun className="h-4 w-4 text-amber-300" />;
}

export default function PixelGroveApp() {
  const [state, setState] = useState<GameState>(() => createInitialState());
  const [hydrated, setHydrated] = useState(false);
  const [now, setNow] = useState<number>(() => Date.now());
  const [activeTab, setActiveTab] = useState<TabId>("splice");
  const [selectedPotId, setSelectedPotId] = useState<number>(0);
  const [spliceKeyA, setSpliceKeyA] = useState<string>("");
  const [spliceKeyB, setSpliceKeyB] = useState<string>("");
  const [muted, setMuted] = useState(false);
  const [toasts, setToasts] = useState<HarvestToast[]>([]);
  const [pendingNaming, setPendingNaming] = useState<PendingNaming | null>(null);
  const [customName, setCustomName] = useState("");

  // KUB & Solana live wallet states
  const [kubProvider, setKubProvider] = useState<BrowserProvider | null>(null);
  const [kubAddress, setKubAddress] = useState("");
  const [kubWalletName, setKubWalletName] = useState("");
  const [kubBalances, setKubBalances] = useState<KubBalances | null>(null);
  const [solanaAddress, setSolanaAddress] = useState("");
  const [solanaBalance, setSolanaBalance] = useState("0");
  const [chainBusyMsg, setChainBusyMsg] = useState("");

  const pushToast = useCallback(
    (title: string, detail: string, tone: HarvestToast["tone"] = "good") => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [{ id, title, detail, tone }, ...prev].slice(0, 4));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  // Hydrate saved state from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as GameState;
        if (parsed && Array.isArray(parsed.pots) && Array.isArray(parsed.seeds)) {
          setState(parsed);
        }
      }
    } catch {
      // Ignore invalid storage
    }
    setHydrated(true);
  }, []);

  // Persist state
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state, hydrated]);

  // Live tick loop (250ms): updates timers, completes growing pots, rotates weather
  useEffect(() => {
    const interval = setInterval(() => {
      const t = Date.now();
      setNow(t);
      setState((prev) => {
        let changed = false;
        let nextWeather = prev.weather;
        let nextWeatherUntil = prev.weatherUntil;

        if (t >= prev.weatherUntil) {
          nextWeather =
            WEATHER_POOL[Math.floor(Math.random() * WEATHER_POOL.length)];
          nextWeatherUntil = t + 75_000;
          changed = true;
        }

        const nextPots = prev.pots.map((pot): PotState => {
          if (pot.mode !== "growing") return pot;
          if (t - pot.plantedAt >= pot.durationMs) {
            changed = true;
            if (pot.recipeMatched && pot.spliceSucceeded === false) {
              return { ...pot, mode: "withered" };
            }
            const rolledMut = rollMutationForWeather(nextWeather);
            return { ...pot, mode: "ready", mutation: rolledMut };
          }
          return pot;
        });

        if (!changed) return prev;
        return {
          ...prev,
          weather: nextWeather,
          weatherUntil: nextWeatherUntil,
          pots: nextPots,
        };
      });
    }, 250);
    return () => clearInterval(interval);
  }, []);

  // Keep selected splice keys valid if seed stacks are consumed
  useEffect(() => {
    if (spliceKeyA && !state.seeds.some((s) => s.key === spliceKeyA)) {
      setSpliceKeyA("");
    }
    if (spliceKeyB && !state.seeds.some((s) => s.key === spliceKeyB)) {
      setSpliceKeyB("");
    }
  }, [state.seeds, spliceKeyA, spliceKeyB]);

  const emptyPots = useMemo(
    () => state.pots.filter((p) => p.unlocked && p.mode === "empty"),
    [state.pots]
  );

  const targetPotId = useMemo(() => {
    const chosen = state.pots[selectedPotId];
    if (chosen && chosen.unlocked && chosen.mode === "empty") return chosen.id;
    return emptyPots[0]?.id ?? -1;
  }, [state.pots, selectedPotId, emptyPots]);

  const seedStackA = state.seeds.find((s) => s.key === spliceKeyA);
  const seedStackB = state.seeds.find((s) => s.key === spliceKeyB);

  const splicePreview = useMemo(() => {
    if (!seedStackA || !seedStackB) return null;
    if (seedStackA.key === seedStackB.key && seedStackA.count < 2) return null;
    const fee = computeSpliceFee(
      seedStackA.genome.speciesId,
      seedStackB.genome.speciesId
    );
    const matched = findRecipe(
      seedStackA.genome.speciesId,
      seedStackB.genome.speciesId
    );
    const recipeKey = matched
      ? `${[seedStackA.genome.speciesId, seedStackB.genome.speciesId].sort().join("+")}=${matched}`
      : null;
    const alreadyKnown = recipeKey
      ? state.discoveredRecipes.includes(recipeKey)
      : false;
    const targetTier = matched ? getTierFromSpecies(matched) : null;
    const successPct = targetTier
      ? Math.round(
          Math.min(
            0.98,
            TIER_CONFIG[targetTier].spliceSuccessRate +
              (state.weather === "SolarFlare" ? 0.1 : 0)
          ) * 100
        )
      : 100;
    return { fee, matched, alreadyKnown, targetTier, successPct };
  }, [seedStackA, seedStackB, state.discoveredRecipes, state.weather]);

  // Trigger AI Cultivar Naming modal on first discovery
  const triggerCultivarNaming = useCallback(async (genome: SeedGenome) => {
    const sp = SPECIES_MAP[genome.speciesId];
    if (!sp) return;
    const primaryTrait = genome.traits[0];
    const discoveryKey = `${genome.speciesId}::${primaryTrait ?? "base"}`;
    setCustomName("");
    setPendingNaming({
      discoveryKey,
      speciesId: genome.speciesId,
      traitId: primaryTrait,
      genome,
      suggestions: [],
      loading: true,
    });

    try {
      const res = await fetch("/api/name-cultivar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          speciesName: sp.name,
          tier: sp.tier,
          element: sp.element,
          traits: genome.traits.map((id) => TRAIT_MAP[id]?.name ?? id),
          leafColorName: LEAF_COLORS[genome.leafColor]?.name,
          fruitColorName: FRUIT_COLORS[genome.fruitColor]?.name,
          generation: genome.generation,
        }),
      });
      const data = await res.json();
      setPendingNaming((curr) =>
        curr && curr.discoveryKey === discoveryKey
          ? {
              ...curr,
              suggestions: data.suggestions ?? [sp.name],
              source: data.source,
              loading: false,
            }
          : curr
      );
    } catch {
      setPendingNaming((curr) =>
        curr
          ? {
              ...curr,
              suggestions: [`Gilded ${sp.name}`, `Emerald ${sp.name}`, `Starlit ${sp.name}`],
              source: "local",
              loading: false,
            }
          : null
      );
    }
  }, []);

  const handleConfirmCultivarName = (chosenName: string) => {
    if (!pendingNaming) return;
    const finalName = chosenName.trim() || SPECIES_MAP[pendingNaming.speciesId]?.name || "Rare Cultivar";
    const key = pendingNaming.discoveryKey;
    const targetSeedKey = encodeSeedKey(pendingNaming.genome);

    setState((prev) => ({
      ...prev,
      discoveries: {
        ...prev.discoveries,
        [key]: {
          key,
          speciesId: pendingNaming.speciesId,
          traitId: pendingNaming.traitId,
          cultivarName: finalName,
          discoveredAt: Date.now(),
        },
      },
      seeds: prev.seeds.map((s) =>
        s.key === targetSeedKey
          ? { ...s, genome: { ...s.genome, cultivarName: finalName } }
          : s
      ),
    }));
    sfx.rareDiscovery();
    pushToast("Cultivar Named!", `"${finalName}" recorded in your Almanac.`, "rare");
    setPendingNaming(null);
  };

  const handleSplice = () => {
    if (!seedStackA || !seedStackB || !splicePreview) return;
    if (targetPotId < 0) {
      pushToast("No Empty Pot", "Harvest or unlock a pot first!", "warn");
      return;
    }
    if (state.coins < splicePreview.fee) {
      pushToast("Not Enough Coins", `Need ${splicePreview.fee} Grove Coins to splice.`, "warn");
      return;
    }

    const { pot, recipeMatched, resultSpeciesId } = createSplicePot(
      targetPotId,
      seedStackA.genome,
      seedStackB.genome,
      state.arcadeMode,
      state.weather
    );

    const recipeKey =
      recipeMatched && pot.spliceSucceeded
        ? `${[seedStackA.genome.speciesId, seedStackB.genome.speciesId].sort().join("+")}=${resultSpeciesId}`
        : null;

    setState((prev) => {
      let nextSeeds = removeSeedFromBag(prev.seeds, seedStackA.key, 1);
      nextSeeds = removeSeedFromBag(nextSeeds, seedStackB.key, 1);
      const nextPots = prev.pots.map((p) => (p.id === targetPotId ? pot : p));
      const nextRecipes =
        recipeKey && !prev.discoveredRecipes.includes(recipeKey)
          ? [...prev.discoveredRecipes, recipeKey]
          : prev.discoveredRecipes;
      return {
        ...prev,
        coins: prev.coins - splicePreview.fee,
        totalSplices: prev.totalSplices + 1,
        seeds: nextSeeds,
        pots: nextPots,
        discoveredRecipes: nextRecipes,
      };
    });

    sfx.splice();
    pushToast(
      `Spliced in Pot #${targetPotId + 1}`,
      recipeMatched
        ? "Mystery hybrid germinating — wait to reveal the result!"
        : "Cross-breeding genes & rolling new cultivar traits!",
      "good"
    );
  };

  const handlePlantSingle = (seedKey: string) => {
    const stack = state.seeds.find((s) => s.key === seedKey);
    if (!stack) return;
    if (targetPotId < 0) {
      pushToast("No Empty Pot", "Harvest or unlock a pot first!", "warn");
      return;
    }
    const pot = createPlantPot(targetPotId, stack.genome, state.arcadeMode);
    setState((prev) => ({
      ...prev,
      seeds: removeSeedFromBag(prev.seeds, seedKey, 1),
      pots: prev.pots.map((p) => (p.id === targetPotId ? pot : p)),
    }));
    sfx.plant();
    pushToast(
      `Planted in Pot #${targetPotId + 1}`,
      `${SPECIES_MAP[stack.genome.speciesId]?.name} is growing!`,
      "good"
    );
  };

  const handleFastGrow = (potId: number) => {
    setState((prev) => ({
      ...prev,
      pots: prev.pots.map((p) =>
        p.id === potId && p.mode === "growing"
          ? { ...p, plantedAt: Date.now() - p.durationMs }
          : p
      ),
    }));
  };

  const handleHarvestOrSalvage = (potId: number) => {
    const pot = state.pots[potId];
    if (!pot) return;

    if (pot.mode === "withered") {
      const rescued = pot.refundSeed;
      setState((prev) => ({
        ...prev,
        seeds: rescued ? addSeedToBag(prev.seeds, rescued, 1) : prev.seeds,
        pots: prev.pots.map((p) =>
          p.id === potId
            ? {
                id: potId,
                unlocked: true,
                mode: "empty",
                isHybrid: false,
                plantedAt: 0,
                durationMs: 0,
                harvestsDone: 0,
                maxHarvests: 1,
                mutation: "None",
              }
            : p
        ),
      }));
      sfx.wither();
      pushToast(
        "Splice Withered at 25%",
        rescued
          ? `Salvaged 1 ${SPECIES_MAP[rescued.speciesId]?.name} parent seed.`
          : "Pot cleared.",
        "warn"
      );
      return;
    }

    if (pot.mode !== "ready" || !pot.genome) return;

    const { fruits, returnedSeeds, nextPot } = harvestPot(
      pot,
      state.weather,
      state.merchantSoldBySpecies,
      state.arcadeMode
    );

    const harvestedGenome = pot.genome;
    const sp = SPECIES_MAP[harvestedGenome.speciesId];
    const primaryTrait = harvestedGenome.traits[0];
    const discoveryKey = `${harvestedGenome.speciesId}::${primaryTrait ?? "base"}`;
    const isBrandNewDiscovery =
      !state.discoveries[discoveryKey] &&
      (sp?.tier !== "Common" || Boolean(primaryTrait));

    let bestNewKg = state.heaviestFruitKg;
    let bestNewName = state.heaviestFruitName;
    for (const f of fruits) {
      if (f.weightKg > bestNewKg) {
        bestNewKg = f.weightKg;
        bestNewName = `${SPECIES_MAP[f.speciesId]?.name ?? f.speciesId} (${f.weightKg.toFixed(2)} kg)`;
      }
    }

    setState((prev) => {
      let nextSeeds = prev.seeds;
      for (const rs of returnedSeeds) {
        nextSeeds = addSeedToBag(nextSeeds, rs, 1);
      }
      return {
        ...prev,
        totalHarvests: prev.totalHarvests + 1,
        seeds: nextSeeds,
        fruits: [...fruits, ...prev.fruits].slice(0, 60),
        pots: prev.pots.map((p) => (p.id === potId ? nextPot : p)),
        heaviestFruitKg: bestNewKg,
        heaviestFruitName: bestNewName,
      };
    });

    const totalVal = fruits.reduce((a, b) => a + b.sellValue, 0);
    const mutLabel =
      pot.mutation !== "None" ? ` [${MUTATION_CONFIG[pot.mutation].emoji} ${pot.mutation}!]` : "";

    if (isBrandNewDiscovery) {
      sfx.rareDiscovery();
      triggerCultivarNaming(harvestedGenome);
    } else {
      sfx.harvest();
    }

    pushToast(
      `Harvested ${sp?.name ?? "Tree"}${mutLabel}`,
      `+${fruits.length} fruit (~${totalVal} coins) · +${returnedSeeds.length} seed${returnedSeeds.length === 1 ? "" : "s"}`,
      pot.mutation !== "None" || sp?.tier === "Legendary" || sp?.tier === "Mythic"
        ? "rare"
        : "good"
    );
  };

  const handleSellAllFruits = () => {
    if (state.fruits.length === 0) return;
    let earned = 0;
    const nextSold = { ...state.merchantSoldBySpecies };
    for (const f of state.fruits) {
      earned += f.sellValue;
      nextSold[f.speciesId] = (nextSold[f.speciesId] ?? 0) + 1;
    }
    setState((prev) => ({
      ...prev,
      coins: prev.coins + earned,
      unclaimedOnChainCoins: prev.unclaimedOnChainCoins + earned,
      fruits: [],
      merchantSoldBySpecies: nextSold,
    }));
    sfx.coin();
    pushToast(
      `Sold All Fruits (+${earned} Coins)`,
      "Also queued for KUB Mainnet GroveToken claim!",
      "good"
    );
  };

  const handleBuyCommonSeed = (speciesId: string) => {
    const sp = SPECIES_MAP[speciesId];
    if (!sp || !sp.shopPrice) return;
    if (state.coins < sp.shopPrice) {
      pushToast("Not Enough Coins", `Need ${sp.shopPrice} coins.`, "warn");
      return;
    }
    setState((prev) => ({
      ...prev,
      coins: prev.coins - sp.shopPrice!,
      seeds: addSeedToBag(prev.seeds, makeStarterSeed(speciesId), 1),
    }));
    sfx.coin();
    pushToast("Seed Bought", `+1 ${sp.name} seed added to bag.`, "good");
  };

  const handleSellSurplusSeed = (seedKey: string) => {
    const stack = state.seeds.find((s) => s.key === seedKey);
    if (!stack) return;
    const sp = SPECIES_MAP[stack.genome.speciesId];
    const refund = Math.max(3, Math.round((sp?.shopPrice ?? 20) * 0.15));
    setState((prev) => ({
      ...prev,
      coins: prev.coins + refund,
      seeds: removeSeedFromBag(prev.seeds, seedKey, 1),
    }));
    sfx.coin();
  };

  const handleUnlockPot = (potId: number) => {
    const cost = POT_UNLOCK_COSTS[potId];
    if (state.coins < cost) {
      pushToast("Not Enough Coins", `Unlocking Pot #${potId + 1} costs ${cost} coins.`, "warn");
      return;
    }
    setState((prev) => ({
      ...prev,
      coins: prev.coins - cost,
      pots: prev.pots.map((p) => (p.id === potId ? { ...p, unlocked: true } : p)),
    }));
    sfx.rareDiscovery();
    pushToast(`Pot #${potId + 1} Unlocked!`, "More room for hybrid splicing.", "good");
  };

  const handleTriggerWeather = (w: WeatherType) => {
    setState((prev) => ({
      ...prev,
      weather: w,
      weatherUntil: Date.now() + 90_000,
    }));
    sfx.rareDiscovery();
    pushToast(
      `Weather: ${WEATHER_CONFIG[w].label}`,
      WEATHER_CONFIG[w].desc,
      "rare"
    );
  };

  const handleResetGame = () => {
    const fresh = createInitialState();
    setState(fresh);
    setSpliceKeyA("");
    setSpliceKeyB("");
    pushToast("Fresh Grove Ready", "Starter seeds & 450 Grove Coins restored.", "good");
  };

  const refreshKubBalances = useCallback(async (addr?: string) => {
    const target = addr || kubAddress;
    if (!target) return;
    try {
      const b = await fetchKubBalances(target);
      setKubBalances(b);
    } catch {
      // Keep previous balances on transient RPC throttle
    }
  }, [kubAddress]);

  const handleConnectKub = async () => {
    try {
      setChainBusyMsg(`Connecting to ${KUB_NET.name}...`);
      const conn = await connectInjectedKubWallet();
      setKubProvider(conn.provider);
      setKubAddress(conn.address);
      setKubWalletName(conn.walletName);
      await refreshKubBalances(conn.address);
      pushToast("KUB Wallet Connected", `${conn.walletName} on ${KUB_NET.name}`, "chain");
    } catch (e) {
      pushToast("Wallet Error", e instanceof Error ? e.message : "Connection rejected", "warn");
    } finally {
      setChainBusyMsg("");
    }
  };

  const handleConnectKubWC = async () => {
    try {
      setChainBusyMsg("Opening KUB Wallet QR (WalletConnect v2)...");
      const conn = await connectWalletConnectKub();
      setKubProvider(conn.provider);
      setKubAddress(conn.address);
      setKubWalletName(conn.walletName);
      await refreshKubBalances(conn.address);
      pushToast("KUB Wallet Connected", `${conn.address.slice(0, 6)}…${conn.address.slice(-4)}`, "chain");
    } catch (e) {
      pushToast("WalletConnect Error", e instanceof Error ? e.message : "Rejected", "warn");
    } finally {
      setChainBusyMsg("");
    }
  };

  const handleConnectSolana = async () => {
    try {
      setChainBusyMsg("Connecting Phantom / Solflare...");
      const conn = await connectSolanaWallet();
      setSolanaAddress(conn.address);
      setSolanaBalance(conn.balanceSol);
      pushToast("Solana Connected", `${conn.walletName} (${conn.balanceSol} SOL)`, "chain");
    } catch (e) {
      pushToast("Solana Wallet Error", e instanceof Error ? e.message : "Install Phantom", "warn");
    } finally {
      setChainBusyMsg("");
    }
  };

  const handleAddKubTx = (hash: string, label: string) => {
    setState((prev) => ({
      ...prev,
      kubTxHistory: [{ hash, label, timestamp: Date.now() }, ...prev.kubTxHistory].slice(0, 20),
    }));
  };

  const handleAddSolanaTx = (sig: string, label: string) => {
    setState((prev) => ({
      ...prev,
      solanaTxHistory: [{ sig, label, timestamp: Date.now() }, ...prev.solanaTxHistory].slice(0, 20),
    }));
  };

  const handleAddSeedFromChain = async (tokenId: number) => {
    if (!kubAddress) return;
    const b = await fetchKubBalances(kubAddress);
    setKubBalances(b);
    const match = b.ownedSeeds.find((s) => s.tokenId === tokenId);
    if (match) {
      setState((prev) => ({
        ...prev,
        seeds: addSeedToBag(prev.seeds, match.genome, 1),
      }));
    }
  };

  const handleUnlockNextPotViaUsdt = () => {
    setState((prev) => {
      const nextLocked = prev.pots.find((p) => !p.unlocked);
      if (!nextLocked) return { ...prev, usdtSpentTotal: prev.usdtSpentTotal + 0.1 };
      return {
        ...prev,
        usdtSpentTotal: prev.usdtSpentTotal + 0.1,
        pots: prev.pots.map((p) =>
          p.id === nextLocked.id ? { ...p, unlocked: true } : p
        ),
      };
    });
    sfx.rareDiscovery();
  };

  const handleSolanaSummoned = (sig: string) => {
    const sunberry = makeStarterSeed("sol_sunberry", {
      v: 6,
      b: 6,
      l: 7,
      traits: ["glowing_fruit"],
      generation: 1,
      originChain: "Solana",
      solanaPassportTx: sig,
      cultivarName: "Solana Sunberry",
    });
    setState((prev) => ({
      ...prev,
      solanaUnlocked: true,
      weather: "SolarFlare",
      weatherUntil: Date.now() + 120_000,
      seeds: addSeedToBag(prev.seeds, sunberry, 1),
    }));
    sfx.rareDiscovery();
  };

  const weatherCfg = WEATHER_CONFIG[state.weather];
  const discoveredSpeciesIds = useMemo(() => {
    const set = new Set<string>();
    for (const s of state.seeds) set.add(s.genome.speciesId);
    for (const f of state.fruits) set.add(f.speciesId);
    for (const d of Object.values(state.discoveries)) set.add(d.speciesId);
    for (const p of state.pots) {
      if (p.genome && p.mode === "ready") set.add(p.genome.speciesId);
    }
    return set;
  }, [state.seeds, state.fruits, state.discoveries, state.pots]);

  const totalBasketValue = useMemo(
    () => state.fruits.reduce((acc, f) => acc + f.sellValue, 0),
    [state.fruits]
  );

  return (
    <div
      className={`min-h-dvh bg-gradient-to-b ${weatherCfg.bgClass} text-emerald-50 transition-colors duration-700`}
    >
      {/* Top HUD */}
      <header className="sticky top-0 z-30 border-b border-emerald-500/20 bg-slate-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-5">
          {/* Brand */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-400/40 bg-emerald-500/15 shadow-inner">
              <Sparkles className="h-5 w-5 text-emerald-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-white sm:text-lg">
                  Pixel Grove
                </h1>
                <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-400/30">
                  KUB Chain
                </span>
              </div>
              <p className="hidden text-[11px] text-emerald-200/70 sm:block">
                Splice seeds · Breed Heritage NFTs · USDT & Solana Ready
              </p>
            </div>
          </div>

          {/* Live Telemetry + Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Weather pill */}
            <div
              className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-xs"
              title={weatherCfg.desc}
            >
              <WeatherIcon weather={state.weather} />
              <span className="font-semibold text-white">{weatherCfg.label}</span>
              <span className="text-[11px] text-emerald-200/70">
                {formatRemaining(state.weatherUntil - now)}
              </span>
            </div>

            {/* Coins */}
            <div className="flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-200">
              <Coins className="h-3.5 w-3.5 text-amber-300" />
              <span>{state.coins.toLocaleString()}</span>
            </div>

            {/* KUB Wallet Pill */}
            <button
              onClick={kubAddress ? () => setActiveTab("chain") : handleConnectKub}
              className={`pixel-btn flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                kubAddress
                  ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-100"
                  : "border-emerald-400/60 bg-emerald-400 text-slate-950"
              }`}
            >
              <Wallet className="h-3.5 w-3.5" />
              {kubAddress
                ? `${kubAddress.slice(0, 5)}…${kubAddress.slice(-3)} (${kubBalances?.kub ?? "…"} ${KUB_NET.symbol})`
                : `Connect ${KUB_NET.name}`}
            </button>

            {/* Solana Wallet Pill */}
            <button
              onClick={solanaAddress ? () => setActiveTab("chain") : handleConnectSolana}
              className={`pixel-btn hidden items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold sm:flex ${
                solanaAddress
                  ? "border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-100"
                  : "border-fuchsia-400/40 bg-fuchsia-500/15 text-fuchsia-200 hover:bg-fuchsia-500/25"
              }`}
            >
              <Sparkles className="h-3 w-3" />
              {solanaAddress
                ? `SOL ${solanaAddress.slice(0, 4)}…${solanaAddress.slice(-3)}`
                : "Phantom"}
            </button>

            {/* Arcade / Spec toggle */}
            <button
              onClick={() =>
                setState((p) => ({ ...p, arcadeMode: !p.arcadeMode }))
              }
              className={`pixel-btn flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                state.arcadeMode
                  ? "border-fuchsia-400/40 bg-fuchsia-500/20 text-fuchsia-200"
                  : "border-slate-500/40 bg-slate-800/70 text-slate-300"
              }`}
              title="Arcade Speed = 4–18s demo timers; Spec = 5m–72h"
            >
              <Zap className="h-3 w-3" />
              {state.arcadeMode ? "Arcade Speed" : "Real Timers"}
            </button>

            {/* Mute */}
            <button
              onClick={() => {
                const next = !isSfxMuted();
                setSfxMuted(next);
                setMuted(next);
              }}
              className="pixel-btn rounded-full border border-white/15 bg-white/5 p-1.5 text-emerald-200 hover:bg-white/10"
              aria-label="Toggle sound"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            {/* Reset */}
            <button
              onClick={handleResetGame}
              className="pixel-btn rounded-full border border-white/15 bg-white/5 p-1.5 text-emerald-200 hover:bg-white/10"
              title="Reset demo grove"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Toasts */}
      <div className="pointer-events-none fixed right-3 top-16 z-40 flex w-72 flex-col gap-2 sm:w-80">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rounded-xl border px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-md ${
              t.tone === "rare"
                ? "border-amber-400/60 bg-amber-950/90 text-amber-100"
                : t.tone === "warn"
                ? "border-rose-400/60 bg-rose-950/90 text-rose-100"
                : t.tone === "chain"
                ? "border-purple-400/60 bg-purple-950/90 text-purple-100"
                : "border-emerald-400/50 bg-emerald-950/90 text-emerald-100"
            }`}
          >
            <div className="font-bold">{t.title}</div>
            <div className="mt-0.5 opacity-85">{t.detail}</div>
          </div>
        ))}
      </div>

      {/* Main Single-Page Layout */}
      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-4 px-3 py-4 sm:px-5 lg:grid-cols-12">
        {/* LEFT / TOP: Garden Pots Stage */}
        <section className="lg:col-span-7">
          <div className="pixel-card rounded-2xl border border-emerald-400/20 bg-slate-950/65 p-3.5 sm:p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold uppercase tracking-wider text-emerald-300">
                  Your Pixel Grove ({state.pots.filter((p) => p.unlocked).length}/6 Pots)
                </h2>
                <p className="text-xs text-emerald-100/70">
                  {weatherCfg.desc}
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="rounded-lg bg-white/5 px-2 py-1 text-emerald-200/80">
                  Species: <strong className="text-white">{discoveredSpeciesIds.size}/{SPECIES.length}</strong>
                </span>
                {state.heaviestFruitKg > 0 && (
                  <span className="flex items-center gap-1 rounded-lg bg-amber-500/15 px-2 py-1 text-amber-200">
                    <Trophy className="h-3.5 w-3.5" />
                    {state.heaviestFruitKg.toFixed(2)}kg
                  </span>
                )}
              </div>
            </div>

            {/* 6 Pots Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {state.pots.map((pot) => {
                const unlockCost = POT_UNLOCK_COSTS[pot.id];
                const elapsed = Math.max(0, now - pot.plantedAt);
                const progress =
                  pot.mode === "ready"
                    ? 1
                    : pot.mode === "growing" && pot.durationMs > 0
                    ? Math.min(1, elapsed / pot.durationMs)
                    : 0;
                const remainingMs = Math.max(0, pot.durationMs - elapsed);
                const sp = pot.genome ? SPECIES_MAP[pot.genome.speciesId] : undefined;
                const tierCfg = sp ? TIER_CONFIG[sp.tier] : undefined;
                const isSelectedTarget = targetPotId === pot.id && pot.mode === "empty";

                if (!pot.unlocked) {
                  return (
                    <button
                      key={pot.id}
                      onClick={() => handleUnlockPot(pot.id)}
                      className="pixel-btn flex min-h-[186px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-emerald-500/25 bg-slate-900/40 p-3 text-center hover:border-amber-400/50 hover:bg-slate-900/70"
                    >
                      <span className="text-xs font-bold text-slate-400">
                        Pot #{pot.id + 1} Locked
                      </span>
                      <span className="rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-200 ring-1 ring-amber-400/40">
                        Unlock · {unlockCost} Coins
                      </span>
                    </button>
                  );
                }

                return (
                  <div
                    key={pot.id}
                    onClick={() => {
                      if (pot.mode === "empty") {
                        setSelectedPotId(pot.id);
                      } else if (pot.mode === "ready" || pot.mode === "withered") {
                        handleHarvestOrSalvage(pot.id);
                      }
                    }}
                    className={`relative flex min-h-[186px] cursor-pointer flex-col items-center justify-between rounded-xl border p-2.5 transition-all ${
                      pot.mode === "ready"
                        ? "border-amber-400/70 bg-emerald-950/60 shadow-lg shadow-amber-500/10 ring-1 ring-amber-300/40"
                        : pot.mode === "withered"
                        ? "border-rose-400/60 bg-rose-950/40"
                        : isSelectedTarget
                        ? "border-emerald-400 bg-emerald-950/45 ring-1 ring-emerald-400/50"
                        : "border-white/10 bg-slate-900/55 hover:border-emerald-400/40"
                    }`}
                  >
                    {/* Top row */}
                    <div className="flex w-full items-center justify-between text-[10px]">
                      <span className="font-mono text-emerald-200/70">
                        POT #{pot.id + 1}
                      </span>
                      {pot.mode === "growing" && pot.isHybrid ? (
                        <span className="rounded bg-fuchsia-500/25 px-1.5 py-0.5 font-bold text-fuchsia-200">
                          HYBRID ???
                        </span>
                      ) : pot.mode === "ready" && sp && tierCfg ? (
                        <span
                          className={`rounded border px-1.5 py-0.5 font-bold ${tierCfg.badgeClass}`}
                        >
                          {sp.tier}
                        </span>
                      ) : pot.mode === "withered" ? (
                        <span className="rounded bg-rose-500/25 px-1.5 py-0.5 font-bold text-rose-200">
                          WITHERED
                        </span>
                      ) : (
                        <span className="text-emerald-300/60">
                          {isSelectedTarget ? "SELECTED" : "EMPTY"}
                        </span>
                      )}
                    </div>

                    {/* Pixel Art Tree */}
                    <div
                      className={
                        pot.mode === "ready" ? "animate-float-slow my-0.5" : "my-0.5"
                      }
                    >
                      <PixelTree
                        genome={pot.mode === "growing" && pot.isHybrid ? undefined : pot.genome}
                        progress={progress}
                        mode={pot.mode}
                        isHybrid={pot.isHybrid}
                        mutation={pot.mutation}
                        size={96}
                      />
                    </div>

                    {/* Bottom status / CTA */}
                    <div className="w-full text-center">
                      {pot.mode === "empty" && (
                        <div className="text-[11px] text-emerald-200/70">
                          Splice or plant a seed below
                        </div>
                      )}

                      {pot.mode === "growing" && (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="truncate font-semibold text-white">
                              {pot.isHybrid
                                ? "Mystery Hybrid..."
                                : sp?.name ?? "Growing"}
                            </span>
                            <span className="font-mono text-emerald-300">
                              {formatRemaining(remainingMs)}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-lime-300 transition-all duration-200"
                              style={{ width: `${Math.round(progress * 100)}%` }}
                            />
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleFastGrow(pot.id);
                            }}
                            className="mt-1 w-full rounded bg-white/5 py-0.5 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                          >
                            ⚡ Instant Bloom (Demo)
                          </button>
                        </div>
                      )}

                      {pot.mode === "ready" && (
                        <div className="space-y-1">
                          <div className="truncate text-xs font-bold text-white">
                            {pot.genome?.cultivarName ?? sp?.name}
                          </div>
                          <div className="flex items-center justify-center gap-1 text-[10px] text-amber-200">
                            {pot.mutation !== "None" && (
                              <span>
                                {MUTATION_CONFIG[pot.mutation].emoji}{" "}
                                {pot.mutation} ×{MUTATION_CONFIG[pot.mutation].mult}
                              </span>
                            )}
                            {pot.maxHarvests > 1 && (
                              <span className="text-purple-200">
                                · Round {pot.harvestsDone + 1}/{pot.maxHarvests}
                              </span>
                            )}
                          </div>
                          <button className="pixel-btn mt-0.5 w-full rounded-lg bg-amber-400 py-1 text-xs font-extrabold text-slate-950 hover:bg-amber-300">
                            Harvest!
                          </button>
                        </div>
                      )}

                      {pot.mode === "withered" && (
                        <button className="pixel-btn w-full rounded-lg bg-rose-500/80 py-1 text-xs font-bold text-white hover:bg-rose-400">
                          Salvage Parent Seed
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Quick Fruit Sell Banner */}
            {state.fruits.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2">
                <div className="flex items-center gap-2 text-xs">
                  <Package className="h-4 w-4 text-amber-300" />
                  <span>
                    <strong className="text-white">{state.fruits.length}</strong>{" "}
                    harvested fruits ready to sell (~
                    <strong className="text-amber-300">
                      {totalBasketValue.toLocaleString()} coins
                    </strong>
                    )
                  </span>
                </div>
                <button
                  onClick={handleSellAllFruits}
                  className="pixel-btn rounded-lg bg-amber-400 px-3 py-1 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
                >
                  Sell All Fruits
                </button>
              </div>
            )}
          </div>
        </section>

        {/* RIGHT / BOTTOM: Single-Page Interactive Control Dock */}
        <section className="lg:col-span-5">
          <div className="pixel-card flex flex-col rounded-2xl border border-emerald-400/20 bg-slate-950/75">
            {/* In-Page Tabs */}
            <nav className="grid grid-cols-5 border-b border-white/10 p-1.5 text-[11px] font-bold">
              {(
                [
                  { id: "splice", label: "Splice", icon: FlaskConical },
                  { id: "bag", label: `Bag (${state.seeds.reduce((a, b) => a + b.count, 0)})`, icon: Package },
                  { id: "shop", label: "Shop", icon: ShoppingBag },
                  { id: "almanac", label: "Dex", icon: BookOpen },
                  { id: "chain", label: "Chain", icon: Link2 },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex flex-col items-center gap-1 rounded-xl py-2 transition ${
                      active
                        ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40"
                        : "text-slate-400 hover:bg-white/5 hover:text-emerald-100"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Tab Content */}
            <div className="max-h-[540px] overflow-y-auto p-3.5">
              {/* TAB 1: SPLICE LAB */}
              {activeTab === "splice" && (
                <div className="space-y-3">
                  <div className="rounded-xl border border-emerald-400/20 bg-emerald-950/35 p-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-emerald-200">
                        Growtopia-Style Pot Splice
                      </span>
                      <span className="text-[11px] text-emerald-300/80">
                        Target: {targetPotId >= 0 ? `Pot #${targetPotId + 1}` : "No empty pot"}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-emerald-100/70">
                      Combine 2 seeds into 1 pot. Matching recipes evolve to a higher Tier; non-recipes upgrade V/B/L genes & roll rare traits!
                    </p>

                    {/* Selected Slots A + B */}
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      {[
                        { label: "Seed A", stack: seedStackA, clear: () => setSpliceKeyA("") },
                        { label: "Seed B", stack: seedStackB, clear: () => setSpliceKeyB("") },
                      ].map((slot, i) => (
                        <div
                          key={i}
                          onClick={slot.clear}
                          className={`flex min-h-[68px] cursor-pointer items-center gap-2 rounded-xl border p-2 ${
                            slot.stack
                              ? "border-emerald-400/50 bg-slate-900/90"
                              : "border-dashed border-white/20 bg-slate-900/40"
                          }`}
                        >
                          {slot.stack ? (
                            <>
                              <PixelSeedIcon genome={slot.stack.genome} size={34} />
                              <div className="min-w-0 flex-1">
                                <div className="truncate text-xs font-bold text-white">
                                  {SPECIES_MAP[slot.stack.genome.speciesId]?.name}
                                </div>
                                <div className="text-[10px] text-emerald-300">
                                  V{slot.stack.genome.v} B{slot.stack.genome.b} L{slot.stack.genome.l} · ×{slot.stack.count}
                                </div>
                              </div>
                            </>
                          ) : (
                            <div className="w-full text-center text-[11px] text-slate-400">
                              Tap a seed below for {slot.label}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {/* Preview & Splice CTA */}
                    {splicePreview && (
                      <div className="mt-3 rounded-lg border border-white/10 bg-slate-950/70 p-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-emerald-200/80">Outcome:</span>
                          {splicePreview.matched ? (
                            <span className="font-bold text-amber-300">
                              {splicePreview.alreadyKnown
                                ? `${SPECIES_MAP[splicePreview.matched]?.name} (${splicePreview.targetTier})`
                                : `✨ Undiscovered ${splicePreview.targetTier} Hybrid!`}
                            </span>
                          ) : (
                            <span className="font-semibold text-sky-300">
                              Gene +0.5 & Trait Mutation Roll
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[11px] text-slate-300">
                          <span>Success Chance: {splicePreview.successPct}%</span>
                          <span>Splice Fee: {splicePreview.fee} Coins</span>
                        </div>
                      </div>
                    )}

                    <button
                      onClick={handleSplice}
                      disabled={!splicePreview || targetPotId < 0 || state.coins < (splicePreview?.fee ?? 0)}
                      className="pixel-btn mt-3 w-full rounded-xl bg-gradient-to-r from-emerald-400 to-lime-400 py-2.5 text-xs font-extrabold text-slate-950 hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {splicePreview
                        ? `🧪 Splice in Pot #${targetPotId + 1} (${splicePreview.fee} Coins)`
                        : "Select 2 Seeds Below to Splice"}
                    </button>
                  </div>

                  {/* Quick Starter Hint */}
                  <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-[11px] text-emerald-200/80">
                    💡 <strong>Starter Recipes:</strong> Sun Sprout + Ember Fig → <em>Sun Peach</em> · Moon Pea + Dew Berry → <em>Lunar Grape</em> · Dew Berry + Frost Mint → <em>Mist Cherry</em>
                  </div>

                  {/* Seed Picker List */}
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Tap Seeds to Fill Slots A & B
                    </div>
                    {state.seeds.map((stack) => {
                      const sp = SPECIES_MAP[stack.genome.speciesId];
                      if (!sp) return null;
                      const tierCfg = TIER_CONFIG[sp.tier];
                      const isA = spliceKeyA === stack.key;
                      const isB = spliceKeyB === stack.key;
                      return (
                        <button
                          key={stack.key}
                          onClick={() => {
                            if (!spliceKeyA) setSpliceKeyA(stack.key);
                            else if (!spliceKeyB) setSpliceKeyB(stack.key);
                            else {
                              setSpliceKeyA(stack.key);
                              setSpliceKeyB("");
                            }
                          }}
                          className={`pixel-btn flex w-full items-center gap-2.5 rounded-xl border p-2 text-left ${
                            isA || isB
                              ? "border-emerald-400 bg-emerald-500/15"
                              : "border-white/10 bg-slate-900/60 hover:border-emerald-400/40"
                          }`}
                        >
                          <PixelSeedIcon genome={stack.genome} size={34} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate text-xs font-bold text-white">
                                {stack.genome.cultivarName ?? sp.name}
                              </span>
                              <span
                                className={`rounded border px-1 py-0.2 text-[9px] font-bold ${tierCfg.badgeClass}`}
                              >
                                {sp.tier}
                              </span>
                              {stack.genome.generation > 0 && (
                                <span className="text-[10px] text-fuchsia-300">
                                  G{stack.genome.generation}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300">
                              <span>
                                V{stack.genome.v} B{stack.genome.b} L{stack.genome.l}
                              </span>
                              <span>· RP {sp.rp}</span>
                              {stack.genome.traits.map((tid) => (
                                <span
                                  key={tid}
                                  className="rounded bg-white/10 px-1 text-[9px] text-amber-200"
                                >
                                  {TRAIT_MAP[tid]?.name}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-xs font-extrabold text-emerald-300">
                              ×{stack.count}
                            </div>
                            {(isA || isB) && (
                              <div className="text-[9px] font-bold text-amber-300">
                                {isA && isB ? "A+B" : isA ? "SLOT A" : "SLOT B"}
                              </div>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 2: BAG & BASKET */}
              {activeTab === "bag" && (
                <div className="space-y-4">
                  <div>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                      Seed Inventory
                    </h3>
                    <div className="space-y-2">
                      {state.seeds.map((stack) => {
                        const sp = SPECIES_MAP[stack.genome.speciesId];
                        if (!sp) return null;
                        const heritage = isHeritageEligible(stack.genome);
                        return (
                          <div
                            key={stack.key}
                            className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-slate-900/65 p-2.5"
                          >
                            <PixelSeedIcon genome={stack.genome} size={36} />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-xs font-bold text-white">
                                  {stack.genome.cultivarName ?? sp.name}
                                </span>
                                <span className="text-[11px] font-bold text-emerald-300">
                                  ×{stack.count}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-300">
                                {sp.tier} · V{stack.genome.v} B{stack.genome.b} L{stack.genome.l}
                                {stack.genome.traits.length > 0 &&
                                  ` · +${computeTraitBonusPct(stack.genome.traits)}%`}
                              </div>
                            </div>
                            <div className="flex gap-1.5">
                              <button
                                onClick={() => handlePlantSingle(stack.key)}
                                className="pixel-btn rounded-lg bg-emerald-500/25 px-2.5 py-1 text-[11px] font-bold text-emerald-200 ring-1 ring-emerald-400/40 hover:bg-emerald-500/35"
                              >
                                Plant
                              </button>
                              {sp.tier === "Common" && stack.count > 1 && (
                                <button
                                  onClick={() => handleSellSurplusSeed(stack.key)}
                                  className="pixel-btn rounded-lg bg-white/10 px-2 py-1 text-[10px] text-slate-200 hover:bg-white/20"
                                >
                                  Sell
                                </button>
                              )}
                              {heritage.eligible && (
                                <button
                                  onClick={() => setActiveTab("chain")}
                                  className="pixel-btn rounded-lg bg-amber-500/20 px-2 py-1 text-[10px] font-bold text-amber-200 ring-1 ring-amber-400/40"
                                  title="Ready to mint as KUB Heritage NFT in Phase 3"
                                >
                                  NFT
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Fruit Basket */}
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        Harvested Fruit Basket ({state.fruits.length})
                      </h3>
                      {state.fruits.length > 0 && (
                        <button
                          onClick={handleSellAllFruits}
                          className="pixel-btn rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-extrabold text-slate-950"
                        >
                          Sell All ({totalBasketValue})
                        </button>
                      )}
                    </div>
                    {state.fruits.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-slate-400">
                        Harvest a mature tree to collect fruits!
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {state.fruits.slice(0, 15).map((f) => {
                          const sp = SPECIES_MAP[f.speciesId];
                          const qCfg = QUALITY_CONFIG[f.quality];
                          const mCfg = MUTATION_CONFIG[f.mutation];
                          return (
                            <div
                              key={f.id}
                              className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-slate-900/50 p-2"
                            >
                              <PixelFruitIcon
                                speciesId={f.speciesId}
                                fruitColor={f.fruitColor}
                                leafColor={f.leafColor}
                                mutation={f.mutation}
                                size={30}
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                                  <span className="truncate">
                                    {f.cultivarName ?? sp?.name}
                                  </span>
                                  {f.mutation !== "None" && (
                                    <span className="text-[10px] text-fuchsia-300">
                                      {mCfg.emoji} {mCfg.label}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-300">
                                  <span style={{ color: qCfg.color }}>
                                    {"★".repeat(f.quality)} {qCfg.label}
                                  </span>{" "}
                                  · {f.weightKg.toFixed(2)} kg
                                </div>
                              </div>
                              <div className="text-xs font-bold text-amber-300">
                                +{f.sellValue}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: SHOP */}
              {activeTab === "shop" && (
                <div className="space-y-4">
                  <div>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                      Common Starter Seeds (Grove Coins)
                    </h3>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {SPECIES.filter((s) => s.shopPrice).map((sp) => (
                        <button
                          key={sp.id}
                          onClick={() => handleBuyCommonSeed(sp.id)}
                          className="pixel-btn flex items-center gap-2.5 rounded-xl border border-white/10 bg-slate-900/65 p-2.5 text-left hover:border-emerald-400/50"
                        >
                          <PixelSeedIcon genome={makeStarterSeed(sp.id)} size={32} />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-white">
                              {sp.name}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              RP {sp.rp} · {sp.element}
                            </div>
                          </div>
                          <span className="rounded-lg bg-amber-500/20 px-2 py-1 text-xs font-bold text-amber-200">
                            {sp.shopPrice}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Real USDT Greenhouse Shop + KUBLERX Swap */}
                  <UsdtShopPanel
                    kubProvider={kubProvider}
                    kubAddress={kubAddress}
                    balances={kubBalances}
                    busyMsg={chainBusyMsg}
                    setBusyMsg={setChainBusyMsg}
                    onConnectKub={handleConnectKub}
                    onRefreshBalances={() => refreshKubBalances()}
                    onAddKubTx={handleAddKubTx}
                    onUsdtStarlit={() => {
                      handleTriggerWeather("Meteor");
                      setState((prev) => ({
                        ...prev,
                        usdtSpentTotal: prev.usdtSpentTotal + 0.05,
                      }));
                    }}
                    onUsdtUnlockPot={handleUnlockNextPotViaUsdt}
                    onAddSeedFromChain={handleAddSeedFromChain}
                    pushToast={pushToast}
                  />

                  {/* Free Weather Preview (Demo helper) */}
                  <div className="rounded-xl border border-white/10 bg-slate-900/50 p-2.5">
                    <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Quick Weather Demo Trigger
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(["Rain", "Snow", "Meteor"] as WeatherType[]).map((w) => (
                        <button
                          key={w}
                          onClick={() => handleTriggerWeather(w)}
                          className="pixel-btn rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] font-semibold text-emerald-100 hover:bg-white/10"
                        >
                          {WEATHER_CONFIG[w].label.split(" ")[0]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: ALMANAC */}
              {activeTab === "almanac" && (
                <div className="space-y-4">
                  <div>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                      Species Index ({discoveredSpeciesIds.size}/{SPECIES.length})
                    </h3>
                    <div className="grid grid-cols-2 gap-2">
                      {SPECIES.map((sp) => {
                        const seen = discoveredSpeciesIds.has(sp.id);
                        const tierCfg = TIER_CONFIG[sp.tier];
                        return (
                          <div
                            key={sp.id}
                            className={`flex items-center gap-2 rounded-xl border p-2 ${
                              seen
                                ? "border-white/15 bg-slate-900/70"
                                : "border-white/5 bg-slate-950/50 opacity-55"
                            }`}
                          >
                            <PixelSeedIcon
                              genome={makeStarterSeed(sp.id)}
                              size={28}
                            />
                            <div className="min-w-0">
                              <div className="truncate text-[11px] font-bold text-white">
                                {seen ? sp.name : "???"}
                              </div>
                              <div className="flex items-center gap-1">
                                <span
                                  className={`rounded border px-1 text-[9px] font-bold ${tierCfg.badgeClass}`}
                                >
                                  {sp.tier}
                                </span>
                                <span className="text-[9px] text-slate-400">
                                  RP {sp.rp}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Named AI Cultivars */}
                  <div>
                    <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                      Your Named AI Cultivars ({Object.keys(state.discoveries).length})
                    </h3>
                    {Object.values(state.discoveries).length === 0 ? (
                      <div className="rounded-xl border border-dashed border-white/10 p-3 text-center text-xs text-slate-400">
                        Splice & harvest a new hybrid or mutated trait to name it with AI!
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {Object.values(state.discoveries).map((d) => (
                          <div
                            key={d.key}
                            className="flex items-center justify-between rounded-lg border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-xs"
                          >
                            <div>
                              <div className="font-bold text-amber-100">
                                {d.cultivarName}
                              </div>
                              <div className="text-[10px] text-amber-200/70">
                                {SPECIES_MAP[d.speciesId]?.name}
                                {d.traitId ? ` · ${TRAIT_MAP[d.traitId]?.name}` : ""}
                              </div>
                            </div>
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                              First Discoverer
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Discovered Recipes */}
                  <div>
                    <h3 className="mb-1.5 text-xs font-bold uppercase tracking-wider text-sky-300">
                      Discovered Recipes ({state.discoveredRecipes.length}/{RECIPES.length})
                    </h3>
                    <div className="space-y-1 text-[11px] text-slate-300">
                      {state.discoveredRecipes.length === 0 ? (
                        <p className="text-slate-400">
                          Try splicing Sun Sprout + Ember Fig to log your first recipe!
                        </p>
                      ) : (
                        state.discoveredRecipes.map((rk) => {
                          const [pair, res] = rk.split("=");
                          const [a, b] = pair.split("+");
                          return (
                            <div
                              key={rk}
                              className="rounded bg-white/5 px-2.5 py-1.5"
                            >
                              {SPECIES_MAP[a]?.name} + {SPECIES_MAP[b]?.name} →{" "}
                              <strong className="text-emerald-300">
                                {SPECIES_MAP[res]?.name}
                              </strong>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 5: CHAIN HUB (LIVE KUB + DURIAN ENTROPY + SOLANA) */}
              {activeTab === "chain" && (
                <ChainHubPanel
                  state={state}
                  kubProvider={kubProvider}
                  kubAddress={kubAddress}
                  kubWalletName={kubWalletName}
                  balances={kubBalances}
                  solanaAddress={solanaAddress}
                  solanaBalance={solanaBalance}
                  busyMsg={chainBusyMsg}
                  setBusyMsg={setChainBusyMsg}
                  onConnectKub={handleConnectKub}
                  onConnectKubWC={handleConnectKubWC}
                  onConnectSolana={handleConnectSolana}
                  onRefreshBalances={() => refreshKubBalances()}
                  onClaimedGrove={(hash) => {
                    handleAddKubTx(hash, "Claim GROVE Harvest Coins");
                    setState((prev) => ({ ...prev, unclaimedOnChainCoins: 0 }));
                  }}
                  onMintedSeed={(seedKey, tokenId, hash) => {
                    handleAddKubTx(hash, `Mint Heritage Seed NFT #${tokenId}`);
                    setState((prev) => ({
                      ...prev,
                      seeds: prev.seeds.map((s) =>
                        s.key === seedKey
                          ? {
                              ...s,
                              key: `H:${tokenId}`,
                              genome: {
                                ...s.genome,
                                heritageTokenId: tokenId,
                                heritageTxHash: hash,
                              },
                            }
                          : s
                      ),
                    }));
                  }}
                  onAddSeedFromChain={handleAddSeedFromChain}
                  onSolanaSummoned={handleSolanaSummoned}
                  onAddKubTx={handleAddKubTx}
                  onAddSolanaTx={handleAddSolanaTx}
                  pushToast={pushToast}
                />
              )}
            </div>
          </div>
        </section>
      </main>

      {/* AI CULTIVAR NAMING MODAL */}
      {pendingNaming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-amber-400/50 bg-slate-950 p-5 shadow-2xl">
            <div className="flex items-center gap-3">
              <PixelSeedIcon genome={pendingNaming.genome} size={48} />
              <div>
                <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  First Discovery!
                </span>
                <h2 className="mt-1 text-base font-extrabold text-white">
                  Name Your New Cultivar
                </h2>
                <p className="text-xs text-slate-300">
                  {SPECIES_MAP[pendingNaming.speciesId]?.name}
                  {pendingNaming.traitId
                    ? ` · ${TRAIT_MAP[pendingNaming.traitId]?.name} Trait`
                    : ""}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <div className="text-[11px] font-semibold text-emerald-200/80">
                {pendingNaming.loading
                  ? "✨ Asking AI for 3 botanical names..."
                  : `AI Suggestions (${pendingNaming.source === "ai" ? "LLM" : "Botanical Engine"}):`}
              </div>
              {pendingNaming.loading ? (
                <div className="space-y-2">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="h-10 animate-pulse rounded-xl bg-white/10"
                    />
                  ))}
                </div>
              ) : (
                pendingNaming.suggestions.map((name) => (
                  <button
                    key={name}
                    onClick={() => handleConfirmCultivarName(name)}
                    className="pixel-btn flex w-full items-center justify-between rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3.5 py-2.5 text-left text-sm font-bold text-white hover:bg-emerald-500/25"
                  >
                    <span>{name}</span>
                    <span className="text-xs text-emerald-300">Choose →</span>
                  </button>
                ))
              )}
            </div>

            <div className="mt-4 flex gap-2">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Or type a custom cultivar name..."
                maxLength={36}
                className="flex-1 rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
              />
              <button
                onClick={() =>
                  handleConfirmCultivarName(
                    customName || pendingNaming.suggestions[0] || "Grove Relic"
                  )
                }
                className="pixel-btn rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-amber-300"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
