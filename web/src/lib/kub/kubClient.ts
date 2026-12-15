"use client";

import {
  BrowserProvider,
  Contract,
  JsonRpcProvider,
  formatEther,
  formatUnits,
  parseEther,
  parseUnits,
} from "ethers";
import type { SeedGenome } from "@/game/types";
import {
  CONTRACTS,
  GROVE_GAME_ABI,
  GROVE_NFT_ABI,
  GROVE_TOKEN_ABI,
  IS_MAINNET,
  KUBLERX_QUOTER_ABI,
  KUBLERX_ROUTER_ABI,
  KUB_NET,
  USDT_ABI,
  speciesCodeToId,
  speciesIdToCode,
  tierToCode,
  traitCodeToId,
  traitIdToCode,
} from "./config";

export interface EIP1193Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on?(event: string, listener: (...args: unknown[]) => void): void;
  removeListener?(event: string, listener: (...args: unknown[]) => void): void;
}

export interface DiscoveredWallet {
  rdns: string;
  name: string;
  provider: EIP1193Provider;
}

export interface OnChainSeed {
  tokenId: number;
  genome: SeedGenome;
  harvestsUsed: number;
  bestWeightCg: number;
  parentA: number;
  parentB: number;
}

export interface KubBalances {
  kub: string;
  grove: string;
  usdt: string;
  usdtRaw: bigint;
  nftCount: number;
  recordWeightKg: number;
  ownedSeeds: OnChainSeed[];
}

// Single shared read provider with 12s polling (avoids Cloudflare 403 error code: 1006)
let _readProvider: JsonRpcProvider | null = null;
export function getReadProvider(): JsonRpcProvider {
  if (!_readProvider) {
    _readProvider = new JsonRpcProvider(KUB_NET.rpc, KUB_NET.id, {
      staticNetwork: true,
    });
    _readProvider.pollingInterval = 12_000;
  }
  return _readProvider;
}

export function discoverEip6963Wallets(
  timeoutMs = 350
): Promise<DiscoveredWallet[]> {
  if (typeof window === "undefined") return Promise.resolve([]);
  return new Promise((resolve) => {
    const found = new Map<string, DiscoveredWallet>();
    const handler = (e: Event) => {
      const d = (e as CustomEvent).detail as
        | { info?: { rdns?: string; name?: string }; provider?: EIP1193Provider }
        | undefined;
      if (d?.info?.rdns && d?.provider) {
        found.set(d.info.rdns, {
          rdns: d.info.rdns,
          name: d.info.name || d.info.rdns,
          provider: d.provider,
        });
      }
    };
    window.addEventListener("eip6963:announceProvider", handler);
    window.dispatchEvent(new Event("eip6963:requestProvider"));
    setTimeout(() => {
      window.removeEventListener("eip6963:announceProvider", handler);
      resolve([...found.values()]);
    }, timeoutMs);
  });
}

async function ensureKubNetwork(raw: EIP1193Provider): Promise<void> {
  const chainIdHex = (await raw.request({ method: "eth_chainId" })) as string;
  if (parseInt(chainIdHex, 16) === KUB_NET.id) return;
  try {
    await raw.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: KUB_NET.hex }],
    });
  } catch (err: unknown) {
    const code = (err as { code?: number })?.code;
    if (code === 4902) {
      await raw.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: KUB_NET.hex,
            chainName: KUB_NET.name,
            nativeCurrency: {
              name: KUB_NET.symbol,
              symbol: KUB_NET.symbol,
              decimals: 18,
            },
            rpcUrls: [KUB_NET.rpc],
            blockExplorerUrls: [KUB_NET.explorer],
          },
        ],
      });
    } else {
      throw err;
    }
  }
}

