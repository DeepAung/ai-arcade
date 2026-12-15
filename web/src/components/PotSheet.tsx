import React, { useState } from "react";
import { X } from "lucide-react";
import { BUFFS, DEFAULT_PARAMS, TRAIT_MAP, harvestCycles, isSeedConsumed, recipeLine, type BuffId, type Registry, type Seed } from "@/game/spec";
import { lineName, openRegistry, type GroveState } from "@/game/grove";
import { PixelSeedIcon, plantArt } from "./PixelArt";

/** Icon, line name and genes of one seed. */
export function SeedSummary({ seed, registry }: { seed: Seed; registry: Registry }) {
  const starter = Boolean(seed.starter);
  const rounds = harvestCycles(seed.traits);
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
          <span>· {starter ? "never used up" : `${rounds} harvest${rounds === 1 ? "" : "s"}, then used up`}</span>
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

/** What this pair will give, from the rules: a known pair is certain, a new one draws. */
function outcomeNote(grove: GroveState, a: Seed, b: Seed, taken: boolean): string {
  const registry = openRegistry(grove.registry);
  const known = recipeLine(registry, a.line, b.line);
  if (known) return `Known pair: always ${lineName(registry, known.id)}`;
  if (a.line === b.line) return `Same line: ${lineName(registry, a.line)} again, with new V/B/L`;
  const growing = grove.pots.some((p) => p.plant?.cross?.sealed && [...p.plant.cross.parents].sort().join() === [a.line, b.line].sort().join());
  if (growing) return "This pair already grows in another pot: open that one to see if it made a new line";
  if (taken) return "Another player found a line with this pair: you get the same line";
  return `New pair: ${DEFAULT_PARAMS.pDiscPermille / 10}% a brand-new line, else one parent's line. You see it when it is ripe`;
}

/** The sheet of an empty pot: plant one seed as it is, or cross two. Mount it with a key per pot, so every pot starts fresh. */
export function PotSheet({
  potId,
  grove,
  isTaken,
  onPlant,
  onCross,
  onClose,
}: {
  potId: number;
  grove: GroveState;
  /** Another player already has a line for this pair on chain. */
  isTaken: (lineA: string, lineB: string) => boolean;
  onPlant: (seedId: number, buffs: BuffId[]) => void;
  onCross: (seedIds: readonly [number, number], buffs: BuffId[]) => void;
  onClose: () => void;
}) {
  const [crossing, setCrossing] = useState(false);
  const [picks, setPicks] = useState<number[]>([]);
  const [buffs, setBuffs] = useState<BuffId[]>([]);
  const registry = openRegistry(grove.registry);
  const seedOf = (id: number | undefined) => grove.seeds.find((s) => s.id === id)?.seed;
  const [a, b] = [seedOf(picks[0]), seedOf(picks[1])];
  const twice = a !== undefined && picks[0] === picks[1] && isSeedConsumed(a);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/45 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pot-sheet-title"
        className="panel fx-pop flex max-h-[85dvh] w-full max-w-md flex-col !rounded-b-none p-4 sm:!rounded-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2 flex items-center justify-between">
          <h2 id="pot-sheet-title" className="panel-title !text-sm">
            Pot #{potId + 1}
          </h2>
          <button type="button" onClick={onClose} className="btn btn-sm btn-soft !px-1.5" aria-label="Close">
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <div className="mb-2 grid grid-cols-2 gap-1.5" role="group" aria-label="What to put in the pot">
          {[false, true].map((two) => (
            <button key={String(two)} type="button" aria-pressed={crossing === two} onClick={() => setCrossing(two)} className={`btn btn-sm ${crossing === two ? "btn-gold" : "btn-soft"}`}>
              {two ? "Cross 2 seeds" : "Plant 1 seed"}
            </button>
          ))}
        </div>

        {crossing ? (
          <>
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
              {[a, b].map((seed, i) => (
                <React.Fragment key={i}>
                  {i === 1 && (
                    <span className="font-pixel text-lg text-wood" aria-hidden>
                      ×
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={!seed}
                    onClick={() => setPicks(picks.filter((_, k) => k !== i))}
                    title={seed ? "Tap to clear" : undefined}
                    className={`tile flex min-h-[72px] flex-col items-center justify-center gap-0.5 p-1.5 text-center ${seed ? "!border-leaf bg-lime-50" : "border-dashed"}`}
                  >
                    {seed ? (
                      <>
                        <PixelSeedIcon art={plantArt(seed, registry.lines[seed.line])} size={32} />
                        <span className="line-clamp-1 text-xs font-bold">{lineName(registry, seed.line)}</span>
                      </>
                    ) : (
                      <span className="text-[11px] text-ink-soft">Pick a seed below</span>
                    )}
                  </button>
                </React.Fragment>
              ))}
            </div>
            <p className="my-2 min-h-8 text-xs text-ink-soft" aria-live="polite">
              {twice
                ? "One bred seed cannot be both parents (a starter can)."
                : a && b
                ? `${outcomeNote(grove, a, b, isTaken(a.line, b.line))}.`
                : "A starter stays in the bag. A bred seed is used up."}
            </p>
            <button type="button" disabled={!a || !b || twice} onClick={() => onCross([picks[0], picks[1]], buffs)} className="btn mb-3 w-full !min-h-10">
              {a && b && !twice ? `Cross ${lineName(registry, a.line)} × ${lineName(registry, b.line)}` : "Pick 2 seeds"}
            </button>
          </>
        ) : (
          <p className="mb-3 text-xs text-ink-soft">A starter stays in the bag. A bred seed becomes the plant and is used up with it.</p>
        )}

        {BUFFS.some((x) => grove.buffs[x.id] > 0) && (
          <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Buffs for this plant">
            {BUFFS.filter((x) => grove.buffs[x.id] > 0).map((x) => {
              const on = buffs.includes(x.id);
              return (
                <button
                  key={x.id}
                  type="button"
                  aria-pressed={on}
                  title={x.effect}
                  onClick={() => setBuffs(on ? buffs.filter((id) => id !== x.id) : [...buffs, x.id])}
                  className={`btn btn-sm ${on ? "btn-gold" : "btn-soft"}`}
                >
                  {x.name} ×{grove.buffs[x.id]}
                </button>
              );
            })}
          </div>
        )}

        <div className="min-h-0 space-y-1.5 overflow-y-auto">
          {grove.seeds.map((owned) => {
            const uses = crossing ? picks.filter((id) => id === owned.id).length : 0;
            return (
              <button
                key={owned.id}
                type="button"
                aria-pressed={crossing ? uses > 0 : undefined}
                onClick={() => (crossing ? setPicks(picks.length < 2 ? [...picks, owned.id] : [owned.id]) : onPlant(owned.id, buffs))}
                className={`tile flex w-full items-center gap-2.5 p-2 text-left transition hover:border-leaf ${uses > 0 ? "!border-leaf bg-lime-50" : ""}`}
              >
                <SeedSummary seed={owned.seed} registry={registry} />
                {!crossing && <span className="btn btn-sm btn-forest pointer-events-none shrink-0">Plant</span>}
                {uses > 0 && <span className="rounded-[3px] bg-forest px-1.5 font-pixel text-[10px] leading-4 text-white">{uses === 2 ? "A+B" : picks[0] === owned.id ? "A" : "B"}</span>}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

