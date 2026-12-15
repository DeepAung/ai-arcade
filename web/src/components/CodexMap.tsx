import React, { useState } from "react";
import { Crown, Map as MapIcon } from "lucide-react";
import { SIGNATURE_PARTS, TRAIT_MAP, expressLine, lookName } from "@/game/spec";
import { pathTo, type ExploreMap, type ExploreNode } from "@/game/explore";
import { LineIcon, lineArt } from "./PixelArt";
import { PanelHeading } from "./ui";

// Map geometry in px.
const NODE_W = 88;
const NODE_H = 58;
const COLUMN = 132;
const ROW = 68;

const short = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;

function founderText(n: ExploreNode): string {
  switch (n.founder) {
    case "base":
      return "Base line, open to everyone";
    case "confirmed":
      return "You are the First Finder";
    case "reserved":
      return "First Finder reserved: harvest it once to confirm";
    case "other":
      return `${n.explored ? "Explored" : "Not explored by you"} · First Finder ${n.finder ? short(n.finder) : "is someone else"}`;
  }
}

/**
 * The Codex as a map, left to right by generation: each line the player bred, joined to its two parents. Tapping a
 * line lights up the path that unlocked it and shows what it was crossed from.
 */
export function CodexMap({ map }: { map: ExploreMap }) {
  const [picked, setPicked] = useState<string | null>(null);
  const all = [...map.nodes.values()];
  const bred = all.filter((n) => n.parents && n.explored);
  const selected = picked !== null ? map.nodes.get(picked) : undefined;
  const path = selected ? pathTo(map, selected.key) : null;
  const founded = bred.filter((n) => n.founder === "confirmed").length;

  const link = (key: string) => {
    const n = map.nodes.get(key);
    return (
      n && (
        <button key={key} type="button" onClick={() => setPicked(key)} className="btn btn-sm btn-soft !px-1.5 text-[11px]">
          <LineIcon art={lineArt(n.line)} size={18} />
          {n.name}
        </button>
      )
    );
  };

  return (
    <div className="panel p-3">
      <PanelHeading
        icon={<MapIcon className="h-4 w-4" aria-hidden />}
        title="Codex: exploration"
        aside={
          <span className="text-[11px] text-ink-soft">
            {bred.length} explored · founder of {founded}
          </span>
        }
      />

      <div className="tile sticky top-[53px] z-10 mb-3 max-h-[45dvh] overflow-y-auto p-2.5 text-[11px] shadow-[0_3px_0_rgb(74_52_38/0.15)] lg:top-[112px]" aria-live="polite">
        {selected ? (
          <div key={selected.key} className="fx-enter flex items-start gap-2.5">
            <LineIcon art={lineArt(selected.line)} size={60} />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-bold">
                {selected.name}
                <span className="rounded-[3px] border border-gold bg-gold/30 px-1 font-pixel text-[9px] leading-[13px] text-amber-900">Gen {selected.line.depth}</span>
              </div>
              {selected.parents && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-ink-soft">Crossed from</span>
                  {link(selected.parents[0])}
                  <span aria-hidden>×</span>
                  {link(selected.parents[1])}
                </div>
              )}
              <div className="flex items-center gap-1 font-semibold text-amber-900">
                {selected.founder === "confirmed" && <Crown className="h-3 w-3 shrink-0" aria-hidden />}
                {founderText(selected)}
                {selected.chainName && ` · named “${selected.chainName}” on KUB`}
              </div>
              <div className="text-ink-soft">
                {expressLine(selected.line)
                  .map((look, i) => lookName(i, look))
                  .join(" · ")}
                {selected.line.signaturePart !== null && ` · ${SIGNATURE_PARTS[selected.line.signaturePart]}`}
              </div>
              {selected.line.signatureTraits.length > 0 && (
                <div className="text-ink-soft">Likely traits: {selected.line.signatureTraits.map((t) => TRAIT_MAP[t]?.name ?? t).join(", ")}</div>
              )}
              {selected.children.length > 0 && (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="text-ink-soft">Led to</span>
                  {selected.children.map(link)}
                </div>
              )}
            </div>
          </div>
        ) : (
          <span className="text-ink-soft">
            {bred.length > 0 ? "Tap a plant to see its path and what it was crossed from." : "Breed two different lines to open your first path. Tap a plant to see more about it."}
          </span>
        )}
      </div>

      <div className="overflow-x-auto pb-2" role="group" aria-label="Exploration map, left to right by generation">
        <div className="relative" style={{ width: (map.columns - 1) * COLUMN + NODE_W + 4, height: map.rows * ROW }}>
          <svg className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden>
            {/* Lit paths last, so they lie on top. */}
            {all
              .flatMap((n) => (n.parents ?? []).map((p) => ({ from: map.nodes.get(p)!, to: n, lit: path?.has(n.key) ?? false })))
              .sort((a, b) => Number(a.lit) - Number(b.lit))
              .map(({ from, to, lit }) => {
                const [x1, y1] = [from.column * COLUMN + NODE_W, from.row * ROW + NODE_H / 2];
                const [x2, y2] = [to.column * COLUMN + 2, to.row * ROW + NODE_H / 2];
                const bend = Math.min(60, (x2 - x1) / 1.5);
                const d = `M${x1} ${y1} C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`;
                return (
                  <g key={`${from.key}>${to.key}${lit ? `:${selected?.key}` : ""}`} fill="none">
                    <path
                      d={d}
                      pathLength={1}
                      className={lit ? "fx-draw" : undefined}
                      style={{ animationDelay: `${from.column * 220}ms` }}
                      stroke={lit ? "#f39a38" : "#9b6744"}
                      strokeWidth={lit ? 4 : 2}
                      opacity={lit ? 1 : path ? 0.2 : 0.45}
                    />
                    {lit && <path d={d} className="fx-flow" stroke="#fff3b0" strokeWidth={2} />}
                  </g>
                );
              })}
          </svg>
          {all.map((n) => (
            <button
              key={n.key}
              type="button"
              aria-pressed={n.key === selected?.key}
              aria-label={`${n.name}, generation ${n.line.depth}. ${founderText(n)}`}
              onClick={() => setPicked(n.key === picked ? null : n.key)}
              style={{ left: n.column * COLUMN + 2, top: n.row * ROW, width: NODE_W, height: NODE_H, animationDelay: `${n.column * 120 + n.row * 25}ms` }}
              className={`tile fx-node absolute flex flex-col items-center justify-center transition hover:border-leaf focus-visible:outline-3 focus-visible:outline-sky ${
                n.founder === "confirmed" ? "!border-gold bg-[#fdf6d8]" : ""
              } ${n.explored ? "" : "border-dashed grayscale"} ${n.key === selected?.key ? "!border-harvest-dark bg-[#fdf0c4]" : ""} ${
                path && !path.has(n.key) ? "opacity-45" : ""
              }`}
            >
              <LineIcon art={lineArt(n.line)} size={34} />
              <span className="w-full truncate px-1 text-center text-[10px] font-bold leading-tight">{n.name}</span>
              {(n.founder === "confirmed" || n.founder === "reserved") && (
                <Crown className={`absolute right-1 top-1 h-3.5 w-3.5 ${n.founder === "confirmed" ? "fx-twinkle fill-gold text-[#b88f1c]" : "text-ink-soft/50"}`} aria-hidden />
              )}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-1 text-[11px] text-ink-soft">
        <Crown className="inline h-3 w-3 fill-gold text-[#b88f1c]" aria-hidden /> First Finder · a line someone found before you on KUB still counts as explored.
      </p>
    </div>
  );
}