export async function connectInjectedKubWallet(preferredRdns?: string): Promise<{
  raw: EIP1193Provider;
  provider: BrowserProvider;
  address: string;
  walletName: string;
}> {
  const wallets = await discoverEip6963Wallets();
  let chosen =
    (preferredRdns && wallets.find((w) => w.rdns === preferredRdns)) ||
    wallets.find((w) => w.rdns === "com.kubwallet") ||
    wallets.find((w) => w.rdns === "io.metamask") ||
    wallets[0];

  if (!chosen) {
    const fallback = (window as unknown as { ethereum?: EIP1193Provider })
      .ethereum;
    if (!fallback) {
      throw new Error(
        "No EVM wallet detected. Install MetaMask or connect via KUB Wallet."
      );
    }
    chosen = { rdns: "injected", name: "Browser Wallet", provider: fallback };
  }

  await chosen.provider.request({ method: "eth_requestAccounts" });
  await ensureKubNetwork(chosen.provider);

  const provider = new BrowserProvider(chosen.provider);
  provider.pollingInterval = 12_000;
  const signer = await provider.getSigner();
  const address = await signer.getAddress();
  return { raw: chosen.provider, provider, address, walletName: chosen.name };
}

export async function connectWalletConnectKub(): Promise<{
  raw: EIP1193Provider;
  provider: BrowserProvider;
  address: string;
  walletName: string;
}> {
  const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID;
  if (!projectId) {
    throw new Error(
      "Set NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID in .env.local for KUB Wallet QR."
    );
  }
  const { EthereumProvider } = await import("@walletconnect/ethereum-provider");
  const wc = await EthereumProvider.init({
    projectId,
    chains: [KUB_NET.id],
    showQrModal: true,
    rpcMap: { [KUB_NET.id]: KUB_NET.rpc },
    customStoragePrefix: "kubwallet",
    metadata: {
      name: "Pixel Grove",
      description: "On-Chain Seed Splicing Game on KUB Chain",
      url: window.location.origin,
      icons: [`${window.location.origin}/favicon.ico`],
    },
  });
  const s = wc.session;
  if (!s || s.expiry * 1000 < Date.now()) {
    await wc.connect();
  }
  const raw = wc as unknown as EIP1193Provider;
  const provider = new BrowserProvider(raw);
  provider.pollingInterval = 12_000;
  const signer = await provider.getSigner();
  const address = await signer.getAddress();
  return { raw, provider, address, walletName: "KUB Wallet (WC)" };
}

// Legacy type-0 tx helper reading live gasPrice from KUB RPC (never hard-coded!)
export async function legacyGasOpts() {
  const { gasPrice } = await getReadProvider().getFeeData();
  return { type: 0, gasPrice: gasPrice ?? parseUnits("30", "gwei") };
}

export async function fetchKubBalances(address: string): Promise<KubBalances> {
  const pub = getReadProvider();
  const [kubWei, groveWei, usdtRaw, recWeight] = await Promise.all([
    pub.getBalance(address),
    CONTRACTS.groveToken
      ? new Contract(CONTRACTS.groveToken, GROVE_TOKEN_ABI, pub).balanceOf(
          address
        )
      : Promise.resolve(0n),
    CONTRACTS.usdt
      ? new Contract(CONTRACTS.usdt, USDT_ABI, pub).balanceOf(address)
      : Promise.resolve(0n),
    CONTRACTS.groveGame
      ? new Contract(CONTRACTS.groveGame, GROVE_GAME_ABI, pub).recordWeightCg()
      : Promise.resolve(0n),
  ]);

  const ownedSeeds: OnChainSeed[] = [];
  if (CONTRACTS.groveNft) {
    const nft = new Contract(CONTRACTS.groveNft, GROVE_NFT_ABI, pub);
    const ids: bigint[] = await nft.getSeedHistoryIds(address);
    for (const idBig of ids) {
      const tokenId = Number(idBig);
      const alive: boolean = await nft.exists(tokenId);
      if (!alive) continue;
      const owner: string = await nft.ownerOf(tokenId);
      if (owner.toLowerCase() !== address.toLowerCase()) continue;
      const sd = await nft.getSeed(tokenId);
      const t1 = traitCodeToId(Number(sd.trait1));
      const t2 = traitCodeToId(Number(sd.trait2));
      ownedSeeds.push({
        tokenId,
        harvestsUsed: Number(sd.harvestsUsed),
        bestWeightCg: Number(sd.bestWeightCg),
        parentA: Number(sd.parentA),
        parentB: Number(sd.parentB),
        genome: {
          speciesId: speciesCodeToId(Number(sd.speciesCode)),
          v: Number(sd.v),
          b: Number(sd.b),
          l: Number(sd.l),
          leafColor: Number(sd.leafColor),
          fruitColor: Number(sd.fruitColor),
          traits: [t1, t2].filter((x): x is string => Boolean(x)),
          generation: Number(sd.generation),
          cultivarName: sd.cultivarName || undefined,
          heritageTokenId: tokenId,
          solanaPassportTx: sd.solanaPassport || undefined,
          originChain: Number(sd.speciesCode) === 30 ? "Solana" : "KUB",
        },
      });
    }
  }

  return {
    kub: Number(formatEther(kubWei)).toFixed(4),
    grove: Number(formatEther(groveWei)).toFixed(1),
    usdt: Number(formatUnits(usdtRaw, 6)).toFixed(2),
    usdtRaw,
    nftCount: ownedSeeds.length,
    recordWeightKg: Number(recWeight) / 100,
    ownedSeeds,
  };
}

