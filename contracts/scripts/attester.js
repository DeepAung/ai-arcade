const { ethers: { Wallet, getAddress } } = require("hardhat");

// The EVM address whose signatures SolanaGreenhousePass accepts: the web server signs with SOLANA_ATTESTER_PRIVATE_KEY.
function solanaAttesterAddress() {
  if (process.env.SOLANA_ATTESTER_ADDRESS) return getAddress(process.env.SOLANA_ATTESTER_ADDRESS);
  if (process.env.SOLANA_ATTESTER_PRIVATE_KEY) return new Wallet(process.env.SOLANA_ATTESTER_PRIVATE_KEY).address;
  throw new Error(
    "Set SOLANA_ATTESTER_ADDRESS (or SOLANA_ATTESTER_PRIVATE_KEY) in contracts/.env: the key the web server signs Solana pass attestations with."
  );
}

module.exports = { solanaAttesterAddress };
