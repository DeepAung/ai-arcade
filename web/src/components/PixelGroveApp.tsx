"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BrowserProvider } from "ethers";
import {
  Backpack,
  BookOpen,
  CloudRain,
  CloudSun,
  FlaskConical,
  Loader2,
  Rainbow,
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
  type LucideIcon,
} from "lucide-react";
import {
  connectInjectedKubWallet,
  connectWalletConnectKub,
  fetchKubBalances,
  type KubBalances,
} from "@/lib/kub/kubClient";
import { KUB_NET } from "@/lib/kub/config";
import { readRegistry } from "@/lib/kub/grove";
import { useGroveChain } from "@/lib/kub/useGroveChain";
import { connectSolanaWallet } from "@/lib/solana/solanaClient";
import { ChainHubPanel, UsdtShopPanel } from "./ChainPanels";
import {
  BASE_LINES,
  BUFFS,
  DEFAULT_PARAMS,
  TRAIT_MAP,
  getDemoSpeed,
  getInitialDemoSpeed,
  harvestCycles,
  pairLineId,
  seedPrice,
  type BuffId,
  type LineDef,
  type Registry,
} from "@/game/spec";
import {
  LOCAL_ROLLS,
  POT_COSTS,
  STORAGE_KEY,
  awaitsName,
  buyBuff,
  buyStarter,
  clearPot,
  createGrove,
  crossInPot,
  fastGrow,
  harvestPot,
  keepSeed,
  lineName,
  loadGrove,
  merchantPay,
  nameLine,
  openPot,
  openRegistry,
  plantSeed,
  sellToMerchant,
  setWeather,
  syncNames,
  takeTrophy,
  tick,
  unlockPot,
  weatherEffect,
  type BasketFruit,
  type GroveState,
  type RollSource,
  type Weather,
} from "@/game/grove";
import { exploreMap, sharedLines } from "@/game/explore";
import { isSfxMuted, setSfxMuted, sfx } from "@/game/sfx";
import { lineNameChoices } from "@/lib/lineNames";
import { PixelSeedIcon, lineArt } from "./PixelArt";
import { PotShelves, WEATHER_LABEL, WindowScene, type HarvestBurst } from "./GardenScene";
import { RareReveal, isShowpiece } from "./RareFx";
import { PotSheet, SeedSummary } from "./PotSheet";
import { RevealDialog, type Reveal } from "./RevealDialog";
import { CodexMap } from "./CodexMap";
import { FruitRow, PixelCoin } from "./FruitRow";
import { GoalsPanel } from "./GoalsPanel";
import { PanelHeading, formatRemaining } from "./ui";

type TabId = "garden" | "bag" | "almanac" | "goals" | "shop" | "wallet";
type PanelTabId = Exclude<TabId, "garden">;

const TABS: { id: TabId; label: string; icon: LucideIcon }[] = [
  { id: "garden", label: "Garden", icon: Sprout },
  { id: "bag", label: "Bag", icon: Backpack },
  { id: "almanac", label: "Almanac", icon: BookOpen },
  { id: "goals", label: "Goals", icon: Trophy },
  { id: "shop", label: "Shop", icon: Store },
  { id: "wallet", label: "Wallet", icon: Wallet },
];

interface Toast {
  id: string;
  title: string;
  detail: string;
  tone: "good" | "rare" | "warn" | "chain";
}

