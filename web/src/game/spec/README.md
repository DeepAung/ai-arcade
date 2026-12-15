# Pixel Grove spec logic (`web/src/game/spec/`)

Pure TypeScript for Blocks 1-2 of `docs/PIXEL_GROVE_REQUIREMENTS.md` (the single source of truth; it replaces
`docs/Pixel_Grove___Block_12__2.md`): breeding, grow time, harvest, prices. No React, no network. "Roll on chain, compute in browser": the contract stores one 256-bit `rng` per roll
(`rngOf(rollId)`) and settles the breed verdict; this module recomputes everything else from that number, so
anyone can check it.

```ts
import { ... } from "@/game/spec";
```

**Node 22.x** runs the tests (TypeScript type stripping needs 22.18 or later; `web/package.json` `engines` pins `22.x`
so hosting does not jump to a newer major).

## The flow in one picture

```
chain: game.lines(id) ─► lineFromChain ─► registry   (looks belong to the LINE, fixed at discovery)
chain: nft.getSeed(id) ─► seedFromChain(s, registry) (a plant = line + V/B/L + up to 2 traits)

breed(a, b, rngOf(roll), registry, params, { line, known })  ─► { child, outcome, newLine }
      └─ verdict from BreedResolved: the chain decides known/new; the module never re-derives it
plant ─► growSeconds(seed, rngOf(seed.rollId), demoSpeed, buffs)
ripe  ─► harvest(seed, rngOf(harvestRoll), weatherNow, registry, { buffs, late }) ─► fruits (+ seedReturned for bred plants)
draw  ─► expressSeed(seed, registry) = expressLine(line)
```

## Types

