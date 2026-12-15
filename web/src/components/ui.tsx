import React from "react";
import { TIER_CONFIG } from "@/game/data";
import type { Tier } from "@/game/types";

export function formatRemaining(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const remS = s % 60;
  if (m < 60) return `${m}m ${remS}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}

/** Rarity badge: color is always paired with the tier name. */
export function TierBadge({ tier }: { tier: Tier }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-[3px] border px-1 font-pixel text-[9px] leading-[13px] ${TIER_CONFIG[tier].badgeClass}`}
    >
      {tier}
    </span>
  );
}

export function PanelHeading({
  icon,
  title,
  aside,
}: {
  icon?: React.ReactNode;
  title: string;
  aside?: React.ReactNode;
}) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-2">
      <h3 className="panel-title flex items-center gap-1.5">
        {icon}
        {title}
      </h3>
      {aside}
    </div>
  );
}
