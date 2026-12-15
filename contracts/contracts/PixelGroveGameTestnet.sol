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

    /// @notice Anyone can settle from 2 blocks after the request (testnet stand-in for Durian keeper).
    /// @dev Like Durian, a roll not settled within the 256-block blockhash window is dead: resolving it with a
    ///      fixed rng would hand every pod buyer the same (Legendary) outcome for free.
    function settle(uint256 id) external {
        Req storage r = reqs[id];
        require(r.player != address(0) && !r.done, "bad id");
        require(block.number > r.atBlock + 1, "too early");
        bytes32 h = blockhash(r.atBlock + 1);
        require(h != bytes32(0), "expired");
        r.done = true;
        _onRandomnessResolved(id, uint256(keccak256(abi.encodePacked(h, id, r.player))));
    }
}
