// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";

/// @dev A plant gives at most 3 harvest cycles (the spec's maximum, Evergreen).
uint8 constant MAX_CYCLES = 3;

/// @title PixelGroveNFT — Seed NFTs (a seed is also the plant grown from it)
/// @dev Compiled with evmVersion: "istanbul" and @openzeppelin/contracts@5.0.2. Uses _mint (not _safeMint) for KUB Wallet smart accounts.
///      Looks belong to the line (the game's registry); a seed carries its line, numeric genes and traits.
contract PixelGroveNFT is ERC721 {
    struct SeedData {
        uint16 line;          // id in the game's line registry (the line holds the locked allele pairs)
        uint8 v;              // Vigor 0..10
        uint8 b;              // Bounty 0..10
        uint8 l;              // Luster 0..10
        uint8 trait1;         // trait ids 1..22, 0 = none
        uint8 trait2;
        uint8 harvestsUsed;   // cycles used (bred plants only; starting seeds are never used up)
        uint32 parentA;       // token ids in breed call order, 0 for starting seeds
        uint32 parentB;
        uint32 cloneOf;       // seed returned at harvest: the plant it copies, else 0
        uint64 rollId;        // the randomness roll that made this seed (its rng is stored in the game)
        address breeder;
    }

    address public game;
    address private immutable _deployer;
    uint256 public nextId;
    string private _base;

    mapping(uint256 => SeedData) private _seeds;
    mapping(address => uint256[]) private _ownedList; // every seed an address ever received (mint or transfer)
    mapping(address => mapping(uint256 => bool)) private _inOwnedList;

    event SeedMinted(uint256 indexed tokenId, address indexed breeder, uint16 line);
    event SeedHarvestRecorded(uint256 indexed tokenId, uint8 harvestsUsed);

    constructor(string memory baseURI_) ERC721("Pixel Grove Seeds", "PGSEED") {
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
        _mint(to, id); // _mint (not _safeMint) avoids revert on KUB Wallet smart accounts
        emit SeedMinted(id, to, data.line);
    }

    function burnSeed(uint256 tokenId) external onlyGame {
        _burn(tokenId);
    }

    /// @notice One harvest cycle used. The data of a burned seed stays readable for its lineage.
    function recordHarvest(uint256 tokenId, uint8 maxCycles) external onlyGame returns (uint8 harvestsUsed) {
        require(maxCycles >= 1 && maxCycles <= MAX_CYCLES, "bad cycles");
        SeedData storage s = _seeds[tokenId];
        require(s.harvestsUsed < maxCycles, "plant exhausted");
        s.harvestsUsed += 1;
        emit SeedHarvestRecorded(tokenId, s.harvestsUsed);
        return s.harvestsUsed;
    }

    function getSeed(uint256 tokenId) external view returns (SeedData memory) {
        return _seeds[tokenId];
    }

    /// @notice Every seed `owner` ever received, minted or bought; check ownerOf for the ones it still holds.
    function getSeedHistoryIds(address owner) external view returns (uint256[] memory) {
        return _ownedList[owner];
    }

    function exists(uint256 tokenId) external view returns (bool) {
        return _ownerOf(tokenId) != address(0);
    }

    function _update(address to, uint256 tokenId, address auth) internal override returns (address from) {
        from = super._update(to, tokenId, auth);
        if (to != address(0) && !_inOwnedList[to][tokenId]) {
            _inOwnedList[to][tokenId] = true;
            _ownedList[to].push(tokenId);
        }
    }

    function _baseURI() internal view override returns (string memory) {
        return _base;
    }
}
