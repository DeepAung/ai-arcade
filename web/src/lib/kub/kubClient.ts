"use client";

import { BrowserProvider, Contract, formatEther, formatUnits, parseEther, parseUnits } from "ethers";
import {
  CONTRACTS,
  IS_MAINNET,
  KUBLERX_QUOTER_ABI,
  KUBLERX_ROUTER_ABI,
  KUB_NET,
} from "./config";
import { ERC20_ABI, KKUB_ABI, KKUB_UNWRAPPER_ABI, NFT_ABI } from "./abi";
import { getReadProvider, legacyGasOpts } from "./rpc";
import { readBalances, txBuyUsdtBooster as groveBuyUsdtBooster, txUsdtFaucet } from "./grove";

export { getReadProvider, legacyGasOpts };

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

export interface KubBalances {
  kub: string;
  usdt: string;
  usdtRaw: bigint;
  /** Seed NFTs held now. The seeds themselves come from useGroveChain() (rev 2). */
  nftCount: number;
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

/** True when the wallet sits on the app's KUB network. */
export function isKubChain(chainId: number | undefined): boolean {
  return chainId === KUB_NET.id;
}

/**
 * Reads the wallet's live chain (not the value cached at connect time). On the wrong chain it asks the wallet to
 * switch (adding KUB first when unknown); this only runs from a player's own click on a chain action.
 * Throws if the player refuses or the wallet stays on another chain.
 */
export async function assertKubNetwork(provider: BrowserProvider): Promise<void> {
  const read = async () => parseInt((await provider.send("eth_chainId", [])) as string, 16);
  let chainId = await read();
  if (isKubChain(chainId)) return;
  try {
    await switchToKubNetwork({ request: ({ method, params }) => provider.send(method, (params ?? []) as unknown[]) } as EIP1193Provider);
    chainId = await read();
  } catch {
    /* refused or unsupported: fall through to the error below */
  }
  if (!isKubChain(chainId)) {
    throw new Error(`Your wallet is on another network (chain ${chainId}). Switch it to ${KUB_NET.name} (chain ${KUB_NET.id}) and try again.`);
  }
}

/**
 * One-tap network switch, run only from the explicit "Switch network" button (never automatic):
 * asks the wallet to switch, and to add the chain first when the wallet does not know it.
 */
export async function switchToKubNetwork(raw: EIP1193Provider): Promise<void> {
  try {
    await raw.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: KUB_NET.hex }],
    });
  } catch (err: unknown) {
    // ethers wraps wallet errors: the EIP-1193 code can sit on err, err.error or err.info.error
    const e = err as { code?: unknown; error?: { code?: unknown }; info?: { error?: { code?: unknown } } };
    const code = [e?.code, e?.error?.code, e?.info?.error?.code].find((c) => typeof c === "number");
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
  chainId: number;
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
  // No automatic network switch: the UI shows a one-tap "Switch network" button instead.

  const chainIdHex = (await chosen.provider.request({ method: "eth_chainId" })) as string;
  const provider = new BrowserProvider(chosen.provider, "any"); // "any": keep working after the wallet switches chain
  provider.pollingInterval = 12_000;
  const signer = await provider.getSigner();
  const address = await signer.getAddress();
  return { raw: chosen.provider, provider, address, walletName: chosen.name, chainId: parseInt(chainIdHex, 16) };
}

export async function connectWalletConnectKub(): Promise<{
  raw: EIP1193Provider;
  provider: BrowserProvider;
  address: string;
  walletName: string;
  chainId: number;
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
  const provider = new BrowserProvider(raw, "any");
  provider.pollingInterval = 12_000;
  const signer = await provider.getSigner();
  const address = await signer.getAddress();
  return { raw, provider, address, walletName: "KUB Wallet (WC)", chainId: KUB_NET.id };
}

export async function fetchKubBalances(address: string): Promise<KubBalances> {
  const [b, nftCount] = await Promise.all([
    readBalances(address),
    CONTRACTS.groveNft
      ? new Contract(CONTRACTS.groveNft, NFT_ABI, getReadProvider()).balanceOf(address).then(Number)
      : Promise.resolve(0),
  ]);
  return { kub: b.kub, usdt: b.usdt, usdtRaw: b.usdtRaw, nftCount };
}

// 1. Testnet MockUSDT faucet (10 test USDT)
export async function txFaucetTestUsdt(provider: BrowserProvider): Promise<string> {
  return (await txUsdtFaucet(provider)).hash;
}

// 2. USDT greenhouse booster (1 = Starlit 0.05 USDT, 2 = pot 0.10 USDT, 3 = Mystery Seed Pod 0.05 USDT + a roll)
export async function txBuyUsdtBooster(
  provider: BrowserProvider,
  itemType: 1 | 2 | 3,
  onStatus?: (msg: string) => void,
): Promise<{ hash: string; mintedTokenId?: number }> {
  const res = await groveBuyUsdtBooster(provider, itemType, (u) => onStatus?.(u.message));
  return { hash: res.hash, mintedTokenId: res.pod?.tokenId };
}

// 3. KUBLERX swaps between KUB and USDT (Mainnet only: the KKUB/USDT 0.05% pool, docs/ai-arcade.md defi-master §6-7)
const POOL_FEE = 500;
const SLIPPAGE_BPS = 100n; // 1%

async function quoteExact(tokenIn: string, tokenOut: string, amountIn: bigint): Promise<bigint> {
  const quoter = new Contract(CONTRACTS.kublerxQuoter, KUBLERX_QUOTER_ABI, getReadProvider());
  const [out] = await quoter.quoteExactInputSingle.staticCall({ tokenIn, tokenOut, amountIn, fee: POOL_FEE, sqrtPriceLimitX96: 0 });
  return out as bigint;
}

