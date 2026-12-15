"use client";

// useGroveChain(): one React hook for everything the Pixel Grove UI needs from KUB.
//
//   const chain = useGroveChain();                       // own wallet connection
//   const chain = useGroveChain({ provider, address });  // or adopt a connection made elsewhere
//
//   chain.connect()                 KUB Wallet / MetaMask (EIP-6963), or connect("walletconnect") for the QR
//   chain.seeds                     my seed NFTs, decoded with seedFromChain (chain.registry from registryFromChain)
//   chain.mintBaseSeed(lineId)      free starting seed, lines 1..8
//   chain.breed(a, b)               breed + wait for BreedResolved   -> { rng, tokenId, lineKey, known, ... }
//   chain.harvest(seedId)           harvest + wait for HarvestResolved -> { rng, seedReturned, ... }
//   chain.nameLine(lineId, name)    discoverer names a new line (chain.unnamedLines lists mine)
//   chain.claimRecord(rollId, fruit), chain.buyUsdtBooster(1|2|3), chain.usdtFaucet()
//   chain.listSeed / cancelListing / buyListing    seed market in USDT (reads: readListings in ./market)
//   chain.claimPass(attestation)    record the server-attested Solana pass payment on KUB
//   chain.rolls                     a RollSource for the game rules: breed/harvest return { rng, verdict },
//                                   plant returns rngOf(seed.chain.rollId), the reveal of growSeconds
//   chain.txs                       tx log with phase, message and KubScan links (explorerTxUrl)
//
// Every action throws on failure (and logs it in chain.txs / chain.error). Nothing polls in the background:
// data refreshes on connect, after each action, and on chain.refresh().

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BrowserProvider } from "ethers";
import { baseRegistry, chainLineKey, type BreedVerdict, type LineDef, type Registry, type Seed } from "@/game/spec";
import type { BoosterId } from "./abi";
import { CONTRACTS, KUB_NET } from "./config";
import {
  chainConfigured,
  chainErrorText,
  readBalances,
  readOwnedSeeds,
  readRecords,
  readRegistry,
  readRng,
  txBreed,
  txBuyUsdtBooster,
  txClaimRecord,
  txHarvest,
  txMintBaseSeed,
  txNameLine,
  txUsdtFaucet,
  type Balances,
  type BreedRoll,
  type ChainSeedEntry,
  type HarvestRoll,
  type OnTx,
  type PodRoll,
  type TxPhase,
  type WorldRecord,
} from "./grove";
import { assertKubNetwork, connectInjectedKubWallet, connectWalletConnectKub, isKubChain, switchToKubNetwork } from "./kubClient";
import { type MarketListing, txBuyListing, txCancelListing, txListSeed } from "./market";
import { txClaimPass } from "./solanaPass";
import type { PassAttestation } from "@/lib/solana/pass";

export interface ChainTx {
  id: number;
  label: string;
  phase: TxPhase;
  message: string;
  /** The action's own tx (KubScan: explorerTxUrl(hash)). */
  hash?: string;
  /** Testnet: the settle(rollId) tx that revealed the roll. */
  settleHash?: string;
  rollId?: string;
  at: number;
}

/** Same shape as RollSource in web/src/game/grove.ts (branch ui-logic). */
export interface ChainRollSource {
  breed(a: Seed, b: Seed): Promise<{ rng: bigint; verdict?: BreedVerdict }>;
  harvest(seed: Seed): Promise<{ rng: bigint }>;
  plant(seed: Seed): Promise<bigint>;
}

export interface GroveChainOptions {
  /** Adopt a wallet connection made elsewhere (e.g. the app's own connect button). */
  provider?: BrowserProvider | null;
  address?: string;
  walletName?: string;
}

export interface GroveChain {
  network: typeof KUB_NET;
  /** Game and NFT addresses are set for this network. */
  configured: boolean;
  contracts: { game: string; nft: string; usdt: string };
  address: string;
  walletName: string;
  connected: boolean;
  connect(via?: "injected" | "walletconnect"): Promise<void>;
  /** One-tap switch of the wallet to the app's KUB network (button-driven, never automatic). */
  switchNetwork(): Promise<void>;
  /** True when the connected wallet sits on a different chain than KUB_NET. */
  wrongNetwork: boolean;
  disconnect(): void;

  registry: Registry;
  seeds: ChainSeedEntry[];
  records: WorldRecord[];
  balances: Balances | null;
  /** Lines this wallet bred a seed of, used up or not (founder or not). */
  bredLines: string[];
  /** Lines this wallet discovered and has not named yet. */
  unnamedLines: LineDef[];
  loading: boolean;
  busy: boolean;
  error: string;
  txs: ChainTx[];
  refresh(): Promise<void>;

