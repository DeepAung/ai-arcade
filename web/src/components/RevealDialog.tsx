import React from "react";
import { X } from "lucide-react";
import { expressLine, lookName, type Registry } from "@/game/spec";
import { awaitsName, lineName, type CrossOutcome, type PlantPot } from "@/game/grove";
import { LineIcon, lineArt } from "./PixelArt";
import { SeedSummary } from "./PotSheet";
import { RareAura } from "./RareFx";
import { shortAddress } from "./ui";

/** What the player is looking at. `outcome` is null for a plant whose result was known from the start. */
export interface Reveal {
  lineId: string;
  outcome: CrossOutcome | null;
  /** The pot it still stands in, or null when only the name is missing. */
  potId: number | null;
}

/**
 * A crossed plant, opened: what came out, its name when this player is the First Finder, then the choice between
 * the fruit and the seed. Only one player can get the naming step: the line of everybody else comes with its
 * First Finder (`line.discoverer`), so two players who open the same cross at the same time never compete for a name.
 */
export function RevealDialog({
  reveal,
  plant,
  registry,
  names,
  onName,
  onHarvest,
  onKeepSeed,
  onClose,
}: {
  reveal: Reveal;
  plant: PlantPot | null;
  registry: Registry;
  /** The 3 names to pick from, null while they are being made. */
  names: string[] | null;
  onName: (name: string) => void;
  onHarvest: () => void;
  onKeepSeed: () => void;
  onClose: () => void;
}) {
  const line = registry.lines[reveal.lineId];
  const name = lineName(registry, line.id);
  const naming = awaitsName(line);
  const finder = line.discoverer ? shortAddress(line.discoverer) : "";
  const unnamed = Boolean(line.discoverer) && line.name === line.id;
  const parents = plant?.cross?.parents.map((id) => lineName(registry, id)).join(" × ");

  const { badge, title, text } = {
    new: { badge: "First Finder", title: naming ? "You found a new line!" : name, text: naming ? "Nobody has this line yet. Give it its name." : "You are the First Finder of this line." },
    taken: {
      badge: "Co-discoverer",
      title: unnamed ? "You found a line!" : `You found ${name}!`,
      text: unnamed
        ? `${finder} crossed this pair before you and is still choosing the name. It shows up here by itself. The plant is yours and the line is in your Codex.`
        : `${finder} crossed this pair before you and named it. The plant is yours and the line is in your Codex.`,
    },
    parent: { badge: "No new line", title: `It took after ${name}`, text: "This pair can still make a new line: cross it again to try." },
    known: { badge: "In your Codex", title: name, text: "This pair always gives this line now." },
  }[reveal.outcome ?? "known"];

  const glows = reveal.outcome === "new" || reveal.outcome === "taken";
  const icon = <LineIcon art={lineArt(line)} size={72} />;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/55 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="reveal-title" aria-describedby="reveal-text" className="panel fx-pop relative w-full max-w-md p-5">
        {!naming && (
          <button type="button" onClick={onClose} className="btn btn-sm btn-soft absolute right-3 top-3 !px-1.5" aria-label="Decide later">
            <X className="h-4 w-4" aria-hidden />
          </button>
        )}
        <div className="flex items-center gap-4 pr-8">
          {glows ? <RareAura tier={reveal.outcome === "new" ? "legendary" : "mythic"}>{icon}</RareAura> : icon}
          <div className="relative min-w-0">
            <span className="rounded-[3px] border border-gold bg-[#fdf0c4] px-1.5 font-pixel text-[10px] leading-4 text-amber-900">{badge}</span>
            <h2 id="reveal-title" className="mt-1 text-base font-extrabold">
              {title}
            </h2>
            <p className="text-[11px] text-ink-soft">
              {parents && `${parents} · `}
              {expressLine(line)
                .map((look, i) => lookName(i, look))
                .join(" · ")}
            </p>
          </div>
        </div>
        <p id="reveal-text" className={`relative text-xs ${glows ? "mt-8" : "mt-3"}`}>
          {text}
        </p>

        {naming ? (
          <div className="mt-3 space-y-2">
            <div className="text-[11px] font-semibold text-ink-soft">{names ? "Pick one. The name is permanent." : "Thinking of 3 names…"}</div>
            {names?.map((n) => (
              <button key={n} type="button" onClick={() => onName(n)} className="btn btn-soft w-full !justify-between !text-sm">
                <span>{n}</span>
                <span className="text-xs text-forest">Choose →</span>
              </button>
            ))}
          </div>
        ) : (
          plant && (
            <>
              <div className="tile mt-3 flex items-center gap-2.5 p-2">
                <SeedSummary seed={plant.seed} registry={registry} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button type="button" onClick={onHarvest} className="btn !h-auto flex-col !gap-0 py-2">
                  Harvest fruit
                  <span className="text-[10px] font-normal">10% chance of a seed back</span>
                </button>
                <button type="button" onClick={onKeepSeed} className="btn btn-forest !h-auto flex-col !gap-0 py-2">
                  Keep as seed
                  <span className="text-[10px] font-normal">1 seed to cross again, no fruit</span>
                </button>
              </div>
            </>
          )
        )}
      </div>
    </div>
  );
}