| Type | What it is |
| --- | --- |
| `LineDef` | A line: `id`, `name`, `isBase`, `depth`, `parents` (sorted), `alleles` (5 pairs: the line's looks), `mu`, `h2` (permille), `signatureTraits`, `w0g`, `signaturePart` (index into `SIGNATURE_PARTS`, null on base lines), `chainId`, `discoverer`, `finderConfirmed`. |
| `Seed` | A seed and a plant (same thing): `{ line, depth, parents, genes: {V,B,L}, traits, starter?, chain? }`. No alleles: looks come from the line. `traits` keep the chain slot order (trait1, trait2). `starter` is true only for a starting seed. |
| `Registry` | `{ lines }`: base lines plus every discovered line. `baseRegistry()` or `registryFromChain(...)`. Never mutate it. |
| `BreedVerdict` | `{ line, known }` from the chain's `BreedResolved` event (`line` as a registry id, see `chainLineKey`). |
| `HarvestWeather` | Weather active at harvest: `{ wet, frozen, golden, starlit }` booleans, plus `rainbow` = rainbow events seen while growing. |
| `HarvestCare` | `{ buffs, late }`: the buffs on the plant, and whether it is picked after the best window. |
| `Fruit` | `{ line, tier, quality, weightG, mutation, affixes, price }`. |
| `HarvestResult` | `{ fruits, seedReturned, cycles }`. |

## Functions

**Load from the chain**
```ts
import { registryFromChain, seedFromChain, chainLineKey } from "@/game/spec";
const registry = registryFromChain(ids.map((id) => [id, await game.lines(id)] as const)); // ids 1..lineCount-1
const plant = seedFromChain(await nft.getSeed(tokenId), registry, tokenId);
```
Chain line ids 1..8 are the base slugs (`apple` ... `moon_lychee`); later ids are `"line-<n>"`. Trait ids 1..22 follow
`TRAITS` order (`traitFromChain`, `traitToChain`). Genotypes unpack with `alleleOf(genotype, locus, side)` / `decodeGenotype`.

**Breed** with one reveal and the chain's verdict. It does not change `registry`; store `newLine` with `registerLine`
(which never overwrites a registered line or recipe), or reload the line from the chain.
```ts
import { breed, registerLine } from "@/game/spec";
const { child, outcome, newLine } = breed(a, b, rng, registry, undefined, { line: chainLineKey(ev.line), known: ev.known });
// outcome: "same" | "discovered" | "known" | "parentA" | "parentB"
```
Without a verdict (offline demo, tests) the rules decide locally: same line 100%; known recipe 100% that line
(p_known = 1.0, no draw); new pair 40% new line, else 50/50 a parent line. Offline line ids are `"(a+b)"`.

**Starting seeds**: `makeSeed(baseLine)` = centre genes + the line's FIRST signature trait, marked `starter`. They are
never used up (`baseSeedsReusable`, `isSeedConsumed(seed)`). Every other seed is: a bred child is used up when bred
again and has normal harvest cycles, also when it falls back to a base line. On chain a starting seed is a seed whose
two parent ids are 0; `seedFromChain` sets `starter` from that, so always build plants with it.

**Grow time** in seconds; every round of a plant takes the same T.
```ts
import { growSeconds, harvestWindowSeconds, getInitialDemoSpeed, getDemoSpeed } from "@/game/spec";
const [speed, setSpeed] = useState(getInitialDemoSpeed); // render-safe (env only)
useEffect(() => setSpeed(getDemoSpeed()), []);           // ?demo=N read after mount: no hydration mismatch
const seconds = growSeconds(plant, rngOfSeedRoll, speed, ["growth_tonic"]);
const best = harvestWindowSeconds(seconds);             // max(20% of T, 180 min); later = quality -1
```

**Harvest** one cycle (1, Perennial 2, Evergreen 3). Then the pot is empty; a starting seed is still in the bag to
plant again (`harvestsLeft(seed)` is the chain's view of the seed: unlimited for starting seeds).
```ts
import { harvest } from "@/game/spec";
const { fruits, seedReturned } = harvest(plant, rng, { wet: true, rainbow: 1 }, registry, { buffs: ["bloom_feed"], late: false });
```
Mutations roll **per fruit at harvest** from the weather active then: Wet 15% (x2), Frozen 10% (x3), Golden 5% (x5),
Starlit 3% (x10); Rainbow 5% per rainbow event seen while growing (x25). A boosting trait (Dewy, Crystal veins,
Glowing fruit, Shimmering) doubles its chance. Several hits: the highest multiplier wins. Any plant that is not from a
starting seed returns a seed 10% per harvest.

**Affixes** (`rollAffixes`): 25% per trait per fruit (35% with Lucky Charm). A complete trait pair (`COMBOS`) first has a
10% chance of its pair affix, which replaces both single ones. The 2 highest are kept, total bonus at most +150%.

**Buffs** (`BUFFS`): Growth Tonic (T x0.8), Bloom Feed (+1 fruit), Rich Compost (+10% quality step), Lucky Charm. They go
on a plant when it is planted and last until the pot is empty. The chain does not know them.

**Looks and Codex**: `expressLine(line)` / `expressSeed(seed, registry)` (5 `Look`s: tree, leaf, fruitShape,
fruitColor, pattern), `lookName`, `lookCode(line)`. `cultivarCode(seed)` = `line|sorted traits`. The Codex counts lines.

**Prices**: `fruitPrice`, `sellOptions`, `auctionSettlement`, `seedPrice` (`economy.ts`: merchant cap 16,000,
Codex trophy, auction fee).

**Goals: daily order board** (off chain, same board for everyone each day)
```ts
import { dayIndex, dailyOrders, fillOrder } from "@/game/spec";
const today = dayIndex(Date.now());          // Bangkok day by default (tz offset is the 2nd argument)
const orders = dailyOrders(today);           // 3-5 orders: line, minTier, minQuality, count, reward (2-3x merchantValue)
const fill = fillOrder(orders[0], myFruits); // { complete, use: fruit indices (cheapest first), missing }
```
Better fruit counts (tier and quality are minimums). Pass `{ lines }` to ask for discovered lines too. Track which
order ids are done in UI state; the board itself is recomputed from the day.

**Goals: daily login streak**
```ts
import { claimStreak, streakStatus, NEW_STREAK } from "@/game/spec";
const { state, reward, reset } = claimStreak(saved ?? NEW_STREAK, dayIndex(Date.now())); // reward null = already claimed
```
Days 1-7: 5, 5, 10, 10, 10, 10, then 30 coins + a Bloom Feed; the week repeats. Missing a day resets to day 1.
A full week is worth 120 (Bloom Feed at shop price 40), under two base harvests (~130).

## Config (`config.ts`, one object: `DEFAULT_PARAMS`)

Every function takes an optional last `params` argument. Values marked `[chain]` are hardcoded in the contract:
change both or the browser and chain disagree. Main ones: `pDiscPermille` 400, `mutationPermille` 10 (per allele, new
lines only), `newTraitPermille` 30, `rarityWeights` 60/30/9/1 (draw max = their sum), `bredSeedReturnPct` 10,
`mutationRatePpm`, `baseSeedsReusable`, tier odds and prices.

## Decisions where the spec was open

1. **Parent order**: the contract draws in the call order of `breed(seedA, seedB)` (allele side, trait slots,
   fallback parent), so this module does too, to stay bit-exact. Anything order-free in meaning is canonical: the
   recipe key and a new line's parents are sorted, `cultivarCode` sorts traits, harvest and cycles ignore trait
   order. Full canonical draws would need a contract change; the rng is unknown when calling, so order is no exploit.
2. **Discovery mutation** is 1% per allele (as the contract), not per locus.
3. **Rainbow** is rolled per fruit like the other mutations (spec property table); `rainbow` counts events.
4. **First Finder** is reserved at the breed. The browser grove confirms it when the player opens the ripe cross
   (`openPot` in `grove.ts`); the contract still confirms it at the finder's first harvest of the line. On chain, players
   who get the line from its recipe before that are co-discoverers (`coDiscoverer`).
5. **Codex trophy** is once per fruit claim today; `TODO(spec)` in `economy.ts` if it should be once per LINE.
6. **Demo speed** divides the time (min 1 second); `?demo=N` beats `NEXT_PUBLIC_DEMO_SPEED`.
7. **Allele order** inside a locus is D, I, R; the lower index wins ties and is the main colour in two-tone.
8. **Starting seed is a property of the seed, never of its line** (team decision 15 Dec; spec rev 2 "bred seeds are
   used up"). A fallback child on a base line is used up, has normal cycles and the 10% seed return. The contract
   marks a starting seed by its two parent ids being 0; this module by `starter`.
9. **Late harvest** lowers quality after the L and Rich Compost step. The 180 minute floor is real time, also with `?demo=N`.
10. **Not built**: the AI image pipeline (model is [OPEN]), and Blocks 3-4 except `goals.ts` and the sell rules. The
    showcase NFT caps are in `config.ts` for whoever builds minting.

## Porting / chain parity

See the salt table at the top of `rng.ts`. `pick(r, salt, max)` is `EntropyLib.pick` byte for byte (tested with
outputs of the real contract). Normal and log-normal use one `pick(r, salt, 2^192)` cut into twelve 16-bit chunks.
Everything is floor or round-half-up integer maths.

## Tests

`pnpm test` in `web/` (Node's built-in runner, no extra packages). Fixed reveals, so results never change between runs.
