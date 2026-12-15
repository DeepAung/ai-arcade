import { suggestLineNames } from "@/game/grove";
import { SIGNATURE_PARTS, TRAIT_MAP, expressLine, lookName, type LineDef, type Registry } from "@/game/spec";

/** The 3 names the discoverer of `line` picks from: AI ideas when the route has an API key, else names from its looks. */
export async function lineNameChoices(registry: Registry, line: LineDef): Promise<string[]> {
  let ai: string[] = [];
  try {
    const res = await fetch("/api/name-cultivar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        parents: line.parents?.map((id) => registry.lines[id]?.name ?? id),
        looks: expressLine(line).map((look, locus) => lookName(locus, look)),
        signature: line.signaturePart === null ? null : SIGNATURE_PARTS[line.signaturePart],
        affinity: line.signatureTraits.map((t) => TRAIT_MAP[t]?.name ?? t),
      }),
      signal: AbortSignal.timeout(8000),
    });
    const names: unknown = res.ok ? (await res.json()).names : [];
    if (Array.isArray(names)) ai = names.map(String);
  } catch {
    // Offline or too slow: the local names below are enough.
  }
  return suggestLineNames(registry, line, ai);
}