// 1. Claim batched harvest GROVE tokens on-chain
export async function txClaimGroveCoins(
  provider: BrowserProvider,
  amountWhole: number
): Promise<string> {
  const signer = await provider.getSigner();
  const game = new Contract(CONTRACTS.groveGame, GROVE_GAME_ABI, signer);
  const clamped = Math.min(5000, Math.max(1, Math.round(amountWhole)));
  const tx = await game.claimHarvestCoins(
    parseEther(String(clamped)),
    await legacyGasOpts()
  );
  await tx.wait();
  return tx.hash as string;
}

// 2. Mint Heritage Seed NFT on-chain
export async function txMintHeritageSeed(
  provider: BrowserProvider,
  genome: SeedGenome,
  tier: import("@/game/types").Tier,
  cultivarName: string
): Promise<{ hash: string; tokenId: number }> {
  const signer = await provider.getSigner();
  const game = new Contract(CONTRACTS.groveGame, GROVE_GAME_ABI, signer);
  const params = {
    speciesCode: speciesIdToCode(genome.speciesId),
    tier: tierToCode(tier),
    v: genome.v,
    b: genome.b,
    l: genome.l,
    leafColor: genome.leafColor,
    fruitColor: genome.fruitColor,
    trait1: traitIdToCode(genome.traits[0]),
    trait2: traitIdToCode(genome.traits[1]),
    generation: genome.generation,
    cultivarName: cultivarName.slice(0, 40),
  };
  const tx = await game.mintHeritageSeed(params, await legacyGasOpts());
  const rc = await tx.wait();

  let tokenId = 0;
  const nftIface = new Contract(CONTRACTS.groveNft, GROVE_NFT_ABI, signer)
    .interface;
  for (const log of rc.logs) {
    try {
      const parsed = nftIface.parseLog(log);
      if (parsed?.name === "SeedMinted") {
        tokenId = Number(parsed.args.tokenId);
      }
    } catch {
      // ignore non-matching logs
    }
  }
  return { hash: tx.hash as string, tokenId };
}

// 3. Testnet MockUSDT Faucet (10 test USDT)
export async function txFaucetTestUsdt(
  provider: BrowserProvider
): Promise<string> {
  const signer = await provider.getSigner();
  const usdt = new Contract(CONTRACTS.usdt, USDT_ABI, signer);
  const tx = await usdt.faucet(parseUnits("10", 6), await legacyGasOpts());
  await tx.wait();
  return tx.hash as string;
}

// Helper: Tether-safe USDT approve (resets non-zero allowance to 0 first!)
async function ensureUsdtAllowance(
  provider: BrowserProvider,
  spender: string,
  requiredAmount: bigint
): Promise<void> {
  const signer = await provider.getSigner();
  const me = await signer.getAddress();
  const usdt = new Contract(CONTRACTS.usdt, USDT_ABI, signer);
  const current: bigint = await usdt.allowance(me, spender);
  if (current >= requiredAmount) return;
  const gas = await legacyGasOpts();
  if (current > 0n) {
    await (await usdt.approve(spender, 0n, gas)).wait();
  }
  await (await usdt.approve(spender, requiredAmount, gas)).wait();
}

