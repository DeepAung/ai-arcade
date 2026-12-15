"use client";

import React from "react";
import { FRUIT_COLORS, LEAF_COLORS, SPECIES_MAP } from "@/game/data";
import type { SeedGenome } from "@/game/types";
import { LOCI, expressLine, type LineDef, type Look, type MutationId, type Seed } from "@/game/spec";

type Palette = Pick<(typeof LEAF_COLORS)[number], "light" | "main" | "dark">;
type Canopy = "round" | "pine" | "palm" | "crystal" | "weeping" | "lotus";

/** What a plant looks like in rev 2: the LOCKED looks of its line (5 loci) plus the seed's own traits. */
export interface PlantArt {
  canopy: Canopy;
  leaf: Palette;
  /** Second colour of a two-tone leaf or fruit. */
  leaf2?: Palette;
  fruit: Palette;
  fruit2?: Palette;
  shape: "star" | "spiky" | "pear" | "round";
  traits: readonly string[];
}

// Colours of the 12 leaf and 12 fruit alleles, keyed by allele id (light, main, dark). main = the locked colour of the requirements, 2.2.
const LEAF_ART: Record<string, Palette> = {
  forest: { light: "#5b8c3a", main: "#2f6b2a", dark: "#1c2e0a" },
  leaf: { light: "#86c96a", main: "#4b9a34", dark: "#234d18" },
  lime: { light: "#d9f99d", main: "#8cc63f", dark: "#3f6212" },
  olive: { light: "#e7e5a4", main: "#7d8a2e", dark: "#3f4312" },
  teal: { light: "#99f6e4", main: "#2a9d8f", dark: "#134e4a" },
  golden: { light: "#fde68a", main: "#d8b030", dark: "#713f12" },
  autumn: { light: "#fed7aa", main: "#d9762b", dark: "#7c2d12" },
  sky: { light: "#bae6fd", main: "#5aa9e6", dark: "#075985" },
  silver: { light: "#f1f5f9", main: "#b8c4cc", dark: "#64748b" },
  crimson: { light: "#fecaca", main: "#b3263a", dark: "#7f1d1d" },
  purple: { light: "#e9d5ff", main: "#7b4bc4", dark: "#581c87" },
  midnight: { light: "#c7d2fe", main: "#2b2f6b", dark: "#1e1b4b" },
};
const FRUIT_ART: Record<string, Palette> = {
  red: { light: "#fda4af", main: "#d6392f", dark: "#881337" },
  orange: { light: "#fed7aa", main: "#f08a1c", dark: "#9a3412" },
  yellow: { light: "#fef08a", main: "#f2d13a", dark: "#a16207" },
  lime: { light: "#d9f99d", main: "#a8d92a", dark: "#3f6212" },
  pink: { light: "#fbcfe8", main: "#f27fa5", dark: "#9d174d" },
  coral: { light: "#ffd0c2", main: "#ff7f60", dark: "#9f1239" },
  teal: { light: "#99f6e4", main: "#20b2aa", dark: "#134e4a" },
  blue: { light: "#bfdbfe", main: "#3b5bdb", dark: "#1e3a8a" },
  purple: { light: "#e9d5ff", main: "#7a3fb5", dark: "#581c87" },
  black: { light: "#a3a3a3", main: "#2a2230", dark: "#000000" },
  white_pearl: { light: "#ffffff", main: "#f2eee6", dark: "#94a3b8" },
  gold: { light: "#fef08a", main: "#e8b923", dark: "#b45309" },
};
// The 8 tree alleles drawn with the 6 canopy shapes this file has (bush = round, tall = cone).
const CANOPY_ART: Record<string, Canopy> = {
  round: "round", bush: "round", tall: "pine", cone: "pine", spreading: "lotus", droop: "weeping", spiky: "crystal", palm: "palm",
};
const SHAPE_ART: Record<string, PlantArt["shape"]> = {
  round: "round", pear: "pear", oval: "pear", cluster: "round", pod: "spiky", star: "star",
};

const alleleId = (locus: number, look: Look) => LOCI[locus].alleles[look.allele].id;
const palette = (table: Record<string, Palette>, locus: number, look: Look): Palette => table[alleleId(locus, look)];

/** Art of a line = its locked looks. Every plant and fruit of the line is drawn from this. */
export function lineArt(line: LineDef): PlantArt {
  const [tree, leaf, shape, color] = expressLine(line);
  return {
    canopy: CANOPY_ART[alleleId(0, tree)] ?? "round",
    leaf: palette(LEAF_ART, 1, leaf),
    leaf2: leaf.second === undefined ? undefined : palette(LEAF_ART, 1, { allele: leaf.second }),
    fruit: palette(FRUIT_ART, 3, color),
    fruit2: color.second === undefined ? undefined : palette(FRUIT_ART, 3, { allele: color.second }),
    shape: SHAPE_ART[alleleId(2, shape)] ?? "round",
    traits: [],
  };
}

/** Art of a plant = its line's looks (every plant of a line looks the same) + the seed's own traits. */
export function plantArt(seed: Seed, line: LineDef): PlantArt {
  return { ...lineArt(line), traits: seed.traits };
}

interface PixelTreeProps {
  art?: PlantArt;
  progress: number; // 0..1
  mode: "empty" | "growing" | "ready";
  /** Pixel size, or a CSS length such as "100%" to fill the parent. */
  size?: number | string;
  /** Grey, unpurchased shelf pot. */
  locked?: boolean;
}

