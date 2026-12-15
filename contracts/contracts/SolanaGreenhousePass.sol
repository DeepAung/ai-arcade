// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {MessageHashUtils} from "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";

/// @title SolanaGreenhousePass — a Solana payment unlocks a perk recorded on KUB
/// @notice The player pays SOL on Solana with a memo naming their KUB address. The game server reads that Solana
///         transaction, checks the payment, the memo and the payer, and signs an attestation with its EVM key.
///         This contract checks the attestation and records the pass for msg.sender, with the Solana tx and
///         wallet that paid for it. The pass is a perk, not a token: the game reads hasPass(player).
/// @dev The attestation binds chain id, this contract, the KUB player, the Solana tx and payer, and a deadline,
///      so it cannot be replayed on another chain or contract, claimed by another address, or reused.
///      The signer is a server EOA, so ecrecover works even for KUB Wallet (ERC-1271) players: they only send a tx.
contract SolanaGreenhousePass {
    struct Pass {
        bytes32 solanaPayer; // the Solana wallet (32-byte ed25519 public key) that paid
        uint64 claimedAt;
        string solanaTx;     // base58 Solana transaction signature
    }

    address public immutable attester;

    mapping(address => Pass) public passOf;
    mapping(bytes32 => bool) public usedSolanaTx; // keccak256 of the base58 signature

    event PassClaimed(address indexed player, bytes32 indexed solanaPayer, string solanaTx);

    constructor(address attester_) {
        require(attester_ != address(0), "no attester");
        attester = attester_;
    }

    function hasPass(address player) external view returns (bool) {
        return passOf[player].claimedAt != 0;
    }

    /// @notice The digest the attester signs (EIP-191 personal_sign over these 32 bytes).
    function attestationDigest(address player, string calldata solanaTx, bytes32 solanaPayer, uint256 deadline)
        public
        view
        returns (bytes32)
    {
        return keccak256(abi.encode(block.chainid, address(this), player, keccak256(bytes(solanaTx)), solanaPayer, deadline));
    }

    function claim(string calldata solanaTx, bytes32 solanaPayer, uint256 deadline, bytes calldata attestation) external {
        require(block.timestamp <= deadline, "attestation expired");
        require(passOf[msg.sender].claimedAt == 0, "already has pass");
        bytes32 txKey = keccak256(bytes(solanaTx));
        require(!usedSolanaTx[txKey], "solana tx already used");

        bytes32 digest = attestationDigest(msg.sender, solanaTx, solanaPayer, deadline);
        require(ECDSA.recover(MessageHashUtils.toEthSignedMessageHash(digest), attestation) == attester, "bad attestation");

        usedSolanaTx[txKey] = true;
        passOf[msg.sender] = Pass({solanaPayer: solanaPayer, claimedAt: uint64(block.timestamp), solanaTx: solanaTx});
        emit PassClaimed(msg.sender, solanaPayer, solanaTx);
    }
}
