// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";

/// @title PixelGroveNFT — On-chain Heritage Seed NFTs with genome, 3-harvest lifecycle & Solana Passport link
/// @dev Compiled with evmVersion: "istanbul" and @openzeppelin/contracts@5.0.2. Uses _mint (not _safeMint) for KUB Wallet smart accounts.
contract PixelGroveNFT is ERC721 {
    struct SeedData {
        uint16 speciesCode;   // 0..29 = KUB species, 30 = Solana Sunberry
        uint8 tier;           // 0=Common .. 5=Mythic
        uint8 v;              // Vigor 0..10
        uint8 b;              // Bounty 0..10
        uint8 l;              // Luster 0..10
        uint8 leafColor;      // 0..5
        uint8 fruitColor;     // 0..5
        uint8 trait1;         // 0=none, 1..20=trait id
        uint8 trait2;         // 0=none, 1..20=trait id
        uint16 generation;
        uint32 parentA;       // 0 if spliced off-chain, or tokenId if Burn-to-Breed
        uint32 parentB;
        uint8 harvestsUsed;   // 0..3 (3 = Dried Heritage collectible)
        uint16 bestWeightCg;  // centigrams, e.g. 142 = 1.42 kg
        address breeder;
        string cultivarName;
        string solanaPassport; // Solana tx signature linking KUB NFT <-> Solana
    }

    address public game;
    address private immutable _deployer;
    uint256 public nextId;
    string private _base;

    mapping(uint256 => SeedData) private _seeds;
    mapping(address => uint256[]) private _ownedList;

    event SeedMinted(uint256 indexed tokenId, address indexed breeder, uint16 speciesCode, uint8 tier, string cultivarName);
    event SeedHarvestRecorded(uint256 indexed tokenId, uint8 harvestsUsed, uint16 bestWeightCg);
    event SolanaPassportLinked(uint256 indexed tokenId, string solanaTx);

    constructor(string memory baseURI_) ERC721("Pixel Grove Heritage Seeds", "PGSEED") {
        _deployer = msg.sender;
        _base = baseURI_;
    }

    function setGame(address game_) external {
        require(msg.sender == _deployer && game == address(0) && game_ != address(0), "setGame once");
        game = game_;
    }

    function setBaseURI(string calldata baseURI_) external {
        require(msg.sender == _deployer, "only deployer");
        _base = baseURI_;
    }

    modifier onlyGame() {
        require(msg.sender == game, "only game");
        _;
    }

    function mintSeed(address to, SeedData calldata data) external onlyGame returns (uint256 id) {
        id = ++nextId;
        _seeds[id] = data;
        _ownedList[to].push(id);
        _mint(to, id); // _mint (not _safeMint) avoids revert on KUB Wallet smart accounts
        emit SeedMinted(id, to, data.speciesCode, data.tier, data.cultivarName);
    }

    function burnSeed(uint256 tokenId) external onlyGame {
        _burn(tokenId);
    }

    function recordHarvest(uint256 tokenId, uint16 weightCg) external onlyGame returns (uint8 harvestsUsed) {
        SeedData storage s = _seeds[tokenId];
        require(s.harvestsUsed < 3, "dried heritage");
        s.harvestsUsed += 1;
        if (weightCg > s.bestWeightCg) {
            s.bestWeightCg = weightCg;
        }
        emit SeedHarvestRecorded(tokenId, s.harvestsUsed, s.bestWeightCg);
        return s.harvestsUsed;
    }

    function linkSolanaPassport(uint256 tokenId, string calldata solanaTx) external onlyGame {
        require(bytes(solanaTx).length > 16, "bad solana tx");
        _seeds[tokenId].solanaPassport = solanaTx;
        emit SolanaPassportLinked(tokenId, solanaTx);
    }

    function getSeed(uint256 tokenId) external view returns (SeedData memory) {
        return _seeds[tokenId];
    }

    function getSeedHistoryIds(address owner) external view returns (uint256[] memory) {
        return _ownedList[owner];
    }

    function exists(uint256 tokenId) external view returns (bool) {
        return _ownerOf(tokenId) != address(0);
    }

    function _baseURI() internal view override returns (string memory) {
        return _base;
    }
}
