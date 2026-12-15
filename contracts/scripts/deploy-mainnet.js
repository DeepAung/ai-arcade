const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { solanaAttesterAddress } = require("./attester");

// Official KUB Mainnet addresses verified in docs/ai-arcade.md
const MAINNET_DURIAN_ENTROPY = "0xa32236611eC11980B1F15760eB3432f7e25EFdC8";
const MAINNET_BRIDGED_USDT = "0x21CdC3706B8C7B1836Df0E533Dd884069521350B";

async function main() {
  const attester = solanaAttesterAddress();
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying to KUB MAINNET (chainId 96) with:", deployer.address);
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log("Balance:", hre.ethers.formatEther(balance), "KUB");

  const { gasPrice } = await hre.ethers.provider.getFeeData();
  const txOpts = { gasPrice, type: 0 };
  console.log("Using legacy gasPrice:", hre.ethers.formatUnits(gasPrice, "gwei"), "gwei");

  const baseURI = process.env.METADATA_BASE_URI || "https://pixel-grove.vercel.app/api/metadata/";
  const groveNft = await hre.ethers.deployContract("PixelGroveNFT", [baseURI], txOpts);
  await groveNft.waitForDeployment();
  const nftAddr = await groveNft.getAddress();
  console.log("PixelGroveNFT:", nftAddr);

  const game = await hre.ethers.deployContract(
    "PixelGroveGameMainnet",
    [MAINNET_DURIAN_ENTROPY, nftAddr, MAINNET_BRIDGED_USDT, deployer.address],
    txOpts
  );
  await game.waitForDeployment();
  const gameAddr = await game.getAddress();
  console.log("PixelGroveGameMainnet:", gameAddr);

  const market = await hre.ethers.deployContract(
    "PixelGroveMarket",
    [nftAddr, gameAddr, MAINNET_BRIDGED_USDT, deployer.address],
    txOpts
  );
  await market.waitForDeployment();
  const marketAddr = await market.getAddress();
  console.log("PixelGroveMarket:", marketAddr);

  const pass = await hre.ethers.deployContract("SolanaGreenhousePass", [attester], txOpts);
  await pass.waitForDeployment();
  const passAddr = await pass.getAddress();
  console.log("SolanaGreenhousePass:", passAddr, "attester", attester);

  console.log("Linking PixelGroveNFT to Game...");
  await (await groveNft.setGame(gameAddr, txOpts)).wait();

  const outDir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(outDir, { recursive: true });
  const summary = {
    network: "kubMainnet",
    chainId: 96,
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
    contracts: {
      USDT: MAINNET_BRIDGED_USDT,
      DurianEntropy: MAINNET_DURIAN_ENTROPY,
      PixelGroveNFT: nftAddr,
      PixelGroveGame: gameAddr,
      PixelGroveMarket: marketAddr,
      SolanaGreenhousePass: passAddr,
    },
  };
  fs.writeFileSync(path.join(outDir, "mainnet.json"), JSON.stringify(summary, null, 2));
  console.log("\nSaved contracts/deployments/mainnet.json");
  console.log(JSON.stringify(summary.contracts, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
