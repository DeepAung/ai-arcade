// KUB network and contract addresses.
// Default network: mainnet (chain 96) once its addresses exist (NEXT_PUBLIC_* env vars or
// contracts/deployments/mainnet.json), otherwise testnet. NEXT_PUBLIC_KUB_NETWORK=mainnet|testnet
// forces one. Addresses resolve in order: NEXT_PUBLIC_* env var, then the deployment table for the
// network (testnet.json / mainnet.json).

import testnetDeployment from "../../../../contracts/deployments/testnet.json";
import mainnetDeployment from "../../../../contracts/deployments/mainnet.json";

const ENV_NET = process.env.NEXT_PUBLIC_KUB_NETWORK;
const MAINNET_ADDRESSES_CONFIGURED = Boolean(
  process.env.NEXT_PUBLIC_GROVE_GAME_ADDRESS || process.env.NEXT_PUBLIC_GROVE_NFT_ADDRESS,
);

export const IS_MAINNET =
  ENV_NET === "mainnet" ? true : ENV_NET === "testnet" ? false : MAINNET_ADDRESSES_CONFIGURED;

export const KUB_NET = IS_MAINNET
  ? {
      id: 96,
      hex: "0x60",
      name: "KUB Mainnet",
      symbol: "KUB",
      rpc: "https://rpc.bitkubchain.io",
      fallbackRpc: "https://rpc.kubchain.io",
      explorer: "https://www.kubscan.com",
    }
  : {
      id: 25925,
      hex: "0x6545",
      name: "KUB Testnet",
      symbol: "tKUB",
      rpc: "https://rpc-testnet.bitkubchain.io",
      fallbackRpc: "https://rpc-testnet.bitkubchain.io",
      explorer: "https://testnet.kubscan.com",
    };

interface Deployment {
  PixelGroveGame: string;
  PixelGroveNFT: string;
  /** Absent in deployments made before the seed market and the Solana pass existed. */
  PixelGroveMarket?: string;
  SolanaGreenhousePass?: string;
  MockUSDT?: string;
}

/** KUB Mainnet addresses, from contracts/deployments/mainnet.json (Ship Engineer fills it at deploy time). */
export const MAINNET_DEPLOYMENT: Deployment = (mainnetDeployment as { contracts: Deployment }).contracts;

const TESTNET_DEPLOYMENT = (testnetDeployment as { contracts: Deployment }).contracts;
const DEPLOYMENT: Deployment = IS_MAINNET ? MAINNET_DEPLOYMENT : TESTNET_DEPLOYMENT;

/** Bridged Tether USD on KUB Mainnet (6 decimals). */
const MAINNET_USDT = "0x21CdC3706B8C7B1836Df0E533Dd884069521350B";

export const CONTRACTS = {
  groveGame: process.env.NEXT_PUBLIC_GROVE_GAME_ADDRESS || DEPLOYMENT.PixelGroveGame || "",
  groveNft: process.env.NEXT_PUBLIC_GROVE_NFT_ADDRESS || DEPLOYMENT.PixelGroveNFT || "",
  groveMarket: process.env.NEXT_PUBLIC_GROVE_MARKET_ADDRESS || DEPLOYMENT.PixelGroveMarket || "",
  solanaPass: process.env.NEXT_PUBLIC_SOLANA_PASS_ADDRESS || DEPLOYMENT.SolanaGreenhousePass || "",
  usdt: process.env.NEXT_PUBLIC_USDT_ADDRESS || (IS_MAINNET ? MAINNET_USDT : DEPLOYMENT.MockUSDT || ""),
  // Mainnet DeFi & Entropy addresses (from docs/ai-arcade.md)
  kkub: "0x67eBD850304c70d983B2d1b93ea79c7CD6c3F6b5",
  kkubUnwrapper: "0xff76DD8086428EBC4Ed1b14B0e56E95eDc46a315",
  kublerxRouter: "0x6A37687F06780ee8B1b8634b7f7c053cCc58672a",
  kublerxQuoter: "0x63661462C66f13eD121f394Dc57726c1c33672de",
  durianEntropy: "0xa32236611eC11980B1F15760eB3432f7e25EFdC8",
  durianKeeperUrl: "https://keeper-v21.durianfun.xyz/reveal",
};

/** True once the selected network has the two contracts the game needs. False on mainnet = "not deployed yet". */
export const NETWORK_DEPLOYED = Boolean(CONTRACTS.groveGame && CONTRACTS.groveNft);

/** Polling floor for every chain wait (public KUB RPCs ban IPs that poll faster). */
export const POLL_MS = 12_000;

export function explorerTxUrl(hash: string): string {
  return `${KUB_NET.explorer}/tx/${hash}`;
}

export function explorerAddressUrl(addr: string): string {
  return `${KUB_NET.explorer}/address/${addr}`;
}

export function explorerTokenUrl(token: string, tokenId: number | bigint): string {
  return `${KUB_NET.explorer}/token/${token}/instance/${tokenId}`;
}

// Minimal ABIs used by the wallet panels (note: USDT approve omits `returns (bool)` per Tether spec)
export { ERC20_ABI as USDT_ABI } from "./abi";

export const KUBLERX_QUOTER_ABI = [
  "function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96)) returns (uint256 amountOut,uint160,uint32,uint256)",
];

export const KUBLERX_ROUTER_ABI = [
  "function exactInputSingle((address tokenIn,address tokenOut,uint24 fee,address recipient,uint256 deadline,uint256 amountIn,uint256 amountOutMinimum,uint160 sqrtPriceLimitX96)) payable returns (uint256)",
];
