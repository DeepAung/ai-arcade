"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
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
import { useGroveChain } from "@/lib/kub/useGroveChain";
import { connectSolanaWallet } from "@/lib/solana/solanaClient";
import { ChainHubPanel, UsdtShopPanel } from "./ChainPanels";
import {
  BASE_LINES,
  BUFFS,
  DEFAULT_PARAMS,
  MUTATIONS,
  QUALITIES,
  SIGNATURE_PARTS,
  TRAIT_MAP,
  expressLine,
  getDemoSpeed,
  getInitialDemoSpeed,
  harvestCycles,
  isSeedConsumed,
  lookName,
  recipeLine,
  seedPrice,
  type BreedOutcome,
  type BuffId,
  type LineDef,
  type MutationId,
  type QualityId,
  type Registry,
  type Seed,
} from "@/game/spec";
import {
  LOCAL_ROLLS,
  POT_COSTS,
  STORAGE_KEY,
  breedSeeds,
  buyBuff,
  buyStarter,
  clearPot,
  createGrove,
  fastGrow,
  harvestPot,
  lineName,
  loadGrove,
  merchantPay,
  nameLine,
  plantSeed,
  sellToMerchant,
  setWeather,
  takeTrophy,
  tick,
  unlockPot,
  weatherEffect,
  type BasketFruit,
  type GroveState,
  type RollSource,
  type Weather,
} from "@/game/grove";
import { isSfxMuted, setSfxMuted, sfx } from "@/game/sfx";
import { lineNameChoices } from "@/lib/lineNames";
import { PixelFruitIcon, PixelSeedIcon, lineArt, plantArt } from "./PixelArt";
import { PotShelves, WEATHER_LABEL, WindowScene } from "./GardenScene";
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

const OUTCOME_TITLE: Record<BreedOutcome, string> = {
  same: "Same line",
  known: "Known recipe",
  discovered: "New line discovered!",
  parentA: "Took after a parent",
  parentB: "Took after a parent",
};

const QUALITY_COLOR: Record<QualityId, string> = {
  poor: "#8a7b6a",
  normal: "#247a55",
  silver: "#6b7d8c",
  gold: "#b07c00",
  iridium: "#7f47b8",
};

const MUTATION_EMOJI: Record<MutationId, string> = {
  wet: "💧",
  frozen: "❄️",
  golden: "✨",
  starlit: "🌠",
  rainbow: "🌈",
};

const mutationOf = (id: MutationId) => MUTATIONS.find((m) => m.id === id)!;
const qualityOf = (id: QualityId) => QUALITIES.find((q) => q.id === id)!;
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

