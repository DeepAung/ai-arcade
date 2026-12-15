import React from "react";
import { lineName, type BasketFruit } from "@/game/grove";
import type { Registry, TierId } from "@/game/spec";
import { PixelFruitIcon, lineArt } from "./PixelArt";

// The one Legendary / Mythic effect, for every line (requirements, section 4): an overlay on the fruit, so no line
// needs its own art. The pictures are sprite sheets (assets/fx, drawn by scripts/make-fx-sheets.mjs) that globals.css
// plays (.fx-*). Other tiers get nothing.

export const isShowpiece = (tier: TierId): tier is "legendary" | "mythic" => tier === "legendary" || tier === "mythic";

/** Class of a card or row that holds a Legendary or Mythic fruit: a glowing frame with a light running over it. */
export const rareCard = (tier: TierId): string => (isShowpiece(tier) ? `fx-card fx-${tier}` : "");

/** Plays the aura behind an icon and its sparks in front, at twice the icon's size: a 32px icon shows the sheet 1:1. */
export function RareAura({ tier, children }: { tier: TierId; children: React.ReactNode }) {
  if (!isShowpiece(tier)) return <>{children}</>;
  return (
    <span className={`fx-aura fx-${tier}`}>
      <span className="fx-icon">{children}</span>
    </span>
  );
}

/** Full-screen moment for a Legendary or Mythic fruit. Never blocks a click; the toast says the same in words. */
export function RareReveal({ fruit, registry }: { fruit: BasketFruit; registry: Registry }) {
  return (
    <div className={`fx-reveal fx-${fruit.tier}`} aria-hidden>
      <div className="fx-reveal-rays" />
      {Array.from({ length: 18 }, (_, i) => (
        <i key={i} className="fx-confetti" style={{ "--a": `${i * 20}deg`, "--d": `${(i % 3) * 90}ms` } as React.CSSProperties} />
      ))}
      <div className="fx-reveal-burst" />
      <div className="fx-reveal-fruit">
        <RareAura tier={fruit.tier}>
          <PixelFruitIcon art={lineArt(registry.lines[fruit.line])} mutation={fruit.mutation} size={128} />
        </RareAura>
        <div className="fx-reveal-words">
          <div className="fx-reveal-title">{fruit.tier}!</div>
          <div className="fx-reveal-name">{lineName(registry, fruit.line)}</div>
        </div>
      </div>
    </div>
  );
}
