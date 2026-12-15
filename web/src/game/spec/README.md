# Pixel Grove spec logic (`web/src/game/spec/`)

Pure TypeScript for Block 1 (breeding) and Block 2 (harvest). No React, no network. It is meant to move into the
contract later, so every number is an integer and every random draw comes from **one 256-bit reveal** (`r`).

```ts
import { ... } from "@/game/spec";
```

The exports below are stable. Pass `r` as a `bigint` (a Durian Entropy reveal on KUB Mainnet, any 256-bit number in tests).

## The flow in one picture

```
makeSeed(line) ──┐
                 ├─ breed(a, b, r, registry) ─► { child, outcome, newLine }   (one reveal per breed)
makeSeed(line) ──┘            └─ newLine? ─► registerLine(registry, newLine)  (the discovered-line list)

plant ─► growSeconds(seed, r, getDemoSpeed())     (one reveal when planting)
ripe  ─► harvest(seed, r, weatherHours, registry) (one reveal per harvest, repeat for each cycle)
draw  ─► expressSeed(seed) + LOCI + TRAITS        (what to paint)
```

## Types

| Type | What it is |
| --- | --- |
| `Seed` | A seed and a plant (same thing): `{ line, depth, parents, alleles, genes: {V,B,L}, traits }`. `alleles` has 5 pairs (hidden), each number indexes `LOCI[i].alleles`. |
| `LineDef` | A line: `id`, `name`, `isBase`, `depth`, `parents`, `mu`, `h2` (permille), `signatureTraits`, `w0g`. |
| `Registry` | `{ lines }`: base lines plus every discovered line. Make one with `baseRegistry()`. Never mutate it. |
| `Look` | One expressed locus: `{ allele }`, or `{ allele, second }` for two-tone leaf or fruit colour. |
| `Fruit` | `{ tier, quality, weightG, mutation, price }`. |
| `HarvestResult` | `{ fruits, seedReturned, cycles }`. |
| `WeatherHours` | Hours spent in each condition while growing, e.g. `{ wet: 6, golden: 1 }`. Rainbow counts events. |

## Functions

**Make a starting seed** (8 base lines: apple, pear, plum, pine_berry, fig, lemon, peach, moon_lychee)
```ts
import { BASE_LINES, baseRegistry, makeSeed } from "@/game/spec";
const registry = baseRegistry();
const apple = makeSeed(BASE_LINES.find((l) => l.id === "apple")!);
```

**Breed** two seeds with one reveal. It does not change `registry`; save a discovery yourself.
```ts
import { breed, registerLine } from "@/game/spec";
const { child, outcome, newLine } = breed(apple, fig, r, registry);
// outcome: "same" | "discovered" | "known" | "parentA" | "parentB"
const nextRegistry = newLine ? registerLine(registry, newLine) : registry;
```
The recipe of a pair is the line id `pairLineId(a.line, b.line)`, e.g. `"(apple+fig)"`, in either order.

**Grow time** in seconds. Roll `r` when planting; show the countdown at once.
```ts
import { growSeconds, getDemoSpeed } from "@/game/spec";
const seconds = growSeconds(child, r, getDemoSpeed()); // ?demo=60 or NEXT_PUBLIC_DEMO_SPEED=60 makes it 60x faster
```

**Harvest** one cycle (a plant gives `cycles` of them: 1, 2 for Perennial, 3 for Evergreen).
```ts
import { harvest } from "@/game/spec";
const { fruits, seedReturned, cycles } = harvest(child, r, { wet: 6 }, registry);
fruits.forEach((f) => console.log(f.tier, f.quality, f.weightG, f.mutation, f.price));
```

**Cultivar code** (for the Codex: line + 5 visible looks + traits; hidden alleles are not part of it)
```ts
import { cultivarCode } from "@/game/spec";
cultivarCode(apple); // "apple|round.leaf.round.red.plain|"
```

**Looks to draw** (what the plant shows)
```ts
import { expressSeed, lookName, LOCI } from "@/game/spec";
const looks = expressSeed(child); // 5 Look, order = LOCI: tree, leaf, fruitShape, fruitColor, pattern
const leaf = looks[1];            // { allele: 2, second: 3 } means two-tone: main colour, then highlight
LOCI[1].alleles[leaf.allele].id;  // "lime"  (ids are stable: use them as sprite and palette keys)
lookName(1, leaf);                // "Lime/Olive"
child.traits;                     // trait ids, see TRAITS / TRAIT_MAP for name, rarity, cycles
```
`LOCI[i].alleles[k]` has `{ id, name, dom }`. The visual palette is yours: key it by allele id.

**Other useful bits**: `TRAITS`, `TRAIT_MAP`, `TIERS`, `QUALITIES`, `MUTATIONS`, `harvestCycles(traits)`, `fruitCount(B)`,
`resolveDemoSpeed(search, env)` (pure, for tests).

## Config (`config.ts`, one object: `DEFAULT_PARAMS`)

Every function takes an optional last `params` argument. Change numbers there, not in the code.
- Tier climb chance `tierStepPermille` (q = 0.30 per step, the last step is Mythic, so Mythic is 0.243%) and tier prices `tierBasePrices`.
  Default prices: Common 5, Uncommon 12, Rare 40, Epic 200, Legendary 900, Mythic 1,600 (option B). The first spec draft is `SPEC_V1_TIER_PRICES`.
- `pDiscPermille` 400, `pKnownPermille` 900, `mutationPermille` 10, `newTraitPermille` 30, quality odds, weight spread, mutation rates.

## Decisions where the spec was open

1. **Demo speed** divides the time (`60` = 60x faster), minimum 1 second. The URL `?demo=N` beats `NEXT_PUBLIC_DEMO_SPEED`.
2. **Allele order** inside each locus is sorted D, I, R, then spec table order (the spec lists leaf and fruit colours in two columns). The **lower index is the tie-break winner** and the **main colour** in two-tone.
3. **Tier prices** are in config (see above), not in `TIERS`.
4. **W0 in the price**: price uses `W / W0` of the plant's own line, so the "average fruit worth ~32 coins" holds for every line.
5. **Wet/Frozen/Golden/Starlit** use whole hours (rounded down); **Rainbow** takes the number of events. A trait that boosts a mutation doubles its per-hour rate.
6. **Bred line ids** are `"(a+b)"` of the sorted parent line ids (unique, same in either order). The AI name is stored separately in `LineDef.name`.
7. **New line W0** = mean of the parents' W0 x 0.9..1.1. **Signature part** = one of 16, from a draw (spec says pair hash; a draw from the same reveal keeps it contract friendly).
8. **Left out today**: affixes, buffs, the golden harvest window (no late-harvest quality penalty), first-discoverer claims (that is contract state), Block 4 selling.
9. **Seed return**: one roll per harvest cycle (`seedReturned`): base lines 100%, bred lines 10%.

## Porting to Solidity

See the salt table at the top of `rng.ts`. `pick(r, salt, max)` is `EntropyLib.pick` byte for byte (tested with outputs of the real contract).
Normal and log-normal use one `pick(r, salt, 2^192)` cut into twelve 16-bit chunks (Irwin-Hall), and `expFp` is integer-only.
Everything is `floor` or round-half-up integer maths; mirror `floorDiv` and `roundDiv` with `int256`.

## Tests

`pnpm test` (Node's built-in runner, no extra packages). The tests use fixed reveals, so results do not change between runs.
