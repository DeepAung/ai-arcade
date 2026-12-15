// ABI fragments of the rev 2 game contract (contracts/contracts/PixelGroveGameBase.sol on branch `contract`)
// and PixelGroveNFT. Hand-written human-readable ABI: only what the web app calls.
//
// Calls that may still change on the contract side are isolated below (CLAIM_RECORD). A signature change is a
// one-line edit there; nothing else in the app hard-codes their arguments.

/**
 * World record claim. The live testnet game (0xcdEE…aca2) still has claimRecord(rollId, fruit, weightG).
 * main's contract source (PR #6 fix) is claimRecord(rollId, fruit): the chain recomputes the weight with
 * fruitWeightG. After that redeploy, swap in this line (one-line edit; claimRecordArgs() passes only as many
 * arguments as the fragment declares). Set to null to disable records.
 *   "function claimRecord(uint256 rollId, uint8 fruit)"
 */
export const CLAIM_RECORD: string | null = "function claimRecord(uint256 rollId, uint8 fruit, uint32 weightG)";

export const GAME_ABI = [
  // Seeds and rolls
  "function mintBaseSeed(uint16 lineId) returns (uint256 tokenId)",
  "function breed(uint256 seedA, uint256 seedB) payable returns (uint256 rollId)",
  "function harvest(uint256 seedId) payable returns (uint256 rollId)",
  "function nameLine(uint16 lineId, string name)",
  "function buyUsdtBooster(uint8 itemType) payable returns (uint256 rollId)",
  "function claimHarvestCoins(uint256 amountWei)",
  "function claimSolanaSunberry(string solanaTxSig) returns (uint256 tokenId)",
  "function stampSolanaPassport(uint256 tokenId, string solanaTxSig)",
  ...(CLAIM_RECORD ? [CLAIM_RECORD] : []),
  // Testnet stand-in only: anyone settles a roll 2..256 blocks after the request
  "function settle(uint256 id)",
  // Views
  "function randomnessFee() view returns (uint256)",
  "function lineCount() view returns (uint256)",
  "function lines(uint256 lineId) view returns (uint16 parentA, uint16 parentB, uint8 depth, uint64 genotype, uint8 muV, uint8 muB, uint8 muL, uint16 h2, uint8 sig1, uint8 sig2, uint16 w0g, uint8 part, address discoverer, uint64 discoveredAt, string name)",
  "function pairLine(uint16 a, uint16 b) view returns (uint16)",
  "function nameTaken(string name) view returns (bool)",
  "function harvestPending(uint256 seedId) view returns (bool)",
  "function rngOf(uint256 rollId) view returns (uint256)",
  "function rollResultTokenId(uint256 rollId) view returns (uint256)",
  "function records(uint16 lineId) view returns (uint32 weightG, uint8 fruit, uint64 rollId, uint64 at, address owner)",
  "function allRecords() view returns (tuple(uint32 weightG, uint8 fruit, uint64 rollId, uint64 at, address owner)[])",
  "function MAX_NAME_CHARS() view returns (uint256)",
  // Events
  "event BreedRequested(uint256 indexed rollId, address indexed player, uint32 parentA, uint32 parentB)",
  "event HarvestRequested(uint256 indexed rollId, address indexed player, uint32 seedId)",
  "event BreedResolved(uint256 indexed rollId, address indexed player, uint256 indexed tokenId, uint16 line, bool known, uint256 rng)",
  "event HarvestResolved(uint256 indexed rollId, address indexed player, uint32 indexed seedId, uint32 seedReturned, uint256 rng)",
  "event PodResolved(uint256 indexed rollId, address indexed player, uint256 indexed tokenId, uint16 line, uint256 rng)",
  "event LineDiscovered(uint16 indexed lineId, uint16 parentA, uint16 parentB, address indexed discoverer, uint256 rollId)",
  "event LineNamed(uint16 indexed lineId, address indexed by, string name)",
  "event RecordBroken(uint16 indexed lineId, address indexed owner, uint32 weightG, uint64 rollId, uint8 fruit, uint32 previousWeightG)",
  "event UsdtBoosterPurchased(address indexed player, uint8 itemType, uint256 usdtAmount, uint256 rollId)",
  "event HarvestCoinsClaimed(address indexed player, uint256 amount)",
  "event SolanaSunberryClaimed(address indexed player, uint256 tokenId, string solanaTxSig)",
] as const;

/** Arguments for CLAIM_RECORD, trimmed to the arity of the fragment above. */
export function claimRecordArgs(rollId: bigint, fruit: number, weightG: number): unknown[] {
  if (!CLAIM_RECORD) throw new Error("World records are disabled in this build");
  const arity = (CLAIM_RECORD.slice(CLAIM_RECORD.indexOf("(") + 1, CLAIM_RECORD.indexOf(")")).match(/,/g)?.length ?? 0) + 1;
  return [rollId, fruit, weightG].slice(0, arity);
}

export const NFT_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function exists(uint256 tokenId) view returns (bool)",
  "function getSeedHistoryIds(address owner) view returns (uint256[])",
  "function getSeed(uint256 tokenId) view returns (tuple(uint16 line, uint8 v, uint8 b, uint8 l, uint8 trait1, uint8 trait2, uint8 harvestsUsed, uint32 parentA, uint32 parentB, uint32 cloneOf, uint64 rollId, address breeder, string solanaPassport))",
  "event SeedMinted(uint256 indexed tokenId, address indexed breeder, uint16 line)",
] as const;

/** Tether-style USDT: approve and transfer return nothing; approve needs a 0 allowance first. */
export const ERC20_ABI = [
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
  "function balanceOf(address) view returns (uint256)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount)",
  "function faucet(uint256 amount)", // MockUSDT on testnet only
] as const;

export const MULTICALL3_ADDRESS = "0xcA11bde05977b3631167028862bE2a173976CA11";
export const MULTICALL3_ABI = [
  "function aggregate3(tuple(address target, bool allowFailure, bytes callData)[] calls) payable returns (tuple(bool success, bytes returnData)[])",
] as const;

/** USDT booster items: 1 Starlit weather, 2 pot unlock, 3 Mystery Seed Pod (a roll). Prices in USDT base units (6 dec). */
export const USDT_BOOSTERS = {
  1: { label: "Starlit weather", price: 50_000n },
  2: { label: "Pot unlock", price: 100_000n },
  3: { label: "Mystery Seed Pod", price: 50_000n },
} as const;
export type BoosterId = keyof typeof USDT_BOOSTERS;
