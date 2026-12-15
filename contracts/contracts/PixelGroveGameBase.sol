// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {EntropyLib} from "./entropy/EntropyLib.sol";
import {GroveToken} from "./GroveToken.sol";
import {MAX_CYCLES, PixelGroveNFT} from "./PixelGroveNFT.sol";

/// @title PixelGroveGameBase — Pixel Grove Block 1-2 (spec rev 2): roll on chain, compute fruit in the browser
/// @notice One Durian Entropy roll per breed and per harvest. The chain stores the 256-bit rng per roll id and
///         emits it. A breed roll settles on chain: the child's line, the line registry (a new line's locked
///         looks, centre genes, signature traits), and the child's numeric genes and traits. A harvest roll is
///         stored and emitted; fruit, weight and mutations are computed off chain from that rng with
///         web/src/game/spec, which uses the same draw salts, so anyone can verify. The chain itself recomputes
///         only the fruit weight, for world records, with the same maths.
///         Shared by the Testnet stand-in and the Mainnet (Durian) deployments.
abstract contract PixelGroveGameBase {
    using SafeERC20 for IERC20;

    GroveToken public immutable groveToken;
    PixelGroveNFT public immutable groveNft;
    IERC20 public immutable usdt;
    address public immutable treasury;

    // -------------------------------------------------------------------------
    // USDT shop (6 decimals) and GROVE claims
    // -------------------------------------------------------------------------
    uint256 public constant PRICE_STARLIT_WEATHER = 50_000;  // 0.05 USDT
    uint256 public constant PRICE_POT_UNLOCK      = 100_000; // 0.10 USDT
    uint256 public constant PRICE_MYSTERY_POD     = 50_000;  // 0.05 USDT

    uint256 public constant MAX_CLAIM_PER_CALL = 5_000 ether;

    // Self-reported harvest earnings are unverifiable on-chain, so claims are rate-limited per address.
    uint256 public constant CLAIM_WINDOW = 1 days;
    uint256 public constant MAX_CLAIM_PER_WINDOW = 10_000 ether;
    struct ClaimWindow {
        uint64 start;
        uint192 claimed;
    }
    mapping(address => ClaimWindow) public claimWindows;

    // -------------------------------------------------------------------------
    // Line registry (Block 1). Line id = index; 1..8 are the base lines in the order of
    // web/src/game/spec/data.ts (apple, pear, plum, pine_berry, fig, lemon, peach, moon_lychee).
    // -------------------------------------------------------------------------
    struct Line {
        uint16 parentA;      // sorted parent line ids, 0 for base lines
        uint16 parentB;
        uint8 depth;         // 0 = base, new line = deeper parent + 1
        uint64 genotype;     // the line's locked allele pairs: 10 alleles x 4 bits, nibble (locus * 2 + side)
        uint8 muV;           // gene centre
        uint8 muB;
        uint8 muL;
        uint16 h2;           // heritability, permille
        uint8 sig1;          // signature trait ids 1..22; sig2 = 0 when both draws gave the same trait
        uint8 sig2;
        uint16 w0g;          // base fruit weight, grams
        uint8 part;          // signature visual part 0..15
        address discoverer;
        uint64 discoveredAt;
        string name;
    }
    uint16 public constant BASE_LINE_COUNT = 8;
    uint256 public constant P_DISC_PERMILLE = 400; // new pair -> new line; a pair with a recipe always gives its line

    Line[] public lines;                        // index 0 is unused
    mapping(uint32 => uint16) public recipe;    // (min parent line << 16 | max parent line) => line id

    // Breeding rules shared with web/src/game/spec (rng.ts salts, config.ts numbers)
    uint256 public constant MUTATION_PERMILLE = 10;        // per allele received when a new line is created
    uint256 public constant TRAIT_INHERIT_PERMILLE = 500;  // each parent trait passes on
    uint256 public constant NEW_TRAIT_PERMILLE = 30;       // new trait per breeding
    uint256 public constant SIGNATURE_WEIGHT_MUL = 3;      // signature traits weigh x3 in a new-trait roll
    uint256 public constant BRED_SEED_RETURN_PCT = 10;     // bred plant: chance per cycle to return a seed
    uint256 public constant MAX_NAME_CHARS = 14;

    // Trait table, ids 1..22 in data.ts TRAITS order: 0 common, 1 rare, 2 epic, 3 legendary.
    bytes private constant TRAIT_RARITY = hex"00000000000000000000000101010101010102020203";
    uint256 private constant TRAIT_COUNT = 22;
    uint256 private constant PERENNIAL = 11;
    uint256 private constant EVERGREEN = 18;
    uint256 private constant MAX_TRAITS = 2;

    mapping(bytes32 => bool) public usedNames; // keccak of the name with ASCII letters lowercased

    // -------------------------------------------------------------------------
    // Randomness rolls
    // -------------------------------------------------------------------------
    struct PendingRoll {
        address player;
        uint8 rollKind;     // 1 = breed, 2 = harvest, 3 = USDT Mystery Pod
        uint16 lineA;       // breed: parent lines in call order
        uint16 lineB;
        uint8 vA;           // breed: parent genes in call order
        uint8 bA;
        uint8 lA;
        uint8 vB;
        uint8 bB;
        uint8 lB;
        uint8 traitA1;      // breed: parent traits in call order
        uint8 traitA2;
        uint8 traitB1;
        uint8 traitB2;
        uint32 parentA;     // breed: parent token ids in call order
        uint32 parentB;
        uint32 seedId;      // harvest: the plant
        bool settled;
    }
    mapping(uint256 => PendingRoll) public pendingRolls;
    mapping(uint256 => uint256) public rollResultTokenId; // breed / pod roll => minted seed
    mapping(uint256 => uint256) public rngOf;             // roll id => the 256-bit reveal
    mapping(uint256 => bool) public harvestPending;       // seed id => a harvest roll is waiting (Durian ids start at 0)

    // Draw salts, shared with web/src/game/spec/rng.ts: salt = domain << 24 | i << 16 | j << 8 | k.
    uint256 private constant S_LINE = 1 << 24;
    uint256 private constant S_LINE_FALLBACK = (1 << 24) | (1 << 16);
    uint256 private constant S_LINE_SIG_A = 2 << 24;
    uint256 private constant S_LINE_SIG_B = (2 << 24) | (1 << 16);
    uint256 private constant S_LINE_W0 = 3 << 24;
    uint256 private constant S_LINE_PART = 4 << 24;
    uint256 private constant S_ALLELE = 5 << 24; // | locus << 16 | (2 * side or 2..5) << 8
    uint256 private constant S_GENE = 6 << 24; // | i << 16, i = 0 V, 1 B, 2 L
    uint256 private constant S_TRAIT_INH = 7 << 24; // | parent << 16 | slot << 8
    uint256 private constant S_TRAIT_NEW = 8 << 24; // | 0 roll, 1 rarity, 2 trait << 16
    uint256 private constant S_TRAIT_TRIM = 9 << 24; // | iteration << 16
    uint256 private constant S_SEED_RETURN = 15 << 24;
    uint256 private constant S_POD_LINE = 255 << 24;

    // Replay protection for Solana Cross-Chain tx proofs
    mapping(bytes32 => bool) public usedSolanaTx;

    event HarvestCoinsClaimed(address indexed player, uint256 amount);
    event UsdtBoosterPurchased(address indexed player, uint8 itemType, uint256 usdtAmount, uint256 rollId);
    event SolanaSunberryClaimed(address indexed player, uint256 tokenId, string solanaTxSig);
    event BreedRequested(uint256 indexed rollId, address indexed player, uint32 parentA, uint32 parentB);
    event HarvestRequested(uint256 indexed rollId, address indexed player, uint32 seedId);
    /// @notice `known` = the pair resolved without a discovery draw (same line, or a recipe already existed).
    event BreedResolved(
        uint256 indexed rollId, address indexed player, uint256 indexed tokenId, uint16 line, bool known, uint256 rng
    );
    event HarvestResolved(
        uint256 indexed rollId, address indexed player, uint32 indexed seedId, uint32 seedReturned, uint256 rng
    );
    event PodResolved(uint256 indexed rollId, address indexed player, uint256 indexed tokenId, uint16 line, uint256 rng);
    event LineDiscovered(uint16 indexed lineId, uint16 parentA, uint16 parentB, address indexed discoverer, uint256 rollId);
    event LineNamed(uint16 indexed lineId, address indexed by, string name);

    constructor(address groveToken_, address groveNft_, address usdt_, address treasury_) {
        groveToken = GroveToken(groveToken_);
        groveNft = PixelGroveNFT(groveNft_);
        usdt = IERC20(usdt_);
        treasury = treasury_;

        lines.push(); // line id 0 is unused
        // name, V, B, L, h2 (permille), signature trait 1, signature trait 2, locked allele pairs (see data.ts)
        _baseLine("Apple", 5, 5, 5, 700, 1, 5, 0xA150); // Glossy, Twin fruit; Round/Droop Leaf/Purple Round Round Red Red Plain Plain
        _baseLine("Pear", 4, 7, 4, 600, 6, 11, 0x70B3112222); // Big leaves, Perennial
        _baseLine("Plum", 5, 4, 6, 400, 15, 16, 0x1188500055); // Weeping, Dewy
        _baseLine("Pine Berry", 7, 4, 4, 500, 4, 10, 0x2277338473); // Mossy, Thick trunk
        _baseLine("Fig", 3, 7, 5, 600, 2, 18, 0x439911A344); // Freckled, Evergreen
        _baseLine("Lemon", 7, 5, 3, 700, 8, 3, 0x70B2221166); // Striped fruit, Curly
        _baseLine("Peach", 4, 5, 6, 500, 17, 14, 0x4044501151); // Blossoming, Heart fruit
        _baseLine("Moon Lychee", 3, 3, 9, 300, 20, 12, 0x55AA338872); // Glowing fruit, Variegated
    }

    // Subclass provides randomness backend (TestnetRandomness on testnet, Durian EntropyConsumerV21 on mainnet)
    function _requestRandom(bytes32 seed) internal virtual returns (uint256 id);
    function randomnessFee() public view virtual returns (uint256);

    function _baseLine(
        string memory name,
        uint8 v,
        uint8 b,
        uint8 l,
        uint16 h2,
        uint8 sig1,
        uint8 sig2,
        uint64 genotype
    ) private {
        usedNames[_nameKey(bytes(name))] = true;
        lines.push(Line({
            parentA: 0,
            parentB: 0,
            depth: 0,
            genotype: genotype,
            muV: v,
            muB: b,
            muL: l,
            h2: h2,
            sig1: sig1,
            sig2: sig2,
            w0g: 200,
            part: 0,
            discoverer: address(0),
            discoveredAt: 0,
            name: name
        }));
    }

    function lineCount() external view returns (uint256) {
        return lines.length;
    }

    /// @dev A starting seed (minted, pod, Solana) has no parents and is never used up. Every seed from a breed
    ///      burns when bred and has its trait's harvest cycles, also a child that fell back to a base line and
    ///      a copy of such a seed. Same rule as the browser (isSeedConsumed: parentA == 0 && parentB == 0).
    function _isStarter(PixelGroveNFT.SeedData memory s) private pure returns (bool) {
        return s.parentA == 0 && s.parentB == 0;
    }

    /// @notice Sorted recipe key of a line pair: min << 16 | max.
    function pairKey(uint16 a, uint16 b) public pure returns (uint32) {
        return a < b ? (uint32(a) << 16) | b : (uint32(b) << 16) | a;
    }

    /// @notice The line a pair makes, or 0 when the pair has no recipe yet.
    function pairLine(uint16 a, uint16 b) external view returns (uint16) {
        return recipe[pairKey(a, b)];
    }

    /// @notice Allele at `locus` (0..4) and `side` (0..1) of a line's locked genotype. Index into LOCI[locus].alleles.
    function alleleOf(uint64 genotype, uint256 locus, uint256 side) public pure returns (uint8) {
        return uint8((uint256(genotype) >> (8 * locus + 4 * side)) & 0xf);
    }

    // -------------------------------------------------------------------------
    // 1. GROVE claims (harvest earnings -> on-chain ERC-20), rate-limited per address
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
    // 2. Starting seeds: never used up; carry the base line's first signature trait
    // -------------------------------------------------------------------------
    function mintBaseSeed(uint16 lineId) external returns (uint256 tokenId) {
        require(lineId >= 1 && lineId <= BASE_LINE_COUNT, "not a base line");
        tokenId = groveNft.mintSeed(msg.sender, _baseSeed(lineId, msg.sender));
    }

    function _baseSeed(uint16 lineId, address to) private view returns (PixelGroveNFT.SeedData memory s) {
        Line memory line = lines[lineId];
        s = PixelGroveNFT.SeedData({
            line: lineId,
            v: line.muV,
            b: line.muB,
            l: line.muL,
            trait1: line.sig1,
            trait2: 0,
            harvestsUsed: 0,
            parentA: 0,
            parentB: 0,
            cloneOf: 0,
            rollId: 0,
            breeder: to,
            solanaPassport: ""
        });
    }

    // -------------------------------------------------------------------------
    // 3. Breed: one roll settles the child's line, numeric genes and traits
    // -------------------------------------------------------------------------
    /// @notice Only seeds that did not come from a breed are never used up (minted, pod, Solana). Every seed from a
    ///         breed is used up here, also a child that fell back to a base line. A planted seed cannot be bred.
    function breed(uint256 seedA, uint256 seedB) external payable returns (uint256 rollId) {
        require(seedA != seedB, "same seed");
        require(groveNft.ownerOf(seedA) == msg.sender, "not owner A");
        require(groveNft.ownerOf(seedB) == msg.sender, "not owner B");
        require(seedA <= type(uint32).max && seedB <= type(uint32).max, "seed id too large");
        // A pending harvest would still pay out, and its returned seed would copy a plant that is burned here
        require(!harvestPending[seedA] && !harvestPending[seedB], "harvest pending");

        uint256 rFee = randomnessFee();
        require(msg.value >= rFee, "entropy fee");

        PixelGroveNFT.SeedData memory a = groveNft.getSeed(seedA);
        PixelGroveNFT.SeedData memory b = groveNft.getSeed(seedB);
        require(a.harvestsUsed == 0 && b.harvestsUsed == 0, "already planted");

        // Burned upfront, before the entropy request, so the same bred seed cannot back two pending breeds
        if (!_isStarter(a)) groveNft.burnSeed(seedA);
        if (!_isStarter(b)) groveNft.burnSeed(seedB);

        rollId = _requestRandom(keccak256(abi.encodePacked(msg.sender, seedA, seedB, block.number)));
        pendingRolls[rollId] = PendingRoll({
            player: msg.sender,
            rollKind: 1,
            lineA: a.line,
            lineB: b.line,
            vA: a.v,
            bA: a.b,
            lA: a.l,
            vB: b.v,
            bB: b.b,
            lB: b.l,
            traitA1: a.trait1,
            traitA2: a.trait2,
            traitB1: b.trait1,
            traitB2: b.trait2,
            parentA: uint32(seedA),
            parentB: uint32(seedB),
            seedId: 0,
            settled: false
        });

        emit BreedRequested(rollId, msg.sender, uint32(seedA), uint32(seedB));

        if (msg.value > rFee) {
            (bool ok, ) = msg.sender.call{value: msg.value - rFee}("");
            require(ok, "refund");
        }
    }

    // -------------------------------------------------------------------------
    // 4. Harvest: one roll per cycle. Fruit, weight and mutations are computed off chain from the rng.
    // -------------------------------------------------------------------------
    /// @notice A seed that did not come from a breed can be harvested any number of times. A plant from a breed
    ///         gives 1-3 cycles by its traits (Perennial 2, Evergreen 3) and has 10% per cycle to return a copy
    ///         of itself as a fresh seed. Grow time is not gated on chain.
    function harvest(uint256 seedId) external payable returns (uint256 rollId) {
        require(groveNft.ownerOf(seedId) == msg.sender, "not owner");
        require(!harvestPending[seedId], "harvest pending");
        PixelGroveNFT.SeedData memory plant = groveNft.getSeed(seedId);
        require(_isStarter(plant) || plant.harvestsUsed < _cycles(plant.trait1, plant.trait2), "plant exhausted");

        uint256 rFee = randomnessFee();
        require(msg.value >= rFee, "entropy fee");

        rollId = _requestRandom(keccak256(abi.encodePacked(msg.sender, seedId, block.number)));
        pendingRolls[rollId] = PendingRoll({
            player: msg.sender,
            rollKind: 2,
            lineA: plant.line, // snapshot for world records
            lineB: 0,
            vA: 0,
            bA: plant.b,
            lA: 0,
            vB: 0,
            bB: 0,
            lB: 0,
            traitA1: 0,
            traitA2: 0,
            traitB1: 0,
            traitB2: 0,
            parentA: 0,
            parentB: 0,
            seedId: uint32(seedId),
            settled: false
        });
        harvestPending[seedId] = true;

        emit HarvestRequested(rollId, msg.sender, uint32(seedId));

        if (msg.value > rFee) {
            (bool ok, ) = msg.sender.call{value: msg.value - rFee}("");
            require(ok, "refund");
        }
    }

    // -------------------------------------------------------------------------
    // 4b. World records: heaviest fruit per line.
    //     The chain recomputes the weight from the stored rng, bit-exact with web/src/game/spec (rng.ts
    //     normalFp and expFp, harvest.ts weightG), so only the real fruit weight can become a record.
    // -------------------------------------------------------------------------
    struct WorldRecord {
        uint32 weightG;
        uint8 fruit;
        uint64 rollId;
        uint64 at;
        address owner;
    }
    mapping(uint16 => WorldRecord) public records; // line id => heaviest fruit claimed so far

    // Weight, shared with web/src/game/spec (config.ts weightSigmaPpm and weightPctPerB, rng.ts FRUIT_WEIGHT)
    uint256 public constant WEIGHT_SIGMA_PPM = 250_000; // LogNormal(0, 0.25)
    uint256 public constant WEIGHT_PCT_PER_B = 3;       // +3% weight per B point
    uint256 private constant S_FRUIT_WEIGHT = 13 << 24; // | fruit << 16
    int256 private constant FP = 1_000_000;             // 1e6 fixed point of expFp
    int256 private constant Z_SCALE = 131_072;          // normalFp: 1 sigma

    event RecordBroken(
        uint16 indexed lineId, address indexed owner, uint32 weightG, uint64 rollId, uint8 fruit, uint32 previousWeightG
    );

    /// @notice Weight in grams of fruit `fruit` (from 0) of a plant with B = `b` on a line with base weight `w0g`,
    ///         harvested with the reveal `rng`. Same maths as harvest.ts:
    ///         floor(w0g * (100 + 3 B) * LogNormal(0, 0.25) / 1e8).
    function fruitWeightG(uint256 rng, uint16 w0g, uint8 b, uint8 fruit) public pure returns (uint32) {
        int256 x = _floorDiv(
            _normalFp(rng, S_FRUIT_WEIGHT | (uint256(fruit) << 16)) * int256(WEIGHT_SIGMA_PPM), Z_SCALE
        );
        return uint32(uint256(_floorDiv(int256(uint256(w0g) * (100 + WEIGHT_PCT_PER_B * b)) * _expFp(x), 100 * FP)));
    }

    /// @notice Claims a world record with the real weight of one fruit of a harvest the caller requested.
    function claimRecord(uint256 rollId, uint8 fruit) external {
        PendingRoll storage r = pendingRolls[rollId];
        require(r.rollKind == 2 && r.settled, "not a settled harvest");
        require(r.player == msg.sender, "not your harvest");
        require(fruit < 1 + r.bA / 5, "no such fruit");
        uint32 weightG = fruitWeightG(rngOf[rollId], lines[r.lineA].w0g, r.bA, fruit);
        WorldRecord storage rec = records[r.lineA];
        require(weightG > rec.weightG, "not heavier");
        uint32 previous = rec.weightG;
        records[r.lineA] = WorldRecord({weightG: weightG, fruit: fruit, rollId: uint64(rollId), at: uint64(block.timestamp), owner: msg.sender});
        emit RecordBroken(r.lineA, msg.sender, weightG, uint64(rollId), fruit, previous);
    }

    /// @notice Records of lines 1..lineCount-1 in line order (weightG 0 = no record yet).
    function allRecords() external view returns (WorldRecord[] memory out) {
        out = new WorldRecord[](lines.length - 1);
        for (uint256 i = 1; i < lines.length; i++) out[i - 1] = records[uint16(i)];
    }

    // -------------------------------------------------------------------------
    // 5. USDT shop (+250 Bonus: SafeERC20 for 6-dec Bridged USDT)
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
        // Item 3: Mystery Seed Pod — pays 0.05 USDT + requests provably-fair randomness for a random base line
        uint256 rFee = randomnessFee();
        require(msg.value >= rFee, "entropy fee");
        usdt.safeTransferFrom(msg.sender, treasury, PRICE_MYSTERY_POD);

        rollId = _requestRandom(keccak256(abi.encodePacked(msg.sender, block.number, "POD")));
        pendingRolls[rollId] = PendingRoll({
            player: msg.sender,
            rollKind: 3,
            lineA: 0,
            lineB: 0,
            vA: 0,
            bA: 0,
            lA: 0,
            vB: 0,
            bB: 0,
            lB: 0,
            traitA1: 0,
            traitA2: 0,
            traitB1: 0,
            traitB2: 0,
            parentA: 0,
            parentB: 0,
            seedId: 0,
            settled: false
        });

        emit UsdtBoosterPurchased(msg.sender, 3, PRICE_MYSTERY_POD, rollId);

        if (msg.value > rFee) {
            (bool ok, ) = msg.sender.call{value: msg.value - rFee}("");
            require(ok, "refund");
        }
    }

    // -------------------------------------------------------------------------
    // 6. Solana Cross-Chain Integration (+250 Bonus): a Moon Lychee seed with the proof attached
    // -------------------------------------------------------------------------
    function claimSolanaSunberry(string calldata solanaTxSig) external returns (uint256 tokenId) {
        require(bytes(solanaTxSig).length >= 32, "invalid solana sig");
        bytes32 sigHash = keccak256(bytes(solanaTxSig));
        require(!usedSolanaTx[sigHash], "solana tx already used");
        usedSolanaTx[sigHash] = true;

        PixelGroveNFT.SeedData memory sd = _baseSeed(8, msg.sender); // 8 = Moon Lychee
        sd.solanaPassport = solanaTxSig;
        tokenId = groveNft.mintSeed(msg.sender, sd);
        emit SolanaSunberryClaimed(msg.sender, tokenId, solanaTxSig);
    }

    function stampSolanaPassport(uint256 tokenId, string calldata solanaTxSig) external {
        require(groveNft.ownerOf(tokenId) == msg.sender, "not owner");
        groveNft.linkSolanaPassport(tokenId, solanaTxSig);
    }

    // -------------------------------------------------------------------------
    // 7. Line names: the first discoverer names a new line once. 1..14 characters, unique (ASCII case-insensitive).
    //    Base lines come named. The AI suggestions, profanity and brand filters run off chain.
    // -------------------------------------------------------------------------
    function nameLine(uint16 lineId, string calldata name) external {
        require(lineId != 0 && lineId < lines.length, "no such line");
        Line storage line = lines[lineId];
        require(line.discoverer == msg.sender, "not discoverer");
        require(bytes(line.name).length == 0, "already named");
        require(_nameChars(name) >= 1 && _nameChars(name) <= MAX_NAME_CHARS, "bad name");
        bytes32 key = _nameKey(bytes(name));
        require(!usedNames[key], "name taken");
        usedNames[key] = true;
        line.name = name;
        emit LineNamed(lineId, msg.sender, name);
    }

    function nameTaken(string calldata name) external view returns (bool) {
        return usedNames[_nameKey(bytes(name))];
    }

    /// @dev Characters, not bytes: a UTF-8 continuation byte (10xxxxxx) does not start a character.
    function _nameChars(string calldata name) private pure returns (uint256 chars) {
        for (uint256 i; i < bytes(name).length; i++) if (bytes(name)[i] & 0xc0 != 0x80) chars++;
    }

    function _nameKey(bytes memory name) private pure returns (bytes32) {
        bytes memory lower = new bytes(name.length); // a copy: the caller's string keeps its case
        for (uint256 i; i < name.length; i++) {
            bytes1 ch = name[i];
            lower[i] = (ch >= 0x41 && ch <= 0x5a) ? bytes1(uint8(ch) + 0x20) : ch;
        }
        return keccak256(lower);
    }

    // -------------------------------------------------------------------------
    // Roll settlement (shared by the Testnet stand-in and Durian)
    // -------------------------------------------------------------------------
    function _pick(uint256 rng, uint256 salt, uint256 maxVal) internal pure returns (uint256) {
        return EntropyLib.pick(rng, salt, maxVal);
    }

    /// @dev Standard normal draw in 1/131072 sigma: one 192-bit pick cut into twelve 16-bit chunks (Irwin-Hall).
    function _normalFp(uint256 rng, uint256 salt) private pure returns (int256) {
        uint256 v = EntropyLib.pick(rng, salt, 1 << 192);
        uint256 sum;
        for (uint256 k; k < 12; k++) sum += (v >> (16 * k)) & 0xffff;
        return int256(2 * sum) - 786_420;
    }

    function _floorDiv(int256 a, int256 b) private pure returns (int256) {
        int256 q = a / b;
        return a % b < 0 ? q - 1 : q;
    }

    /// @dev a/b to the nearest integer, halves up, like rng.ts roundDiv: floor((2a + b) / 2b).
    function _roundDiv(int256 a, int256 b) private pure returns (int256) {
        return _floorDiv(2 * a + b, 2 * b);
    }

    /// @dev rng.ts expFp: exp(x / 1e6) * 1e6. Halve x by 16, a Taylor series to the 6th power, then 4 squarings,
    ///      each step rounded to the nearest like the browser, so both give the same integer.
    function _expFp(int256 x) private pure returns (int256 sum) {
        int256 y = _roundDiv(x, 16);
        int256 term = FP;
        sum = FP;
        for (int256 k = 1; k <= 6; k++) {
            term = _roundDiv(term * y, FP * k);
            sum += term;
        }
        for (uint256 n; n < 4; n++) sum = _roundDiv(sum * sum, FP);
    }

    function _onRandomnessResolved(uint256 id, uint256 rng) internal {
        PendingRoll storage r = pendingRolls[id];
        if (r.player == address(0) || r.settled) return;
        r.settled = true;
        rngOf[id] = rng;

        if (r.rollKind == 1) _applyBreed(r, id, rng);
        else if (r.rollKind == 2) _applyHarvest(r, id, rng);
        else _applyPod(r, id, rng);
    }

    function _applyBreed(PendingRoll storage r, uint256 id, uint256 rng) private {
        // Same-line parents: that line, no draw. A pair with a recipe: its line, no draw (p_known = 1).
        // A new pair: one roll, p_disc to discover a line, else fall back to a parent. First to resolve wins.
        bool known = true;
        uint16 lineId = r.lineA;
        if (r.lineA != r.lineB) {
            uint16 existing = recipe[pairKey(r.lineA, r.lineB)];
            if (existing != 0) {
                lineId = existing;
            } else {
                known = false;
                if (_pick(rng, S_LINE, 1000) < P_DISC_PERMILLE) lineId = _createLine(r, id, rng);
                else lineId = _pick(rng, S_LINE_FALLBACK, 2) == 0 ? r.lineA : r.lineB;
            }
        }

        PixelGroveNFT.SeedData memory child;
        child.line = lineId;
        child.parentA = r.parentA;
        child.parentB = r.parentB;
        child.rollId = uint64(id);
        child.breeder = r.player;
        _rollGenes(r, child, rng);
        (child.trait1, child.trait2) = _rollTraits(r, lineId, rng);

        uint256 tokenId = groveNft.mintSeed(r.player, child);
        rollResultTokenId[id] = tokenId;
        emit BreedResolved(id, r.player, tokenId, lineId, known, rng);
    }

    function _createLine(PendingRoll storage r, uint256 id, uint256 rng) private returns (uint16 lineId) {
        Line storage la = lines[r.lineA];
        Line storage lb = lines[r.lineB];
        uint8 sigA = _sigTrait(la.sig1, la.sig2, _pick(rng, S_LINE_SIG_A, la.sig2 == 0 ? 1 : 2));
        uint8 sigB = _sigTrait(lb.sig1, lb.sig2, _pick(rng, S_LINE_SIG_B, lb.sig2 == 0 ? 1 : 2));
        uint16 w0g = uint16(((uint256(la.w0g) + lb.w0g) / 2 * (900 + _pick(rng, S_LINE_W0, 201))) / 1000);
        (uint16 lo, uint16 hi) = r.lineA < r.lineB ? (r.lineA, r.lineB) : (r.lineB, r.lineA);

        lineId = uint16(lines.length);
        require(lineId != 0, "too many lines");
        // Built in storage one field at a time: a 14-field memory literal puts too many values on the EVM stack.
        lines.push();
        Line storage nl = lines[lineId];
        nl.parentA = lo;
        nl.parentB = hi;
        nl.depth = (la.depth > lb.depth ? la.depth : lb.depth) + 1;
        nl.genotype = _drawGenotype(la.genotype, lb.genotype, rng);
        nl.muV = (r.vA + r.vB + 1) / 2; // rounded mean of the real parent genes: the players' selection is locked in
        nl.muB = (r.bA + r.bB + 1) / 2;
        nl.muL = (r.lA + r.lB + 1) / 2;
        nl.h2 = (la.h2 + lb.h2) / 2;
        nl.sig1 = sigA;
        nl.sig2 = sigA == sigB ? 0 : sigB;
        nl.w0g = w0g;
        nl.part = uint8(_pick(rng, S_LINE_PART, 16));
        nl.discoverer = r.player;
        nl.discoveredAt = uint64(block.timestamp);
        recipe[pairKey(lo, hi)] = lineId;
        emit LineDiscovered(lineId, lo, hi, r.player, id);
    }

    /// @dev Mendel, once, when a line is created: per locus one allele from each parent line (50/50),
    ///      then a 1% chance per allele to turn into a random allele of that locus. Locked from then on.
    function _drawGenotype(uint64 gA, uint64 gB, uint256 rng) private pure returns (uint64 out) {
        for (uint256 locus; locus < 5; locus++) {
            uint256 n = _alleleCount(locus);
            uint256 s = S_ALLELE | (locus << 16);
            uint256 fromA = alleleOf(gA, locus, _pick(rng, s, 2));
            uint256 fromB = alleleOf(gB, locus, _pick(rng, s | (1 << 8), 2));
            if (_pick(rng, s | (2 << 8), 1000) < MUTATION_PERMILLE) fromA = _pick(rng, s | (3 << 8), n);
            if (_pick(rng, s | (4 << 8), 1000) < MUTATION_PERMILLE) fromB = _pick(rng, s | (5 << 8), n);
            out |= uint64(fromA | (fromB << 4)) << uint64(8 * locus);
        }
    }

    function _alleleCount(uint256 locus) private pure returns (uint256) {
        return locus == 1 || locus == 3 ? 12 : locus == 2 ? 6 : 8; // tree 8, leaf 12, fruit shape 6, fruit colour 12, pattern 8
    }

    function _sigTrait(uint8 sig1, uint8 sig2, uint256 index) private pure returns (uint8) {
        return index == 0 ? sig1 : sig2;
    }

    /// @dev g = round(mu + h2 * (parentMean - mu) + eps), eps ~ N(0, 0.8), clamped to 0..10. Integer maths in 1/1000.
    ///      One small helper per gene: three inlined arrays here overflowed the EVM stack (viaIR).
    function _rollGenes(PendingRoll storage r, PixelGroveNFT.SeedData memory child, uint256 rng) private view {
        Line storage line = lines[child.line];
        child.v = _gene(line.muV, line.h2, r.vA, r.vB, rng, 0);
        child.b = _gene(line.muB, line.h2, r.bA, r.bB, rng, 1);
        child.l = _gene(line.muL, line.h2, r.lA, r.lB, rng, 2);
    }

    function _gene(uint8 mu, uint16 h2, uint8 gA, uint8 gB, uint256 rng, uint256 i) private pure returns (uint8) {
        int256 eps = _floorDiv(_normalFp(rng, S_GENE | (i << 16)) * 800, 131_072);
        int256 m = int256(uint256(mu)) * 1000;
        int256 parentMean = int256(uint256(gA) + uint256(gB)) * 500;
        int256 v = m + _floorDiv(int256(uint256(h2)) * (parentMean - m), 1000) + eps;
        int256 g = _floorDiv(v + 500, 1000);
        return uint8(uint256(g < 0 ? int256(0) : g > 10 ? int256(10) : g));
    }

    /// @dev Each parent trait passes on with 50%, a 3% new trait (rarity 60/30/9/1, the line's signature traits x3),
    ///      then keep at most 2 by dropping a random one at a time.
    function _rollTraits(PendingRoll storage r, uint16 lineId, uint256 rng) private view returns (uint8, uint8) {
        uint8[5] memory list;
        uint256 count;
        uint8[4] memory fromParents = [r.traitA1, r.traitA2, r.traitB1, r.traitB2];
        for (uint256 i; i < 4; i++) {
            if (fromParents[i] == 0) continue;
            if (_pick(rng, S_TRAIT_INH | ((i >> 1) << 16) | ((i & 1) << 8), 1000) < TRAIT_INHERIT_PERMILLE) {
                count = _addTrait(list, count, fromParents[i]);
            }
        }
        if (_pick(rng, S_TRAIT_NEW, 1000) < NEW_TRAIT_PERMILLE) count = _addTrait(list, count, _rollNewTrait(lineId, rng));
        for (uint256 it; count > MAX_TRAITS; it++) {
            uint256 idx = _pick(rng, S_TRAIT_TRIM | (it << 16), count);
            for (uint256 k = idx; k < count - 1; k++) list[k] = list[k + 1];
            count--;
        }
        return (count > 0 ? list[0] : 0, count > 1 ? list[1] : 0);
    }

    function _addTrait(uint8[5] memory list, uint256 count, uint8 t) private pure returns (uint256) {
        for (uint256 i; i < count; i++) if (list[i] == t) return count;
        list[count] = t;
        return count + 1;
    }

    function _rollNewTrait(uint16 lineId, uint256 rng) private view returns (uint8) {
        Line memory line = lines[lineId];
        uint256[4] memory weights = [uint256(60), 30, 9, 1];
        uint256 roll = _pick(rng, S_TRAIT_NEW | (1 << 16), 100);
        uint256 rarity = weights.length - 1;
        uint256 acc;
        for (uint256 i; i < weights.length; i++) {
            acc += weights[i];
            if (roll < acc) {
                rarity = i;
                break;
            }
        }

        uint256 total;
        for (uint256 t = 1; t <= TRAIT_COUNT; t++) if (uint8(TRAIT_RARITY[t - 1]) == rarity) total += _traitWeight(line, uint8(t));
        uint256 w = _pick(rng, S_TRAIT_NEW | (2 << 16), total);
        for (uint256 t = 1; t <= TRAIT_COUNT; t++) {
            if (uint8(TRAIT_RARITY[t - 1]) != rarity) continue;
            uint256 weight = _traitWeight(line, uint8(t));
            if (w < weight) return uint8(t);
            w -= weight;
        }
        return 0; // unreachable: every rarity has traits
    }

    function _traitWeight(Line memory line, uint8 t) private pure returns (uint256) {
        return (t == line.sig1 || t == line.sig2) ? SIGNATURE_WEIGHT_MUL : 1;
    }

    /// @dev Harvest cycles from traits: none 1, Perennial 2, Evergreen 3 (the higher wins).
    function _cycles(uint8 trait1, uint8 trait2) private pure returns (uint8) {
        uint8 c1 = trait1 == EVERGREEN ? 3 : trait1 == PERENNIAL ? 2 : 1;
        uint8 c2 = trait2 == EVERGREEN ? 3 : trait2 == PERENNIAL ? 2 : 1;
        return c1 > c2 ? c1 : c2;
    }

    function _applyHarvest(PendingRoll storage r, uint256 id, uint256 rng) private {
        harvestPending[r.seedId] = false;
        PixelGroveNFT.SeedData memory plant = groveNft.getSeed(r.seedId);
        uint32 seedReturned;
        if (!_isStarter(plant)) {
            // Plant from a breed: 10% per cycle to return a fresh seed with the same genes and traits.
            if (_pick(rng, S_SEED_RETURN, 100) < BRED_SEED_RETURN_PCT) {
                plant.harvestsUsed = 0;
                plant.cloneOf = r.seedId;
                plant.rollId = uint64(id);
                plant.breeder = r.player;
                plant.solanaPassport = "";
                seedReturned = uint32(groveNft.mintSeed(r.player, plant));
            }
            groveNft.recordHarvest(r.seedId, _cycles(plant.trait1, plant.trait2));
        }
        emit HarvestResolved(id, r.player, r.seedId, seedReturned, rng);
    }

    function _applyPod(PendingRoll storage r, uint256 id, uint256 rng) private {
        uint16 lineId = uint16(1 + _pick(rng, S_POD_LINE, BASE_LINE_COUNT));
        PixelGroveNFT.SeedData memory sd = _baseSeed(lineId, r.player);
        sd.rollId = uint64(id);
        uint256 tokenId = groveNft.mintSeed(r.player, sd);
        rollResultTokenId[id] = tokenId;
        emit PodResolved(id, r.player, tokenId, lineId, rng);
    }
}
