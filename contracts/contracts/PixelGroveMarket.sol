// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {PixelGroveNFT} from "./PixelGroveNFT.sol";

interface IHarvestPending {
    function harvestPending(uint256 seedId) external view returns (bool);
}

/// @title PixelGroveMarket — players sell bred seeds to each other for bridged USDT on KUB
/// @notice Listing moves the seed into this contract (escrow), so a listed seed cannot be planted, bred or sold
///         twice. The buyer pays the seller in USDT; a fee goes to the treasury.
///         Only bred seeds can be listed: children of a breed and the copies they return at harvest (both keep
///         their parent ids). Starting seeds (both parent ids 0: minted or Mystery Pod) are free to mint, so they
///         have no market. The seed's line, genes and traits were all settled on chain, so a buyer gets exactly
///         what getSeed shows.
/// @dev USDT on KUB is a classic Tether contract (6 decimals, no bool return): SafeERC20 throughout.
contract PixelGroveMarket {
    using SafeERC20 for IERC20;

    struct Listing {
        uint256 tokenId;
        address seller;
        uint256 price; // USDT, 6 decimals
    }

    PixelGroveNFT public immutable nft;
    IHarvestPending public immutable game;
    IERC20 public immutable usdt;
    address public immutable treasury;

    uint256 public constant FEE_PCT = 5;             // spec auctionFeePct
    uint256 public constant MIN_PRICE = 10_000;      // 0.01 USDT
    uint256 public constant MAX_PRICE = 10_000e6;    // 10,000 USDT

    Listing[] private _listings;                      // active listings, unordered
    mapping(uint256 => uint256) private _indexPlusOne; // tokenId => index in _listings + 1, 0 = not listed

    event Listed(uint256 indexed tokenId, address indexed seller, uint256 price);
    event Cancelled(uint256 indexed tokenId, address indexed seller);
    event Sold(uint256 indexed tokenId, address indexed seller, address indexed buyer, uint256 price, uint256 fee);

    constructor(address nft_, address game_, address usdt_, address treasury_) {
        nft = PixelGroveNFT(nft_);
        game = IHarvestPending(game_);
        usdt = IERC20(usdt_);
        treasury = treasury_;
    }

    /// @notice Needs this contract approved for the seed (setApprovalForAll once, or approve per seed).
    function list(uint256 tokenId, uint256 price) external {
        require(price >= MIN_PRICE && price <= MAX_PRICE, "bad price");
        require(nft.ownerOf(tokenId) == msg.sender, "not owner");
        PixelGroveNFT.SeedData memory s = nft.getSeed(tokenId);
        require(s.parentA != 0 || s.parentB != 0, "starting seeds are free");
        require(s.harvestsUsed == 0 && !game.harvestPending(tokenId), "already planted");

        nft.transferFrom(msg.sender, address(this), tokenId);
        _listings.push(Listing({tokenId: tokenId, seller: msg.sender, price: price}));
        _indexPlusOne[tokenId] = _listings.length;
        emit Listed(tokenId, msg.sender, price);
    }

    function cancel(uint256 tokenId) external {
        Listing memory l = _take(tokenId);
        require(l.seller == msg.sender, "not seller");
        nft.transferFrom(address(this), msg.sender, tokenId); // transferFrom, not safeTransferFrom: KUB Wallet smart accounts
        emit Cancelled(tokenId, msg.sender);
    }

    /// @notice `price` must equal the listed price, so a cancel-and-relist cannot charge more than the buyer saw.
    ///         Needs `price` of USDT approved to this contract.
    function buy(uint256 tokenId, uint256 price) external {
        Listing memory l = _take(tokenId);
        require(l.price == price, "price changed");
        require(l.seller != msg.sender, "own listing");
        uint256 fee = (price * FEE_PCT) / 100;
        usdt.safeTransferFrom(msg.sender, l.seller, price - fee);
        if (fee > 0) usdt.safeTransferFrom(msg.sender, treasury, fee);
        nft.transferFrom(address(this), msg.sender, tokenId);
        emit Sold(tokenId, l.seller, msg.sender, price, fee);
    }

    function listingOf(uint256 tokenId) external view returns (Listing memory) {
        uint256 i = _indexPlusOne[tokenId];
        require(i != 0, "not listed");
        return _listings[i - 1];
    }

    function listingCount() external view returns (uint256) {
        return _listings.length;
    }

    /// @notice Active listings [offset, offset + limit), unordered.
    function listings(uint256 offset, uint256 limit) external view returns (Listing[] memory out) {
        uint256 n = _listings.length;
        if (offset >= n) return out;
        uint256 end = offset + limit > n ? n : offset + limit;
        out = new Listing[](end - offset);
        for (uint256 i = offset; i < end; i++) out[i - offset] = _listings[i];
    }

    /// @dev Removes a listing (swap with the last, pop) and returns it.
    function _take(uint256 tokenId) private returns (Listing memory l) {
        uint256 i = _indexPlusOne[tokenId];
        require(i != 0, "not listed");
        l = _listings[i - 1];
        Listing memory last = _listings[_listings.length - 1];
        _listings[i - 1] = last;
        _indexPlusOne[last.tokenId] = i;
        _listings.pop();
        delete _indexPlusOne[tokenId];
    }
}
