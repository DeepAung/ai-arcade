"use client";

import React from "react";
import { Coins, Zap } from "lucide-react";
import { harvestCycles, isSeedConsumed, type Registry } from "@/game/spec";
import { POT_COSTS, bestUntil, canKeepSeed, lineName, type BasketFruit, type PlantPot, type Pot, type Weather } from "@/game/grove";
import { PixelFruitIcon, PixelTree, lineArt, plantArt } from "./PixelArt";
import { RareAura } from "./RareFx";
import { formatRemaining } from "./ui";

/* ------------------------------------------------------------------ */
/* Window scene                                                        */
/* ------------------------------------------------------------------ */

interface ScenePalette {
  sky: [string, string, string];
  hills: [string, string, string];
  tree: string;
}

const SCENE_PALETTE: Record<Weather, ScenePalette> = {
  Clear: { sky: ["#7cc0e3", "#9ad2ec", "#bfe4f3"], hills: ["#a6d58f", "#79bd69", "#4f9a52"], tree: "#2e6b3f" },
  Rain: { sky: ["#8a9fae", "#9fb2bf", "#b7c6cf"], hills: ["#8fb57f", "#6aa05c", "#478547"], tree: "#2b5e39" },
  Snow: { sky: ["#b9cfdc", "#cfdfe8", "#e3edf2"], hills: ["#f4f8f9", "#e1ecef", "#cddde2"], tree: "#3d6f4f" },
  Meteor: { sky: ["#1e2547", "#2a3463", "#3b4a7d"], hills: ["#3e6b55", "#2f5a45", "#224636"], tree: "#183a2b" },
  Golden: { sky: ["#f39a38", "#f6b660", "#f9d48c"], hills: ["#a8c77d", "#7fae61", "#548d4a"], tree: "#2f6a3c" },
  Rainbow: { sky: ["#8fb8de", "#a9cbe8", "#cfe3f3"], hills: ["#a6d58f", "#79bd69", "#4f9a52"], tree: "#2e6b3f" },
};

/** Short name of a weather, for the HUD chip and the window's label. */
export const WEATHER_LABEL: Record<Weather, string> = {
  Clear: "Clear",
  Rain: "Rain",
  Snow: "Snow",
  Golden: "Golden",
  Meteor: "Meteor shower",
  Rainbow: "Rainbow",
};

const RAINBOW_BANDS = ["#e11d48", "#f97316", "#f59e0b", "#22c55e", "#3b82f6", "#8b5cf6"];

const GLASS = { x: 45, y: 14, w: 110, h: 62 };
const STRIPES = Array.from({ length: 25 }, (_, i) => i * 8);
const FALL_SEEDS = Array.from({ length: 22 }, (_, i) => ({
  x: GLASS.x + 2 + ((i * 37) % (GLASS.w - 4)),
  y: (i * 11) % 40,
}));
const FALL_OFFSETS = [-40, 0, 40, 80];
const STARS = [
  [52, 18], [63, 27], [76, 16], [88, 33], [110, 20], [123, 30], [137, 17], [148, 26], [70, 38], [140, 40], [95, 22],
] as const;
const SCENE_TREES = [
  [58, 53], [72, 59], [126, 50], [141, 57], [90, 57],
] as const;

function FallingLayer({ kind }: { kind: "rain" | "snow" }) {
  const rain = kind === "rain";
  return (
    <g className={rain ? "weather-fall" : "weather-fall-slow"}>
      {FALL_OFFSETS.flatMap((off) =>
        FALL_SEEDS.map((p, i) => (
          <rect
            key={`${off}-${i}`}
            x={p.x}
            y={p.y + off}
            width={1}
            height={rain ? 3 : 1}
            fill={rain ? "#e6f4fb" : "#ffffff"}
            opacity={rain ? 0.75 : 0.95}
          />
        ))
      )}
    </g>
  );
}

