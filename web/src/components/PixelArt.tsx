"use client";

import React from "react";
import { FRUIT_COLORS, LEAF_COLORS, SPECIES_MAP, TIER_CONFIG } from "@/game/data";
import type { MutationType, SeedGenome } from "@/game/types";

interface PixelTreeProps {
  genome?: SeedGenome;
  progress: number; // 0..1
  mode: "empty" | "growing" | "ready" | "withered";
  isHybrid?: boolean;
  mutation?: MutationType;
  /** Pixel size, or a CSS length such as "100%" to fill the parent. */
  size?: number | string;
  /** Grey, unpurchased shelf pot. */
  locked?: boolean;
}

const TERRACOTTA = { rim: "#c2653c", rimLight: "#e07a4f", body: "#9a4a2a", shine: "#b85a35", base: "#5c2a17" };
const SLATE_POT = { rim: "#6f6a66", rimLight: "#8b8580", body: "#56514d", shine: "#67615c", base: "#36322f" };

export function PixelTree({
  genome,
  progress,
  mode,
  isHybrid,
  mutation = "None",
  size = 112,
  locked = false,
}: PixelTreeProps) {
  const pot = locked ? SLATE_POT : TERRACOTTA;
  const sp = genome ? SPECIES_MAP[genome.speciesId] : undefined;
  const rawLeaf = LEAF_COLORS[genome?.leafColor ?? sp?.defaultLeaf ?? 0];
  const fruitPal = FRUIT_COLORS[genome?.fruitColor ?? sp?.defaultFruit ?? 0];
  const traits = genome?.traits ?? [];
  const isAlbino = traits.includes("albino");
  const isVariegated = traits.includes("variegated");
  const isCrystal = traits.includes("crystal_veins");
  const isGlowing = traits.includes("glowing_fruit");
  const isShimmering = traits.includes("shimmering");
  const tierCfg = sp ? TIER_CONFIG[sp.tier] : TIER_CONFIG.Common;

  const leaf = isAlbino
    ? { light: "#ffffff", main: "#e2e8f0", dark: "#94a3b8" }
    : rawLeaf;

  const stage: "empty" | "withered" | "sprout" | "sapling" | "mature" =
    mode === "empty"
      ? "empty"
      : mode === "withered"
      ? "withered"
      : mode === "ready"
      ? "mature"
      : progress < 0.45
      ? "sprout"
      : "sapling";

  const canopy = sp?.canopyShape ?? "round";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      shapeRendering="crispEdges"
      className="select-none overflow-visible"
    >
      {/* Aura glow for high tier / shimmering / mutations */}
      {(stage === "mature" || isShimmering || mutation !== "None") && (
        <circle
          cx="12"
          cy="11"
          r="9"
          fill={
            mutation === "Rainbow"
              ? "#f472b6"
              : mutation === "Starlit"
              ? "#a855f7"
              : mutation === "Golden"
              ? "#fbbf24"
              : mutation === "Frozen"
              ? "#38bdf8"
              : tierCfg.glowHex
          }
          opacity={stage === "mature" ? 0.16 : 0.08}
        />
      )}

      {/* Terracotta Pixel Pot */}
      <rect x="6" y="17" width="12" height="2" fill={pot.rim} />
      <rect x="7" y="17" width="10" height="1" fill={pot.rimLight} />
      <rect x="7" y="19" width="10" height="4" fill={pot.body} />
      <rect x="8" y="19" width="3" height="3" fill={pot.shine} />
      <rect x="8" y="23" width="8" height="1" fill={pot.base} />
      {/* Soil */}
      <rect x="7" y="16" width="10" height="1" fill={locked ? "#3d3936" : "#4a2e1f"} />
      {!locked && <rect x="8" y="16" width="2" height="1" fill="#633e2b" />}
      {!locked && <rect x="13" y="16" width="2" height="1" fill="#3a2216" />}

      {/* Heritage gold rim if NFT */}
      {genome?.heritageTokenId !== undefined && (
        <>
          <rect x="6" y="17" width="12" height="1" fill="#fbbf24" />
          <rect x="11" y="20" width="2" height="2" fill="#fde047" />
        </>
      )}

      {/* EMPTY */}
      {stage === "empty" && !locked && (
        <rect x="11" y="15" width="2" height="1" fill="#78523d" opacity="0.6" />
      )}

      {/* WITHERED */}
      {stage === "withered" && (
        <>
          <rect x="11" y="12" width="2" height="4" fill="#78716c" />
          <rect x="9" y="11" width="2" height="1" fill="#57534e" />
          <rect x="13" y="12" width="2" height="1" fill="#57534e" />
          <rect x="14" y="13" width="1" height="2" fill="#a8a29e" />
          {/* Rescued seed glint */}
          <rect x="8" y="14" width="2" height="2" fill="#fbbf24" />
        </>
      )}

      {/* SPROUT */}
      {stage === "sprout" && (
        <>
          <rect x="11" y="13" width="2" height="3" fill="#4d7c0f" />
          <rect x="9" y="12" width="2" height="1" fill={leaf.main} />
          <rect x="13" y="12" width="2" height="1" fill={leaf.light} />
          <rect x="11" y="11" width="2" height="2" fill={leaf.light} />
          {isHybrid && (
            <>
              <rect x="7" y="10" width="1" height="1" fill="#fde047" className="animate-pulse" />
              <rect x="16" y="11" width="1" height="1" fill="#c084fc" className="animate-pulse" />
            </>
          )}
        </>
      )}

      {/* SAPLING */}
      {stage === "sapling" && (
        <>
          <rect x="11" y="11" width="2" height="5" fill="#7c4a2d" />
          <rect x="12" y="12" width="1" height="4" fill="#5c331c" />
          <rect x="8" y="9" width="8" height="3" fill={leaf.dark} />
          <rect x="9" y="7" width="6" height="4" fill={leaf.main} />
          <rect x="10" y="6" width="4" height="2" fill={leaf.light} />
          {isHybrid && (
            <>
              <rect x="6" y="8" width="1" height="1" fill="#fde047" />
              <rect x="17" y="7" width="1" height="1" fill="#38bdf8" />
            </>
          )}
        </>
      )}

      {/* MATURE */}
      {stage === "mature" && (
        <>
          {/* Trunk */}
          <rect x="11" y="10" width="2" height="6" fill="#7c4a2d" />
          <rect x="12" y="10" width="1" height="6" fill="#54301a" />
          <rect x="10" y="14" width="1" height="2" fill="#6b3e24" />
          <rect x="13" y="15" width="1" height="1" fill="#54301a" />

          {/* Canopy by species shape */}
          {canopy === "round" && (
            <>
              <rect x="6" y="7" width="12" height="5" fill={leaf.dark} />
              <rect x="7" y="5" width="10" height="6" fill={leaf.main} />
              <rect x="8" y="4" width="8" height="3" fill={leaf.light} />
              <rect x="5" y="8" width="14" height="3" fill={leaf.main} />
            </>
          )}

          {canopy === "pine" && (
            <>
              <rect x="6" y="10" width="12" height="2" fill={leaf.dark} />
              <rect x="7" y="8" width="10" height="3" fill={leaf.main} />
              <rect x="8" y="6" width="8" height="3" fill={leaf.main} />
              <rect x="9" y="4" width="6" height="3" fill={leaf.light} />
              <rect x="11" y="2" width="2" height="2" fill={leaf.light} />
            </>
          )}

          {canopy === "palm" && (
            <>
              <rect x="11" y="8" width="2" height="8" fill="#925836" />
              <rect x="4" y="6" width="6" height="2" fill={leaf.main} />
              <rect x="3" y="8" width="3" height="2" fill={leaf.dark} />
              <rect x="14" y="6" width="6" height="2" fill={leaf.main} />
              <rect x="18" y="8" width="3" height="2" fill={leaf.dark} />
              <rect x="7" y="4" width="10" height="2" fill={leaf.light} />
              <rect x="9" y="6" width="6" height="2" fill={leaf.dark} />
            </>
          )}

          {canopy === "weeping" && (
            <>
              <rect x="6" y="5" width="12" height="5" fill={leaf.main} />
              <rect x="8" y="4" width="8" height="2" fill={leaf.light} />
              <rect x="5" y="7" width="2" height="7" fill={leaf.dark} />
              <rect x="8" y="9" width="2" height="5" fill={leaf.main} />
              <rect x="14" y="9" width="2" height="5" fill={leaf.main} />
              <rect x="17" y="7" width="2" height="7" fill={leaf.dark} />
            </>
          )}

          {canopy === "crystal" && (
            <>
              <rect x="8" y="8" width="8" height="4" fill={leaf.dark} />
              <rect x="7" y="6" width="10" height="4" fill={leaf.main} />
              <rect x="9" y="3" width="6" height="4" fill={leaf.light} />
              <rect x="11" y="1" width="2" height="3" fill="#ffffff" opacity="0.85" />
              <rect x="5" y="7" width="2" height="2" fill={leaf.light} />
              <rect x="17" y="7" width="2" height="2" fill={leaf.light} />
            </>
          )}

          {canopy === "lotus" && (
            <>
              <rect x="5" y="8" width="14" height="3" fill={leaf.dark} />
              <rect x="6" y="6" width="12" height="4" fill={leaf.main} />
              <rect x="8" y="4" width="8" height="3" fill={leaf.light} />
              <rect x="10" y="2" width="4" height="3" fill="#fef08a" />
              <rect x="4" y="7" width="2" height="2" fill={leaf.light} />
              <rect x="18" y="7" width="2" height="2" fill={leaf.light} />
            </>
          )}

          {/* Variegated marbled leaves */}
          {isVariegated && (
            <>
              <rect x="8" y="6" width="2" height="1" fill="#fef9c3" />
              <rect x="14" y="8" width="2" height="1" fill="#fef9c3" />
              <rect x="10" y="9" width="2" height="1" fill="#fde68a" />
            </>
          )}

          {/* Crystal veins */}
          {isCrystal && (
            <>
              <rect x="9" y="5" width="1" height="4" fill="#e9d5ff" />
              <rect x="14" y="6" width="1" height="3" fill="#a5f3fc" />
            </>
          )}

          {/* Hanging Fruits */}
          <rect x="7" y="8" width="2" height="2" fill={fruitPal.main} />
          <rect x="7" y="8" width="1" height="1" fill={fruitPal.light} />
          <rect x="15" y="9" width="2" height="2" fill={fruitPal.main} />
          <rect x="15" y="9" width="1" height="1" fill={fruitPal.light} />
          <rect x="11" y="6" width="2" height="2" fill={fruitPal.main} />
          <rect x="11" y="6" width="1" height="1" fill={fruitPal.light} />

          {/* Glowing fruit halo */}
          {isGlowing && (
            <>
              <rect x="6" y="7" width="4" height="4" fill={fruitPal.light} opacity="0.28" />
              <rect x="14" y="8" width="4" height="4" fill={fruitPal.light} opacity="0.28" />
            </>
          )}

          {/* Shimmering / Mutation Sparkles */}
          {(isShimmering || mutation === "Golden" || mutation === "Starlit" || mutation === "Rainbow") && (
            <>
              <rect x="3" y="4" width="1" height="1" fill="#fef08a" className="animate-ping" />
              <rect x="20" y="5" width="1" height="1" fill="#f472b6" className="animate-pulse" />
              <rect x="12" y="1" width="1" height="1" fill="#38bdf8" className="animate-pulse" />
            </>
          )}

          {mutation === "Wet" && (
            <>
              <rect x="6" y="12" width="1" height="2" fill="#38bdf8" />
              <rect x="17" y="11" width="1" height="2" fill="#7dd3fc" />
            </>
          )}

          {mutation === "Frozen" && (
            <>
              <rect x="6" y="7" width="12" height="1" fill="#e0f2fe" opacity="0.7" />
              <rect x="9" y="10" width="1" height="2" fill="#bae6fd" />
              <rect x="15" y="11" width="1" height="2" fill="#bae6fd" />
            </>
          )}
        </>
      )}
    </svg>
  );
}