/** Icon, line name and genes of one seed. */
function SeedSummary({ seed, registry }: { seed: Seed; registry: Registry }) {
  const starter = Boolean(seed.starter);
  return (
    <>
      <PixelSeedIcon art={plantArt(seed, registry.lines[seed.line])} size={34} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-bold">{lineName(registry, seed.line)}</span>
          <span
            className={`shrink-0 rounded-[3px] px-1 text-[9px] font-semibold leading-[14px] ${
              starter ? "bg-leaf/25 text-forest-dark" : "bg-violet-100 text-violet-800"
            }`}
          >
            {starter ? "Starter" : `Gen ${seed.depth}`}
          </span>
        </div>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-ink-soft">
          <span className="tabular-nums">
            V{seed.genes.V} B{seed.genes.B} L{seed.genes.L}
          </span>
          <span>· {starter ? "never used up" : `${plural(harvestCycles(seed.traits), "harvest")}, then used up`}</span>
          {seed.traits.map((tid) => (
            <span key={tid} className="rounded-[3px] bg-gold/30 px-1 text-[10px] font-semibold text-amber-900">
              {TRAIT_MAP[tid]?.name ?? tid}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

/** One fruit: icon, line, tier, quality, weight, weather mutation and affixes. The caller adds the price or the trophy button. */
function FruitRow({ fruit, registry, children }: { fruit: BasketFruit; registry: Registry; children?: React.ReactNode }) {
  const m = fruit.mutation ? mutationOf(fruit.mutation) : null;
  return (
    <div className="tile flex items-center gap-2.5 p-2">
      <PixelFruitIcon art={lineArt(registry.lines[fruit.line])} mutation={fruit.mutation} size={30} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-bold">
          <span className="truncate">{lineName(registry, fruit.line)}</span>
          <TierBadge tier={fruit.tier} />
          {m && (
            <span className="text-[10px] font-semibold text-violet-700">
              {MUTATION_EMOJI[m.id]} {m.name} ×{m.multiplier}
            </span>
          )}
        </div>
        <div className="text-[11px] text-ink-soft">
          <span className="font-semibold" style={{ color: QUALITY_COLOR[fruit.quality] }}>
            {qualityOf(fruit.quality).name}
          </span>{" "}
          · {coins(fruit.weightG)} g
          {fruit.affixes.length > 0 && <span className="font-semibold text-amber-800"> · {fruit.affixes.join(", ")}</span>}
        </div>
      </div>
      {children}
    </div>
  );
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
  const [pickA, setPickA] = useState<number | null>(null);
  const [pickB, setPickB] = useState<number | null>(null);
  const [muted, setMuted] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  // The line waiting for its name; `choices` is null while the 3 names are being fetched.
  const [naming, setNaming] = useState<{ lineId: string; choices: string[] | null } | null>(null);
  const [plantBuffs, setPlantBuffs] = useState<BuffId[]>([]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lastHarvest, setLastHarvest] = useState<{ fruits: BasketFruit[]; seedReturned: boolean } | null>(null);
  const [busyMsg, setBusyMsg] = useState("");
  const inFlight = useRef(false);

  // KUB & Solana live wallet states
  const [kubProvider, setKubProvider] = useState<BrowserProvider | null>(null);
  const [kubAddress, setKubAddress] = useState("");
  const [kubWalletName, setKubWalletName] = useState("");
  // Rev 2 chain layer (seed NFTs, breed/harvest rolls). Shares the wallet connected above.
  const groveChain = useGroveChain({ provider: kubProvider, address: kubAddress, walletName: kubWalletName });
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

  // After mount: read ?demo= (not during render: no hydration mismatch), load the saved grove, reopen an unnamed line.
  useEffect(() => {
    setSpeed(getDemoSpeed());
    try {
      const saved = loadGrove(localStorage.getItem(STORAGE_KEY));
      if (saved) setGrove(saved);
      const unnamed = Object.values((saved ?? groveRef.current).registry.lines).find((l) => !l.isBase && l.name === l.id);
      if (unnamed) void openNaming((saved ?? groveRef.current).registry, unnamed);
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

  // Keep the breeding picks on seeds that are still in the bag
  useEffect(() => {
    if (pickA !== null && !grove.seeds.some((s) => s.id === pickA)) setPickA(null);
    if (pickB !== null && !grove.seeds.some((s) => s.id === pickB)) setPickB(null);
  }, [grove.seeds, pickA, pickB]);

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

  const openNaming = async (reg: Registry, line: LineDef) => {
    setNaming({ lineId: line.id, choices: null });
    const choices = await lineNameChoices(reg, line);
    setNaming((open) => (open?.lineId === line.id ? { lineId: line.id, choices } : open));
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

  const handleBreed = () => {
    const aId = pickA;
    const bId = pickB;
    if (aId === null || bId === null) return;
    return play("Breeding…", "Breeding failed", async () => {
      const before = groveRef.current;
      const a = before.seeds.find((s) => s.id === aId)?.seed;
      const b = before.seeds.find((s) => s.id === bId)?.seed;
      if (!a || !b) return;
      const roll = await rolls.breed(a, b);
      const done = breedSeeds(groveRef.current, aId, bId, roll);
      setGrove(done.state);
      const child = lineName(done.state.registry, done.result.child.line);
      if (done.newLineId) {
        sfx.rareDiscovery();
        void openNaming(done.state.registry, done.state.registry.lines[done.newLineId]);
        pushToast(OUTCOME_TITLE.discovered, "First Finder reserved: harvest it once to confirm.", "rare");
      } else {
        sfx.splice();
        const detail = {
          same: `A fresh ${child} seed with new V/B/L.`,
          known: `This pair always gives ${child}.`,
          parentA: `The child is a ${child} seed, one parent's line.`,
          parentB: `The child is a ${child} seed, one parent's line.`,
          discovered: "",
        }[done.result.outcome];
        pushToast(OUTCOME_TITLE[done.result.outcome], `${detail} It is in your bag.`, "good");
      }
    });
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
      sfx.harvest();
      const after = done.state.pots.find((p) => p.id === potId)?.plant;
      const again = !after
        ? "The pot is empty."
        : `It grows again (${after.cycle + 1}/${harvestCycles(after.seed.traits)}).`;
      pushToast(
        `Harvested ${plural(done.fruits.length, "fruit")}`,
        `Worth ${coins(done.fruits.reduce((sum, f) => sum + f.price, 0))} coins at the listed price · ${done.late ? "picked late, quality −1 · " : ""}${done.seedReturned ? "+1 seed returned (10% chance) · " : ""}${again}`,
        done.fruits.some((f) => f.mutation) ? "rare" : "good"
      );
      if (done.confirmedLine) pushToast("First Finder confirmed", `${lineName(done.state.registry, done.confirmedLine)} is yours in the Codex.`, "rare");
    });

  const confirmName = (name: string) => {
    if (!naming) return;
    const next = nameLine(groveRef.current, naming.lineId, name);
    if (next === groveRef.current) {
      pushToast("Name not available", "Pick another one.", "warn");
      return;
    }
    setGrove(next);
    setNaming(null);
    sfx.rareDiscovery();
    pushToast(`"${lineName(next.registry, naming.lineId)}" named`, "Recorded in your Codex.", "rare");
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
    setNaming(null);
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

  const registry = grove.registry;
  const lines = Object.values(registry.lines);
  const discovered = lines.filter((l) => !l.isBase);
  const freePot = grove.pots.find((p) => p.unlocked && !p.plant);
  const seedA = grove.seeds.find((s) => s.id === pickA)?.seed;
  const seedB = grove.seeds.find((s) => s.id === pickB)?.seed;
  const basketValue = grove.fruits.reduce((sum, f) => sum + (merchantPay(f) ?? 0), 0);
  const overCap = grove.fruits.filter((f) => merchantPay(f) === null).length;
  const starterLines = new Set(grove.seeds.filter((s) => s.seed.starter).map((s) => s.seed.line));
  const unlockedPots = grove.pots.filter((p) => p.unlocked).length;
  const panelTab: PanelTabId = activeTab === "garden" ? "breed" : activeTab;
  const plantPot = plantPotId !== null ? grove.pots[plantPotId] : undefined;
  const merchantCap = coins(DEFAULT_PARAMS.merchantCapCoins);

  // What a pair will give, from the rules (known pairs are certain; a new pair draws).
  const knownChild = seedA && seedB ? recipeLine(registry, seedA.line, seedB.line) : undefined;
  const selfBred = pickA !== null && pickA === pickB && seedA !== undefined && isSeedConsumed(seedA);
  const breedNote = !seedA || !seedB
    ? null
    : selfBred
    ? "One bred seed cannot be both parents (a starter can)"
    : knownChild
    ? `Known pair: always ${lineName(registry, knownChild.id)}`
    : seedA.line === seedB.line
    ? `Same line: a fresh ${lineName(registry, seedA.line)} seed with new V/B/L`
    : `New pair: ${DEFAULT_PARAMS.pDiscPermille / 10}% a brand-new line, else one parent's line`;
  const canBreed = Boolean(seedA && seedB && !selfBred);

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
                  {coins(grove.coins)}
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
                <div className="panel m-3 space-y-1.5 p-3">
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
                registry={registry}
                now={now}
                coins={grove.coins}
                selectedPotId={plantPotId ?? -1}
                onPlant={(potId) => {
                  setPlantBuffs([]);
                  setPlantPotId(potId);
                }}
                onHarvest={handleHarvest}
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
                aria-label={TABS.find((t) => t.id === panelTab)?.label}
                className={`${activeTab === "garden" ? "hidden" : "block"} flex-1 space-y-3 bg-parchment p-3 pb-24 lg:block lg:pb-4`}
              >
                {/* BREED */}
                {panelTab === "breed" && (
                  <>
                    <div className="panel p-3">
                      <PanelHeading icon={<FlaskConical className="h-4 w-4" aria-hidden />} title="Breeding" />
                      <p className="text-xs text-ink-soft">
                        Cross two seeds. A known pair always gives its line; a new pair may discover a line you get
                        to name. Starter seeds stay, bred seeds are used up.
                      </p>

                      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                        {[
                          { label: "Seed A", seed: seedA, clear: () => setPickA(null) },
                          { label: "Seed B", seed: seedB, clear: () => setPickB(null) },
                        ].map((slot, i) => (
                          <React.Fragment key={slot.label}>
                            {i === 1 && (
                              <span className="font-pixel text-lg text-wood" aria-hidden>
                                ×
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={slot.clear}
                              disabled={!slot.seed}
                              title={slot.seed ? "Tap to clear" : undefined}
                              className={`tile flex min-h-[84px] flex-col items-center justify-center gap-1 p-2 text-center ${
                                slot.seed ? "!border-leaf bg-lime-50" : "border-dashed"
                              }`}
                            >
                              {slot.seed ? (
                                <>
                                  <PixelSeedIcon art={plantArt(slot.seed, registry.lines[slot.seed.line])} size={34} />
                                  <span className="line-clamp-1 text-xs font-bold">{lineName(registry, slot.seed.line)}</span>
                                  <span className="text-[10px] tabular-nums text-ink-soft">
                                    V{slot.seed.genes.V} B{slot.seed.genes.B} L{slot.seed.genes.L}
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

                      {breedNote && (
                        <div className="tile mt-3 p-2.5 text-xs">
                          <span className="text-ink-soft">Outcome </span>
                          <span className="font-bold text-amber-800">{breedNote}</span>
                        </div>
                      )}

                      <button type="button" onClick={handleBreed} disabled={!canBreed} className="btn mt-3 w-full !min-h-10">
                        {!canBreed
                          ? "Pick 2 seeds to breed"
                          : `Breed ${lineName(registry, seedA!.line)} × ${lineName(registry, seedB!.line)}`}
                      </button>
                    </div>

                    <div className="tile bg-[#fdf0c4] px-3 py-2 text-[11px]">
                      <b>Tip:</b> every pair of the 8 base lines is a new recipe the first time. A deeper line takes
                      1.8× longer to grow.
                    </div>

                    <div className="panel p-3">
                      <PanelHeading
                        title="Your seeds"
                        aside={<span className="text-[11px] text-ink-soft">Tap to fill A, then B</span>}
                      />
                      {grove.seeds.length === 0 ? (
                        <div className="tile border-dashed p-4 text-center text-xs text-ink-soft">
                          No seeds in the bag.
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {grove.seeds.map((owned) => {
                            const isA = pickA === owned.id;
                            const isB = pickB === owned.id;
                            return (
                              <button
                                key={owned.id}
                                type="button"
                                onClick={() => {
                                  if (pickA === null || pickB !== null) {
                                    setPickA(owned.id);
                                    setPickB(null);
                                  } else {
                                    setPickB(owned.id);
                                  }
                                }}
                                aria-pressed={isA || isB}
                                className={`tile flex w-full items-center gap-2.5 p-2 text-left transition hover:border-leaf ${
                                  isA || isB ? "!border-leaf bg-lime-50" : ""
                                }`}
                              >
                                <SeedSummary seed={owned.seed} registry={registry} />
                                {(isA || isB) && (
                                  <span className="rounded-[3px] bg-forest px-1.5 font-pixel text-[10px] leading-4 text-white">
                                    {isA && isB ? "A+B" : isA ? "A" : "B"}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}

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
                        { label: "Lines found", value: String(discovered.length) },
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

                    <div className="panel p-3">
                      <PanelHeading
                        icon={<BookOpen className="h-4 w-4" aria-hidden />}
                        title="Codex: lines"
                        aside={
                          <span className="text-[11px] text-ink-soft">
                            {lines.length - discovered.length} base · {discovered.length} discovered
                          </span>
                        }
                      />
                      <div className="space-y-1.5">
                        {[...discovered, ...lines.filter((l) => l.isBase)].map((line) => {
                          const looks = expressLine(line)
                            .map((lk, i) => lookName(i, lk))
                            .join(" · ");
                          return (
                            <div
                              key={line.id}
                              className={`tile flex items-center gap-2.5 p-2 ${line.isBase ? "" : "!border-gold/70 bg-[#fdf6d8]"}`}
                            >
                              <PixelSeedIcon art={lineArt(line)} size={34} />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-bold">
                                  <span className="truncate">{lineName(registry, line.id)}</span>
                                  {!line.isBase && (
                                    <span className="rounded-[3px] border border-gold bg-gold/30 px-1 font-pixel text-[9px] leading-[13px] text-amber-900">
                                      Gen {line.depth}
                                    </span>
                                  )}
                                  {!line.isBase && (
                                    <span className="text-[10px] font-semibold text-ink-soft">
                                      {line.finderConfirmed ? "First Finder" : "Harvest once to confirm First Finder"}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-ink-soft">
                                  {line.isBase
                                    ? "Base line"
                                    : `${lineName(registry, line.parents![0])} × ${lineName(registry, line.parents![1])}`}{" "}
                                  · {looks}
                                  {line.signaturePart !== null && ` · ${SIGNATURE_PARTS[line.signaturePart]}`}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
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
      {plantPot && plantPot.unlocked && !plantPot.plant && (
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
              A starter stays in the bag. A bred seed becomes the plant and is used up with it.
            </p>
            {BUFFS.some((b) => grove.buffs[b.id] > 0) && (
              <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Buffs for this plant">
                {BUFFS.filter((b) => grove.buffs[b.id] > 0).map((b) => {
                  const on = plantBuffs.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      aria-pressed={on}
                      title={b.effect}
                      onClick={() => setPlantBuffs(on ? plantBuffs.filter((x) => x !== b.id) : [...plantBuffs, b.id])}
                      className={`btn btn-sm ${on ? "btn-gold" : "btn-soft"}`}
                    >
                      {b.name} ×{grove.buffs[b.id]}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="space-y-1.5">
              {grove.seeds.map((owned) => (
                <button
                  key={owned.id}
                  type="button"
                  onClick={() => handlePlant(owned.id, plantPot.id, plantBuffs)}
                  className="tile flex w-full items-center gap-2.5 p-2 text-left transition hover:border-leaf"
                >
                  <SeedSummary seed={owned.seed} registry={registry} />
                  <span className="btn btn-sm btn-forest pointer-events-none shrink-0">Plant</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Name a new line: pick 1 of 3 names, once and for good */}
      {naming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="naming-title"
            aria-describedby="naming-desc"
            className="panel w-full max-w-md p-5"
          >
            <div className="flex items-center gap-3">
              <PixelSeedIcon art={lineArt(registry.lines[naming.lineId])} size={52} />
              <div>
                <span className="rounded-[3px] border border-gold bg-gold/30 px-1.5 font-pixel text-[10px] leading-4 text-amber-900">
                  First discovery!
                </span>
                <h2 id="naming-title" className="mt-1 text-base font-extrabold">
                  Name your new line
                </h2>
                <p id="naming-desc" className="text-xs text-ink-soft">
                  {expressLine(registry.lines[naming.lineId])
                    .map((lk, i) => lookName(i, lk))
                    .join(" · ")}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2">
              <div className="text-[11px] font-semibold text-ink-soft">
                {naming.choices ? "Pick one. The name is permanent." : "Thinking of 3 names…"}
              </div>
              {naming.choices?.map((name) => (
                <button
                  key={name}
                  type="button"
                  onClick={() => confirmName(name)}
                  className="btn btn-soft w-full !justify-between !text-sm"
                >
                  <span>{name}</span>
                  <span className="text-xs text-forest">Choose →</span>
                </button>
              ))}
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