function Curtain({ x, flip }: { x: number; flip?: boolean }) {
  const folds = [0, 6, 12, 18];
  return (
    <g transform={flip ? `translate(${x * 2 + 24} 0) scale(-1 1)` : undefined}>
      <rect x={x} y={8} width={24} height={78} fill="#e66d65" />
      {folds.map((f) => (
        <React.Fragment key={f}>
          <rect x={x + f + 1} y={8} width={2} height={78} fill="#f2958c" />
          <rect x={x + f + 4} y={8} width={2} height={78} fill="#c9534c" />
        </React.Fragment>
      ))}
      <rect x={x + 22} y={8} width={2} height={78} fill="#b04a43" />
      {/* Tie-back */}
      <rect x={x} y={58} width={24} height={3} fill="#f4c542" />
      <rect x={x} y={61} width={24} height={1} fill="#b88f1c" />
      <rect x={x} y={84} width={24} height={2} fill="#b04a43" />
    </g>
  );
}

export function WindowScene({ weather }: { weather: Weather }) {
  const pal = SCENE_PALETTE[weather];
  const night = weather === "Meteor";
  const snowy = weather === "Snow";
  const golden = weather === "Golden";

  return (
    <svg
      key={weather}
      viewBox="0 0 200 100"
      shapeRendering="crispEdges"
      className="fx-scene block h-auto w-full select-none"
      role="img"
      aria-label={`Window view: ${weather}`}
    >
      <defs>
        <clipPath id="grove-window-glass">
          <rect x={GLASS.x} y={GLASS.y} width={GLASS.w} height={GLASS.h} />
        </clipPath>
      </defs>

      {/* Striped wallpaper */}
      <rect width="200" height="100" fill="#f6e6c4" />
      {STRIPES.map((x) => (
        <rect key={x} x={x} y={0} width={3} height={100} fill="#efdab0" />
      ))}
      <rect x="0" y="95" width="200" height="1" fill="#c48a5c" />
      <rect x="0" y="96" width="200" height="4" fill="#9b6744" />

      {/* Window frame */}
      <rect x="40" y="9" width="120" height="72" fill="#9b6744" />
      <rect x="40" y="9" width="120" height="2" fill="#c48a5c" />
      <rect x="44" y="13" width="112" height="64" fill="#6b4429" />

      {/* View through the glass */}
      <g clipPath="url(#grove-window-glass)">
        <rect x={GLASS.x} y={14} width={GLASS.w} height={12} fill={pal.sky[0]} />
        <rect x={GLASS.x} y={26} width={GLASS.w} height={12} fill={pal.sky[1]} />
        <rect x={GLASS.x} y={38} width={GLASS.w} height={38} fill={pal.sky[2]} />

        {night &&
          STARS.map(([sx, sy], i) => (
            <rect
              key={i}
              x={sx}
              y={sy}
              width={1}
              height={1}
              fill="#fff6d0"
              className="fx-blink"
              style={{ animationDelay: `${-i * 0.37}s` }}
            />
          ))}
        {night && (
          <>
            {/* Meteor streak */}
            <g className="fx-meteor">
              <rect x="66" y="20" width="3" height="1" fill="#fff6d0" />
              <rect x="69" y="21" width="3" height="1" fill="#f4c542" />
              <rect x="72" y="22" width="3" height="1" fill="#f39a38" opacity="0.8" />
              <rect x="75" y="23" width="2" height="1" fill="#f39a38" opacity="0.5" />
            </g>
            <g className="fx-meteor fx-meteor-late">
              <rect x="118" y="34" width="2" height="1" fill="#fff6d0" />
              <rect x="120" y="35" width="2" height="1" fill="#f4c542" opacity="0.7" />
            </g>
            {/* Moon */}
            <rect x="134" y="18" width="8" height="8" fill="#fff3c4" />
            <rect x="138" y="18" width="4" height="4" fill={pal.sky[0]} />
          </>
        )}

        {weather === "Clear" && (
          <>
            <rect x="124" y="16" width="16" height="16" fill="#fff3b0" opacity="0.55" className="fx-sun" />
            <rect x="127" y="19" width="10" height="10" fill="#f4c542" />
            <rect x="129" y="21" width="6" height="6" fill="#fbe08a" />
            <g className="fx-cloud">
              <rect x="52" y="22" width="18" height="4" fill="#ffffff" />
              <rect x="56" y="19" width="10" height="3" fill="#ffffff" />
              <rect x="50" y="25" width="24" height="3" fill="#ffffff" />
              <rect x="50" y="27" width="24" height="1" fill="#dcebf3" />
            </g>
            <g className="fx-cloud fx-cloud-far">
              <rect x="96" y="31" width="12" height="3" fill="#ffffff" opacity="0.9" />
              <rect x="99" y="29" width="6" height="2" fill="#ffffff" opacity="0.9" />
            </g>
            {/* Two birds crossing the sky; the wings flap */}
            {[[0, 34], [7, 37]].map(([bx, by]) => (
              <g key={bx} className="fx-bird">
                <rect x={40 + bx} y={by} width={1} height={1} fill="#4a3426" />
                <g className="fx-wings">
                  <rect x={39 + bx} y={by - 1} width={1} height={1} fill="#4a3426" />
                  <rect x={41 + bx} y={by - 1} width={1} height={1} fill="#4a3426" />
                </g>
              </g>
            ))}
          </>
        )}

        {golden && (
          <>
            <rect x="114" y="14" width="26" height="26" fill="#fff1b8" opacity="0.45" className="fx-sun" />
            <rect x="119" y="19" width="16" height="16" fill="#fde68a" />
            <rect x="122" y="22" width="10" height="10" fill="#fffbe6" />
            <g className="fx-beams">
              <rect x="126" y="15" width="2" height="3" fill="#fffbe6" />
              <rect x="126" y="36" width="2" height="3" fill="#fffbe6" />
              <rect x="115" y="26" width="3" height="2" fill="#fffbe6" />
              <rect x="136" y="26" width="3" height="2" fill="#fffbe6" />
            </g>
            {[[58, 24], [74, 18], [90, 30], [148, 22]].map(([sx, sy]) => (
              <rect key={`${sx}`} x={sx} y={sy} width={2} height={2} fill="#fffbe6" className="fx-blink" style={{ animationDelay: `${-sx * 0.13}s` }} />
            ))}
          </>
        )}

        {/* Rainbow: six bands arching over the hills */}
        {weather === "Rainbow" &&
          RAINBOW_BANDS.map((band, i) => (
            <g key={band} className="fx-band" style={{ animationDelay: `${i * 110}ms` }}>
              <rect x={62 + i} y={25 + i} width={76 - i * 2} height="1" fill={band} />
              <rect x={58 + i} y={26 + i} width="4" height="8" fill={band} />
              <rect x={138 - i} y={26 + i} width="4" height="8" fill={band} />
            </g>
          ))}

        {(weather === "Rain" || snowy) && (
          <>
            <g className="fx-cloud">
              <rect x="48" y="16" width="30" height="5" fill={snowy ? "#eef3f6" : "#7d8d99"} />
              <rect x="54" y="13" width="18" height="4" fill={snowy ? "#eef3f6" : "#7d8d99"} />
            </g>
            <g className="fx-cloud fx-cloud-far">
              <rect x="104" y="18" width="40" height="5" fill={snowy ? "#e7eef2" : "#6f7f8b"} />
              <rect x="112" y="15" width="22" height="4" fill={snowy ? "#e7eef2" : "#6f7f8b"} />
            </g>
          </>
        )}

        {/* Rolling hills */}
        <rect x={GLASS.x} y="56" width={GLASS.w} height="20" fill={pal.hills[0]} />
        <rect x="52" y="53" width="22" height="3" fill={pal.hills[0]} />
        <rect x="58" y="51" width="10" height="2" fill={pal.hills[0]} />
        <rect x="108" y="52" width="28" height="4" fill={pal.hills[0]} />
        <rect x="116" y="50" width="12" height="2" fill={pal.hills[0]} />
        <rect x={GLASS.x} y="62" width={GLASS.w} height="14" fill={pal.hills[1]} />
        <rect x="78" y="60" width="32" height="2" fill={pal.hills[1]} />
        <rect x="86" y="58" width="16" height="2" fill={pal.hills[1]} />
        <rect x="128" y="60" width="27" height="2" fill={pal.hills[1]} />
        <rect x={GLASS.x} y="68" width={GLASS.w} height="8" fill={pal.hills[2]} />
        <rect x={GLASS.x} y="66" width="26" height="2" fill={pal.hills[2]} />
        <rect x="118" y="67" width="37" height="1" fill={pal.hills[2]} />

        {SCENE_TREES.map(([tx, ty]) => (
          <g key={`${tx}-${ty}`} className="fx-tree" style={{ transformOrigin: `${tx + 1.5}px ${ty + 5}px`, animationDelay: `${-tx * 0.11}s` }}>
            <rect x={tx} y={ty} width={3} height={3} fill={pal.tree} />
            {snowy && <rect x={tx} y={ty} width={3} height={1} fill="#ffffff" />}
            <rect x={tx + 1} y={ty + 3} width={1} height={2} fill="#6b4429" />
          </g>
        ))}

        {/* Farmhouse, smoke from the chimney */}
        {[0, 1, 2].map((i) => (
          <rect key={i} x="123" y="55" width="1" height="1" fill={night ? "#8f9bbf" : "#ffffff"} className="fx-smoke" style={{ animationDelay: `${-i * 1.1}s` }} />
        ))}
        <rect x="123" y="56" width="1" height="2" fill="#9b6744" />
        <rect x="117" y="58" width="9" height="2" fill={snowy ? "#ffffff" : "#e66d65"} />
        <rect x="118" y="60" width="7" height="4" fill="#fff8e9" />
        <rect x="121" y="62" width="1" height="2" fill="#9b6744" />
        {night && <rect x="119" y="61" width="1" height="1" fill="#f4c542" className="fx-blink" />}

        {weather === "Rain" && <FallingLayer kind="rain" />}
        {snowy && <FallingLayer kind="snow" />}

        {/* Glass reflections */}
        <g className="fx-glass">
          <polygon points="64,14 74,14 45,50 45,38" fill="#ffffff" opacity="0.22" />
          <polygon points="78,14 82,14 45,58 45,54" fill="#ffffff" opacity="0.16" />
          <polygon points="142,47 150,47 132,76 124,76" fill="#ffffff" opacity="0.14" />
        </g>
      </g>

      {/* Mullions */}
      <rect x="98" y="13" width="4" height="64" fill="#9b6744" />
      <rect x="98" y="13" width="1" height="64" fill="#c48a5c" />
      <rect x="44" y="43" width="112" height="4" fill="#9b6744" />
      <rect x="44" y="43" width="112" height="1" fill="#c48a5c" />

      {/* Curtain rod + curtains */}
      <rect x="14" y="5" width="172" height="3" fill="#6b4429" />
      <rect x="11" y="4" width="4" height="5" fill="#f4c542" />
      <rect x="185" y="4" width="4" height="5" fill="#f4c542" />
      <g className="fx-curtain">
        <Curtain x={24} />
      </g>
      <g className="fx-curtain fx-curtain-right">
        <Curtain x={152} flip />
      </g>

      {/* Windowsill */}
      <rect x="34" y="80" width="132" height="4" fill="#e2ad74" />
      <rect x="34" y="80" width="132" height="1" fill="#f3c995" />
      <rect x="36" y="84" width="128" height="3" fill="#9b6744" />
      <rect x="36" y="87" width="128" height="1" fill="#6b4429" opacity="0.4" />

      {/* Sill pot with sprout */}
      <rect x="57" y="75" width="8" height="1" fill="#e07a4f" />
      <rect x="58" y="76" width="6" height="4" fill="#c2653c" />
      <g className="fx-tree" style={{ transformOrigin: "61px 75px" }}>
        <rect x="60" y="71" width="2" height="4" fill="#4f9a52" />
        <rect x="57" y="71" width="3" height="2" fill="#79bd69" />
        <rect x="62" y="70" width="3" height="2" fill="#79bd69" />
      </g>

      {/* Watering can: it tips and a drop falls from the spout */}
      <rect x="153" y="76" width="1" height="1" fill="#8ccbe8" className="fx-drop" />
      <g className="fx-can">
      <rect x="139" y="74" width="9" height="6" fill="#8ccbe8" />
      <rect x="139" y="78" width="9" height="2" fill="#5c9fc0" />
      <rect x="140" y="71" width="7" height="1" fill="#5c9fc0" />
      <rect x="140" y="72" width="1" height="2" fill="#5c9fc0" />
      <rect x="146" y="72" width="1" height="2" fill="#5c9fc0" />
      <rect x="148" y="75" width="2" height="1" fill="#5c9fc0" />
      <rect x="150" y="74" width="2" height="1" fill="#5c9fc0" />
      <rect x="152" y="73" width="2" height="2" fill="#8ccbe8" />
      <rect x="142" y="76" width="3" height="1" fill="#e66d65" />
      <rect x="143" y="75" width="1" height="3" fill="#e66d65" />
      </g>
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Shelves of pots                                                     */
/* ------------------------------------------------------------------ */

export const POTS_PER_SHELF = 4;

export interface HarvestBurst {
  id: number;
  potId: number;
  fruits: BasketFruit[];
}

interface PotShelvesProps {
  pots: Pot[];
  registry: Registry;
  now: number;
  coins: number;
  selectedPotId: number;
  /** The fruit that just came out of a pot: they fly up once. */
  burst: HarvestBurst | null;
  onPlant: (potId: number) => void;
  onHarvest: (potId: number) => void;
  /** A ripe plant that was crossed in its pot: see what came out, then fruit or seed. */
  onOpen: (potId: number) => void;
  onUnlock: (potId: number) => void;
  onFastGrow: (potId: number) => void;
  onClear: (potId: number) => void;
}

type PotMode = "empty" | "growing" | "ready";

/** Readiness is read off the clock, so a plant is ready the moment its countdown ends (also after a reload). */
const potMode = (pot: Pot, now: number): PotMode => (!pot.plant ? "empty" : now >= pot.plant.readyAt ? "ready" : "growing");

function potProgress(pot: Pot, now: number): number {
  const p = pot.plant;
  if (!p) return 0;
  return Math.min(1, Math.max(0, (now - p.plantedAt) / (countdownTo(p) - p.plantedAt)));
}

/** A sealed plant counts down to the latest it can be ripe: its real time would tell what grows inside. */
const countdownTo = (plant: PlantPot): number => (plant.cross?.sealed ? plant.cross.latestAt : plant.readyAt);

/** What the player may call the plant: its line, or the cross while nobody has looked. */
const plantName = (plant: PlantPot, registry: Registry): string =>
  plant.cross?.sealed ? plant.cross.parents.map((id) => lineName(registry, id)).join(" × ") : lineName(registry, plant.seed.line);

/** A ripe plant whose fruit-or-seed choice is still open goes through the reveal dialog. */
const opensFirst = (plant: PlantPot): boolean => Boolean(plant.cross?.sealed) || canKeepSeed(plant);

function PotArt({ pot, registry, now, selected, burst, onClick }: { pot: Pot; registry: Registry; now: number; selected: boolean; burst: HarvestBurst | null; onClick: () => void }) {
  const mode = potMode(pot, now);
  const plant = pot.plant;
  const sealed = Boolean(plant?.cross?.sealed);
  const name = plant ? plantName(plant, registry) : "plant";
  const art = plant && registry.lines[plant.seed.line];
  const label = !pot.unlocked
    ? `Pot ${pot.id + 1}, locked`
    : mode === "empty"
    ? `Pot ${pot.id + 1}, empty — plant a seed`
    : mode === "ready"
    ? `Pot ${pot.id + 1}, ${name} ready to ${sealed ? "reveal" : "harvest"}`
    : `Pot ${pot.id + 1}, ${name} growing`;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      style={{ "--fx-delay": `${-pot.id * 0.7}s` } as React.CSSProperties}
      className={`group relative flex w-full flex-col items-center justify-end rounded-md pt-4 transition focus-visible:outline-3 focus-visible:outline-sky ${
        selected ? "bg-leaf/20 outline-2 outline-dashed outline-leaf" : "hover:bg-white/10"
      }`}
    >
      {/* Status badge */}
      <div className="absolute left-1/2 top-0 z-10 -translate-x-1/2">
        {mode === "ready" && (
          <span className="fx-ready inline-block rounded-[3px] border border-harvest-dark bg-[#fdf0c4] px-1 font-pixel text-[9px] leading-[13px] text-amber-900">
            Ready
          </span>
        )}
      </div>
      <div className={`aspect-square w-full max-w-[128px] ${mode === "ready" ? "animate-float-slow" : ""}`}>
        <PixelTree
          art={plant && art ? plantArt(plant.seed, art) : undefined}
          sealed={sealed}
          progress={potProgress(pot, now)}
          mode={mode}
          locked={!pot.unlocked}
          size="100%"
        />
      </div>
      {burst && (
        <span key={burst.id} className="pointer-events-none absolute inset-0 z-20" aria-hidden>
          {burst.fruits.slice(0, 6).map((f, i, all) => (
            <span key={f.id} className="fx-fly" style={{ "--x": `${(i - (Math.min(all.length, 6) - 1) / 2) * 26}px`, "--d": `${i * 70}ms` } as React.CSSProperties}>
              <RareAura tier={f.tier}>
                <PixelFruitIcon art={lineArt(registry.lines[f.line])} mutation={f.mutation} size={32} />
              </RareAura>
            </span>
          ))}
        </span>
      )}
    </button>
  );
}

function PotLabel({ pot, registry, now, coins, onPlant, onHarvest, onOpen, onUnlock, onFastGrow, onClear }: Omit<PotShelvesProps, "pots" | "selectedPotId" | "burst"> & { pot: Pot }) {
  const mode = potMode(pot, now);
  const plant = pot.plant;

  if (!pot.unlocked) {
    const cost = POT_COSTS[pot.id];
    return (
      <button
        type="button"
        onClick={() => onUnlock(pot.id)}
        className={`btn btn-sm btn-soft w-full max-w-[104px] whitespace-nowrap !px-1.5 tabular-nums ${coins < cost ? "opacity-70" : ""}`}
        title={coins < cost ? `Need ${cost} coins` : `Unlock this pot for ${cost} coins`}
      >
        <Coins className="hidden h-3 w-3 shrink-0 text-harvest-dark sm:block" aria-hidden />
        Buy {cost.toLocaleString()}
      </button>
    );
  }

  if (mode === "empty" || !plant) {
    return (
      <button type="button" onClick={() => onPlant(pot.id)} className="btn btn-sm btn-forest w-full max-w-[104px]">
        + Plant
      </button>
    );
  }

  if (mode === "ready") {
    const rounds = harvestCycles(plant.seed.traits);
    const cycles = rounds > 1 ? ` · ${plant.cycle + 1}/${rounds}` : "";
    const best = bestUntil(plant) - now;
    return (
      <div className="flex w-full max-w-[112px] flex-col items-center gap-1">
        {opensFirst(plant) ? (
          <button type="button" onClick={() => onOpen(pot.id)} className="btn btn-sm btn-gold w-full">
            {plant.cross?.sealed ? "Reveal" : "Collect"}
          </button>
        ) : (
          <button type="button" onClick={() => onHarvest(pot.id)} className="btn btn-sm w-full">
            Harvest
          </button>
        )}
        <span className="w-full truncate text-center text-[10px] font-semibold text-cream">
          {plantName(plant, registry)}
          {!plant.cross?.sealed && cycles}
        </span>
        <span className="text-center text-[10px] text-cream/80" title="Picked after the best window, every fruit loses one quality step">
          {best >= 0 ? `Best for ${formatRemaining(best)}` : "Late: quality −1"}
        </span>
        {!isSeedConsumed(plant.seed) && <RemovePlant onClick={() => onClear(pot.id)} />}
      </div>
    );
  }

  const progress = potProgress(pot, now);
  const remaining = Math.max(0, countdownTo(plant) - now);
  return (
    <div className="flex w-full max-w-[112px] flex-col items-center gap-1">
      <div className="flex w-full items-center gap-1">
        <div className="min-w-0 flex-1">
          <div className="progress-track">
            <div className="fx-progress h-full bg-leaf transition-[width] duration-200" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <div className="mt-0.5 text-center text-[11px] font-bold tabular-nums text-cream">
            {plant.cross?.sealed ? "≤ " : ""}
            {formatRemaining(remaining)}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onFastGrow(pot.id)}
          className="btn btn-sm btn-sky !min-h-6 !px-1"
          title="Instant bloom (demo)"
          aria-label="Instant bloom (demo)"
        >
          <Zap className="h-3 w-3" aria-hidden />
        </button>
      </div>
      {!isSeedConsumed(plant.seed) && <RemovePlant onClick={() => onClear(pot.id)} />}
    </div>
  );
}

