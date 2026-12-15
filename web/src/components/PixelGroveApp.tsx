"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { BrowserProvider } from "ethers";
import {
  Backpack,
  BookOpen,
  CloudRain,
  FlaskConical,
  RotateCcw,
  Settings,
  ShoppingBasket,
  Snowflake,
  Sparkles,
  Sprout,
  Store,
  Sun,
  Trophy,
  Volume2,
  VolumeX,
  Wallet,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import {
  connectInjectedKubWallet,
  connectWalletConnectKub,
  fetchKubBalances,
  type KubBalances,
} from "@/lib/kub/kubClient";
import { KUB_NET } from "@/lib/kub/config";
import { useGroveChain } from "@/lib/kub/useGroveChain";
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
  createEmptyPot,
  createInitialState,
  createPlantPot,
  createSplicePot,
  encodeSeedKey,
  getTierFromSpecies,
  harvestPot,
  isHeritageEligible,
  makeStarterSeed,
  normalizePots,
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
  SeedStack,
  WeatherType,
} from "@/game/types";
import { PixelFruitIcon, PixelSeedIcon } from "./PixelArt";
import { PotShelves, WindowScene } from "./GardenScene";
import { PanelHeading, TierBadge, formatRemaining } from "./ui";

type TabId = "garden" | "bag" | "breed" | "almanac" | "shop" | "wallet";
type PanelTabId = Exclude<TabId, "garden">;

const TABS: { id: TabId; label: string; icon: LucideIcon }[] = [
  { id: "garden", label: "Garden", icon: Sprout },
  { id: "bag", label: "Bag", icon: Backpack },
  { id: "breed", label: "Breed", icon: FlaskConical },
  { id: "almanac", label: "Almanac", icon: BookOpen },
  { id: "shop", label: "Shop", icon: Store },
  { id: "wallet", label: "Wallet", icon: Wallet },
];

const TOAST_TONE: Record<HarvestToast["tone"], string> = {
  good: "border-l-forest",
  rare: "border-l-gold",
  warn: "border-l-coral",
  chain: "border-l-sky",
};

const WEATHER_POOL: WeatherType[] = ["Clear", "Clear", "Rain", "Snow", "Meteor"];

function WeatherIcon({ weather }: { weather: WeatherType }) {
  if (weather === "Rain") return <CloudRain className="h-4 w-4 text-[#3f7fa3]" aria-hidden />;
  if (weather === "Snow") return <Snowflake className="h-4 w-4 text-[#4f95b8]" aria-hidden />;
  if (weather === "Meteor" || weather === "SolarFlare") {
    return <Sparkles className="h-4 w-4 text-violet-600" aria-hidden />;
  }
  return <Sun className="h-4 w-4 text-harvest-dark" aria-hidden />;
}

function PixelCoin({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden className="shrink-0">
      <rect x="2" y="0" width="4" height="8" fill="#b88f1c" />
      <rect x="0" y="2" width="8" height="4" fill="#b88f1c" />
      <rect x="1" y="1" width="6" height="6" fill="#b88f1c" />
      <rect x="2" y="1" width="4" height="6" fill="#f4c542" />
      <rect x="1" y="2" width="6" height="4" fill="#f4c542" />
      <rect x="3" y="2" width="2" height="4" fill="#fbe08a" />
    </svg>
  );
}

function SeedSummary({ stack, showCount = true }: { stack: SeedStack; showCount?: boolean }) {
  const sp = SPECIES_MAP[stack.genome.speciesId];
  if (!sp) return null;
  const g = stack.genome;
  return (
    <>
      <PixelSeedIcon genome={g} size={34} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-bold">{g.cultivarName ?? sp.name}</span>
          <TierBadge tier={sp.tier} />
          {g.generation > 0 && (
            <span className="text-[10px] font-semibold text-violet-700">G{g.generation}</span>
          )}
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-ink-soft">
          <span className="tabular-nums">
            V{g.v} B{g.b} L{g.l}
          </span>
          <span>· RP {sp.rp}</span>
          {showCount && <span className="font-semibold text-ink">· ×{stack.count}</span>}
          {g.traits.map((tid) => (
            <span key={tid} className="rounded-[3px] bg-gold/30 px-1 text-[10px] font-semibold text-amber-900">
              {TRAIT_MAP[tid]?.name}
            </span>
          ))}
          {g.traits.length > 0 && (
            <span className="text-[10px] font-semibold text-forest">+{computeTraitBonusPct(g.traits)}% value</span>
          )}
        </div>
      </div>
    </>
  );
}

