import React, { useState } from "react";
import { CalendarCheck, Gem, Medal, Store, Wrench } from "lucide-react";
import { BUFFS, DEFAULT_PARAMS, QUALITIES, TIERS, auctionSettlement, fillOrder, streakStatus } from "@/game/spec";
import { lineName, random256, type BasketFruit, type GroveState } from "@/game/grove";
import {
  canShowcase,
  claimLogin,
  closeListing,
  contestPrizes,
  contestTheme,
  deliverQuest,
  demoDay,
  enterContest,
  giftShowpiece,
  listFruit,
  maxFruitPrice,
  mintBlock,
  mintShowcase,
  nextDay,
  priceNft,
  sellNft,
} from "@/game/demo";
import { sfx } from "@/game/sfx";
import { PixelFruitIcon, lineArt } from "./PixelArt";
import { FruitRow, PixelCoin } from "./FruitRow";
import { RareAura, rareCard } from "./RareFx";
import { PanelHeading } from "./ui";

const coins = (n: number) => n.toLocaleString();
const usdt = (cents: number) => (cents / 100).toFixed(2);

function Empty({ children }: { children: React.ReactNode }) {
  return <div className="tile border-dashed p-3 text-center text-xs text-ink-soft">{children}</div>;
}

/** Price box + List button. `scale` turns what is typed into whole units (coins 1, USDT cents 100). */
function ListForm({ unit, initial, max, scale, onList }: { unit: string; initial: string; max: number; scale: number; onList: (price: number) => void }) {
  const [text, setText] = useState(initial);
  const price = Math.round(Number(text) * scale);
  const ok = price >= 1 && price <= max;
  return (
    <form
      className="flex shrink-0 items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        if (ok) onList(price);
      }}
    >
      <input
        type="number"
        inputMode="decimal"
        min={1 / scale}
        max={max / scale}
        step={1 / scale}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-label={`Price in ${unit}`}
        title={`Up to ${coins(max / scale)} ${unit}`}
        className="w-[72px] rounded-[4px] border-2 border-wood/50 bg-white px-1.5 py-1 text-xs tabular-nums"
      />
      <button type="submit" disabled={!ok} className="btn btn-sm">
        List
      </button>
    </form>
  );
}

/**
 * Blocks 3-4 as a browser demo: daily quests, the daily contest, showcase fruit NFTs and the player market.
 * The rules are in @/game/demo (pure, tested). `demoTools` adds the test fruit and next-day buttons (?demo=N).
 */