const TOAST_TONE: Record<Toast["tone"], string> = {
  good: "border-l-forest",
  rare: "border-l-gold",
  warn: "border-l-coral",
  chain: "border-l-sky",
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const coins = (n: number) => n.toLocaleString();

function WeatherIcon({ weather }: { weather: Weather }) {
  if (weather === "Rain") return <CloudRain className="h-4 w-4 text-[#3f7fa3]" aria-hidden />;
  if (weather === "Snow") return <Snowflake className="h-4 w-4 text-[#4f95b8]" aria-hidden />;
  if (weather === "Meteor") return <Sparkles className="h-4 w-4 text-violet-600" aria-hidden />;
  if (weather === "Golden") return <Sun className="h-4 w-4 text-amber-600" aria-hidden />;
  if (weather === "Rainbow") return <Rainbow className="h-4 w-4 text-fuchsia-600" aria-hidden />;
  return <CloudSun className="h-4 w-4 text-harvest-dark" aria-hidden />;
}

/**
 * The game on the rules of docs/PIXEL_GROVE_REQUIREMENTS.md. All rules live in @/game/spec and @/game/grove (pure, tested); this component
 * only calls them and shows the result. `rolls` is the seam to the chain: the default rolls a local random
 * number; the chain layer passes its own (same shape) so the browser recomputes from the contract's stored rng.
 */
export default function PixelGroveApp({ rolls = LOCAL_ROLLS }: { rolls?: RollSource } = {}) {
  // The grove is one immutable value; each action swaps in the result of a pure function.
  const [grove, setGrove] = useState<GroveState>(() => createGrove());
  const groveRef = useRef(grove);
  groveRef.current = grove;
  const [hydrated, setHydrated] = useState(false);
  const [now, setNow] = useState<number>(() => Date.now());
  const [speed, setSpeed] = useState(getInitialDemoSpeed);
  const [activeTab, setActiveTab] = useState<TabId>("garden");
  const [plantPotId, setPlantPotId] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  // The crossed plant (or the line without a name) on show, and the 3 names for it: null while they are fetched.
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [names, setNames] = useState<string[] | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lastHarvest, setLastHarvest] = useState<{ fruits: BasketFruit[]; seedReturned: boolean } | null>(null);
  const [burst, setBurst] = useState<HarvestBurst | null>(null);
  const [rare, setRare] = useState<BasketFruit | null>(null);
  const [busyMsg, setBusyMsg] = useState("");
  const inFlight = useRef(false);

  // KUB & Solana live wallet states
  const [kubProvider, setKubProvider] = useState<BrowserProvider | null>(null);
  const [kubAddress, setKubAddress] = useState("");
  const [kubWalletName, setKubWalletName] = useState("");
  // Rev 2 chain layer (seed NFTs, breed/harvest rolls). Shares the wallet connected above.
  const groveChain = useGroveChain({ provider: kubProvider, address: kubAddress, walletName: kubWalletName });
  // Every player's lines on chain, by recipe: a pair somebody found gives everybody the same line.
  const shared = useMemo(() => sharedLines(groveChain.registry, groveChain.address), [groveChain.registry, groveChain.address]);
  const [kubBalances, setKubBalances] = useState<KubBalances | null>(null);
  const [solanaAddress, setSolanaAddress] = useState("");
  const [solanaBalance, setSolanaBalance] = useState("0");

  const pushToast = useCallback((title: string, detail: string, tone: Toast["tone"] = "good") => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [{ id, title, detail, tone }, ...prev].slice(0, 4));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);
  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Both effects play once and then leave the page (a hidden tab would replay them when it is shown again).
  useEffect(() => {
    if (!burst) return;
    const timer = setTimeout(() => setBurst(null), 2000);
    return () => clearTimeout(timer);
  }, [burst]);
  useEffect(() => {
    if (!rare) return;
    const timer = setTimeout(() => setRare(null), 3000);
    return () => clearTimeout(timer);
  }, [rare]);
  const revealRare = (fruit: BasketFruit) => {
    setRare(fruit);
    sfx.rareDiscovery();
  };

  // After mount: read ?demo= (not during render: no hydration mismatch), load the saved grove, reopen an unnamed line.
  useEffect(() => {
    setSpeed(getDemoSpeed());
    try {
      const saved = loadGrove(localStorage.getItem(STORAGE_KEY));
      if (saved) setGrove(saved);
      const unnamed = saved && Object.values(saved.registry.lines).find(awaitsName);
      if (unnamed) {
        const pot = saved.pots.find((p) => p.plant?.cross && !p.plant.cross.sealed && p.plant.seed.line === unnamed.id);
        showReveal(saved.registry, { lineId: unnamed.id, outcome: "new", potId: pot?.id ?? null });
      }
    } catch {
      // Storage can be unavailable (private mode): play without saving.
    }
    setHydrated(true);
  }, []);

  // Persist state
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(grove));
    } catch {
      // Ignore quota errors
    }
  }, [grove, hydrated]);

  // Live tick loop (250ms): updates timers and rotates the weather when the current one ends.
  useEffect(() => {
    const interval = setInterval(() => {
      const t = Date.now();
      setNow(t);
      const next = tick(groveRef.current, t);
      if (next !== groveRef.current) setGrove(next);
    }, 250);
    return () => clearInterval(interval);
  }, []);

  // Lines found by others take their name as soon as it is on chain; while one is missing, look once a minute.
  useEffect(() => {
    const next = syncNames(groveRef.current, shared);
    if (next !== groveRef.current) setGrove(next);
  }, [shared, hydrated]);
  const waitsForName = Object.values(grove.registry.lines).some((l) => l.discoverer && l.finderConfirmed && l.name === l.id);
  const { refresh: refreshChain } = groveChain;
  useEffect(() => {
    if (!waitsForName) return;
    const timer = setInterval(() => void refreshChain(), 60_000);
    return () => clearInterval(timer);
  }, [waitsForName, refreshChain]);

  /**
   * Runs one game action. Actions await a roll (instant locally, a transaction on chain), then read the grove
   * again, so a weather change that lands meanwhile is kept. One action at a time: two clicks cannot race.
   */
  const play = async (msg: string, failTitle: string, action: () => Promise<void>) => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusyMsg(msg);
    try {
      await action();
    } catch (e) {
      pushToast(failTitle, e instanceof Error ? e.message : "Try again.", "warn");
    } finally {
      inFlight.current = false;
      setBusyMsg("");
    }
  };

  /** Shows a crossed plant, or a line that still needs its name. The First Finder gets 3 names to pick from. */
  const showReveal = (reg: Registry, next: Reveal) => {
    setReveal(next);
    setNames(null);
    const line = reg.lines[next.lineId];
    if (awaitsName(line)) void lineNameChoices(openRegistry(reg), line).then(setNames);
  };

  /** Every player's lines on chain as they are right now; the last known ones when the network does not answer in 3 s. */
  const readShared = async (): Promise<Map<string, LineDef>> => {
    if (!groveChain.configured) return shared;
    try {
      const latest = await Promise.race([readRegistry(), new Promise<never>((_, fail) => setTimeout(() => fail(new Error("slow network")), 3000))]);
      return sharedLines(latest, groveChain.address);
    } catch {
      return shared;
    }
  };

  const handlePlant = (seedId: number, potId: number, buffs: BuffId[] = []) =>
    play("Planting…", "Could not plant", async () => {
      const seed = groveRef.current.seeds.find((s) => s.id === seedId)?.seed;
      if (!seed) return;
      const growRoll = await rolls.plant(seed);
      const g = groveRef.current;
      const next = plantSeed(g, seedId, potId, growRoll, speed, Date.now(), buffs);
      if (next === g) return;
      setGrove(next);
      setPlantPotId(null);
      sfx.plant();
      pushToast(`Planted in pot #${potId + 1}`, `${lineName(next.registry, seed.line)} is growing.`);
    });

  const handleCross = (seedIds: readonly [number, number], potId: number, buffs: BuffId[]) =>
    play("Crossing…", "Could not cross", async () => {
      const [a, b] = seedIds.map((id) => groveRef.current.seeds.find((s) => s.id === id)?.seed);
      if (!a || !b) return;
      const roll = await rolls.breed(a, b);
      const g = groveRef.current;
      const next = crossInPot(g, seedIds, potId, roll, speed, Date.now(), buffs, shared.get(pairLineId(a.line, b.line)));
      if (next === g) return;
      setGrove(next);
      setPlantPotId(null);
      sfx.splice();
      const plant = next.pots[potId].plant!;
      pushToast(
        `Crossed in pot #${potId + 1}`,
        plant.cross!.sealed ? `${lineName(next.registry, a.line)} × ${lineName(next.registry, b.line)}: wait and see what grows.` : `${lineName(next.registry, plant.seed.line)} is growing.`,
        plant.cross!.sealed ? "rare" : "good",
      );
    });

  /** Opens a ripe crossed plant. The choice between fruit and seed is made in the dialog. */
  const handleOpen = (potId: number) =>
    play("Opening…", "Could not open", async () => {
      const plant = groveRef.current.pots[potId]?.plant;
      if (!plant?.cross) return;
      if (!plant.cross.sealed) return showReveal(groveRef.current.registry, { lineId: plant.seed.line, outcome: null, potId });
      // Somebody else may have put the same cross on chain while this one was growing: theirs is the line then.
      const opened = openPot(groveRef.current, potId, Date.now(), (await readShared()).get(plant.seed.line));
      if (!opened) return;
      setGrove(opened.state);
      if (opened.outcome === "new" || opened.outcome === "taken") sfx.rareDiscovery();
      else sfx.splice();
      if (opened.outcome === "taken") void groveChain.refresh();
      showReveal(opened.state.registry, { lineId: opened.lineId, outcome: opened.outcome, potId });
    });

  const handleKeepSeed = (potId: number) => {
    const g = groveRef.current;
    const next = keepSeed(g, potId, Date.now());
    if (next === g) return;
    setGrove(next);
    setReveal(null);
    sfx.plant();
    pushToast("Kept as a seed", `${lineName(next.registry, next.seeds[next.seeds.length - 1].seed.line)} is in your bag. Pot #${potId + 1} is empty.`);
  };

  const handleHarvest = (potId: number) =>
    play("Harvesting…", "Harvest failed", async () => {
      const plant = groveRef.current.pots.find((p) => p.id === potId)?.plant;
      if (!plant) return;
      const { rng } = await rolls.harvest(plant.seed);
      const done = harvestPot(groveRef.current, potId, rng, speed, Date.now());
      if (!done) return;
      setGrove(done.state);
      setLastHarvest({ fruits: done.fruits, seedReturned: done.seedReturned });
      setBurst({ id: done.fruits[0].id, potId, fruits: done.fruits });
      sfx.harvest();
      const best = done.fruits.find((f) => f.tier === "mythic") ?? done.fruits.find((f) => isShowpiece(f.tier));
      if (best) {
        revealRare(best);
        pushToast(`${best.tier === "mythic" ? "Mythic" : "Legendary"} fruit!`, `${lineName(done.state.registry, best.line)} · ${coins(best.price)} coins. Goals can mint or list it.`, "rare");
      }
      const after = done.state.pots.find((p) => p.id === potId)?.plant;
      const again = !after
        ? "The pot is empty."
        : `It grows again (${after.cycle + 1}/${harvestCycles(after.seed.traits)}).`;
      pushToast(
        `Harvested ${plural(done.fruits.length, "fruit")}`,
        `Worth ${coins(done.fruits.reduce((sum, f) => sum + f.price, 0))} coins at the listed price · ${done.late ? "picked late, quality −1 · " : ""}${done.seedReturned ? "+1 seed returned (10% chance) · " : ""}${again}`,
        done.fruits.some((f) => f.mutation) ? "rare" : "good"
      );
    });

  const confirmName = (name: string) => {
    if (!reveal) return;
    const next = nameLine(groveRef.current, reveal.lineId, name);
    if (next === groveRef.current) {
      pushToast("Name not available", "Pick another one.", "warn");
      return;
    }
    setGrove(next);
    if (reveal.potId === null) setReveal(null);
    sfx.rareDiscovery();
    pushToast(`"${lineName(next.registry, reveal.lineId)}" named`, "You are its First Finder. It is in your Codex.", "rare");
  };

  const handleSellAll = () => {
    const sold = sellToMerchant(groveRef.current);
    if (sold.earned === 0) return;
    setGrove(sold.state);
    sfx.coin();
    const kept = sold.state.fruits.length;
    pushToast(
      `Sold ${plural(groveRef.current.fruits.length - kept, "fruit")} (+${coins(sold.earned)} coins)`,
      kept > 0
        ? `${kept} worth more than the merchant cap of ${coins(DEFAULT_PARAMS.merchantCapCoins)} stay in the basket.`
        : "The basket is empty.",
      "good"
    );
  };

  const handleTrophy = (fruitId: number) => {
    const got = takeTrophy(groveRef.current, fruitId);
    if (got.coins === 0) return;
    setGrove(got.state);
    sfx.coin();
    pushToast("Codex trophy!", `+${coins(got.coins)} coins for a fruit above the merchant cap.`, "rare");
  };

  const handleBuyStarter = (lineId: string) => {
    const next = buyStarter(groveRef.current, lineId);
    if (next === groveRef.current) {
      pushToast("Not enough coins", `A ${lineName(groveRef.current.registry, lineId)} starter costs ${coins(seedPrice(lineId) ?? 0)} coins.`, "warn");
      return;
    }
    setGrove(next);
    sfx.coin();
    pushToast("Starter bought", `${lineName(next.registry, lineId)} is in your bag and is never used up.`);
  };

  const handleBuyBuff = (id: BuffId) => {
    const next = buyBuff(groveRef.current, id);
    if (next === groveRef.current) return;
    setGrove(next);
    sfx.coin();
  };

  const handleUnlockPot = (potId: number) => {
    const next = unlockPot(groveRef.current, potId);
    if (next === groveRef.current) {
      pushToast("Not enough coins", `Unlocking pot #${potId + 1} costs ${coins(POT_COSTS[potId])} coins.`, "warn");
      return;
    }
    setGrove(next);
    sfx.rareDiscovery();
    pushToast(`Pot #${potId + 1} unlocked`, "More room for new lines.");
  };

  const handleWeather = (w: Weather) => {
    const next = setWeather(groveRef.current, w, Date.now());
    setGrove(next);
    sfx.rareDiscovery();
    pushToast(`Weather: ${WEATHER_LABEL[w]}`, weatherEffect(next), "rare");
  };

  const handleResetGame = () => {
    if (!window.confirm("Reset your grove? Seeds, fruits, lines and pots go back to the starter set.")) return;
    setGrove(createGrove());
    setLastHarvest(null);
    setReveal(null);
    setMenuOpen(false);
    pushToast("Fresh grove ready", "4 starter seeds and 450 coins restored.");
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
      setBusyMsg(`Connecting to ${KUB_NET.name}...`);
      const conn = await connectInjectedKubWallet();
      setKubProvider(conn.provider);
      setKubAddress(conn.address);
      setKubWalletName(conn.walletName);
      await refreshKubBalances(conn.address);
      pushToast("KUB Wallet Connected", `${conn.walletName} on ${KUB_NET.name}`, "chain");
    } catch (e) {
      pushToast("Wallet Error", e instanceof Error ? e.message : "Connection rejected", "warn");
    } finally {
      setBusyMsg("");
    }
  };

  const handleConnectKubWC = async () => {
    try {
      setBusyMsg("Opening KUB Wallet QR (WalletConnect v2)...");
      const conn = await connectWalletConnectKub();
      setKubProvider(conn.provider);
      setKubAddress(conn.address);
      setKubWalletName(conn.walletName);
      await refreshKubBalances(conn.address);
      pushToast("KUB Wallet Connected", `${conn.address.slice(0, 6)}…${conn.address.slice(-4)}`, "chain");
    } catch (e) {
      pushToast("WalletConnect Error", e instanceof Error ? e.message : "Rejected", "warn");
    } finally {
      setBusyMsg("");
    }
  };

  const handleConnectSolana = async (walletName?: string) => {
    try {
      setBusyMsg(`Connecting ${walletName ?? "Solana wallet"}...`);
      const conn = await connectSolanaWallet(walletName);
      setSolanaAddress(conn.address);
      setSolanaBalance(conn.balanceSol);
      pushToast("Solana Connected", `${conn.walletName} (${conn.balanceSol} SOL)`, "chain");
    } catch (e) {
      pushToast("Solana Wallet Error", e instanceof Error ? e.message : "Connection rejected", "warn");
    } finally {
      setBusyMsg("");
    }
  };

  const handleAddKubTx = (hash: string, label: string) => {
    setGrove((prev) => ({ ...prev, kubTxHistory: [{ hash, label, timestamp: Date.now() }, ...prev.kubTxHistory].slice(0, 20) }));
  };

  const handleAddSolanaTx = (sig: string, label: string) => {
    setGrove((prev) => ({ ...prev, solanaTxHistory: [{ sig, label, timestamp: Date.now() }, ...prev.solanaTxHistory].slice(0, 20) }));
  };

  const handleAddSeedFromChain = async (tokenId: number) => {
    if (!kubAddress) return;
    // Rev 2: on-chain seeds live in groveChain.seeds (not the local bag); just refresh both views.
    void tokenId;
    setKubBalances(await fetchKubBalances(kubAddress));
    await groveChain.refresh();
  };

  const handleUnlockNextPotViaUsdt = () => {
    const g = groveRef.current;
    const nextLocked = g.pots.find((p) => !p.unlocked);
    if (nextLocked) setGrove({ ...g, pots: g.pots.map((p) => (p.id === nextLocked.id ? { ...p, unlocked: true } : p)) });
    sfx.rareDiscovery();
  };

  const registry = useMemo(() => openRegistry(grove.registry), [grove.registry]); // without lines still sealed in a pot
  const lines = Object.values(registry.lines);
  const discovered = lines.filter((l) => !l.isBase);
  const explored = useMemo(
    () => exploreMap(registry, groveChain.registry, groveChain.bredLines, groveChain.address),
    [registry, groveChain.registry, groveChain.bredLines, groveChain.address],
  );
  const freePot = grove.pots.find((p) => p.unlocked && !p.plant);
  const basketValue = grove.fruits.reduce((sum, f) => sum + (merchantPay(f) ?? 0), 0);
  const overCap = grove.fruits.filter((f) => merchantPay(f) === null).length;
  const starterLines = new Set(grove.seeds.filter((s) => s.seed.starter).map((s) => s.seed.line));
  const unlockedPots = grove.pots.filter((p) => p.unlocked).length;
  const panelTab: PanelTabId = activeTab === "garden" ? "bag" : activeTab;
  const plantPot = plantPotId !== null ? grove.pots[plantPotId] : undefined;
  const merchantCap = coins(DEFAULT_PARAMS.merchantCapCoins);

  return (
    <div className="min-h-dvh bg-parchment">
      <div className="mx-auto max-w-6xl lg:px-4 lg:py-4">
        <div className="flex min-h-dvh flex-col bg-cream lg:min-h-0 lg:rounded-lg lg:border-4 lg:border-wood-dark lg:shadow-[0_6px_0_rgb(74_52_38/0.25)]">
          {/* Top HUD */}
          <header className="wood-bar sticky top-0 z-30 lg:rounded-t-[4px]">
            <div className="flex items-center justify-between gap-2 px-3 py-2 sm:px-4">
              <h1 className="pixel-title text-[15px] font-bold tracking-wide sm:text-xl">Pixel Grove</h1>
              <div className="flex items-center gap-1.5 sm:gap-2">
                <div className="chip h-8 px-2 text-xs" title={weatherEffect(grove)}>
                  <WeatherIcon weather={grove.weather} />
                  <span className="hidden font-pixel text-[11px] sm:inline">{WEATHER_LABEL[grove.weather]}</span>
                  <span className="font-semibold tabular-nums text-ink-soft">{hydrated ? formatRemaining(grove.weatherUntil - now) : ""}</span>
                </div>
                <div className="chip h-8 px-2 text-[13px] font-bold tabular-nums" title="Grove Coins">
                  <PixelCoin />
                  <span key={grove.coins} className="fx-bump">
                    {coins(grove.coins)}
                  </span>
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
                        <p className="px-1 text-[11px] leading-4 text-ink-soft">
                          Grow speed ×{speed}
                          {speed === 1 ? " (real time). Add ?demo=60 to the page address for a fast demo." : ""}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            const next = !isSfxMuted();
                            setSfxMuted(next);
                            setMuted(next);
                          }}
                          className="btn btn-sm btn-soft w-full !justify-start"
                        >
                          {muted ? <VolumeX className="h-3.5 w-3.5" aria-hidden /> : <Volume2 className="h-3.5 w-3.5" aria-hidden />}
                          Sound {muted ? "off" : "on"}
                        </button>
                        <button type="button" onClick={handleResetGame} className="btn btn-sm btn-coral w-full !justify-start">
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
              <WindowScene weather={grove.weather} />
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-y-4 border-wood-dark bg-cream px-3 py-2 text-xs">
                <span className="flex items-center gap-1.5 font-semibold">
                  <WeatherIcon weather={grove.weather} />
                  {weatherEffect(grove)}
                </span>
                <span className="flex items-center gap-2 text-ink-soft">
                  <span>
                    Pots <b className="text-ink">{unlockedPots}/{grove.pots.length}</b>
                  </span>
                  <span>
                    Lines <b className="text-ink">{discovered.length}</b>
                  </span>
                  {grove.heaviestG > 0 && (
                    <span className="flex items-center gap-0.5" title={grove.heaviestName}>
                      <Trophy className="h-3.5 w-3.5 text-harvest-dark" aria-hidden />
                      <b className="text-ink">{coins(grove.heaviestG)} g</b>
                    </span>
                  )}
                </span>
              </div>
              {busyMsg && (
                <div role="status" className="flex items-center gap-2 border-b-4 border-wood-dark bg-[#eaf6fc] px-3 py-2 text-xs font-semibold text-[#173f55]">
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                  <span>{busyMsg}</span>
                </div>
              )}
              {grove.fruits.length > 0 && (
                <div className="flex items-center justify-between gap-2 border-b-4 border-wood-dark bg-[#fdf0c4] px-3 py-2 text-xs">
                  <span className="flex items-center gap-1.5">
                    <ShoppingBasket className="h-4 w-4 text-harvest-dark" aria-hidden />
                    <span>
                      <b>{grove.fruits.length}</b> fruit in the basket ·{" "}
                      <b className="tabular-nums">{coins(basketValue)}</b> coins to the merchant
                      {overCap > 0 && ` · ${overCap} over the cap`}
                    </span>
                  </span>
                  <button type="button" onClick={handleSellAll} disabled={basketValue === 0} className="btn btn-sm">
                    Sell all
                  </button>
                </div>
              )}
              {lastHarvest && (
                <div key={lastHarvest.fruits[0].id} className="panel fx-enter m-3 space-y-1.5 p-3">
                  <PanelHeading
                    icon={<ShoppingBasket className="h-4 w-4" aria-hidden />}
                    title="Last harvest"
                    aside={
                      <span className="text-[11px] text-ink-soft">
                        {coins(lastHarvest.fruits.reduce((sum, f) => sum + f.price, 0))} coins
                        {lastHarvest.seedReturned && " · +1 seed returned"}
                      </span>
                    }
                  />
                  <div className="space-y-1.5">
                    {lastHarvest.fruits.map((f) => (
                      <FruitRow
                        key={f.id}
                        fruit={f}
                        registry={registry}
                      >
                        <span className="flex items-center gap-1 text-xs font-bold tabular-nums">
                          <PixelCoin size={11} />
                          {coins(f.price)}
                        </span>
                      </FruitRow>
                    ))}
                  </div>
                </div>
              )}
              <PotShelves
                pots={grove.pots}
                registry={grove.registry} // with the sealed lines: PotShelves never names them
                now={now}
                coins={grove.coins}
                selectedPotId={plantPotId ?? -1}
                burst={burst}
                onPlant={setPlantPotId}
                onHarvest={handleHarvest}
                onOpen={handleOpen}
                onUnlock={handleUnlockPot}
                onFastGrow={(potId) => setGrove(fastGrow(groveRef.current, potId, Date.now()))}
                onClear={(potId) => setGrove(clearPot(groveRef.current, potId))}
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
                    const desktopActive = activeTab === "garden" && tab.id === "bag";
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
                        {tab.id === "bag" && grove.seeds.length > 0 && (
                          <span className="absolute right-1 top-1 rounded-[3px] bg-cream px-1 font-sans text-[9px] font-bold leading-[13px] text-ink">
                            {grove.seeds.length}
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
                key={panelTab}
                aria-label={TABS.find((t) => t.id === panelTab)?.label}
                className={`fx-tab ${activeTab === "garden" ? "hidden" : "block"} flex-1 space-y-3 bg-parchment p-3 pb-24 lg:block lg:pb-4`}
              >
                {/* BAG: seeds + fruit basket */}
                {panelTab === "bag" && (
                  <>
                    <div className="panel p-3">
                      <PanelHeading
                        icon={<Backpack className="h-4 w-4" aria-hidden />}
                        title={`Seeds (${grove.seeds.length})`}
                      />
                      <div className="space-y-1.5">
                        {grove.seeds.map((owned) => (
                          <div key={owned.id} className="tile flex items-center gap-2.5 p-2">
                            <SeedSummary seed={owned.seed} registry={registry} />
                            <button
                              type="button"
                              onClick={() => freePot && handlePlant(owned.id, freePot.id)}
                              disabled={!freePot}
                              title={freePot ? `Plant in pot #${freePot.id + 1}` : "No empty pot: harvest or unlock one"}
                              className="btn btn-sm btn-forest shrink-0"
                            >
                              Plant
                            </button>
                          </div>
                        ))}
                      </div>
                      <p className="mt-2 text-[11px] text-ink-soft">
                        To cross two seeds, tap an empty pot and choose <b>Cross 2 seeds</b>. Every pair of the 8 base lines is a new recipe the first time.
                      </p>
                    </div>

                    <div className="panel p-3">
                      <PanelHeading
                        icon={<ShoppingBasket className="h-4 w-4" aria-hidden />}
                        title={`Fruit basket (${grove.fruits.length})`}
                        aside={
                          grove.fruits.length > 0 && (
                            <button type="button" onClick={handleSellAll} disabled={basketValue === 0} className="btn btn-sm">
                              Sell all · {coins(basketValue)}
                            </button>
                          )
                        }
                      />
                      {grove.fruits.length === 0 ? (
                        <div className="tile border-dashed p-4 text-center text-xs text-ink-soft">
                          Harvest a ready plant to fill your basket.
                        </div>
                      ) : (
                        <>
                          <div className="space-y-1.5">
                            {grove.fruits.slice(0, 15).map((f) => {
                              const pay = merchantPay(f);
                              return (
                                <FruitRow key={f.id} fruit={f} registry={registry}>
                                  {pay !== null ? (
                                    <span className="flex items-center gap-1 text-xs font-bold tabular-nums">
                                      <PixelCoin size={11} />
                                      {coins(pay)}
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleTrophy(f.id)}
                                      className="btn btn-sm btn-gold shrink-0"
                                      title={`Over the merchant cap of ${merchantCap}. The Codex buys one fruit per line.`}
                                    >
                                      Trophy
                                    </button>
                                  )}
                                </FruitRow>
                              );
                            })}
                          </div>
                          {overCap > 0 && (
                            <p className="mt-2 text-[11px] text-ink-soft">
                              {overCap} fruit worth more than the merchant cap of {merchantCap}. The Codex pays a flat{" "}
                              {coins(DEFAULT_PARAMS.codexTrophyCoins)} coins for one fruit per line.
                            </p>
                          )}
                          {grove.fruits.length > 15 && (
                            <p className="mt-2 text-[11px] text-ink-soft">Showing the 15 newest of {grove.fruits.length}.</p>
                          )}
                        </>
                      )}
                    </div>
                  </>
                )}

                {/* GOALS: quests, contest, showcase NFTs, market (browser demo) */}
                {panelTab === "goals" && (
                  <GoalsPanel grove={grove} current={() => groveRef.current} update={setGrove} now={now} demoTools={speed > 1} onRare={revealRare} pushToast={pushToast} />
                )}

                {/* SHOP */}
                {panelTab === "shop" && (
                  <>
                    <div className="panel p-3">
                      <PanelHeading
                        icon={<Store className="h-4 w-4" aria-hidden />}
                        title="Seed stall"
                        aside={<span className="text-[11px] text-ink-soft">A starter is never used up</span>}
                      />
                      <div className="grid grid-cols-2 gap-2">
                        {BASE_LINES.map((line) => {
                          const price = seedPrice(line.id) ?? 0;
                          const owned = starterLines.has(line.id);
                          return (
                            <button
                              key={line.id}
                              type="button"
                              onClick={() => handleBuyStarter(line.id)}
                              disabled={owned || grove.coins < price}
                              title={owned ? "Already in your bag" : grove.coins < price ? `Need ${price} coins` : undefined}
                              className="tile flex flex-col items-center gap-1 p-2.5 text-center transition hover:border-leaf disabled:opacity-60"
                            >
                              <PixelSeedIcon art={lineArt(line)} size={36} />
                              <span className="text-xs font-bold">{line.name}</span>
                              <span className="text-[10px] text-ink-soft">
                                {line.signatureTraits.map((t) => TRAIT_MAP[t]?.name).join(", ")}
                              </span>
                              <span className="chip mt-0.5 px-1.5 py-0.5 text-xs font-bold tabular-nums">
                                {owned ? (
                                  "Owned"
                                ) : (
                                  <>
                                    <PixelCoin size={11} />
                                    {price}
                                  </>
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="panel p-3">
                      <PanelHeading
                        icon={<FlaskConical className="h-4 w-4" aria-hidden />}
                        title="Buffs"
                        aside={<span className="text-[11px] text-ink-soft">Add one when you plant</span>}
                      />
                      <div className="grid grid-cols-2 gap-2">
                        {BUFFS.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => handleBuyBuff(b.id)}
                            disabled={grove.coins < b.price}
                            title={grove.coins < b.price ? `Need ${b.price} coins` : undefined}
                            className="tile flex flex-col items-center gap-1 p-2.5 text-center transition hover:border-leaf disabled:opacity-60"
                          >
                            <span className="text-xs font-bold">{b.name}</span>
                            <span className="text-[10px] text-ink-soft">{b.effect}</span>
                            <span className="chip mt-0.5 px-1.5 py-0.5 text-xs font-bold tabular-nums">
                              <PixelCoin size={11} />
                              {b.price}
                            </span>
                            <span className="text-[10px] tabular-nums text-ink-soft">In bag: {grove.buffs[b.id]}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <UsdtShopPanel
                      kubProvider={kubProvider}
                      kubAddress={kubAddress}
                      balances={kubBalances}
                      busyMsg={busyMsg}
                      setBusyMsg={setBusyMsg}
                      onConnectKub={handleConnectKub}
                      onRefreshBalances={() => refreshKubBalances()}
                      onAddKubTx={handleAddKubTx}
                      onUsdtStarlit={() => handleWeather("Meteor")}
                      onUsdtUnlockPot={handleUnlockNextPotViaUsdt}
                      onAddSeedFromChain={handleAddSeedFromChain}
                      pushToast={pushToast}
                    />

                    <div className="panel p-3">
                      <PanelHeading title="Weather demo" />
                      <div className="grid grid-cols-3 gap-1.5">
                        {(["Rain", "Snow", "Golden", "Meteor", "Rainbow"] as Weather[]).map((w) => (
                          <button key={w} type="button" onClick={() => handleWeather(w)} className="btn btn-sm btn-sky">
                            {WEATHER_LABEL[w].split(" ")[0]}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {/* ALMANAC: the Codex of lines */}
                {panelTab === "almanac" && (
                  <>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {[
                        { label: "Lines found", value: String([...explored.nodes.values()].filter((n) => n.explored && n.parents).length) },
                        { label: "Breeds", value: String(grove.totalBreeds) },
                        { label: "Harvests", value: String(grove.totalHarvests) },
                        {
                          label: "Heaviest",
                          value: grove.heaviestG > 0 ? `${coins(grove.heaviestG)}g` : "—",
                        },
                      ].map((s) => (
                        <div key={s.label} className="panel px-2 py-2 text-center">
                          <div className="text-base font-bold tabular-nums">{s.value}</div>
                          <div className="font-pixel text-[10px] text-ink-soft">{s.label}</div>
                        </div>
                      ))}
                    </div>

                    <CodexMap map={explored} />
                  </>
                )}

                {/* WALLET: KUB and Solana */}
                {panelTab === "wallet" && (
                  <ChainHubPanel
                    state={{ kubTxHistory: grove.kubTxHistory, solanaTxHistory: grove.solanaTxHistory }}
                    kubAddress={kubAddress}
                    kubWalletName={kubWalletName}
                    balances={kubBalances}
                    solanaAddress={solanaAddress}
                    solanaBalance={solanaBalance}
                    busyMsg={busyMsg}
                    onConnectKub={handleConnectKub}
                    onConnectKubWC={handleConnectKubWC}
                    onConnectSolana={handleConnectSolana}
                    onRefreshBalances={() => refreshKubBalances()}
                    // Old-format heritage minting is gone; the panel keeps the prop optional.
                    onMintedSeed={() => {}}
                    onSummonPassWeather={() => handleWeather("Rainbow")}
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

      {rare && <RareReveal key={rare.id} fruit={rare} registry={registry} />}

      {/* Toasts */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 top-14 z-50 flex flex-col items-center gap-2 px-3"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === "warn" ? "alert" : "status"}
            className={`panel fx-toast pointer-events-auto flex w-full max-w-sm items-start gap-2 border-l-[6px] py-2 pl-3 pr-1.5 text-xs ${TOAST_TONE[t.tone]}`}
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

      {plantPot && plantPot.unlocked && !plantPot.plant && (
        <PotSheet
          key={plantPot.id}
          potId={plantPot.id}
          grove={grove}
          isTaken={(a, b) => shared.has(pairLineId(a, b))}
          onPlant={(seedId, buffs) => handlePlant(seedId, plantPot.id, buffs)}
          onCross={(seedIds, buffs) => handleCross(seedIds, plantPot.id, buffs)}
          onClose={() => setPlantPotId(null)}
        />
      )}

      {reveal && (
        <RevealDialog
          reveal={reveal}
          plant={reveal.potId === null ? null : grove.pots[reveal.potId].plant}
          registry={registry}
          names={names}
          onName={confirmName}
          onHarvest={() => {
            setReveal(null);
            if (reveal.potId !== null) void handleHarvest(reveal.potId);
          }}
          onKeepSeed={() => reveal.potId !== null && handleKeepSeed(reveal.potId)}
          onClose={() => setReveal(null)}
        />
      )}
    </div>
  );
}