export function PixelSeedIcon({
  genome,
  size = 36,
}: {
  genome: SeedGenome;
  size?: number;
}) {
  const sp = SPECIES_MAP[genome.speciesId];
  const leaf = LEAF_COLORS[genome.leafColor ?? sp?.defaultLeaf ?? 0];
  const fruit = FRUIT_COLORS[genome.fruitColor ?? sp?.defaultFruit ?? 0];
  const isHeritage = genome.heritageTokenId !== undefined;
  const isSolana = sp?.originChain === "Solana" || genome.originChain === "Solana";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="shrink-0 select-none"
    >
      {isHeritage && (
        <rect x="1" y="1" width="14" height="14" rx="2" fill="#fbbf24" opacity="0.18" />
      )}
      {isSolana && (
        <rect x="1" y="1" width="14" height="14" rx="2" fill="#a855f7" opacity="0.22" />
      )}
      {/* Seed teardrop */}
      <rect x="7" y="2" width="2" height="2" fill={leaf.light} />
      <rect x="5" y="4" width="6" height="3" fill={fruit.main} />
      <rect x="4" y="7" width="8" height="4" fill={fruit.main} />
      <rect x="5" y="11" width="6" height="2" fill={fruit.dark} />
      <rect x="6" y="13" width="4" height="1" fill={fruit.dark} />
      {/* Highlight */}
      <rect x="6" y="5" width="2" height="2" fill={fruit.light} />
      <rect x="5" y="7" width="1" height="2" fill={fruit.light} />
      {/* Leaf crest */}
      <rect x="9" y="2" width="3" height="2" fill={leaf.main} />
      <rect x="10" y="2" width="1" height="1" fill={leaf.light} />
      {genome.traits.includes("shimmering") && (
        <rect x="2" y="3" width="2" height="2" fill="#fde047" />
      )}
    </svg>
  );
}

