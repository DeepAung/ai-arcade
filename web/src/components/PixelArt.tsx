"use client";

import React, { useEffect, useState } from "react";
import { FRUIT_COLORS, LEAF_COLORS, SPECIES_MAP } from "@/game/data";
import { FRUIT_ART, LEAF_ART, type Palette } from "@/game/linePalettes";
import type { SeedGenome } from "@/game/types";
import { lineArtUrl } from "@/lib/lineArt/look";
import { LOCI, expressLine, type LineDef, type Look, type MutationId, type Seed } from "@/game/spec";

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
  /** The AI picture of the line. The drawing below stays until it is loaded, and for good when there is none. */
  picture?: string;
}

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
    picture: lineArtUrl(line),
  };
}

/** Art of a plant = its line's looks (every plant of a line looks the same) + the seed's own traits. */
export function plantArt(seed: Seed, line: LineDef): PlantArt {
  return { ...lineArt(line), traits: seed.traits };
}

// One request per picture and page load, shared by every pot and list that shows the line.
const pictures = new Map<string, Promise<boolean>>();

function loadPicture(url: string): Promise<boolean> {
  let loading = pictures.get(url);
  if (!loading) {
    loading = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = url;
    });
    pictures.set(url, loading);
  }
  return loading;
}

/** The line's AI picture once it is loaded, else null. */
function usePicture(url: string | undefined): string | null {
  const [loaded, setLoaded] = useState<string | null>(null);
  useEffect(() => {
    if (!url) return;
    let mounted = true;
    void loadPicture(url).then((ok) => {
      if (mounted && ok) setLoaded(url);
    });
    return () => {
      mounted = false;
    };
  }, [url]);
  return loaded !== null && loaded === url ? url : null;
}

/** The line's AI picture for lists and dialogs; its seed icon until there is one. */
export function LineIcon({ art, size }: { art: PlantArt; size: number }) {
  const picture = usePicture(art.picture);
  if (!picture) return <PixelSeedIcon art={art} size={size} />;
  // Already a 64px pixel-art PNG with its own cache headers: next/image would only blur it.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={picture} alt="" width={size} height={size} className="fx-idle shrink-0 select-none [image-rendering:pixelated]" />;
}

interface PixelTreeProps {
  art?: PlantArt;
  progress: number; // 0..1
  mode: "empty" | "growing" | "ready";
  /** Pixel size, or a CSS length such as "100%" to fill the parent. */
  size?: number | string;
  /** Grey, unpurchased shelf pot. */
  locked?: boolean;
  /** A sealed cross: a shadow of a plant with a question mark, the same whatever grows inside. */
  sealed?: boolean;
}

const TERRACOTTA = { rim: "#c2653c", rimLight: "#e07a4f", body: "#9a4a2a", shine: "#b85a35", base: "#5c2a17" };
const SLATE_POT = { rim: "#6f6a66", rimLight: "#8b8580", body: "#56514d", shine: "#67615c", base: "#36322f" };

const SEALED: PlantArt = {
  leaf: { light: "#8d7bb8", main: "#5f4b8b", dark: "#3b2d5e" },
  fruit: { light: "#5f4b8b", main: "#5f4b8b", dark: "#3b2d5e" },
  canopy: "round",
  shape: "round",
  traits: [],
};