export async function quoteKubToUsdt(kubAmount: string): Promise<string> {
  const out = await quoteExact(CONTRACTS.kkub, CONTRACTS.usdt, parseEther(kubAmount));
  return Number(formatUnits(out, 6)).toFixed(4);
}

export async function quoteUsdtToKub(usdtAmount: string): Promise<string> {
  const out = await quoteExact(CONTRACTS.usdt, CONTRACTS.kkub, parseUnits(usdtAmount, 6));
  return Number(formatEther(out)).toFixed(4);
}

async function swapParams(provider: BrowserProvider, tokenIn: string, tokenOut: string, amountIn: bigint) {
  const me = await (await provider.getSigner()).getAddress();
  const quotedOut = await quoteExact(tokenIn, tokenOut, amountIn);
  return {
    tokenIn,
    tokenOut,
    fee: POOL_FEE,
    recipient: me,
    deadline: Math.floor(Date.now() / 1000) + 600,
    amountIn,
    amountOutMinimum: (quotedOut * (10_000n - SLIPPAGE_BPS)) / 10_000n,
    sqrtPriceLimitX96: 0,
  };
}

/** Dry-runs the swap on the public RPC (the same one that quoted it) as the player, so a bad wallet RPC cannot break the check. */
async function simulateSwap(params: Awaited<ReturnType<typeof swapParams>>, value: bigint): Promise<void> {
  const router = new Contract(CONTRACTS.kublerxRouter, KUBLERX_ROUTER_ABI, getReadProvider());
  await router.exactInputSingle.staticCall(params, { from: params.recipient, value });
}

/** KUB -> USDT in one tx: the router wraps the KUB sent as value. */
export async function txSwapKubToUsdt(provider: BrowserProvider, kubAmount: string): Promise<string> {
  if (!IS_MAINNET) throw new Error("The KUBLERX KKUB/USDT pool is Mainnet-only. Use the Test USDT faucet on Testnet.");
  await assertKubNetwork(provider);
  const amountIn = parseEther(kubAmount);
  const params = await swapParams(provider, CONTRACTS.kkub, CONTRACTS.usdt, amountIn);
  const router = new Contract(CONTRACTS.kublerxRouter, KUBLERX_ROUTER_ABI, await provider.getSigner());
  await simulateSwap(params, amountIn);
  const tx = await router.exactInputSingle(params, { value: amountIn, ...(await legacyGasOpts()) });
  await tx.wait();
  return tx.hash as string;
}

/**
 * USDT -> KUB: swap to KKUB (to the player), then unwrap through the Unwrapper.
 * The router's unwrapWETH9 reverts on mainnet (KKUB.withdraw needs KYC). The Unwrapper pays with transfer(),
 * so a smart-account wallet (KUB Wallet) cannot receive KUB from it: that player keeps KKUB (1:1 with KUB).
 */
export async function txSwapUsdtToKub(
  provider: BrowserProvider,
  usdtAmount: string,
  onStatus?: (msg: string) => void,
): Promise<{ hashes: string[]; unwrapped: boolean; kkubOut: string }> {
  if (!IS_MAINNET) throw new Error("The KUBLERX KKUB/USDT pool is Mainnet-only.");
  await assertKubNetwork(provider);
  const signer = await provider.getSigner();
  const me = await signer.getAddress();
  const amountIn = parseUnits(usdtAmount, 6);
  const hashes: string[] = [];

  const usdt = new Contract(CONTRACTS.usdt, ERC20_ABI, signer);
  const allowance: bigint = await usdt.allowance(me, CONTRACTS.kublerxRouter);
  if (allowance < amountIn) {
    onStatus?.("Approving USDT for the KUBLERX router...");
    if (allowance > 0n) await (await usdt.approve(CONTRACTS.kublerxRouter, 0n, await legacyGasOpts())).wait(); // Tether: reset to 0 first
    await (await usdt.approve(CONTRACTS.kublerxRouter, amountIn, await legacyGasOpts())).wait();
  }

  const kkub = new Contract(CONTRACTS.kkub, KKUB_ABI, signer);
  const before: bigint = await kkub.balanceOf(me);
  const params = await swapParams(provider, CONTRACTS.usdt, CONTRACTS.kkub, amountIn);
  const router = new Contract(CONTRACTS.kublerxRouter, KUBLERX_ROUTER_ABI, signer);
  onStatus?.(`Swapping ${usdtAmount} USDT → KKUB on KUBLERX...`);
  await simulateSwap(params, 0n);
  const swapTx = await router.exactInputSingle(params, await legacyGasOpts());
  await swapTx.wait();
  hashes.push(swapTx.hash as string);
  const kkubOut: bigint = (await kkub.balanceOf(me)) - before;

  onStatus?.("Approving KKUB for the Unwrapper...");
  await (await kkub.approve(CONTRACTS.kkubUnwrapper, kkubOut, await legacyGasOpts())).wait();

  const unwrapper = new Contract(CONTRACTS.kkubUnwrapper, KKUB_UNWRAPPER_ABI, signer);
  try {
    await unwrapper.withdraw.staticCall(kkubOut);
  } catch {
    // Smart-account wallets cannot take the Unwrapper's 2,300-gas transfer(); the KKUB stays in the wallet.
    return { hashes, unwrapped: false, kkubOut: formatEther(kkubOut) };
  }
  onStatus?.("Unwrapping KKUB → KUB...");
  const unwrapTx = await unwrapper.withdraw(kkubOut, await legacyGasOpts());
  await unwrapTx.wait();
  hashes.push(unwrapTx.hash as string);
  return { hashes, unwrapped: true, kkubOut: formatEther(kkubOut) };
}
