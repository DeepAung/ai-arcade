// ABI fragments of the rev 2 game contract (contracts/contracts/PixelGroveGameBase.sol), PixelGroveNFT,
// PixelGroveMarket and SolanaGreenhousePass. Hand-written human-readable ABI: only what the web app calls.
//
// Calls that may still change on the contract side are isolated below (CLAIM_RECORD). A signature change is a
// one-line edit there; nothing else in the app hard-codes their arguments.

/**
 * World record claim: claimRecord(rollId, fruit). The chain recomputes the weight with fruitWeightG;
 * the UI only displays the locally estimated weight. Set to null to disable records.
 */
export const CLAIM_RECORD: string | null = "function claimRecord(uint256 rollId, uint8 fruit)";

export const GAME_ABI = [
  // Seeds and rolls
  "function mintBaseSeed(uint16 lineId) returns (uint256 tokenId)",
  "function breed(uint256 seedA, uint256 seedB) payable returns (uint256 rollId)",
  "function harvest(uint256 seedId) payable returns (uint256 rollId)",
  "function nameLine(uint16 lineId, string name)",
  "function buyUsdtBooster(uint8 itemType) payable returns (uint256 rollId)",
  ...(CLAIM_RECORD ? [CLAIM_RECORD] : []),
  // Testnet stand-in only: anyone settles a roll 2..256 blocks after the request
  "function settle(uint256 id)",
  // Views
  "function randomnessFee() view returns (uint256)",
  "function lineCount() view returns (uint256)",
  "function lines(uint256 lineId) view returns (uint16 parentA, uint16 parentB, uint8 depth, uint64 genotype, uint8 muV, uint8 muB, uint8 muL, uint16 h2, uint8 sig1, uint8 sig2, uint16 w0g, uint8 part, address discoverer, uint64 discoveredAt, bool finderConfirmed, string name)",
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
] as const;

export const NFT_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function exists(uint256 tokenId) view returns (bool)",
  "function getSeedHistoryIds(address owner) view returns (uint256[])",
  "function getSeed(uint256 tokenId) view returns (tuple(uint16 line, uint8 v, uint8 b, uint8 l, uint8 trait1, uint8 trait2, uint8 harvestsUsed, uint32 parentA, uint32 parentB, uint32 cloneOf, uint64 rollId, address breeder))",
  "function isApprovedForAll(address owner, address operator) view returns (bool)",
  "function setApprovalForAll(address operator, bool approved)",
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

/** Player-to-player seed market: bred seeds for USDT (escrow, 5% fee to the treasury). */
export const MARKET_ABI = [
  "function FEE_PCT() view returns (uint256)",
  "function listingCount() view returns (uint256)",
  "function listings(uint256 offset, uint256 limit) view returns (tuple(uint256 tokenId, address seller, uint256 price)[])",
  "function list(uint256 tokenId, uint256 price)",
  "function cancel(uint256 tokenId)",
  "function buy(uint256 tokenId, uint256 price)",
] as const;

/** Solana Greenhouse Pass: a SOL payment attested by the server, recorded for the KUB address. */
export const SOLANA_PASS_ABI = [
  "function hasPass(address player) view returns (bool)",
  "function passOf(address player) view returns (bytes32 solanaPayer, uint64 claimedAt, string solanaTx)",
  "function claim(string solanaTx, bytes32 solanaPayer, uint256 deadline, bytes attestation)",
] as const;

/** Wrapped KUB (KAP20, returns bool) and the KKUB -> KUB Unwrapper (KKUB.withdraw itself needs Bitkub KYC). */
export const KKUB_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
] as const;
export const KKUB_UNWRAPPER_ABI = ["function withdraw(uint256 amount)"] as const;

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