export function PixelTree({ art: grown, progress, mode, size = 112, locked = false, sealed = false }: PixelTreeProps) {
  const art = sealed ? SEALED : grown;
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
  const loaded = usePicture(grown?.picture); // a sealed plant asks for its picture too, so it is painted by the time it is opened
  const picture = sealed ? null : loaded;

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
        <circle cx="12" cy="11" r="9" fill={isShimmering ? "#f472b6" : "#a8a29e"} opacity={stage === "mature" ? 0.16 : 0.08} className="fx-halo" />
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
        <rect x="11" y="15" width="2" height="1" fill="#78523d" opacity="0.6" className="fx-crumb" />
      )}

      {/* Leaves coming off a ripe plant */}
      {stage === "mature" && (
        <>
          <rect x="7" y="10" width="1" height="1" fill={leaf.main} className="fx-leaf-fall" />
          <rect x="16" y="9" width="1" height="1" fill={(leafAlt ?? leaf).light} className="fx-leaf-fall fx-leaf-fall-late" />
        </>
      )}

      {/* The plant sways from the soil; it pops up at every growth stage (new key = the animation runs again) */}
      <g className="fx-sway">
      <g key={stage} className="fx-grow">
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

      {/* AI picture of the line: 64x64, its trunk ends at the bottom centre, so it stands in the soil. Young plants are smaller. */}
      {picture && (stage === "sapling" || stage === "mature") && (
        <image
          href={picture}
          x="3"
          y="-1.5"
          width="18"
          height="18"
          transform={stage === "sapling" ? "translate(12 16.5) scale(0.6) translate(-12 -16.5)" : undefined}
          style={{ imageRendering: "pixelated", filter: isAlbino ? "saturate(0.2) brightness(1.5)" : isGlowing ? `drop-shadow(0 0 1px ${fruitPal.light})` : undefined }}
        />
      )}

      {/* SAPLING */}
      {stage === "sapling" && !picture && (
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
      {stage === "mature" && !picture && (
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

        </>
      )}

      {sealed && (stage === "sapling" || stage === "mature") && (
        <g fill="#ffe27a" className="fx-blink" transform={stage === "sapling" ? "translate(0 2)" : undefined}>
          <rect x="10" y="5" width="4" height="1" />
          <rect x="13" y="6" width="1" height="2" />
          <rect x="11" y="7" width="2" height="1" />
          <rect x="11" y="8" width="1" height="1" />
          <rect x="11" y="10" width="1" height="1" />
        </g>
      )}

      {/* Trait overlays, the same on the drawing and on the picture */}
      {stage === "mature" && (
        <>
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
      </g>
      </g>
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
      className="fx-idle shrink-0 select-none"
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
      <rect x="6" y="5" width="2" height="2" fill={fruit.light} className="fx-glint" />
      <rect x="5" y="7" width="1" height="2" fill={fruit.light} />
      {/* Leaf crest */}
      <g className="fx-leaf">
        <rect x="9" y="2" width="3" height="2" fill={leaf.main} />
        <rect x="10" y="2" width="1" height="1" fill={leaf.light} />
      </g>
      {(art ? art.traits : genome?.traits ?? []).includes("shimmering") && (
        <rect x="2" y="3" width="2" height="2" fill="#fde047" className="fx-blink" />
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
      className="fx-idle shrink-0 select-none"
    >
      {/* Stem & leaf */}
      <rect x="7" y="2" width="2" height="2" fill="#7c4a2d" />
      <g className="fx-leaf">
        <rect x="9" y="2" width="3" height="2" fill={leaf.main} />
        <rect x="10" y="2" width="1" height="1" fill={leaf.light} />
      </g>

      {shape === "star" ? (
        <>
          <rect x="7" y="4" width="2" height="9" fill={fruit.main} />
          <rect x="3" y="7" width="10" height="2" fill={fruit.main} />
          <rect x="5" y="5" width="6" height="6" fill={fruit.main} />
          <rect x="6" y="6" width="2" height="2" fill={fruit.light} className="fx-glint" />
        </>
      ) : shape === "spiky" ? (
        <>
          <rect x="5" y="4" width="6" height="8" fill={fruit.main} />
          <rect x="4" y="6" width="8" height="4" fill={fruit.main} />
          <rect x="3" y="5" width="1" height="2" fill={fruit.dark} />
          <rect x="12" y="5" width="1" height="2" fill={fruit.dark} />
          <rect x="3" y="9" width="1" height="2" fill={fruit.dark} />
          <rect x="12" y="9" width="1" height="2" fill={fruit.dark} />
          <rect x="6" y="5" width="2" height="2" fill={fruit.light} className="fx-glint" />
        </>
      ) : shape === "pear" ? (
        <>
          <rect x="6" y="4" width="4" height="3" fill={fruit.main} />
          <rect x="5" y="7" width="6" height="4" fill={fruit.main} />
          <rect x="4" y="9" width="8" height="3" fill={fruit.dark} />
          <rect x="6" y="6" width="2" height="2" fill={fruit.light} className="fx-glint" />
        </>
      ) : (
        <>
          <rect x="5" y="4" width="6" height="2" fill={fruit.main} />
          <rect x="4" y="6" width="8" height="5" fill={fruit.main} />
          <rect x="5" y="11" width="6" height="2" fill={fruit.dark} />
          <rect x="5" y="6" width="2" height="2" fill={fruit.light} className="fx-glint" />
        </>
      )}

      {mutation === "golden" && (
        <rect x="2" y="3" width="2" height="2" fill="#fde047" className="fx-blink" />
      )}
      {mutation === "starlit" && (
        <rect x="12" y="3" width="2" height="2" fill="#c084fc" className="fx-blink" />
      )}
      {mutation === "rainbow" && (
        <rect x="2" y="11" width="2" height="2" fill="#f472b6" className="fx-blink" />
      )}
    </svg>
  );
}
