"use client";

// Pixel Grove rev 2 chain layer: reads (lines, seeds, records) and transactions (mint, breed, harvest, nameLine,
// claimRecord, USDT boosters) against the game contract. React-free; useGroveChain() wraps it for components.
//
// KUB rules (docs/ai-arcade.md): legacy (type 0) txs with gasPrice from eth_gasPrice, transactions only (KUB Wallet
// accounts are smart accounts: no signatures), and no chain polling faster than every 12 s (POLL_MS).

import { BrowserProvider, Contract, Interface, formatUnits, toBeHex, zeroPadValue, type Log, type TransactionReceipt } from "ethers";
import {
  chainLineKey,
  registryFromChain,
  seedFromChain,
  type ChainLine,
  type ChainSeed,
  type Registry,
  type Seed,
} from "@/game/spec";
import { CLAIM_RECORD, ERC20_ABI, GAME_ABI, MULTICALL3_ABI, MULTICALL3_ADDRESS, NFT_ABI, USDT_BOOSTERS, claimRecordArgs, type BoosterId } from "./abi";
import { CONTRACTS, IS_MAINNET, POLL_MS } from "./config";
import { getReadProvider, legacyGasOpts } from "./rpc";

export const gameIface = new Interface(GAME_ABI);
export const nftIface = new Interface(NFT_ABI);
const erc20Iface = new Interface(ERC20_ABI);
const multicallIface = new Interface(MULTICALL3_ABI);

/** True when the game and NFT addresses are configured for this network. */
export function chainConfigured(): boolean {
  return Boolean(CONTRACTS.groveGame && CONTRACTS.groveNft);
}

