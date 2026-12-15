// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {EntropyConsumerV21} from "./entropy/EntropyConsumerV21.sol";
import {PixelGroveGameBase} from "./PixelGroveGameBase.sol";

/// @title PixelGroveGameMainnet — KUB Mainnet game powered by Durian Entropy V2.1 & real Bridged USDT
contract PixelGroveGameMainnet is EntropyConsumerV21, PixelGroveGameBase {
    uint32 public constant CB_GAS = 300_000; // Covers _onRandomnessResolved + PixelGroveNFT.mintSeed

    constructor(
        address entropy_,
        address groveToken_,
        address groveNft_,
        address usdt_,
        address treasury_
    )
        EntropyConsumerV21(entropy_)
        PixelGroveGameBase(groveToken_, groveNft_, usdt_, treasury_)
    {}

    function randomnessFee() public view override returns (uint256) {
        return entropy.fee(CB_GAS);
    }

    function _requestRandom(bytes32 seed) internal override returns (uint256 id) {
        return _roll(seed, CB_GAS);
    }

    function _onRandomness(uint256 id, uint256 rng) internal override {
        _onRandomnessResolved(id, rng);
    }
}