// Settle randomness on Testnet (2 blocks wait + settle) or Mainnet (Durian Entropy keeper!)
async function settleRandomRoll(
  provider: BrowserProvider,
  receipt: { logs: { topics: string[]; data: string; address: string }[] },
  onStatus?: (msg: string) => void
): Promise<{ rollId: bigint; mintedTokenId: number }> {
  const signer = await provider.getSigner();
  const game = new Contract(CONTRACTS.groveGame, GROVE_GAME_ABI, signer);

  if (IS_MAINNET) {
    // Use real Durian Entropy V2.1 keeper + automatic player fallback!
    const { DurianEntropy } = await import("./durian-entropy.js");
    const entropy = new DurianEntropy({
      address: CONTRACTS.durianEntropy,
      workerUrl: CONTRACTS.durianKeeperUrl,
      provider,
    });
    const rollId: bigint = entropy.idFromReceipt(receipt);
    onStatus?.("Waiting for Durian Entropy keeper reveal (~6–9s)...");
    await entropy.settle(rollId, {
      signer,
      pollMs: 4000,
      onState: (s: string) => onStatus?.(`Durian Entropy: ${s}...`),
    });
    const mintedTokenId = Number(await game.rollResultTokenId(rollId));
    return { rollId, mintedTokenId };
  }

  // Testnet stand-in: wait 2 blocks (~6.5s) then call settle(rollId)
  const rollId: bigint = await game.lastReqId();
  onStatus?.("Waiting 2 KUB Testnet blocks (~6.5s) for commit-reveal...");
  await new Promise((res) => setTimeout(res, 6800));
  onStatus?.("Revealing provably-fair roll on KUB Testnet...");
  const settleTx = await game.settle(rollId, await legacyGasOpts());
  await settleTx.wait();
  const mintedTokenId = Number(await game.rollResultTokenId(rollId));
  return { rollId, mintedTokenId };
}

// 4. Buy USDT Greenhouse Booster (1=Starlit 0.05 USDT, 2=Pot 0.10 USDT, 3=Mystery Pod 0.05 USDT + Randomness)
export async function txBuyUsdtBooster(
  provider: BrowserProvider,
  itemType: 1 | 2 | 3,
  onStatus?: (msg: string) => void
): Promise<{ hash: string; mintedTokenId?: number }> {
  const price = itemType === 2 ? 100_000n : 50_000n;
  onStatus?.("Checking & approving USDT (Tether-safe 6 decimals)...");
  await ensureUsdtAllowance(provider, CONTRACTS.groveGame, price);

  const signer = await provider.getSigner();
  const game = new Contract(CONTRACTS.groveGame, GROVE_GAME_ABI, signer);
  const gas = await legacyGasOpts();

  let value = 0n;
  if (itemType === 3 && IS_MAINNET) {
    const baseFee: bigint = await game.randomnessFee();
    value = baseFee * 2n; // 2x headroom; contract refunds surplus!
  }

  onStatus?.("Sending USDT purchase tx on KUB...");
  const tx = await game.buyUsdtBooster(itemType, { ...gas, value });
  const rc = await tx.wait();

  if (itemType === 3) {
    const { mintedTokenId } = await settleRandomRoll(provider, rc, onStatus);
    return { hash: tx.hash as string, mintedTokenId };
  }
  return { hash: tx.hash as string };
}

// 5. Burn-to-Breed 2 Heritage NFTs with Provably-Fair Randomness
export async function txBurnToBreed(
  provider: BrowserProvider,
  tokenA: number,
  tokenB: number,
  childName: string,
  onStatus?: (msg: string) => void
): Promise<{ hash: string; mintedTokenId: number }> {
  const signer = await provider.getSigner();
  const game = new Contract(CONTRACTS.groveGame, GROVE_GAME_ABI, signer);
  const gas = await legacyGasOpts();

  let value = 0n;
  if (IS_MAINNET) {
    const baseFee: bigint = await game.randomnessFee();
    value = baseFee * 2n;
  }

  onStatus?.("Burning 2 Heritage Seeds & requesting randomness...");
  const tx = await game.burnToBreed(tokenA, tokenB, childName || "Entropy Hybrid", {
    ...gas,
    value,
  });
  const rc = await tx.wait();
  const { mintedTokenId } = await settleRandomRoll(provider, rc, onStatus);
  return { hash: tx.hash as string, mintedTokenId };
}