export function PixelFruitIcon({
  speciesId,
  fruitColor,
  leafColor,
  mutation = "None",
  size = 32,
}: {
  speciesId: string;
  fruitColor: number;
  leafColor: number;
  mutation?: MutationType;
  size?: number;
}) {
  const sp = SPECIES_MAP[speciesId];
  const leaf = LEAF_COLORS[leafColor ?? sp?.defaultLeaf ?? 0];
  const fruit = FRUIT_COLORS[fruitColor ?? sp?.defaultFruit ?? 0];
  const shape = sp?.fruitShape ?? "round";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className="shrink-0 select-none"
    >
      {/* Stem & leaf */}
      <rect x="7" y="2" width="2" height="2" fill="#7c4a2d" />
      <rect x="9" y="2" width="3" height="2" fill={leaf.main} />
      <rect x="10" y="2" width="1" height="1" fill={leaf.light} />

      {shape === "star" ? (
        <>
          <rect x="7" y="4" width="2" height="9" fill={fruit.main} />
          <rect x="3" y="7" width="10" height="2" fill={fruit.main} />
          <rect x="5" y="5" width="6" height="6" fill={fruit.main} />
          <rect x="6" y="6" width="2" height="2" fill={fruit.light} />
        </>
      ) : shape === "spiky" ? (
        <>
          <rect x="5" y="4" width="6" height="8" fill={fruit.main} />
          <rect x="4" y="6" width="8" height="4" fill={fruit.main} />
          <rect x="3" y="5" width="1" height="2" fill={fruit.dark} />
          <rect x="12" y="5" width="1" height="2" fill={fruit.dark} />
          <rect x="3" y="9" width="1" height="2" fill={fruit.dark} />
          <rect x="12" y="9" width="1" height="2" fill={fruit.dark} />
          <rect x="6" y="5" width="2" height="2" fill={fruit.light} />
        </>
      ) : shape === "pear" ? (
        <>
          <rect x="6" y="4" width="4" height="3" fill={fruit.main} />
          <rect x="5" y="7" width="6" height="4" fill={fruit.main} />
          <rect x="4" y="9" width="8" height="3" fill={fruit.dark} />
          <rect x="6" y="6" width="2" height="2" fill={fruit.light} />
        </>
      ) : (
        <>
          <rect x="5" y="4" width="6" height="2" fill={fruit.main} />
          <rect x="4" y="6" width="8" height="5" fill={fruit.main} />
          <rect x="5" y="11" width="6" height="2" fill={fruit.dark} />
          <rect x="5" y="6" width="2" height="2" fill={fruit.light} />
        </>
      )}

      {mutation === "Golden" && (
        <rect x="2" y="3" width="2" height="2" fill="#fde047" />
      )}
      {mutation === "Starlit" && (
        <rect x="12" y="3" width="2" height="2" fill="#c084fc" />
      )}
      {mutation === "Rainbow" && (
        <rect x="2" y="11" width="2" height="2" fill="#f472b6" />
      )}
    </svg>
  );
}
