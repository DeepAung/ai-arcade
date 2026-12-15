import { SPECIES, TIER_ORDER, TRAITS } from "@/game/data";
import type { Tier } from "@/game/types";

export const IS_MAINNET = process.env.NEXT_PUBLIC_KUB_NETWORK === "mainnet";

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

export const CONTRACTS = {
  usdt:
    process.env.NEXT_PUBLIC_USDT_ADDRESS ||
    (IS_MAINNET ? "0x21CdC3706B8C7B1836Df0E533Dd884069521350B" : ""),
  groveToken: process.env.NEXT_PUBLIC_GROVE_TOKEN_ADDRESS || "",
  groveNft: process.env.NEXT_PUBLIC_GROVE_NFT_ADDRESS || "",
  groveGame: process.env.NEXT_PUBLIC_GROVE_GAME_ADDRESS || "",
  // Mainnet DeFi & Entropy addresses (from docs/ai-arcade.md)
  kkub: "0x67eBD850304c70d983B2d1b93ea79c7CD6c3F6b5",
  kublerxRouter: "0x6A37687F06780ee8B1b8634b7f7c053cCc58672a",
  kublerxQuoter: "0x63661462C66f13eD121f394Dc57726c1c33672de",
  durianEntropy: "0xa32236611eC11980B1F15760eB3432f7e25EFdC8",
  durianKeeperUrl: "https://keeper-v21.durianfun.xyz/reveal",
};

export function explorerTxUrl(hash: string): string {
  return `${KUB_NET.explorer}/tx/${hash}`;
}

export function explorerAddressUrl(addr: string): string {
  return `${KUB_NET.explorer}/address/${addr}`;
}

// Species / Tier / Trait numeric code conversions matching Solidity structs
export function speciesIdToCode(speciesId: string): number {
  const idx = SPECIES.findIndex((s) => s.id === speciesId);
  return idx >= 0 ? idx : 0;
}

export function speciesCodeToId(code: number): string {
  return SPECIES[code]?.id ?? SPECIES[0].id;
}

export function tierToCode(tier: Tier): number {
  const idx = TIER_ORDER.indexOf(tier);
  return idx >= 0 ? idx : 0;
}

export function traitIdToCode(traitId?: string): number {
  if (!traitId) return 0;
  const idx = TRAITS.findIndex((t) => t.id === traitId);
  return idx >= 0 ? idx + 1 : 0;
}

export function traitCodeToId(code: number): string | undefined {
  if (code <= 0) return undefined;
  return TRAITS[code - 1]?.id;
}

// Minimal verified ABIs (note: USDT approve/transfer omit `returns (bool)` per Tether spec!)
export const USDT_ABI = [
  "function decimals() view returns (uint8)",
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address,address) view returns (uint256)",
  "function approve(address,uint256)",
  "function faucet(uint256)", // MockUSDT testnet only
];

export const GROVE_TOKEN_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function symbol() view returns (string)",
];

export const GROVE_NFT_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function ownerOf(uint256) view returns (address)",
  "function exists(uint256) view returns (bool)",
  "function getSeedHistoryIds(address) view returns (uint256[])",
  "function getSeed(uint256) view returns (tuple(uint16 speciesCode,uint8 tier,uint8 v,uint8 b,uint8 l,uint8 leafColor,uint8 fruitColor,uint8 trait1,uint8 trait2,uint16 generation,uint32 parentA,uint32 parentB,uint8 harvestsUsed,uint16 bestWeightCg,address breeder,string cultivarName,string solanaPassport))",
];

export const GROVE_GAME_ABI = [
  "function claimHarvestCoins(uint256 amountWei)",
  "function mintFeeForTier(uint8 tier) view returns (uint256)",
  "function mintHeritageSeed((uint16 speciesCode,uint8 tier,uint8 v,uint8 b,uint8 l,uint8 leafColor,uint8 fruitColor,uint8 trait1,uint8 trait2,uint16 generation,string cultivarName) p) returns (uint256)",
  "function recordTreeHarvest(uint256 tokenId, uint16 weightCg)",
  "function buyUsdtBooster(uint8 itemType) payable returns (uint256)",
  "function burnToBreed(uint256 tokenA, uint256 tokenB, string childName) payable returns (uint256)",
  "function claimSolanaSunberry(string solanaTxSig) returns (uint256)",
  "function stampSolanaPassport(uint256 tokenId, string solanaTxSig)",
  "function randomnessFee() view returns (uint256)",
  "function rollResultTokenId(uint256) view returns (uint256)",
  "function recordHolder() view returns (address)",
  "function recordWeightCg() view returns (uint16)",
  // Testnet stand-in functions
  "function lastReqId() view returns (uint256)",
  "function settle(uint256 id)",
  // Events
  "event SeedMinted(uint256 indexed tokenId, address indexed breeder, uint16 speciesCode, uint8 tier, string cultivarName)",
  "event RandomRequested(uint256 indexed id, address indexed player, uint64 atBlock)",
  "event BurnToBreedRequested(uint256 indexed rollId, address indexed player, uint256 parentA, uint256 parentB)",
  "event UsdtBoosterPurchased(address indexed player, uint8 itemType, uint256 usdtAmount, uint256 rollId)",
  "event RollFulfilled(uint256 indexed rollId, address indexed player, uint256 tokenId, uint16 speciesCode, uint8 tier, uint8 trait1)",
  "event SolanaSunberryClaimed(address indexed player, uint256 indexed tokenId, string solanaTxSig)",
];

export const KUBLERX_QUOTER_ABI = [
  "function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96)) returns (uint256 amountOut,uint160,uint32,uint256)",
];

export const KUBLERX_ROUTER_ABI = [
  "function exactInputSingle((address tokenIn,address tokenOut,uint24 fee,address recipient,uint256 deadline,uint256 amountIn,uint256 amountOutMinimum,uint160 sqrtPriceLimitX96)) payable returns (uint256)",
];
