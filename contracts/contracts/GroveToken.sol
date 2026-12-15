// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @title GroveToken — Pixel Grove in-game reward & sink token (ERC-20 + KAP20 getOwner view)
contract GroveToken is ERC20 {
    address public game;
    address private immutable _deployer;

    constructor() ERC20("Pixel Grove Coin", "GROVE") {
        _deployer = msg.sender;
    }

    function setGame(address game_) external {
        require(msg.sender == _deployer && game == address(0) && game_ != address(0), "setGame once");
        game = game_;
    }

    modifier onlyGame() {
        require(msg.sender == game, "only game");
        _;
    }

    function mint(address to, uint256 amount) external onlyGame {
        _mint(to, amount);
    }

    /// @notice Game contract burns player GROVE directly (skips extra approve tx for KUB Wallet)
    function burnFrom(address from, uint256 amount) external onlyGame {
        _burn(from, amount);
    }

    /// @notice KAP20-style informational owner view
    function getOwner() external view returns (address) {
        return _deployer;
    }
}
