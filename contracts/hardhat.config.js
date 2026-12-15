require("@nomicfoundation/hardhat-toolbox");
require("dotenv").config();

const accounts = process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : [];

module.exports = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: { enabled: true, runs: 200 },
      viaIR: true,
      evmVersion: "istanbul", // KUB Mainnet: no PUSH0, MCOPY, TSTORE, BASEFEE
    },
  },
  networks: {
    hardhat: {
      hardfork: "istanbul", // Local tests enforce KUB Mainnet opcode rules too
      chains: {
        96: { hardforkHistory: { merge: 0 } },
      },
    },
    kubTestnet: {
      url: "https://rpc-testnet.bitkubchain.io",
      chainId: 25925,
      accounts,
    },
    kubMainnet: {
      url: "https://rpc.bitkubchain.io",
      chainId: 96,
      accounts,
    },
  },
  etherscan: {
    apiKey: {
      kubMainnet: "no-api-key",
      kubTestnet: "no-api-key",
    },
    customChains: [
      {
        network: "kubMainnet",
        chainId: 96,
        urls: {
          apiURL: "https://www.kubscan.com/api",
          browserURL: "https://www.kubscan.com",
        },
      },
      {
        network: "kubTestnet",
        chainId: 25925,
        urls: {
          apiURL: "https://testnet.kubscan.com/api",
          browserURL: "https://testnet.kubscan.com",
        },
      },
    ],
  },
};