export default function PixelGroveApp() {
  const [state, setState] = useState<GameState>(() => createInitialState());
  const [hydrated, setHydrated] = useState(false);
  const [now, setNow] = useState<number>(() => Date.now());
  const [activeTab, setActiveTab] = useState<TabId>("garden");
  const [selectedPotId, setSelectedPotId] = useState<number>(0);
  const [spliceKeyA, setSpliceKeyA] = useState<string>("");
  const [spliceKeyB, setSpliceKeyB] = useState<string>("");
  const [muted, setMuted] = useState(false);
  const [toasts, setToasts] = useState<HarvestToast[]>([]);
  const [pendingNaming, setPendingNaming] = useState<PendingNaming | null>(null);
  const [customName, setCustomName] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [plantPotId, setPlantPotId] = useState<number | null>(null);

  // KUB & Solana live wallet states
  const [kubProvider, setKubProvider] = useState<BrowserProvider | null>(null);
  const [kubAddress, setKubAddress] = useState("");
  const [kubWalletName, setKubWalletName] = useState("");
  // Rev 2 chain layer (seed NFTs, breed/harvest rolls). Shares the wallet connected above.
  const groveChain = useGroveChain({ provider: kubProvider, address: kubAddress, walletName: kubWalletName });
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
  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Hydrate saved state from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as GameState;
        if (parsed && Array.isArray(parsed.pots) && Array.isArray(parsed.seeds)) {
          setState({ ...parsed, pots: normalizePots(parsed.pots) });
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
        pots: prev.pots.map((p) => (p.id === potId ? createEmptyPot(potId) : p)),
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
    if (!window.confirm("Reset your grove? Seeds, fruits and pots go back to the starter set.")) return;
    setState(createInitialState());
    setSpliceKeyA("");
    setSpliceKeyB("");
    setMenuOpen(false);
    pushToast("Fresh Grove Ready", "Starter seeds & 450 Grove Coins restored.", "good");
  };

  const openPlantSheet = (potId: number) => {
    setSelectedPotId(potId);
    setPlantPotId(potId);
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
    // Rev 2: on-chain seeds live in groveChain.seeds (not the local bag); just refresh both views.
    void tokenId;
    setKubBalances(await fetchKubBalances(kubAddress));
    await groveChain.refresh();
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

  const seedTotal = state.seeds.reduce((a, b) => a + b.count, 0);
  const unlockedPots = state.pots.filter((p) => p.unlocked).length;
  const panelTab: PanelTabId = activeTab === "garden" ? "breed" : activeTab;
  const plantPot = plantPotId !== null ? state.pots[plantPotId] : undefined;

  return (
    <div className="min-h-dvh bg-parchment">
      <div className="mx-auto max-w-6xl lg:px-4 lg:py-4">
        <div className="flex min-h-dvh flex-col bg-cream lg:min-h-0 lg:rounded-lg lg:border-4 lg:border-wood-dark lg:shadow-[0_6px_0_rgb(74_52_38/0.25)]">
          {/* Top HUD */}
          <header className="wood-bar sticky top-0 z-30 lg:rounded-t-[4px]">
            <div className="flex items-center justify-between gap-2 px-3 py-2 sm:px-4">
              <h1 className="pixel-title text-[15px] font-bold tracking-wide sm:text-xl">Pixel Grove</h1>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <div className="chip h-8 px-2 text-xs" title={weatherCfg.desc}>
                  <WeatherIcon weather={state.weather} />
                  <span className="hidden font-pixel text-[11px] sm:inline">{weatherCfg.label}</span>
                  <span className="font-semibold tabular-nums text-ink-soft">
                    {formatRemaining(state.weatherUntil - now)}
                  </span>
                </div>
                <div className="chip h-8 px-2 text-[13px] font-bold tabular-nums" title="Grove Coins">
                  <PixelCoin />
                  {state.coins.toLocaleString()}
                </div>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((o) => !o)}
                    className="chip h-8 w-8 justify-center hover:bg-white"
                    aria-label="Settings"
                    aria-expanded={menuOpen}
                  >
                    <Settings className="h-4 w-4" aria-hidden />
                  </button>
                  {menuOpen && (
                    <>
                      <button
                        type="button"
                        className="fixed inset-0 z-30 cursor-default"
                        aria-label="Close settings"
                        onClick={() => setMenuOpen(false)}
                      />
                      <div className="panel absolute right-0 top-10 z-40 w-60 space-y-2 p-2.5">
                        <div className="panel-title px-1">Settings</div>
                        <button
                          type="button"
                          onClick={() => setState((p) => ({ ...p, arcadeMode: !p.arcadeMode }))}
                          className="btn btn-sm btn-soft w-full !justify-start"
                        >
                          <Zap className="h-3.5 w-3.5 text-harvest-dark" aria-hidden />
                          {state.arcadeMode ? "Arcade speed (4–18s)" : "Real timers (5m–72h)"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = !isSfxMuted();
                            setSfxMuted(next);
                            setMuted(next);
                          }}
                          className="btn btn-sm btn-soft w-full !justify-start"
                        >
                          {muted ? (
                            <VolumeX className="h-3.5 w-3.5" aria-hidden />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5" aria-hidden />
                          )}
                          Sound {muted ? "off" : "on"}
                        </button>
                        <button
                          type="button"
                          onClick={handleResetGame}
                          className="btn btn-sm btn-coral w-full !justify-start"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden />
                          Reset grove
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </header>

          <main className="flex flex-1 flex-col lg:grid lg:grid-cols-12">
            {/* Garden stage */}
            <section
              aria-label="Garden"
              className={`${activeTab === "garden" ? "flex" : "hidden"} flex-1 flex-col pb-[68px] lg:sticky lg:top-[51px] lg:col-span-7 lg:flex lg:self-start lg:pb-0`}
            >
              <WindowScene weather={state.weather} />
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-y-4 border-wood-dark bg-cream px-3 py-2 text-xs">
                <span className="flex items-center gap-1.5 font-semibold">
                  <WeatherIcon weather={state.weather} />
                  {weatherCfg.desc}
                </span>
                <span className="flex items-center gap-2 text-ink-soft">
                  <span>
                    Pots <b className="text-ink">{unlockedPots}/{state.pots.length}</b>
                  </span>
                  <span>
                    Species <b className="text-ink">{discoveredSpeciesIds.size}/{SPECIES.length}</b>
                  </span>
                  {state.heaviestFruitKg > 0 && (
                    <span className="flex items-center gap-0.5" title={state.heaviestFruitName}>
                      <Trophy className="h-3.5 w-3.5 text-harvest-dark" aria-hidden />
                      <b className="text-ink">{state.heaviestFruitKg.toFixed(2)}kg</b>
                    </span>
                  )}
                </span>
              </div>
              {state.fruits.length > 0 && (
                <div className="flex items-center justify-between gap-2 border-b-4 border-wood-dark bg-[#fdf0c4] px-3 py-2 text-xs">
                  <span className="flex items-center gap-1.5">
                    <ShoppingBasket className="h-4 w-4 text-harvest-dark" aria-hidden />
                    <span>
                      <b>{state.fruits.length}</b> fruit ready to sell · ~
                      <b className="tabular-nums">{totalBasketValue.toLocaleString()}</b> coins
                    </span>
                  </span>
                  <button type="button" onClick={handleSellAllFruits} className="btn btn-sm">
                    Sell all
                  </button>
                </div>
              )}
              <PotShelves
                pots={state.pots}
                now={now}
                coins={state.coins}
                selectedPotId={plantPotId ?? -1}
                onPlant={openPlantSheet}
                onHarvest={handleHarvestOrSalvage}
                onUnlock={handleUnlockPot}
                onFastGrow={handleFastGrow}
              />
            </section>

            {/* Side panel (desktop) / tab pages (mobile) */}
            <div className={`${activeTab === "garden" ? "" : "flex-1"} flex flex-col lg:col-span-5 lg:border-l-4 lg:border-wood-dark`}>
              <nav
                aria-label="Game sections"
                className="wood-bar fixed inset-x-0 bottom-0 z-30 border-t-4 border-b-0 border-t-wood-dark lg:sticky lg:top-[51px] lg:z-20 lg:border-t-0 lg:border-b-[3px]"
              >
                <div className="mx-auto grid max-w-xl grid-cols-6 lg:max-w-none lg:grid-cols-5">
                  {TABS.map((tab) => {
                    const Icon = tab.icon;
                    const active = activeTab === tab.id;
                    const desktopActive = activeTab === "garden" && tab.id === "breed";
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        aria-current={active ? "page" : undefined}
                        className={`relative flex flex-col items-center gap-0.5 border-r-2 border-wood-dark/50 py-2 font-pixel text-[10px] last:border-r-0 ${
                          tab.id === "garden" ? "lg:hidden" : ""
                        } ${
                          active
                            ? "bg-harvest text-white shadow-[inset_0_-3px_0_#c9741f]"
                            : `text-cream hover:bg-white/10 ${
                                desktopActive ? "lg:bg-harvest lg:shadow-[inset_0_-3px_0_#c9741f]" : ""
                              }`
                        }`}
                      >
                        <Icon className="h-5 w-5" strokeWidth={2.25} aria-hidden />
                        {tab.label}
                        {tab.id === "bag" && seedTotal > 0 && (
                          <span className="absolute right-1 top-1 rounded-[3px] bg-cream px-1 font-sans text-[9px] font-bold leading-[13px] text-ink">
                            {seedTotal}
                          </span>
                        )}
                        {tab.id === "wallet" && kubAddress && (
                          <span
                            className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-leaf ring-2 ring-wood-dark"
                            title="Wallet connected"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </nav>

              <section
                aria-label={TABS.find((t) => t.id === panelTab)?.label}
                className={`${activeTab === "garden" ? "hidden" : "block"} flex-1 space-y-3 bg-parchment p-3 pb-24 lg:block lg:pb-4`}
              >
                {/* BREED: splice lab */}
                {panelTab === "breed" && (
                  <>
                    <div className="panel p-3">
                      <PanelHeading
                        icon={<FlaskConical className="h-4 w-4" aria-hidden />}
                        title="Splice Lab"
                        aside={
                          <span className="chip px-1.5 py-0.5 text-[11px] font-semibold">
                            {targetPotId >= 0 ? `Into pot #${targetPotId + 1}` : "No empty pot"}
                          </span>
                        }
                      />
                      <p className="text-xs text-ink-soft">
                        Put 2 seeds in one pot. Known recipes evolve to a higher tier; other pairs
                        boost V/B/L genes and may roll a rare trait.
                      </p>

                      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                        {[
                          { label: "Seed A", stack: seedStackA, clear: () => setSpliceKeyA("") },
                          { label: "Seed B", stack: seedStackB, clear: () => setSpliceKeyB("") },
                        ].map((slot, i) => (
                          <React.Fragment key={slot.label}>
                            {i === 1 && (
                              <span className="font-pixel text-lg text-wood" aria-hidden>
                                +
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={slot.clear}
                              disabled={!slot.stack}
                              title={slot.stack ? "Tap to clear" : undefined}
                              className={`tile flex min-h-[84px] flex-col items-center justify-center gap-1 p-2 text-center ${
                                slot.stack ? "!border-leaf bg-lime-50" : "border-dashed"
                              }`}
                            >
                              {slot.stack ? (
                                <>
                                  <PixelSeedIcon genome={slot.stack.genome} size={34} />
                                  <span className="line-clamp-1 text-xs font-bold">
                                    {slot.stack.genome.cultivarName ??
                                      SPECIES_MAP[slot.stack.genome.speciesId]?.name}
                                  </span>
                                  <span className="text-[10px] tabular-nums text-ink-soft">
                                    V{slot.stack.genome.v} B{slot.stack.genome.b} L{slot.stack.genome.l}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="font-pixel text-[11px] text-wood">{slot.label}</span>
                                  <span className="text-[11px] text-ink-soft">Pick a seed below</span>
                                </>
                              )}
                            </button>
                          </React.Fragment>
                        ))}
                      </div>

                      {splicePreview && (
                        <div className="tile mt-3 space-y-1 p-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-ink-soft">Outcome</span>
                            {splicePreview.matched ? (
                              <span className="font-bold text-amber-800">
                                {splicePreview.alreadyKnown
                                  ? `${SPECIES_MAP[splicePreview.matched]?.name} (${splicePreview.targetTier})`
                                  : `Undiscovered ${splicePreview.targetTier} hybrid!`}
                              </span>
                            ) : (
                              <span className="font-semibold text-[#2b78b0]">Gene boost + trait roll</span>
                            )}
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-ink-soft">
                            <span>
                              Success <b className="text-ink">{splicePreview.successPct}%</b>
                            </span>
                            <span className="flex items-center gap-1">
                              Fee <PixelCoin size={11} />
                              <b className="text-ink">{splicePreview.fee}</b>
                            </span>
                          </div>
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={handleSplice}
                        disabled={!splicePreview || targetPotId < 0 || state.coins < (splicePreview?.fee ?? 0)}
                        className="btn mt-3 w-full !min-h-10"
                      >
                        {!splicePreview
                          ? "Pick 2 seeds to splice"
                          : targetPotId < 0
                          ? "No empty pot — harvest first"
                          : state.coins < splicePreview.fee
                          ? `Need ${splicePreview.fee} coins`
                          : `Splice into pot #${targetPotId + 1} · ${splicePreview.fee} coins`}
                      </button>
                    </div>

                    <div className="tile bg-[#fdf0c4] px-3 py-2 text-[11px]">
                      <b>Starter recipes:</b> Sun Sprout + Ember Fig → <em>Sun Peach</em> · Moon Pea + Dew
                      Berry → <em>Lunar Grape</em> · Dew Berry + Frost Mint → <em>Mist Cherry</em>
                    </div>

                    <div className="panel p-3">
                      <PanelHeading
                        title="Your seeds"
                        aside={<span className="text-[11px] text-ink-soft">Tap to fill A, then B</span>}
                      />
                      <div className="space-y-1.5">
                        {state.seeds.map((stack) => {
                          const isA = spliceKeyA === stack.key;
                          const isB = spliceKeyB === stack.key;
                          return (
                            <button
                              key={stack.key}
                              type="button"
                              onClick={() => {
                                if (!spliceKeyA) setSpliceKeyA(stack.key);
                                else if (!spliceKeyB) setSpliceKeyB(stack.key);
                                else {
                                  setSpliceKeyA(stack.key);
                                  setSpliceKeyB("");
                                }
                              }}
                              aria-pressed={isA || isB}
                              className={`tile flex w-full items-center gap-2.5 p-2 text-left transition hover:border-leaf ${
                                isA || isB ? "!border-leaf bg-lime-50" : ""
                              }`}
                            >
                              <SeedSummary stack={stack} />
                              {(isA || isB) && (
                                <span className="rounded-[3px] bg-forest px-1.5 font-pixel text-[10px] leading-4 text-white">
                                  {isA && isB ? "A+B" : isA ? "A" : "B"}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}

                {/* BAG: seeds + fruit basket */}
                {panelTab === "bag" && (
                  <>
                    <div className="panel p-3">
                      <PanelHeading
                        icon={<Backpack className="h-4 w-4" aria-hidden />}
                        title={`Seeds (${seedTotal})`}
                      />
                      {state.seeds.length === 0 ? (
                        <div className="tile border-dashed p-4 text-center text-xs text-ink-soft">
                          Your seed bag is empty — buy starters in the Shop.
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {state.seeds.map((stack) => {
                            const sp = SPECIES_MAP[stack.genome.speciesId];
                            if (!sp) return null;
                            const heritage = isHeritageEligible(stack.genome);
                            return (
                              <div key={stack.key} className="tile flex items-center gap-2.5 p-2">
                                <SeedSummary stack={stack} />
                                <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
                                  <button
                                    type="button"
                                    onClick={() => handlePlantSingle(stack.key)}
                                    disabled={targetPotId < 0}
                                    className="btn btn-sm btn-forest"
                                  >
                                    Plant
                                  </button>
                                  {sp.tier === "Common" && stack.count > 1 && (
                                    <button
                                      type="button"
                                      onClick={() => handleSellSurplusSeed(stack.key)}
                                      className="btn btn-sm btn-soft"
                                    >
                                      Sell
                                    </button>
                                  )}
                                  {heritage.eligible && (
                                    <button
                                      type="button"
                                      onClick={() => setActiveTab("wallet")}
                                      className="btn btn-sm btn-gold"
                                      title="Mint as a Heritage Seed NFT"
                                    >
                                      Mint
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className="panel p-3">
                      <PanelHeading
                        icon={<ShoppingBasket className="h-4 w-4" aria-hidden />}
                        title={`Fruit basket (${state.fruits.length})`}
                        aside={
                          state.fruits.length > 0 && (
                            <button type="button" onClick={handleSellAllFruits} className="btn btn-sm">
                              Sell all · {totalBasketValue.toLocaleString()}
                            </button>
                          )
                        }
                      />
                      {state.fruits.length === 0 ? (
                        <div className="tile border-dashed p-4 text-center text-xs text-ink-soft">
                          Harvest a grown tree to fill your basket.
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {state.fruits.slice(0, 15).map((f) => {
                            const sp = SPECIES_MAP[f.speciesId];
                            const qCfg = QUALITY_CONFIG[f.quality];
                            const mCfg = MUTATION_CONFIG[f.mutation];
                            return (
                              <div key={f.id} className="tile flex items-center gap-2.5 p-2">
                                <PixelFruitIcon
                                  speciesId={f.speciesId}
                                  fruitColor={f.fruitColor}
                                  leafColor={f.leafColor}
                                  mutation={f.mutation}
                                  size={30}
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 text-[13px] font-bold">
                                    <span className="truncate">{f.cultivarName ?? sp?.name}</span>
                                    {f.mutation !== "None" && (
                                      <span className="text-[10px] font-semibold text-violet-700">
                                        {mCfg.emoji} {mCfg.label}
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-[11px] text-ink-soft">
                                    <span className="font-semibold" style={{ color: qCfg.color }}>
                                      {"★".repeat(f.quality)} {qCfg.label}
                                    </span>{" "}
                                    · {f.weightKg.toFixed(2)} kg
                                  </div>
                                </div>
                                <span className="flex items-center gap-1 text-xs font-bold tabular-nums">
                                  <PixelCoin size={11} />
                                  {f.sellValue}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* SHOP */}
                {panelTab === "shop" && (
                  <>
                    <div className="panel p-3">
                      <PanelHeading icon={<Store className="h-4 w-4" aria-hidden />} title="Seed stall" />
                      <div className="grid grid-cols-2 gap-2">
                        {SPECIES.filter((s) => s.shopPrice).map((sp) => (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() => handleBuyCommonSeed(sp.id)}
                            className="tile flex flex-col items-center gap-1 p-2.5 text-center transition hover:border-leaf"
                          >
                            <PixelSeedIcon genome={makeStarterSeed(sp.id)} size={36} />
                            <span className="text-xs font-bold">{sp.name}</span>
                            <span className="text-[10px] text-ink-soft">
                              {sp.element} · RP {sp.rp}
                            </span>
                            <span
                              className={`chip mt-0.5 px-1.5 py-0.5 text-xs font-bold tabular-nums ${
                                state.coins < (sp.shopPrice ?? 0) ? "opacity-60" : ""
                              }`}
                            >
                              <PixelCoin size={11} />
                              {sp.shopPrice}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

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

                    <div className="panel p-3">
                      <PanelHeading title="Weather demo" />
                      <div className="grid grid-cols-3 gap-1.5">
                        {(["Rain", "Snow", "Meteor"] as WeatherType[]).map((w) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => handleTriggerWeather(w)}
                            className="btn btn-sm btn-sky"
                          >
                            {WEATHER_CONFIG[w].label.split(" ")[0]}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {/* ALMANAC */}
                {panelTab === "almanac" && (
                  <>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {[
                        { label: "Species", value: `${discoveredSpeciesIds.size}/${SPECIES.length}` },
                        { label: "Recipes", value: `${state.discoveredRecipes.length}/${RECIPES.length}` },
                        { label: "Cultivars", value: `${Object.keys(state.discoveries).length}` },
                        {
                          label: "Heaviest",
                          value: state.heaviestFruitKg > 0 ? `${state.heaviestFruitKg.toFixed(2)}kg` : "—",
                        },
                      ].map((s) => (
                        <div key={s.label} className="panel px-2 py-2 text-center">
                          <div className="text-base font-bold tabular-nums">{s.value}</div>
                          <div className="font-pixel text-[10px] text-ink-soft">{s.label}</div>
                        </div>
                      ))}
                    </div>

                    <div className="panel p-3">
                      <PanelHeading icon={<BookOpen className="h-4 w-4" aria-hidden />} title="Species index" />
                      <div className="grid grid-cols-2 gap-1.5">
                        {SPECIES.map((sp) => {
                          const seen = discoveredSpeciesIds.has(sp.id);
                          return (
                            <div
                              key={sp.id}
                              className={`tile flex items-center gap-2 p-1.5 ${seen ? "" : "opacity-50 grayscale"}`}
                            >
                              <PixelSeedIcon genome={makeStarterSeed(sp.id)} size={28} />
                              <div className="min-w-0">
                                <div className="truncate text-[11px] font-bold">{seen ? sp.name : "???"}</div>
                                <div className="flex items-center gap-1">
                                  <TierBadge tier={sp.tier} />
                                  <span className="text-[9px] text-ink-soft">RP {sp.rp}</span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="panel p-3">
                      <PanelHeading
                        icon={<Sparkles className="h-4 w-4" aria-hidden />}
                        title="Named cultivars"
                      />
                      {Object.values(state.discoveries).length === 0 ? (
                        <div className="tile border-dashed p-3 text-center text-xs text-ink-soft">
                          Harvest a new hybrid or trait to name it with AI.
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {Object.values(state.discoveries).map((d) => (
                            <div
                              key={d.key}
                              className="tile flex items-center justify-between gap-2 !border-gold/70 bg-[#fdf6d8] px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="truncate font-bold">{d.cultivarName}</div>
                                <div className="text-[10px] text-ink-soft">
                                  {SPECIES_MAP[d.speciesId]?.name}
                                  {d.traitId ? ` · ${TRAIT_MAP[d.traitId]?.name}` : ""}
                                </div>
                              </div>
                              <span className="shrink-0 rounded-[3px] border border-gold bg-gold/30 px-1 font-pixel text-[9px] leading-[13px] text-amber-900">
                                First finder
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="panel p-3">
                      <PanelHeading title="Recipes found" />
                      {state.discoveredRecipes.length === 0 ? (
                        <p className="text-xs text-ink-soft">
                          Try splicing Sun Sprout + Ember Fig to log your first recipe!
                        </p>
                      ) : (
                        <div className="space-y-1 text-[11px]">
                          {state.discoveredRecipes.map((rk) => {
                            const [pair, res] = rk.split("=");
                            const [a, b] = pair.split("+");
                            return (
                              <div key={rk} className="tile px-2.5 py-1.5">
                                {SPECIES_MAP[a]?.name} + {SPECIES_MAP[b]?.name} →{" "}
                                <strong className="text-forest">{SPECIES_MAP[res]?.name}</strong>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* WALLET: KUB, Durian Entropy, Solana */}
                {panelTab === "wallet" && (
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
                    chain={groveChain}
                  />
                )}
              </section>
            </div>
          </main>
        </div>
      </div>

      {/* Toasts */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-14 z-50 flex flex-col items-center gap-2 px-3"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === "warn" ? "alert" : "status"}
            className={`panel pointer-events-auto flex w-full max-w-sm items-start gap-2 border-l-[6px] py-2 pl-3 pr-1.5 text-xs ${TOAST_TONE[t.tone]}`}
          >
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-bold">{t.title}</div>
              <div className="mt-0.5 text-ink-soft">{t.detail}</div>
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              aria-label={`Dismiss: ${t.title}`}
              className="-my-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-[4px] text-ink-soft transition hover:bg-ink/10 hover:text-ink focus-visible:outline-2 focus-visible:outline-forest"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>

      {/* Plant sheet */}
      {plantPot && plantPot.unlocked && plantPot.mode === "empty" && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 sm:items-center sm:p-4"
          onClick={() => setPlantPotId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="plant-sheet-title"
            className="panel max-h-[80dvh] w-full max-w-md overflow-y-auto !rounded-b-none p-4 sm:!rounded-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-1 flex items-center justify-between">
              <h2 id="plant-sheet-title" className="panel-title !text-sm">
                Plant in pot #{plantPot.id + 1}
              </h2>
              <button
                type="button"
                onClick={() => setPlantPotId(null)}
                className="btn btn-sm btn-soft !px-1.5"
                aria-label="Close"
              >
                <X className="h-4 w-4" aria-hidden />
              </button>
            </div>
            <p className="mb-3 text-xs text-ink-soft">
              Plant one seed to grow its fruit, or splice two seeds for a hybrid.
            </p>
            {state.seeds.length === 0 ? (
              <div className="tile border-dashed p-4 text-center text-xs text-ink-soft">
                No seeds left.{" "}
                <button
                  type="button"
                  className="font-bold text-forest underline"
                  onClick={() => {
                    setPlantPotId(null);
                    setActiveTab("shop");
                  }}
                >
                  Visit the shop
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                {state.seeds.map((stack) => (
                  <button
                    key={stack.key}
                    type="button"
                    onClick={() => {
                      handlePlantSingle(stack.key);
                      setPlantPotId(null);
                    }}
                    className="tile flex w-full items-center gap-2.5 p-2 text-left transition hover:border-leaf"
                  >
                    <SeedSummary stack={stack} />
                    <span className="btn btn-sm btn-forest pointer-events-none">Plant</span>
                  </button>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => {
                setPlantPotId(null);
                setActiveTab("breed");
              }}
              className="btn btn-soft mt-3 w-full"
            >
              <FlaskConical className="h-4 w-4" aria-hidden />
              Splice 2 seeds here instead
            </button>
          </div>
        </div>
      )}

      {/* AI cultivar naming */}
      {pendingNaming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="naming-title"
            className="panel w-full max-w-md p-5"
          >
            <div className="flex items-center gap-3">
              <PixelSeedIcon genome={pendingNaming.genome} size={52} />
              <div>
                <span className="rounded-[3px] border border-gold bg-gold/30 px-1.5 font-pixel text-[10px] leading-4 text-amber-900">
                  First discovery!
                </span>
                <h2 id="naming-title" className="mt-1 text-base font-extrabold">
                  Name your new cultivar
                </h2>
                <p className="text-xs text-ink-soft">
                  {SPECIES_MAP[pendingNaming.speciesId]?.name}
                  {pendingNaming.traitId ? ` · ${TRAIT_MAP[pendingNaming.traitId]?.name} trait` : ""}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <div className="text-[11px] font-semibold text-ink-soft">
                {pendingNaming.loading
                  ? "Asking AI for 3 botanical names…"
                  : `Suggestions (${pendingNaming.source === "ai" ? "AI" : "botanical engine"})`}
              </div>
              {pendingNaming.loading
                ? [0, 1, 2].map((i) => <div key={i} className="tile h-10 animate-pulse bg-parchment" />)
                : pendingNaming.suggestions.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => handleConfirmCultivarName(name)}
                      className="btn btn-soft w-full !justify-between !text-sm"
                    >
                      <span>{name}</span>
                      <span className="text-xs text-forest">Choose →</span>
                    </button>
                  ))}
            </div>

            <div className="mt-4 flex gap-2">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Or type your own name…"
                maxLength={36}
                aria-label="Custom cultivar name"
                className="field min-w-0 flex-1"
              />
              <button
                type="button"
                onClick={() =>
                  handleConfirmCultivarName(customName || pendingNaming.suggestions[0] || "Grove Relic")
                }
                className="btn"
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
