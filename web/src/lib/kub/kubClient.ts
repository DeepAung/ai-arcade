"use client";

import { BrowserProvider, Contract, formatUnits, parseEther } from "ethers";
import {
  CONTRACTS,
  GROVE_TOKEN_ABI,
  IS_MAINNET,
  KUBLERX_QUOTER_ABI,
  KUBLERX_ROUTER_ABI,
  KUB_NET,
} from "./config";
import { GAME_ABI, NFT_ABI } from "./abi";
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
  grove: string;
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
  const provider = new BrowserProvider(chosen.provider);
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
  const provider = new BrowserProvider(raw);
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
  return { kub: b.kub, grove: b.grove, usdt: b.usdt, usdtRaw: b.usdtRaw, nftCount };
}

// 1. Claim batched harvest GROVE tokens on-chain (5,000 per call, 10,000 per 24 h)
export async function txClaimGroveCoins(provider: BrowserProvider, amountWhole: number): Promise<string> {
  const signer = await provider.getSigner();
  const game = new Contract(CONTRACTS.groveGame, ["function claimHarvestCoins(uint256 amountWei)"], signer);
  const clamped = Math.min(5000, Math.max(1, Math.round(amountWhole)));
  const tx = await game.claimHarvestCoins(parseEther(String(clamped)), await legacyGasOpts());
  await tx.wait();
  return tx.hash as string;
}

// 2. Testnet MockUSDT faucet (10 test USDT)
export async function txFaucetTestUsdt(provider: BrowserProvider): Promise<string> {
  return (await txUsdtFaucet(provider)).hash;
}

// 3. USDT greenhouse booster (1 = Starlit 0.05 USDT, 2 = pot 0.10 USDT, 3 = Mystery Seed Pod 0.05 USDT + a roll)
export async function txBuyUsdtBooster(
  provider: BrowserProvider,
  itemType: 1 | 2 | 3,
  onStatus?: (msg: string) => void,
): Promise<{ hash: string; mintedTokenId?: number }> {
  const res = await groveBuyUsdtBooster(provider, itemType, (u) => onStatus?.(u.message));
  return { hash: res.hash, mintedTokenId: res.pod?.tokenId };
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
  const game = new Contract(CONTRACTS.groveGame, GAME_ABI, signer);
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
  const game = new Contract(CONTRACTS.groveGame, GAME_ABI, signer);
  const tx = await game.stampSolanaPassport(
    tokenId,
    solanaTxSig,
    await legacyGasOpts()
  );
  await tx.wait();
  return tx.hash as string;
}