export function GoalsPanel({
  grove,
  current,
  update,
  now,
  demoTools,
  onRare,
  pushToast,
}: {
  grove: GroveState;
  /** The latest grove: actions start from it, not from the last render. */
  current: () => GroveState;
  update: (next: GroveState) => void;
  now: number;
  demoTools: boolean;
  /** Plays the Legendary / Mythic reveal. */
  onRare: (fruit: BasketFruit) => void;
  pushToast: (title: string, detail: string, tone?: "good" | "rare" | "warn" | "chain") => void;
}) {
  const [contestPick, setContestPick] = useState<number | null>(null);
  const { demo, registry, fruits } = grove;
  const day = demoDay(grove, now);
  const login = streakStatus(demo.streak, day);
  const theme = contestTheme(day);
  const prizes = contestPrizes();
  const entered = demo.contest?.day === day ? demo.contest : null;
  const entrant = fruits.find((f) => f.id === contestPick);
  const fee = DEFAULT_PARAMS.contestEntryCoins;
  const showcase = fruits.filter(canShowcase);
  const ranked = [...fruits].sort((a, b) => theme.score(b, registry) - theme.score(a, registry)).slice(0, 5);
  const sellable = [...fruits].sort((a, b) => b.price - a.price).slice(0, 5);

  const handleLogin = () => {
    const got = claimLogin(current(), Date.now());
    if (!got) return;
    update(got.state);
    sfx.coin();
    const items = got.reward.items.map((id) => BUFFS.find((b) => b.id === id)?.name ?? id);
    pushToast(`Day ${got.reward.dayOfWeek} of 7`, [`+${got.reward.coins} coins`, ...items].join(" · "));
  };

  const handleQuest = (orderId: string) => {
    const got = deliverQuest(current(), orderId);
    if (!got) return;
    const earned = got.state.coins - current().coins;
    update(got.state);
    sfx.coin();
    pushToast("Quest done", `+${coins(earned)} coins${got.seedLine ? ` · +1 ${lineName(registry, got.seedLine)} seed` : ""}`, "rare");
  };

  const handleContest = () => {
    if (contestPick === null) return;
    const got = enterContest(current(), contestPick, Date.now());
    if (!got) return;
    update(got.state);
    setContestPick(null);
    sfx.rareDiscovery();
    const { place, prize } = got.result;
    pushToast(`You placed ${place} of 8`, prize > 0 ? `+${prize} coins and a cup for your collection.` : "Only the top 3 win. A new theme comes tomorrow.", prize > 0 ? "rare" : "good");
  };

  const handleMint = (fruit: BasketFruit) => {
    const got = mintShowcase(current(), fruit.id, Date.now());
    if (!got) return;
    update(got.state);
    sfx.rareDiscovery();
    pushToast(`Minted ${got.nft.label} (demo)`, `${lineName(registry, fruit.line)} left the basket and is in your collection.`, "rare");
  };

  const handleSold = (next: GroveState, what: string) => {
    if (next === current()) return;
    update(next);
    sfx.coin();
    pushToast("Sold (demo buyer)", what);
  };

  return (
    <>
      <div className="tile bg-[#eaf6fc] px-3 py-2 text-[11px]">
        <b>Demo:</b> everything on this page lives in your browser. Nothing is minted on KUB, USDT here is not real, and the
        rivals and the buyer are simulated.
      </div>

      {demoTools && (
        <div className="panel p-3">
          <PanelHeading icon={<Wrench className="h-4 w-4" aria-hidden />} title="Demo tools" />
          <div className="grid grid-cols-2 gap-1.5">
            {(["legendary", "mythic"] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => {
                  const next = giftShowpiece(current(), tier, random256);
                  update(next);
                  onRare(next.fruits[0]);
                  pushToast(`${tier === "mythic" ? "Mythic" : "Legendary"} apple added`, "It is in your basket: mint it, list it or enter the contest.", "rare");
                }}
                className="btn btn-sm btn-gold"
              >
                Get a {tier === "mythic" ? "Mythic" : "Legendary"} fruit
              </button>
            ))}
            <button type="button" onClick={() => update(nextDay(current(), Date.now()))} className="btn btn-sm btn-sky col-span-2">
              Skip to the next day
            </button>
          </div>
        </div>
      )}

      <div className="panel p-3">
        <PanelHeading
          icon={<CalendarCheck className="h-4 w-4" aria-hidden />}
          title="Daily quests"
          aside={
            <button type="button" onClick={handleLogin} disabled={!login.canClaim} className="btn btn-sm btn-forest">
              {login.canClaim ? `Login day ${login.next.dayOfWeek}: +${login.next.coins}` : "Login claimed"}
            </button>
          }
        />
        <div className="space-y-1.5">
          {demo.board?.orders.map((o) => {
            const done = demo.board!.done.includes(o.id);
            const fill = fillOrder(o, fruits);
            const tier = TIERS.find((t) => t.id === o.minTier)!.name;
            const quality = QUALITIES.find((q) => q.id === o.minQuality)!.name;
            return (
              <div key={o.id} className={`tile flex items-center gap-2.5 p-2 ${done ? "opacity-60" : ""}`}>
                <PixelFruitIcon art={lineArt(registry.lines[o.line])} mutation={null} size={30} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-bold">
                    {o.count} × {lineName(registry, o.line)}
                  </div>
                  <div className="text-[11px] text-ink-soft">
                    {tier}+ · {quality}+ · you have {o.count - fill.missing}/{o.count}
                  </div>
                </div>
                <span className="flex items-center gap-1 text-xs font-bold tabular-nums">
                  <PixelCoin size={11} />
                  {coins(o.reward)}
                </span>
                <button type="button" onClick={() => handleQuest(o.id)} disabled={done || !fill.complete} className="btn btn-sm shrink-0">
                  {done ? "Done" : "Deliver"}
                </button>
              </div>
            );
          })}
        </div>
        <p className="mt-2 text-[11px] text-ink-soft">
          Your cheapest matching fruit go first. Each quest also gives a seed of a line you discovered, once you have one.
        </p>
      </div>

      <div className="panel p-3">
        <PanelHeading
          icon={<Medal className="h-4 w-4" aria-hidden />}
          title={`Contest: ${theme.name}`}
        />
        <p className="text-xs text-ink-soft">{theme.hint}</p>
        <p className="mb-2 mt-1 text-[11px] text-ink-soft">
          Entry {fee} coins · prizes {prizes.join(" / ")} and a cup for the top 3 · 7 simulated rivals · your fruit stays yours.
        </p>
        {entered ? (
          <div className="tile p-2.5 text-xs">
            You placed <b>{entered.place} of 8</b>
            {entered.prize > 0 ? ` and won ${entered.prize} coins and a cup.` : ". Only the top 3 win."} Next contest tomorrow.
          </div>
        ) : fruits.length === 0 ? (
          <Empty>Harvest a fruit to enter.</Empty>
        ) : (
          <>
            <div className="space-y-1.5" role="group" aria-label="Your best fruit for this theme">
              {ranked.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={f.id === contestPick}
                  onClick={() => setContestPick(f.id)}
                  className={`block w-full rounded-[5px] text-left ${f.id === contestPick ? "outline-2 outline-forest" : ""}`}
                >
                  <FruitRow fruit={f} registry={registry}>
                    <span className="text-[11px] font-semibold tabular-nums text-ink-soft">{coins(theme.score(f, registry))} pts</span>
                  </FruitRow>
                </button>
              ))}
            </div>
            <button type="button" onClick={handleContest} disabled={!entrant || grove.coins < fee} className="btn mt-2 w-full">
              {!entrant ? "Pick a fruit to enter" : grove.coins < fee ? `Needs ${fee} coins` : `Enter for ${fee} coins`}
            </button>
          </>
        )}
      </div>

      <div className="panel p-3">
        <PanelHeading
          icon={<Gem className="h-4 w-4" aria-hidden />}
          title="Showcase NFTs"
          aside={<span className="text-[11px] tabular-nums text-ink-soft">{usdt(demo.usdtCents)} demo USDT</span>}
        />
        <p className="mb-2 text-[11px] text-ink-soft">
          Only Legendary (50) and Mythic (10) fruit, per line and season. Minting costs {DEFAULT_PARAMS.showcaseMintFeeCoins} coins, once
          a day, and takes the fruit out of the game.
        </p>
        <div className="space-y-1.5">
          {showcase.map((f) => {
            const block = mintBlock(grove, f, now);
            return (
              <FruitRow key={f.id} fruit={f} registry={registry}>
                <div className="flex max-w-[120px] flex-col items-end gap-0.5 text-right">
                  <button type="button" onClick={() => handleMint(f)} disabled={block !== null} className="btn btn-sm btn-gold">
                    Mint
                  </button>
                  {block && <span className="text-[10px] text-ink-soft">{block}</span>}
                </div>
              </FruitRow>
            );
          })}
          {demo.nfts.map((n) => (
            <div key={n.id} className={`tile flex flex-wrap items-center gap-2 !border-gold/70 bg-[#fdf6d8] p-2 ${rareCard(n.fruit.tier)}`}>
              <RareAura tier={n.fruit.tier}>
                <PixelFruitIcon art={lineArt(registry.lines[n.fruit.line])} mutation={n.fruit.mutation} size={32} />
              </RareAura>
              <div className="min-w-[110px] flex-1">
                <div className="text-[13px] font-bold">
                  {n.cup ? "🏆 " : ""}
                  {lineName(registry, n.fruit.line)} {n.cup ? "cup" : TIERS.find((t) => t.id === n.fruit.tier)!.name}
                </div>
                <div className="text-[11px] text-ink-soft">{n.label}</div>
              </div>
              {n.price === null ? (
                <ListForm unit="demo USDT" initial="5.00" max={1_000_000} scale={100} onList={(cents) => update(priceNft(current(), n.id, cents))} />
              ) : (
                <div className="flex items-center gap-1">
                  <b className="text-xs tabular-nums">{usdt(n.price)} USDT</b>
                  <button type="button" onClick={() => update(priceNft(current(), n.id, null))} className="btn btn-sm btn-soft">
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSold(sellNft(current(), n.id), `+${usdt(auctionSettlement(n.price!).sellerGets)} demo USDT after the 5% fee`)}
                    className="btn btn-sm btn-sky"
                  >
                    Demo buyer
                  </button>
                </div>
              )}
            </div>
          ))}
          {showcase.length + demo.nfts.length === 0 && <Empty>No Legendary or Mythic fruit yet.</Empty>}
        </div>
      </div>

      <div className="panel p-3">
        <PanelHeading
          icon={<Store className="h-4 w-4" aria-hidden />}
          title="Fruit market"
          aside={<span className="text-[11px] text-ink-soft">Sells for coins · 5% tax burned</span>}
        />
        <div className="space-y-1.5">
          {demo.listings.map((l) => (
            <FruitRow key={l.fruit.id} fruit={l.fruit} registry={registry}>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="flex items-center gap-1 text-xs font-bold tabular-nums">
                  <PixelCoin size={11} />
                  {coins(l.price)}
                </span>
                <div className="flex gap-1">
                  <button type="button" onClick={() => update(closeListing(current(), l.fruit.id, false))} className="btn btn-sm btn-soft">
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSold(closeListing(current(), l.fruit.id, true), `+${coins(auctionSettlement(l.price).sellerGets)} coins after the 5% tax`)}
                    className="btn btn-sm btn-sky"
                  >
                    Demo buyer
                  </button>
                </div>
              </div>
            </FruitRow>
          ))}
          {sellable.map((f) => (
            <FruitRow key={f.id} fruit={f} registry={registry}>
              <ListForm unit="coins" initial={String(f.price)} max={maxFruitPrice(f)} scale={1} onList={(price) => update(listFruit(current(), f.id, price))} />
            </FruitRow>
          ))}
          {sellable.length + demo.listings.length === 0 && <Empty>Harvest a fruit to list it.</Empty>}
        </div>
        {fruits.length > 5 && <p className="mt-2 text-[11px] text-ink-soft">Showing your 5 most valuable fruit.</p>}
      </div>
    </>
  );
}