function requireConfigured() {
  if (!chainConfigured()) {
    throw new Error("Game contract address missing: set NEXT_PUBLIC_GROVE_GAME_ADDRESS / NEXT_PUBLIC_GROVE_NFT_ADDRESS");
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** True for the Cloudflare ban / rate limit answers of the public KUB RPC (HTTP 403 "error code: 1006", 429). */
function isRateLimited(e: unknown): boolean {
  const s = String((e as { message?: string })?.message ?? e);
  return /\b(403|429)\b|1006|rate limit|too many requests/i.test(s);
}

function errText(e: unknown): string {
  const x = e as { shortMessage?: string; reason?: string; message?: string; code?: string | number };
  if (x?.code === "ACTION_REJECTED" || x?.code === 4001) return "Rejected in wallet";
  return x?.reason || x?.shortMessage || x?.message || String(e);
}

// ---------------------------------------------------------------------------------------------------------------
// Reads (batched through Multicall3, which exists on KUB Mainnet and Testnet)
// ---------------------------------------------------------------------------------------------------------------

interface Call {
  target: string;
  iface: Interface;
  fn: string;
  args?: readonly unknown[];
  allowFailure?: boolean;
}

/** One eth_call per 100 calls. A failed call (allowFailure) gives null. */
export async function multicall(calls: Call[]): Promise<(ReturnType<Interface["decodeFunctionResult"]> | null)[]> {
  const mc = new Contract(MULTICALL3_ADDRESS, multicallIface, getReadProvider());
  const out: (ReturnType<Interface["decodeFunctionResult"]> | null)[] = [];
  for (let i = 0; i < calls.length; i += 100) {
    const chunk = calls.slice(i, i + 100);
    const res: { success: boolean; returnData: string }[] = await mc.aggregate3.staticCall(
      chunk.map((c) => ({
        target: c.target,
        allowFailure: c.allowFailure ?? false,
        callData: c.iface.encodeFunctionData(c.fn, c.args ?? []),
      })),
    );
    res.forEach((r, j) => {
      const c = chunk[j];
      out.push(r.success ? c.iface.decodeFunctionResult(c.fn, r.returnData) : null);
    });
  }
  return out;
}

function gameRead() {
  requireConfigured();
  return new Contract(CONTRACTS.groveGame, gameIface, getReadProvider());
}

/** Line registry from game.lines(1..lineCount-1), decoded with registryFromChain. */
export async function readRegistry(): Promise<Registry> {
  const count = Number(await gameRead().lineCount());
  const ids = Array.from({ length: Math.max(0, count - 1) }, (_, i) => i + 1);
  const res = await multicall(ids.map((id) => ({ target: CONTRACTS.groveGame, iface: gameIface, fn: "lines", args: [id] })));
  return registryFromChain(ids.map((id, i) => [id, res[i] as unknown as ChainLine] as const));
}

export interface ChainSeedEntry {
  tokenId: number;
  seed: Seed;
  /** A harvest roll for this plant is waiting for its reveal. */
  harvestPending: boolean;
  /** Chain line id (1..8 base). */
  lineId: number;
  solanaPassport: string;
}

/**
 * Seeds the address owns now (history minus burned or transferred), decoded with seedFromChain. Reloads the
 * registry when a seed belongs to a line it does not have yet (a line discovered after it was read).
 */
export async function readOwnedSeeds(owner: string, registry: Registry): Promise<{ seeds: ChainSeedEntry[]; registry: Registry }> {
  requireConfigured();
  const nft = new Contract(CONTRACTS.groveNft, nftIface, getReadProvider());
  const ids: bigint[] = [...(await nft.getSeedHistoryIds(owner))];
  const uniq = [...new Set(ids.map((x) => x.toString()))].map((x) => BigInt(x));
  const calls: Call[] = uniq.flatMap((id) => [
    { target: CONTRACTS.groveNft, iface: nftIface, fn: "ownerOf", args: [id], allowFailure: true },
    { target: CONTRACTS.groveNft, iface: nftIface, fn: "getSeed", args: [id], allowFailure: true },
    { target: CONTRACTS.groveGame, iface: gameIface, fn: "harvestPending", args: [id], allowFailure: true },
  ]);
  const res = await multicall(calls);
  const raw: { id: bigint; s: ChainSeed & { solanaPassport?: string }; pending: boolean }[] = [];
  uniq.forEach((id, i) => {
    const o = res[3 * i];
    const s = res[3 * i + 1];
    if (!o || !s || String(o[0]).toLowerCase() !== owner.toLowerCase()) return;
    raw.push({ id, s: s[0] as unknown as ChainSeed, pending: Boolean(res[3 * i + 2]?.[0]) });
  });
  let reg = registry;
  if (raw.some((r) => !reg.lines[chainLineKey(r.s.line)])) reg = await readRegistry();
  const seeds = raw
    .filter((r) => reg.lines[chainLineKey(r.s.line)])
    .map((r) => ({
      tokenId: Number(r.id),
      seed: seedFromChain(r.s, reg, r.id),
      harvestPending: r.pending,
      lineId: Number(r.s.line),
      solanaPassport: r.s.solanaPassport ?? "",
    }))
    .sort((a, b) => a.tokenId - b.tokenId);
  return { seeds, registry: reg };
}

export interface WorldRecord {
  lineId: number;
  lineKey: string;
  weightG: number;
  fruit: number;
  rollId: bigint;
  at: number;
  owner: string;
}

/** World records of lines 1..lineCount-1 (only lines that have one). */
export async function readRecords(): Promise<WorldRecord[]> {
  const all: { weightG: bigint; fruit: bigint; rollId: bigint; at: bigint; owner: string }[] = await gameRead().allRecords();
  return all
    .map((r, i) => ({
      lineId: i + 1,
      lineKey: chainLineKey(i + 1),
      weightG: Number(r.weightG),
      fruit: Number(r.fruit),
      rollId: BigInt(r.rollId),
      at: Number(r.at),
      owner: r.owner,
    }))
    .filter((r) => r.weightG > 0);
}

/** The stored 256-bit reveal of a roll (0 while it is pending). */
export async function readRng(rollId: bigint): Promise<bigint> {
  return BigInt(await gameRead().rngOf(rollId));
}

export async function readHarvestPending(seedId: number | bigint): Promise<boolean> {
  return Boolean(await gameRead().harvestPending(seedId));
}

export async function readNameTaken(name: string): Promise<boolean> {
  return Boolean(await gameRead().nameTaken(name));
}

export interface Balances {
  kub: string;
  usdt: string;
  grove: string;
  usdtRaw: bigint;
}

export async function readBalances(owner: string): Promise<Balances> {
  const pub = getReadProvider();
  const tokenCall = (target: string): Call => ({ target, iface: erc20Iface, fn: "balanceOf", args: [owner], allowFailure: true });
  const targets = [CONTRACTS.usdt, CONTRACTS.groveToken].filter(Boolean);
  const [kubWei, res] = await Promise.all([pub.getBalance(owner), targets.length ? multicall(targets.map(tokenCall)) : Promise.resolve([])]);
  const usdtRaw = CONTRACTS.usdt ? BigInt(res[0]?.[0] ?? 0n) : 0n;
  const groveRaw = CONTRACTS.groveToken ? BigInt(res[CONTRACTS.usdt ? 1 : 0]?.[0] ?? 0n) : 0n;
  return {
    kub: Number(formatUnits(kubWei, 18)).toFixed(4),
    usdt: Number(formatUnits(usdtRaw, 6)).toFixed(2),
    grove: Number(formatUnits(groveRaw, 18)).toFixed(1),
    usdtRaw,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------------------------------------------

export type TxPhase = "wallet" | "mining" | "rolling" | "settling" | "done" | "error";

export interface TxUpdate {
  phase: TxPhase;
  message: string;
  hash?: string;
  settleHash?: string;
  rollId?: bigint;
}

export type OnTx = (u: TxUpdate) => void;

async function gameWrite(provider: BrowserProvider) {
  requireConfigured();
  return new Contract(CONTRACTS.groveGame, gameIface, await provider.getSigner());
}

/** Sends one legacy tx, reports wallet -> mining, and throws on a revert. */
async function sendTx(
  label: string,
  send: (gas: Awaited<ReturnType<typeof legacyGasOpts>>) => Promise<{ hash: string; wait: () => Promise<TransactionReceipt | null> }>,
  onTx?: OnTx,
): Promise<TransactionReceipt> {
  onTx?.({ phase: "wallet", message: `${label}: confirm in your wallet` });
  const gas = await legacyGasOpts();
  const tx = await send(gas);
  onTx?.({ phase: "mining", message: `${label}: waiting for the block`, hash: tx.hash });
  const rc = await tx.wait();
  if (!rc || rc.status !== 1) throw new Error(`${label} reverted`);
  return rc;
}

function parseLogs(iface: Interface, address: string, logs: readonly Log[]) {
  const out: NonNullable<ReturnType<Interface["parseLog"]>>[] = [];
  for (const log of logs) {
    if (log.address.toLowerCase() !== address.toLowerCase()) continue;
    try {
      const p = iface.parseLog(log);
      if (p) out.push(p);
    } catch {
      // not one of ours
    }
  }
  return out;
}

/** Randomness fee for one roll, with 20% headroom (the contract refunds the surplus). 0 on testnet. */
async function rollValue(): Promise<bigint> {
  const fee = BigInt(await gameRead().randomnessFee());
  return fee === 0n ? 0n : fee + fee / 5n;
}

/** mintBaseSeed(lineId), free. Line ids 1..8 (Apple ... Moon Lychee). */
export async function txMintBaseSeed(provider: BrowserProvider, lineId: number, onTx?: OnTx): Promise<{ hash: string; tokenId: number }> {
  const game = await gameWrite(provider);
  const rc = await sendTx("Mint seed", (gas) => game.mintBaseSeed(lineId, gas), onTx);
  const ev = parseLogs(nftIface, CONTRACTS.groveNft, rc.logs).find((p) => p.name === "SeedMinted");
  return { hash: rc.hash, tokenId: ev ? Number(ev.args.tokenId) : 0 };
}

export type RollKind = "breed" | "harvest" | "pod";
const RESOLVED_EVENT: Record<RollKind, string> = { breed: "BreedResolved", harvest: "HarvestResolved", pod: "PodResolved" };

export interface BreedRoll {
  rollId: bigint;
  rng: bigint;
  tokenId: number;
  lineId: number;
  /** Registry key of the child's line (chainLineKey). Pass { line: lineKey, known } as the spec BreedVerdict. */
  lineKey: string;
  known: boolean;
}

export interface HarvestRoll {
  rollId: bigint;
  rng: bigint;
  seedId: number;
  /** Token id of the returned seed, or 0. */
  seedReturned: number;
}

export interface PodRoll {
  rollId: bigint;
  rng: bigint;
  tokenId: number;
  lineId: number;
}

type RollResult = { breed: BreedRoll; harvest: HarvestRoll; pod: PodRoll };

function decodeResolved<K extends RollKind>(kind: K, args: ReturnType<Interface["parseLog"]>): RollResult[K] {
  const a = args!.args;
  if (kind === "breed") {
    const lineId = Number(a.line);
    return { rollId: BigInt(a.rollId), rng: BigInt(a.rng), tokenId: Number(a.tokenId), lineId, lineKey: chainLineKey(lineId), known: Boolean(a.known) } as RollResult[K];
  }
  if (kind === "harvest") {
    return { rollId: BigInt(a.rollId), rng: BigInt(a.rng), seedId: Number(a.seedId), seedReturned: Number(a.seedReturned) } as RollResult[K];
  }
  return { rollId: BigInt(a.rollId), rng: BigInt(a.rng), tokenId: Number(a.tokenId), lineId: Number(a.line) } as RollResult[K];
}

async function findResolved<K extends RollKind>(kind: K, rollId: bigint, fromBlock: number): Promise<RollResult[K] | null> {
  const ev = gameIface.getEvent(RESOLVED_EVENT[kind])!;
  const logs = await getReadProvider().getLogs({
    address: CONTRACTS.groveGame,
    fromBlock,
    toBlock: "latest",
    topics: [ev.topicHash, zeroPadValue(toBeHex(rollId), 32)],
  });
  const p = parseLogs(gameIface, CONTRACTS.groveGame, logs).find((x) => x.name === RESOLVED_EVENT[kind]);
  return p ? decodeResolved(kind, p) : null;
}

/**
 * Waits for a roll's Resolved event, polling every 12 s at most (backs off on 403/429).
 * Testnet: the player settles it (settle(rollId), one extra tx) once 2 blocks have passed; someone else may too.
 * Mainnet: the Durian keeper reveals; after ~60 s without a reveal the Durian SDK falls back to a user-signed
 * seal + reveal.
 */
export async function waitForRoll<K extends RollKind>(
  provider: BrowserProvider,
  kind: K,
  rollId: bigint,
  fromBlock: number,
  onTx?: OnTx,
  timeoutMs = 8 * 60_000,
): Promise<RollResult[K]> {
  const deadline = Date.now() + timeoutMs;
  let delay = POLL_MS;

  if (IS_MAINNET) {
    onTx?.({ phase: "rolling", message: "Durian Entropy is revealing the roll", rollId });
    const { DurianEntropy } = await import("./durian-entropy.js");
    const entropy = new DurianEntropy({ address: CONTRACTS.durianEntropy, workerUrl: CONTRACTS.durianKeeperUrl, provider: getReadProvider() });
    await entropy.settle(rollId, {
      signer: await provider.getSigner(),
      pollMs: POLL_MS,
      timeoutMs: 60_000,
      onState: (s: string) =>
        onTx?.({ phase: s === "settling" ? "rolling" : "settling", message: `Durian Entropy: ${s}`, rollId }),
    });
  } else {
    onTx?.({ phase: "rolling", message: "Waiting 2 KUB Testnet blocks for the roll", rollId });
    await sleep(POLL_MS);
  }

  let settleTried = IS_MAINNET;
  while (Date.now() < deadline) {
    try {
      const found = await findResolved(kind, rollId, fromBlock);
      if (found) return found;
      if (!settleTried) {
        const game = await gameWrite(provider);
        try {
          await game.settle.staticCall(rollId);
        } catch (e) {
          const m = errText(e);
          if (/expired/.test(m)) throw new Error("Roll expired: it was not settled within 256 blocks");
          if (!/too early/.test(m)) settleTried = true; // "bad id": already settled by someone else
          throw e;
        }
        settleTried = true;
        const rc = await sendTx("Reveal roll", (gas) => game.settle(rollId, gas), (u) =>
          onTx?.({ ...u, phase: "settling", settleHash: u.hash, hash: undefined, rollId }),
        );
        const p = parseLogs(gameIface, CONTRACTS.groveGame, rc.logs).find((x) => x.name === RESOLVED_EVENT[kind]);
        if (p) return decodeResolved(kind, p);
      }
      delay = POLL_MS;
    } catch (e) {
      const m = errText(e);
      if (/Roll expired|Rejected in wallet/.test(m)) throw new Error(m);
      if (isRateLimited(e)) delay = Math.min(delay * 2, 60_000);
    }
    onTx?.({ phase: "rolling", message: "Waiting for the roll to resolve", rollId });
    await sleep(delay);
  }
  throw new Error(`Roll ${rollId} not resolved yet. It stays on chain: refresh later.`);
}

/** breed(a, b) with the randomness fee, then waits for BreedResolved. */
export async function txBreed(provider: BrowserProvider, seedA: number, seedB: number, onTx?: OnTx): Promise<BreedRoll & { hash: string }> {
  const game = await gameWrite(provider);
  const value = await rollValue();
  const rc = await sendTx("Breed", (gas) => game.breed(seedA, seedB, { ...gas, value }), onTx);
  const req = parseLogs(gameIface, CONTRACTS.groveGame, rc.logs).find((p) => p.name === "BreedRequested");
  if (!req) throw new Error("BreedRequested missing from the receipt");
  const roll = await waitForRoll(provider, "breed", BigInt(req.args.rollId), rc.blockNumber, onTx);
  return { ...roll, hash: rc.hash };
}

/** harvest(seedId) with the randomness fee, then waits for HarvestResolved. */
export async function txHarvest(provider: BrowserProvider, seedId: number, onTx?: OnTx): Promise<HarvestRoll & { hash: string }> {
  const game = await gameWrite(provider);
  const value = await rollValue();
  const rc = await sendTx("Harvest", (gas) => game.harvest(seedId, { ...gas, value }), onTx);
  const req = parseLogs(gameIface, CONTRACTS.groveGame, rc.logs).find((p) => p.name === "HarvestRequested");
  if (!req) throw new Error("HarvestRequested missing from the receipt");
  const roll = await waitForRoll(provider, "harvest", BigInt(req.args.rollId), rc.blockNumber, onTx);
  return { ...roll, hash: rc.hash };
}

export const MAX_LINE_NAME_CHARS = 14;

/** Characters the way the contract counts them (UTF-8 lead bytes = code points). */
export function nameChars(name: string): number {
  return [...name].length;
}

/** nameLine(lineId, name): discoverer only, once, 1-14 characters, unique (ASCII case-insensitive). */
export async function txNameLine(provider: BrowserProvider, lineId: number, name: string, onTx?: OnTx): Promise<{ hash: string }> {
  const n = nameChars(name);
  if (n < 1 || n > MAX_LINE_NAME_CHARS) throw new Error(`Name must be 1-${MAX_LINE_NAME_CHARS} characters`);
  if (await readNameTaken(name)) throw new Error(`"${name}" is already taken`);
  const game = await gameWrite(provider);
  const rc = await sendTx("Name line", (gas) => game.nameLine(lineId, name, gas), onTx);
  return { hash: rc.hash };
}

/** World record claim. Arguments follow CLAIM_RECORD in abi.ts (weightG is dropped once the chain computes it). */
export async function txClaimRecord(
  provider: BrowserProvider,
  rollId: bigint,
  fruit: number,
  weightG: number,
  onTx?: OnTx,
): Promise<{ hash: string; broken: boolean }> {
  if (!CLAIM_RECORD) throw new Error("World records are disabled in this build");
  const game = await gameWrite(provider);
  const args = claimRecordArgs(rollId, fruit, weightG);
  const rc = await sendTx("Claim record", (gas) => game.claimRecord(...args, gas), onTx);
  const broken = parseLogs(gameIface, CONTRACTS.groveGame, rc.logs).some((p) => p.name === "RecordBroken");
  return { hash: rc.hash, broken };
}

/**
 * USDT booster: check balance -> approve (Tether-safe: reset a non-zero allowance to 0 first) -> pay -> wait.
 * Item 3 (Mystery Seed Pod) is a roll: also pays the randomness fee and waits for PodResolved.
 */
export async function txBuyUsdtBooster(
  provider: BrowserProvider,
  item: BoosterId,
  onTx?: OnTx,
): Promise<{ hash: string; pod?: PodRoll }> {
  if (!CONTRACTS.usdt) throw new Error("USDT address missing for this network");
  const signer = await provider.getSigner();
  const me = await signer.getAddress();
  const price = USDT_BOOSTERS[item].price;
  const usdt = new Contract(CONTRACTS.usdt, erc20Iface, signer);
  const usdtRead = new Contract(CONTRACTS.usdt, erc20Iface, getReadProvider());
  const [bal, allowance]: [bigint, bigint] = await Promise.all([usdtRead.balanceOf(me), usdtRead.allowance(me, CONTRACTS.groveGame)]);
  if (bal < price) throw new Error(`Not enough USDT: need ${formatUnits(price, 6)}`);
  if (allowance < price) {
    if (allowance > 0n) await sendTx("Reset USDT allowance", (gas) => usdt.approve(CONTRACTS.groveGame, 0n, gas), onTx);
    await sendTx("Approve USDT", (gas) => usdt.approve(CONTRACTS.groveGame, price, gas), onTx);
  }
  const game = await gameWrite(provider);
  const value = item === 3 ? await rollValue() : 0n;
  const rc = await sendTx(USDT_BOOSTERS[item].label, (gas) => game.buyUsdtBooster(item, { ...gas, value }), onTx);
  if (item !== 3) return { hash: rc.hash };
  const ev = parseLogs(gameIface, CONTRACTS.groveGame, rc.logs).find((p) => p.name === "UsdtBoosterPurchased");
  if (!ev) throw new Error("UsdtBoosterPurchased missing from the receipt");
  const pod = await waitForRoll(provider, "pod", BigInt(ev.args.rollId), rc.blockNumber, onTx);
  return { hash: rc.hash, pod };
}

/** Testnet MockUSDT faucet (10 USDT). */
export async function txUsdtFaucet(provider: BrowserProvider, onTx?: OnTx): Promise<{ hash: string }> {
  if (IS_MAINNET) throw new Error("The USDT faucet is testnet only");
  const usdt = new Contract(CONTRACTS.usdt, erc20Iface, await provider.getSigner());
  const rc = await sendTx("USDT faucet", (gas) => usdt.faucet(10_000_000n, gas), onTx);
  return { hash: rc.hash };
}

export { errText as chainErrorText };
