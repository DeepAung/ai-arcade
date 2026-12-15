// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {PixelGroveGameBase} from "./PixelGroveGameBase.sol";

/// @title PixelGroveGameTestnet — Testnet stand-in using future blockhash commit-reveal (Durian Entropy has no testnet deployment)
contract PixelGroveGameTestnet is PixelGroveGameBase {
    struct Req {
        address player;
        uint64 atBlock;
        bool done;
    }

    mapping(uint256 => Req) public reqs;
    uint256 public lastReqId;

    event RandomRequested(uint256 indexed id, address indexed player, uint64 atBlock);

    constructor(
        address groveToken_,
        address groveNft_,
        address usdt_,
        address treasury_
    ) PixelGroveGameBase(groveToken_, groveNft_, usdt_, treasury_) {}

    function randomnessFee() public pure override returns (uint256) {
        return 0;
    }

    function _requestRandom(bytes32) internal override returns (uint256 id) {
        id = ++lastReqId;
        reqs[id] = Req({player: msg.sender, atBlock: uint64(block.number), done: false});
        emit RandomRequested(id, msg.sender, uint64(block.number));
    }

    /// @notice Anyone can settle from 2 blocks after the request (testnet stand-in for Durian keeper)
    function settle(uint256 id) external {
        Req storage r = reqs[id];
        require(r.player != address(0) && !r.done, "bad id");
        require(block.number > r.atBlock + 1, "too early");
        r.done = true;
        bytes32 h = blockhash(r.atBlock + 1);
        uint256 rng = h == bytes32(0) ? 0 : uint256(keccak256(abi.encodePacked(h, id, r.player)));
        _onRandomnessResolved(id, rng);
    }
}