// 6. KUBLERX Swap KUB -> USDT (Mainnet only, exact defi-master.md §7A)
export async function quoteKubToUsdt(kubAmount: string): Promise<string> {
  if (!IS_MAINNET) return (Number(kubAmount) * 0.443).toFixed(3);
  const pub = getReadProvider();
  const quoter = new Contract(CONTRACTS.kublerxQuoter, KUBLERX_QUOTER_ABI, pub);
  const amountIn = parseEther(kubAmount);
  const [out] = await quoter.quoteExactInputSingle.staticCall({
    tokenIn: CONTRACTS.kkub,
    tokenOut: CONTRACTS.usdt,
    amountIn,
    fee: 500,
    sqrtPriceLimitX96: 0,
  });
  return Number(formatUnits(out, 6)).toFixed(4);
}

export async function txSwapKubToUsdt(
  provider: BrowserProvider,
  kubAmount: string
): Promise<string> {
  if (!IS_MAINNET) {
    throw new Error("KUBLERX KKUB/USDT pool is Mainnet-only. Use Test USDT Faucet on Testnet!");
  }
  const signer = await provider.getSigner();
  const me = await signer.getAddress();
  const amountIn = parseEther(kubAmount);
  const pub = getReadProvider();
  const quoter = new Contract(CONTRACTS.kublerxQuoter, KUBLERX_QUOTER_ABI, pub);
  const [quotedOut] = await quoter.quoteExactInputSingle.staticCall({
    tokenIn: CONTRACTS.kkub,
    tokenOut: CONTRACTS.usdt,
    amountIn,
    fee: 500,
    sqrtPriceLimitX96: 0,
  });

  const router = new Contract(CONTRACTS.kublerxRouter, KUBLERX_ROUTER_ABI, signer);
  const deadline = Math.floor(Date.now() / 1000) + 600;
  const params = {
    tokenIn: CONTRACTS.kkub,
    tokenOut: CONTRACTS.usdt,
    fee: 500,
    recipient: me,
    deadline,
    amountIn,
    amountOutMinimum: (quotedOut * 990n) / 1000n, // 1% slippage tolerance
    sqrtPriceLimitX96: 0,
  };
  await router.exactInputSingle.staticCall(params, { value: amountIn });
  const tx = await router.exactInputSingle(params, {
    value: amountIn,
    ...(await legacyGasOpts()),
  });
  await tx.wait();
  return tx.hash as string;
}

// 7. Solana Cross-Chain -> Mint Solana Sunberry NFT on KUB
export async function txClaimSolanaSunberryOnKub(
  provider: BrowserProvider,
  solanaTxSig: string
): Promise<{ hash: string; tokenId: number }> {
  const signer = await provider.getSigner();
  const game = new Contract(CONTRACTS.groveGame, GROVE_GAME_ABI, signer);
  const tx = await game.claimSolanaSunberry(solanaTxSig, await legacyGasOpts());
  const rc = await tx.wait();
  let tokenId = 0;
  for (const log of rc.logs) {
    try {
      const parsed = game.interface.parseLog(log);
      if (parsed?.name === "SolanaSunberryClaimed") {
        tokenId = Number(parsed.args.tokenId);
      }
    } catch {
      // ignore
    }
  }
  return { hash: tx.hash as string, tokenId };
}

// 8. KUB -> Solana Passport Stamp (record Solana tx signature inside KUB NFT)
export async function txStampSolanaPassportOnKub(
  provider: BrowserProvider,
  tokenId: number,
  solanaTxSig: string
): Promise<string> {
  const signer = await provider.getSigner();
  const game = new Contract(CONTRACTS.groveGame, GROVE_GAME_ABI, signer);
  const tx = await game.stampSolanaPassport(
    tokenId,
    solanaTxSig,
    await legacyGasOpts()
  );
  await tx.wait();
  return tx.hash as string;
}
