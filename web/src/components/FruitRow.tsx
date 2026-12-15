import React from "react";
import { MUTATIONS, QUALITIES, type MutationId, type QualityId, type Registry } from "@/game/spec";
import { lineName, type BasketFruit } from "@/game/grove";
import { PixelFruitIcon, lineArt } from "./PixelArt";
import { RareAura, rareCard } from "./RareFx";
import { TierBadge } from "./ui";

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

export function PixelCoin({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" shapeRendering="crispEdges" aria-hidden className="fx-coin shrink-0">
      <rect x="2" y="0" width="4" height="8" fill="#b88f1c" />
      <rect x="0" y="2" width="8" height="4" fill="#b88f1c" />
      <rect x="1" y="1" width="6" height="6" fill="#b88f1c" />
      <rect x="2" y="1" width="4" height="6" fill="#f4c542" />
      <rect x="1" y="2" width="6" height="4" fill="#f4c542" />
      <rect x="3" y="2" width="2" height="4" fill="#fbe08a" />
    </svg>
  );
}

/** One fruit: icon, line, tier, quality, weight, weather mutation and affixes. The caller adds the price or the trophy button. */
export function FruitRow({ fruit, registry, children }: { fruit: BasketFruit; registry: Registry; children?: React.ReactNode }) {
  const m = fruit.mutation ? mutationOf(fruit.mutation) : null;
  return (
    <div className={`tile flex items-center gap-2.5 p-2 ${rareCard(fruit.tier)}`}>
      <RareAura tier={fruit.tier}>
        <PixelFruitIcon art={lineArt(registry.lines[fruit.line])} mutation={fruit.mutation} size={32} />
      </RareAura>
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
          · {fruit.weightG.toLocaleString()} g
          {fruit.affixes.length > 0 && <span className="font-semibold text-amber-800"> · {fruit.affixes.join(", ")}</span>}
        </div>
      </div>
      {children}
    </div>
  );
}
