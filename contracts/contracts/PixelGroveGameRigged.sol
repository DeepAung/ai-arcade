// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {PixelGroveGameBase} from "./PixelGroveGameBase.sol";
import {PixelGroveNFT} from "./PixelGroveNFT.sol";

/// @title PixelGroveGameRigged — TEST ONLY, never deploy
/// @notice Same settlement logic as the real game, but a test can feed a chosen 256-bit rng to a roll.
contract PixelGroveGameRigged is PixelGroveGameBase {
    uint256 public lastReqId;

    constructor(address groveToken_, address groveNft_, address usdt_, address treasury_)
        PixelGroveGameBase(groveToken_, groveNft_, usdt_, treasury_) {}

    function randomnessFee() public pure override returns (uint256) {
        return 0;
    }

    function _requestRandom(bytes32) internal override returns (uint256 id) {
        id = ++lastReqId;
    }

    function settleWith(uint256 id, uint256 rng) external {
        require(pendingRolls[id].player != address(0), "bad id");
        _onRandomnessResolved(id, rng);
    }

    /// @notice Mint a seed with chosen traits (a test needs plants with Perennial or Evergreen without hunting for an rng).
    function mintFor(address to, PixelGroveNFT.SeedData calldata data) external returns (uint256) {
        return groveNft.mintSeed(to, data);
    }
}
