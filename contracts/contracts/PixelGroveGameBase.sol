// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {GroveToken} from "./GroveToken.sol";
import {PixelGroveNFT} from "./PixelGroveNFT.sol";

/// @title PixelGroveGameBase — Core on-chain game logic shared by Testnet and Mainnet (Durian Entropy) deployments
abstract contract PixelGroveGameBase {
    using SafeERC20 for IERC20;

    GroveToken public immutable groveToken;
    PixelGroveNFT public immutable groveNft;
    IERC20 public immutable usdt;
    address public immutable treasury;

    // Micro-USDT prices (6 decimals) for fast, low-cost hackathon & live demos
    uint256 public constant PRICE_STARLIT_WEATHER = 50_000;  // 0.05 USDT
    uint256 public constant PRICE_POT_UNLOCK      = 100_000; // 0.10 USDT
    uint256 public constant PRICE_MYSTERY_POD     = 50_000;  // 0.05 USDT

    uint256 public constant MAX_CLAIM_PER_CALL = 5_000 ether;

    // Self-reported harvest earnings are unverifiable on-chain, so claims are rate-limited per address.
    // Tunable once the Block 4 economy is locked.
    uint256 public constant CLAIM_WINDOW = 1 days;
    uint256 public constant MAX_CLAIM_PER_WINDOW = 10_000 ether;
    struct ClaimWindow {
        uint64 start;
        uint192 claimed;
    }
    mapping(address => ClaimWindow) public claimWindows;

    // Cultivar names are stored forever and copied inside the Durian callback (CB_GAS = 300k).
    uint256 public constant MAX_NAME_BYTES = 128;

    // First-Discoverer Cultivar Registry (discoveryKey => discoverer & permanent AI name)
    struct Discovery {
        address discoverer;
        string cultivarName;
        uint64 discoveredAt;
    }
    mapping(bytes32 => Discovery) public discoveries;

    // Heaviest fruit leaderboard
    address public recordHolder;
    uint16 public recordWeightCg;
    uint256 public recordTokenId;

    // Replay protection for Solana Cross-Chain tx proofs
    mapping(bytes32 => bool) public usedSolanaTx;

    // Pending provably-fair randomness rolls (Burn-to-Breed & USDT Mystery Pod)
    struct PendingRoll {
        address player;
        uint8 rollKind; // 1 = Burn-to-Breed, 2 = USDT Mystery Pod
        uint8 baseTier;
        uint8 vAvg;
        uint8 bAvg;
        uint8 lAvg;
        uint8 leafA;
        uint8 leafB;
        uint8 fruitA;
        uint8 fruitB;
        uint16 speciesA;
        uint16 speciesB;
        uint16 nextGen;
        uint32 parentA;
        uint32 parentB;
        string cultivarName;
        bool settled;
    }
    mapping(uint256 => PendingRoll) public pendingRolls;
    mapping(uint256 => uint256) public rollResultTokenId;

    event HarvestCoinsClaimed(address indexed player, uint256 amount);
    event CultivarDiscovered(bytes32 indexed key, address indexed discoverer, uint16 speciesCode, string cultivarName);
    event UsdtBoosterPurchased(address indexed player, uint8 itemType, uint256 usdtAmount, uint256 rollId);
    event BurnToBreedRequested(uint256 indexed rollId, address indexed player, uint256 parentA, uint256 parentB);
    event RollFulfilled(uint256 indexed rollId, address indexed player, uint256 tokenId, uint16 speciesCode, uint8 tier, uint8 trait1);
    event SolanaSunberryClaimed(address indexed player, uint256 indexed tokenId, string solanaTxSig);

    constructor(address groveToken_, address groveNft_, address usdt_, address treasury_) {
        groveToken = GroveToken(groveToken_);
        groveNft = PixelGroveNFT(groveNft_);
        usdt = IERC20(usdt_);
        treasury = treasury_;
    }

    // Subclass provides randomness backend (TestnetRandomness on testnet, Durian EntropyConsumerV21 on mainnet)
    function _requestRandom(bytes32 seed) internal virtual returns (uint256 id);
    function randomnessFee() public view virtual returns (uint256);

    // -------------------------------------------------------------------------
    // 1. Batched GROVE Coin Claims (Harvest Earnings -> On-Chain ERC-20)
    // -------------------------------------------------------------------------
    function claimHarvestCoins(uint256 amountWei) external {
        require(amountWei > 0 && amountWei <= MAX_CLAIM_PER_CALL, "invalid claim");

        ClaimWindow storage w = claimWindows[msg.sender];
        if (block.timestamp >= uint256(w.start) + CLAIM_WINDOW) {
            w.start = uint64(block.timestamp);
            w.claimed = 0;
        }
        require(uint256(w.claimed) + amountWei <= MAX_CLAIM_PER_WINDOW, "daily claim cap");
        w.claimed += uint192(amountWei);

        groveToken.mint(msg.sender, amountWei);
        emit HarvestCoinsClaimed(msg.sender, amountWei);
    }

    // -------------------------------------------------------------------------
    // 2. Mint Heritage Seed NFT (Burns GROVE sink + Records First Discoverer)
    // -------------------------------------------------------------------------
    function mintFeeForTier(uint8 tier) public pure returns (uint256) {
        if (tier >= 5) return 500 ether; // Mythic
        if (tier == 4) return 250 ether; // Legendary
        if (tier == 3) return 150 ether; // Epic
        if (tier == 2) return 100 ether; // Rare
        return 50 ether;                 // Uncommon / Common hybrid
    }

    struct MintParams {
        uint16 speciesCode;
        uint8 tier;
        uint8 v;
        uint8 b;
        uint8 l;
        uint8 leafColor;
        uint8 fruitColor;
        uint8 trait1;
        uint8 trait2;
        uint16 generation;
        string cultivarName;
    }

    function mintHeritageSeed(MintParams calldata p) external returns (uint256 tokenId) {
        require(p.speciesCode <= 30 && p.tier <= 5, "bad species/tier");
        require(p.v <= 10 && p.b <= 10 && p.l <= 10, "bad genes");
        require(p.leafColor < 6 && p.fruitColor < 6, "bad colors");
        require(bytes(p.cultivarName).length <= MAX_NAME_BYTES, "name too long");

        uint256 fee = mintFeeForTier(p.tier);
        require(groveToken.balanceOf(msg.sender) >= fee, "insufficient GROVE");
        groveToken.burnFrom(msg.sender, fee);

        bytes32 dKey = keccak256(abi.encodePacked(p.speciesCode, p.trait1));
        if (discoveries[dKey].discoverer == address(0) && bytes(p.cultivarName).length > 0) {
            discoveries[dKey] = Discovery({
                discoverer: msg.sender,
                cultivarName: p.cultivarName,
                discoveredAt: uint64(block.timestamp)
            });
            emit CultivarDiscovered(dKey, msg.sender, p.speciesCode, p.cultivarName);
        }

        PixelGroveNFT.SeedData memory sd = PixelGroveNFT.SeedData({
            speciesCode: p.speciesCode,
            tier: p.tier,
            v: p.v,
            b: p.b,
            l: p.l,
            leafColor: p.leafColor,
            fruitColor: p.fruitColor,
            trait1: p.trait1,
            trait2: p.trait2,
            generation: p.generation,
            parentA: 0,
            parentB: 0,
            harvestsUsed: 0,
            bestWeightCg: 0,
            breeder: msg.sender,
            cultivarName: p.cultivarName,
            solanaPassport: ""
        });
        tokenId = groveNft.mintSeed(msg.sender, sd);
    }

    // -------------------------------------------------------------------------
    // 3. Record Heritage Tree Harvest (3-Harvest Lifecycle -> Dried Heritage)
    // -------------------------------------------------------------------------
    function recordTreeHarvest(uint256 tokenId, uint16 weightCg) external {
        require(groveNft.ownerOf(tokenId) == msg.sender, "not owner");
        require(weightCg >= 80 && weightCg <= 160, "weight 0.80-1.60kg");
        groveNft.recordHarvest(tokenId, weightCg);
        if (weightCg > recordWeightCg) {
            recordWeightCg = weightCg;
            recordHolder = msg.sender;
            recordTokenId = tokenId;
        }
    }

    // -------------------------------------------------------------------------
    // 4. USDT Greenhouse Shop (+250 Bonus: SafeERC20 for 6-dec Bridged USDT)
    // -------------------------------------------------------------------------
    function buyUsdtBooster(uint8 itemType) external payable returns (uint256 rollId) {
        if (itemType == 1) {
            require(msg.value == 0, "no KUB for this item");
            usdt.safeTransferFrom(msg.sender, treasury, PRICE_STARLIT_WEATHER);
            emit UsdtBoosterPurchased(msg.sender, 1, PRICE_STARLIT_WEATHER, 0);
            return 0;
        }
        if (itemType == 2) {
            require(msg.value == 0, "no KUB for this item");
            usdt.safeTransferFrom(msg.sender, treasury, PRICE_POT_UNLOCK);
            emit UsdtBoosterPurchased(msg.sender, 2, PRICE_POT_UNLOCK, 0);
            return 0;
        }
        require(itemType == 3, "unknown item");
        // Item 3: Mystery Rare Seed Pod — pays 0.05 USDT + requests provably-fair randomness
        uint256 rFee = randomnessFee();
        require(msg.value >= rFee, "entropy fee");
        usdt.safeTransferFrom(msg.sender, treasury, PRICE_MYSTERY_POD);

        rollId = _requestRandom(keccak256(abi.encodePacked(msg.sender, block.number, "POD")));
        pendingRolls[rollId] = PendingRoll({
            player: msg.sender,
            rollKind: 2,
            baseTier: 2,
            vAvg: 5,
            bAvg: 5,
            lAvg: 5,
            leafA: 0,
            leafB: 5,
            fruitA: 0,
            fruitB: 4,
            speciesA: 13,
            speciesB: 19,
            nextGen: 1,
            parentA: 0,
            parentB: 0,
            cultivarName: "USDT Mystery Pod",
            settled: false
        });

        emit UsdtBoosterPurchased(msg.sender, 3, PRICE_MYSTERY_POD, rollId);

        if (msg.value > rFee) {
            (bool ok, ) = msg.sender.call{value: msg.value - rFee}("");
            require(ok, "refund");
        }
    }

    // -------------------------------------------------------------------------
    // 5. Burn-to-Breed with Provably-Fair Randomness (Durian Entropy on Mainnet)
    // -------------------------------------------------------------------------
    function burnToBreed(
        uint256 tokenA,
        uint256 tokenB,
        string calldata childName
    ) external payable returns (uint256 rollId) {
        require(tokenA != tokenB, "same seed");
        require(bytes(childName).length <= MAX_NAME_BYTES, "name too long");
        require(groveNft.ownerOf(tokenA) == msg.sender, "not owner A");
        require(groveNft.ownerOf(tokenB) == msg.sender, "not owner B");

        uint256 rFee = randomnessFee();
        require(msg.value >= rFee, "entropy fee");

        PixelGroveNFT.SeedData memory a = groveNft.getSeed(tokenA);
        PixelGroveNFT.SeedData memory b = groveNft.getSeed(tokenB);

        // Stake burned upfront (Durian Entropy Gotcha #4)
        groveNft.burnSeed(tokenA);
        groveNft.burnSeed(tokenB);

        rollId = _requestRandom(keccak256(abi.encodePacked(msg.sender, tokenA, tokenB, block.number)));
        uint8 maxTier = a.tier > b.tier ? a.tier : b.tier;
        uint16 maxGen = a.generation > b.generation ? a.generation : b.generation;

        pendingRolls[rollId] = PendingRoll({
            player: msg.sender,
            rollKind: 1,
            baseTier: maxTier,
            vAvg: (a.v + b.v) / 2,
            bAvg: (a.b + b.b) / 2,
            lAvg: (a.l + b.l) / 2,
            leafA: a.leafColor,
            leafB: b.leafColor,
            fruitA: a.fruitColor,
            fruitB: b.fruitColor,
            speciesA: a.speciesCode,
            speciesB: b.speciesCode,
            nextGen: maxGen + 1,
            parentA: uint32(tokenA),
            parentB: uint32(tokenB),
            cultivarName: bytes(childName).length > 0 ? childName : "Entropy Hybrid",
            settled: false
        });

        emit BurnToBreedRequested(rollId, msg.sender, tokenA, tokenB);

        if (msg.value > rFee) {
            (bool ok, ) = msg.sender.call{value: msg.value - rFee}("");
            require(ok, "refund");
        }
    }

    // -------------------------------------------------------------------------
    // 6. Solana Cross-Chain Integration (+250 Bonus)
    // -------------------------------------------------------------------------
    function claimSolanaSunberry(string calldata solanaTxSig) external returns (uint256 tokenId) {
        require(bytes(solanaTxSig).length >= 32, "invalid solana sig");
        bytes32 sigHash = keccak256(bytes(solanaTxSig));
        require(!usedSolanaTx[sigHash], "solana tx already used");
        usedSolanaTx[sigHash] = true;

        PixelGroveNFT.SeedData memory sd = PixelGroveNFT.SeedData({
            speciesCode: 30, // sol_sunberry
            tier: 3,         // Epic
            v: 6,
            b: 6,
            l: 7,
            leafColor: 5,    // Twilight
            fruitColor: 4,   // Azure
            trait1: 18,      // Glowing Fruit
            trait2: 0,
            generation: 1,
            parentA: 0,
            parentB: 0,
            harvestsUsed: 0,
            bestWeightCg: 0,
            breeder: msg.sender,
            cultivarName: "Solana Sunberry",
            solanaPassport: solanaTxSig
        });
        tokenId = groveNft.mintSeed(msg.sender, sd);
        emit SolanaSunberryClaimed(msg.sender, tokenId, solanaTxSig);
    }

    function stampSolanaPassport(uint256 tokenId, string calldata solanaTxSig) external {
        require(groveNft.ownerOf(tokenId) == msg.sender, "not owner");
        groveNft.linkSolanaPassport(tokenId, solanaTxSig);
    }

    // -------------------------------------------------------------------------
    // Internal Randomness Resolution (shared by Testnet stand-in & Durian V21)
    // -------------------------------------------------------------------------
    function _draw(uint256 rng, uint256 salt, uint256 maxVal) internal pure returns (uint256) {
        return uint256(keccak256(abi.encodePacked(rng, salt))) % maxVal;
    }

    function _clamp10(uint256 val) internal pure returns (uint8) {
        return val > 10 ? 10 : uint8(val);
    }

    function _onRandomnessResolved(uint256 id, uint256 rng) internal {
        PendingRoll storage r = pendingRolls[id];
        if (r.player == address(0) || r.settled) return;
        r.settled = true;

        PixelGroveNFT.SeedData memory child;
        child.generation = r.nextGen;
        child.parentA = r.parentA;
        child.parentB = r.parentB;
        child.breeder = r.player;
        child.cultivarName = r.cultivarName;

        if (r.rollKind == 2) {
            // USDT Mystery Pod: 50% Rare, 32% Epic, 14% Legendary, 4% Mythic
            uint256 p = _draw(rng, 1, 100);
            if (p < 4) {
                child.tier = 5;
                child.speciesCode = uint16(28 + _draw(rng, 2, 2));
            } else if (p < 18) {
                child.tier = 4;
                child.speciesCode = uint16(24 + _draw(rng, 2, 4));
            } else if (p < 50) {
                child.tier = 3;
                child.speciesCode = uint16(19 + _draw(rng, 2, 5));
            } else {
                child.tier = 2;
                child.speciesCode = uint16(13 + _draw(rng, 2, 6));
            }
            child.v = uint8(3 + _draw(rng, 3, 7));
            child.b = uint8(3 + _draw(rng, 4, 7));
            child.l = uint8(3 + _draw(rng, 5, 7));
            child.leafColor = uint8(_draw(rng, 6, 6));
            child.fruitColor = uint8(_draw(rng, 7, 6));
            uint256 tr = _draw(rng, 8, 100);
            child.trait1 = tr < 5 ? 20 : tr < 25 ? uint8(17 + _draw(rng, 9, 3)) : uint8(11 + _draw(rng, 9, 6));
        } else {
            // Burn-to-Breed: child upgrades tier on lucky roll & boosts V/B/L
            uint256 tierRoll = _draw(rng, 1, 100);
            child.tier = (r.baseTier < 5 && tierRoll < 45) ? r.baseTier + 1 : r.baseTier;
            if (child.tier == 5) child.speciesCode = uint16(28 + _draw(rng, 2, 2));
            else if (child.tier == 4) child.speciesCode = uint16(24 + _draw(rng, 2, 4));
            else if (child.tier == 3) child.speciesCode = uint16(19 + _draw(rng, 2, 5));
            else if (child.tier == 2) child.speciesCode = uint16(13 + _draw(rng, 2, 6));
            else child.speciesCode = _draw(rng, 2, 2) == 0 ? r.speciesA : r.speciesB;

            child.v = _clamp10(uint256(r.vAvg) + _draw(rng, 3, 4));
            child.b = _clamp10(uint256(r.bAvg) + _draw(rng, 4, 4));
            child.l = _clamp10(uint256(r.lAvg) + _draw(rng, 5, 4));
            child.leafColor = _draw(rng, 6, 2) == 0 ? r.leafA : r.leafB;
            child.fruitColor = _draw(rng, 7, 2) == 0 ? r.fruitA : r.fruitB;

            // Boosted trait roll for Burn-to-Breed (10% Shimmering Legendary trait!)
            uint256 tr = _draw(rng, 8, 100);
            child.trait1 = tr < 10 ? 20 : tr < 35 ? uint8(17 + _draw(rng, 9, 3)) : uint8(11 + _draw(rng, 9, 6));
        }

        uint256 newTokenId = groveNft.mintSeed(r.player, child);
        rollResultTokenId[id] = newTokenId;
        emit RollFulfilled(id, r.player, newTokenId, child.speciesCode, child.tier, child.trait1);
    }
}