  mintBaseSeed(lineId: number): Promise<{ hash: string; tokenId: number }>;
  breed(seedA: number, seedB: number): Promise<BreedRoll & { hash: string }>;
  harvest(seedId: number): Promise<HarvestRoll & { hash: string }>;
  nameLine(lineId: number, name: string): Promise<{ hash: string }>;
  claimRecord(rollId: bigint, fruit: number): Promise<{ hash: string; broken: boolean }>;
  buyUsdtBooster(item: BoosterId): Promise<{ hash: string; pod?: PodRoll }>;
  usdtFaucet(): Promise<{ hash: string }>;
  /** Seed market (USDT): list escrows the seed; buy approves exactly the price, then pays. */
  listSeed(tokenId: number, priceUsdt: string): Promise<{ hash: string }>;
  cancelListing(tokenId: number): Promise<{ hash: string }>;
  buyListing(listing: MarketListing): Promise<{ hash: string }>;
  /** Solana Greenhouse Pass: record the server-attested Solana payment on KUB. */
  claimPass(attestation: PassAttestation): Promise<{ hash: string }>;
  readRng(rollId: bigint): Promise<bigint>;
  rolls: ChainRollSource;
}

export function useGroveChain(opts: GroveChainOptions = {}): GroveChain {
  const [own, setOwn] = useState<{ provider: BrowserProvider; address: string; walletName: string } | null>(null);
  const provider = opts.provider ?? own?.provider ?? null;
  const address = (opts.provider && opts.address) || own?.address || "";
  const walletName = (opts.provider && opts.walletName) || own?.walletName || "";

  const [registry, setRegistry] = useState<Registry>(() => baseRegistry());
  const registryRef = useRef(registry);
  registryRef.current = registry;
  const [seeds, setSeeds] = useState<ChainSeedEntry[]>([]);
  const [bredLines, setBredLines] = useState<string[]>([]);
  const [records, setRecords] = useState<WorldRecord[]>([]);
  const [balances, setBalances] = useState<Balances | null>(null);
  const [loading, setLoading] = useState(false);
  const [inFlight, setInFlight] = useState(0);
  const [error, setError] = useState("");
  const [txs, setTxs] = useState<ChainTx[]>([]);
  const [wrongNetwork, setWrongNetwork] = useState(false);
  const nextId = useRef(1);
  const configured = chainConfigured();

  const refresh = useCallback(async () => {
    if (!configured) return;
    setLoading(true);
    try {
      const reg = await readRegistry();
      const [owned, recs, bal] = await Promise.all([
        address ? readOwnedSeeds(address, reg) : Promise.resolve({ seeds: [] as ChainSeedEntry[], registry: reg, bredLines: [] as string[] }),
        readRecords().catch(() => [] as WorldRecord[]), // older deploys have no records
        address ? readBalances(address) : Promise.resolve(null),
      ]);
      setRegistry(owned.registry);
      setSeeds(owned.seeds);
      setBredLines(owned.bredLines);
      setRecords(recs);
      setBalances(bal);
    } catch (e) {
      setError(chainErrorText(e));
    } finally {
      setLoading(false);
    }
  }, [address, configured]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const connect = useCallback(async (via: "injected" | "walletconnect" = "injected") => {
    setError("");
    try {
      const c = via === "walletconnect" ? await connectWalletConnectKub() : await connectInjectedKubWallet();
      setOwn({ provider: c.provider, address: c.address, walletName: c.walletName });
      setWrongNetwork(!isKubChain(c.chainId));
    } catch (e) {
      setError(chainErrorText(e));
      throw e;
    }
  }, []);

  /** One-tap switch to the app's KUB network; run only from the explicit UI button. */
  const switchNetwork = useCallback(async () => {
    const raw = (provider as unknown as { provider?: Parameters<typeof switchToKubNetwork>[0] } | null)?.provider;
    if (!raw) throw new Error("Connect a wallet first");
    await switchToKubNetwork(raw);
    setWrongNetwork(false);
    await refresh();
  }, [provider, refresh]);

  const disconnect = useCallback(() => {
    setOwn(null);
    setSeeds([]);
    setBredLines([]);
    setBalances(null);
    setWrongNetwork(false);
  }, []);

  /** Runs one action with a tx log entry; refreshes chain data afterwards. */
  const run = useCallback(
    async <T>(label: string, fn: (p: BrowserProvider, onTx: OnTx) => Promise<T>): Promise<T> => {
      if (!provider) {
        const e = new Error("Connect a wallet first");
        setError(e.message);
        throw e;
      }
      try {
        await assertKubNetwork(provider);
        setWrongNetwork(false);
      } catch (e) {
        setWrongNetwork(true);
        setError(chainErrorText(e));
        throw e;
      }
      const id = nextId.current++;
      const patch = (p: Partial<ChainTx>) => setTxs((all) => all.map((t) => (t.id === id ? { ...t, ...p } : t)));
      setTxs((all) => [{ id, label, phase: "wallet" as TxPhase, message: "Starting", at: Date.now() }, ...all].slice(0, 30));
      setInFlight((n) => n + 1);
      setError("");
      try {
        const out = await fn(provider, (u) => {
          const p: Partial<ChainTx> = { phase: u.phase, message: u.message };
          if (u.hash) p.hash = u.hash;
          if (u.settleHash) p.settleHash = u.settleHash;
          if (u.rollId !== undefined) p.rollId = u.rollId.toString();
          patch(p);
        });
        patch({ phase: "done", message: "Done" });
        void refresh();
        return out;
      } catch (e) {
        const m = chainErrorText(e);
        patch({ phase: "error", message: m });
        setError(`${label}: ${m}`);
        void refresh();
        throw e;
      } finally {
        setInFlight((n) => n - 1);
      }
    },
    [provider, refresh],
  );

  const mintBaseSeed = useCallback((lineId: number) => run(`Mint ${registryRef.current.lines[chainLineKey(lineId)]?.name ?? `line ${lineId}`} seed`, (p, on) => txMintBaseSeed(p, lineId, on)), [run]);
  const breed = useCallback((a: number, b: number) => run(`Breed #${a} x #${b}`, (p, on) => txBreed(p, a, b, on)), [run]);
  const harvest = useCallback((seedId: number) => run(`Harvest #${seedId}`, (p, on) => txHarvest(p, seedId, on)), [run]);
  const nameLine = useCallback((lineId: number, name: string) => run(`Name line ${lineId} "${name}"`, (p, on) => txNameLine(p, lineId, name, on)), [run]);
  const claimRecord = useCallback(
    (rollId: bigint, fruit: number) => run("Claim record", (p, on) => txClaimRecord(p, rollId, fruit, on)),
    [run],
  );
  const buyUsdtBooster = useCallback((item: BoosterId) => run(`USDT booster ${item}`, (p, on) => txBuyUsdtBooster(p, item, on)), [run]);
  const usdtFaucet = useCallback(() => run("USDT faucet", (p, on) => txUsdtFaucet(p, on)), [run]);
  const listSeed = useCallback((tokenId: number, price: string) => run(`List seed #${tokenId} for ${price} USDT`, (p, on) => txListSeed(p, tokenId, price, on)), [run]);
  const cancelListing = useCallback((tokenId: number) => run(`Cancel listing #${tokenId}`, (p, on) => txCancelListing(p, tokenId, on)), [run]);
  const buyListing = useCallback((l: MarketListing) => run(`Buy seed #${l.tokenId}`, (p, on) => txBuyListing(p, l, on)), [run]);
  const claimPass = useCallback((a: PassAttestation) => run("Claim Greenhouse Pass", (p, on) => txClaimPass(p, a, on)), [run]);

  const rolls = useMemo<ChainRollSource>(
    () => ({
      breed: async (a, b) => {
        const r = await breed(tokenOf(a), tokenOf(b));
        return { rng: r.rng, verdict: { line: r.lineKey, known: r.known } };
      },
      harvest: async (seed) => ({ rng: (await harvest(tokenOf(seed))).rng }),
      // Minted starting seeds have no roll (rollId 0, parents 0): their grow rng is 0.
      plant: async (seed) => {
        const c = seed.chain;
        if (!c || (c.rollId === 0n && c.parentA === 0 && c.parentB === 0)) return 0n;
        return readRng(c.rollId);
      },
    }),
    [breed, harvest],
  );

  const unnamedLines = useMemo(
    () =>
      address
        ? Object.values(registry.lines).filter(
            (l) => !l.isBase && l.name === l.id && l.discoverer?.toLowerCase() === address.toLowerCase(),
          )
        : [],
    [registry, address],
  );

  return {
    network: KUB_NET,
    configured,
    contracts: { game: CONTRACTS.groveGame, nft: CONTRACTS.groveNft, usdt: CONTRACTS.usdt },
    address,
    walletName,
    connected: Boolean(provider && address),
    connect,
    disconnect,
    switchNetwork,
    wrongNetwork,
    registry,
    seeds,
    records,
    balances,
    bredLines,
    unnamedLines,
    loading,
    busy: inFlight > 0,
    error,
    txs,
    refresh,
    mintBaseSeed,
    breed,
    harvest,
    nameLine,
    claimRecord,
    buyUsdtBooster,
    usdtFaucet,
    listSeed,
    cancelListing,
    buyListing,
    claimPass,
    readRng,
    rolls,
  };
}

function tokenOf(seed: Seed): number {
  const id = seed.chain?.tokenId;
  if (id === undefined) throw new Error("This seed is not on chain (no token id)");
  return id;
}