/** Frees the pot of a starter plant; the starter seed itself stays in the bag. */
function RemovePlant({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="font-pixel text-[9px] leading-[13px] text-cream/80 underline hover:text-white"
    >
      Remove plant
    </button>
  );
}

export function PotShelves(props: PotShelvesProps) {
  const { pots, selectedPotId, onPlant, onHarvest, onOpen, onUnlock } = props;
  const shelves: Pot[][] = [];
  for (let i = 0; i < pots.length; i += POTS_PER_SHELF) {
    shelves.push(pots.slice(i, i + POTS_PER_SHELF));
  }

  const onPotClick = (pot: Pot) => {
    if (!pot.unlocked) onUnlock(pot.id);
    else if (!pot.plant) onPlant(pot.id);
    else if (potMode(pot, props.now) === "ready") (opensFirst(pot.plant) ? onOpen : onHarvest)(pot.id);
  };

  return (
    <div className="wood-wall flex flex-1 flex-col justify-around gap-5 px-2 pb-5 pt-4 sm:gap-6 sm:px-4">
      {shelves.map((row, r) => (
        <div key={r}>
          <div className="grid grid-cols-4 items-end gap-1.5 px-1 sm:gap-3">
            {row.map((pot) => (
              <PotArt
                key={pot.id}
                pot={pot}
                registry={props.registry}
                now={props.now}
                selected={pot.id === selectedPotId && pot.unlocked && !pot.plant}
                burst={props.burst?.potId === pot.id ? props.burst : null}
                onClick={() => onPotClick(pot)}
              />
            ))}
          </div>
          <div className="shelf-plank -mt-1" />
          <div className="mt-2 grid grid-cols-4 gap-1.5 px-1 sm:gap-3">
            {row.map((pot) => (
              <div key={pot.id} className="flex items-start justify-center">
                <PotLabel pot={pot} {...props} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