const TERRACOTTA = { rim: "#c2653c", rimLight: "#e07a4f", body: "#9a4a2a", shine: "#b85a35", base: "#5c2a17" };
const SLATE_POT = { rim: "#6f6a66", rimLight: "#8b8580", body: "#56514d", shine: "#67615c", base: "#36322f" };

export function PixelTree({ art, progress, mode, size = 112, locked = false }: PixelTreeProps) {
  const pot = locked ? SLATE_POT : TERRACOTTA;
  const rawLeaf = art?.leaf ?? LEAF_COLORS[0];
  const fruitPal = art?.fruit ?? FRUIT_COLORS[0];
  const fruitAlt = art?.fruit2 ?? fruitPal;
  const leafAlt = art?.leaf2;
  const traits = art?.traits ?? [];
  const isAlbino = traits.includes("albino");
  const isVariegated = traits.includes("variegated");
  const isCrystal = traits.includes("crystal_veins");
  const isGlowing = traits.includes("glowing_fruit");
  const isShimmering = traits.includes("shimmering");

  const leaf = isAlbino
    ? { light: "#ffffff", main: "#e2e8f0", dark: "#94a3b8" }
    : rawLeaf;

  const stage: "empty" | "sprout" | "sapling" | "mature" =
    mode === "empty" ? "empty" : mode === "ready" ? "mature" : progress < 0.45 ? "sprout" : "sapling";

  const canopy = art?.canopy ?? "round";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      shapeRendering="crispEdges"
      className="select-none overflow-visible"
    >
      {/* Aura glow of a mature plant (pink when Shimmering) */}
      {(stage === "mature" || isShimmering) && (
        <circle cx="12" cy="11" r="9" fill={isShimmering ? "#f472b6" : "#a8a29e"} opacity={stage === "mature" ? 0.16 : 0.08} />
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

      {/* EMPTY */}
      {stage === "empty" && !locked && (
        <rect x="11" y="15" width="2" height="1" fill="#78523d" opacity="0.6" />
      )}

      {/* SPROUT */}
      {stage === "sprout" && (
        <>
          <rect x="11" y="13" width="2" height="3" fill="#4d7c0f" />
          <rect x="9" y="12" width="2" height="1" fill={leaf.main} />
          <rect x="13" y="12" width="2" height="1" fill={leaf.light} />
          <rect x="11" y="11" width="2" height="2" fill={leaf.light} />
          {leafAlt && <rect x="13" y="12" width="2" height="1" fill={leafAlt.main} />}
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
          {leafAlt && <rect x="14" y="9" width="2" height="2" fill={leafAlt.main} />}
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

          {/* Canopy by the line's tree shape */}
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

          {/* Two-tone leaf: the second colour shows as a patch */}
          {leafAlt && <rect x="14" y="5" width="3" height="2" fill={leafAlt.main} />}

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
          <rect x="15" y="9" width="2" height="2" fill={fruitAlt.main} />
          <rect x="15" y="9" width="1" height="1" fill={fruitAlt.light} />
          <rect x="11" y="6" width="2" height="2" fill={fruitPal.main} />
          <rect x="11" y="6" width="1" height="1" fill={fruitPal.light} />

          {/* Glowing fruit halo */}
          {isGlowing && (
            <>
              <rect x="6" y="7" width="4" height="4" fill={fruitPal.light} opacity="0.28" />
              <rect x="14" y="8" width="4" height="4" fill={fruitPal.light} opacity="0.28" />
            </>
          )}

          {/* Shimmering sparkles */}
          {isShimmering && (
            <>
              <rect x="3" y="4" width="1" height="1" fill="#fef08a" className="animate-ping" />
              <rect x="20" y="5" width="1" height="1" fill="#f472b6" className="animate-pulse" />
              <rect x="12" y="1" width="1" height="1" fill="#38bdf8" className="animate-pulse" />
            </>
          )}
        </>
      )}
    </svg>
  );
}

/** `genome` is the old wallet-panel seed (ChainPanels); `art` is a rev 2 plant. */
export function PixelSeedIcon({
  genome,
  art,
  size = 36,
}: {
  genome?: SeedGenome;
  art?: PlantArt;
  size?: number;
}) {
  const sp = genome ? SPECIES_MAP[genome.speciesId] : undefined;
  const leaf = art?.leaf ?? LEAF_COLORS[genome?.leafColor ?? sp?.defaultLeaf ?? 0];
  const fruit = art?.fruit ?? FRUIT_COLORS[genome?.fruitColor ?? sp?.defaultFruit ?? 0];
  const isHeritage = genome?.heritageTokenId !== undefined;
  const isSolana = sp?.originChain === "Solana" || genome?.originChain === "Solana";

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
      {(art ? art.traits : genome?.traits ?? []).includes("shimmering") && (
        <rect x="2" y="3" width="2" height="2" fill="#fde047" />
      )}
    </svg>
  );
}

export function PixelFruitIcon({
  art,
  mutation = null,
  size = 32,
}: {
  art: PlantArt;
  mutation?: MutationId | null;
  size?: number;
}) {
  const leaf = art.leaf;
  const fruit = art.fruit2 ?? art.fruit;
  const shape = art.shape;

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

      {mutation === "golden" && (
        <rect x="2" y="3" width="2" height="2" fill="#fde047" />
      )}
      {mutation === "starlit" && (
        <rect x="12" y="3" width="2" height="2" fill="#c084fc" />
      )}
      {mutation === "rainbow" && (
        <rect x="2" y="11" width="2" height="2" fill="#f472b6" />
      )}
    </svg>
  );
}
