const fs = require("fs");
const path = require("path");
const hre = require("hardhat");
const { solanaAttesterAddress } = require("./attester");

async function main() {
  const attester = solanaAttesterAddress();
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying to KUB Testnet with:", deployer.address);
  const balance = await hre.ethers.provider.getBalance(deployer.address);
  console.log("Balance:", hre.ethers.formatEther(balance), "tKUB");

  const { gasPrice } = await hre.ethers.provider.getFeeData();
  const txOpts = { gasPrice, type: 0 };
  console.log("Using legacy gasPrice:", hre.ethers.formatUnits(gasPrice, "gwei"), "gwei");

  const mockUsdt = await hre.ethers.deployContract("MockUSDT", [], txOpts);
  await mockUsdt.waitForDeployment();
  const usdtAddr = await mockUsdt.getAddress();
  console.log("MockUSDT:", usdtAddr);

  const baseURI = process.env.METADATA_BASE_URI || "http://localhost:3000/api/metadata/";
  const groveNft = await hre.ethers.deployContract("PixelGroveNFT", [baseURI], txOpts);
  await groveNft.waitForDeployment();
  const nftAddr = await groveNft.getAddress();
  console.log("PixelGroveNFT:", nftAddr);

  const game = await hre.ethers.deployContract("PixelGroveGameTestnet", [nftAddr, usdtAddr, deployer.address], txOpts);
  await game.waitForDeployment();
  const gameAddr = await game.getAddress();
  console.log("PixelGroveGameTestnet:", gameAddr);

  const market = await hre.ethers.deployContract("PixelGroveMarket", [nftAddr, gameAddr, usdtAddr, deployer.address], txOpts);
  await market.waitForDeployment();
  const marketAddr = await market.getAddress();
  console.log("PixelGroveMarket:", marketAddr);

  const pass = await hre.ethers.deployContract("SolanaGreenhousePass", [attester], txOpts);
  await pass.waitForDeployment();
  const passAddr = await pass.getAddress();
  console.log("SolanaGreenhousePass:", passAddr, "attester", attester);

  console.log("Linking PixelGroveNFT to Game...");
  await (await groveNft.setGame(gameAddr, txOpts)).wait();

  // Mint starter MockUSDT to deployer for immediate testing
  await (await mockUsdt.faucet(10n * 1_000_000n, txOpts)).wait();

  const outDir = path.join(__dirname, "..", "deployments");
  fs.mkdirSync(outDir, { recursive: true });
  const summary = {
    network: "kubTestnet",
    chainId: 25925,
    deployer: deployer.address,
    deployedAt: new Date().toISOString(),
    contracts: {
      MockUSDT: usdtAddr,
      PixelGroveNFT: nftAddr,
      PixelGroveGame: gameAddr,
      PixelGroveMarket: marketAddr,
      SolanaGreenhousePass: passAddr,
    },
  };
  fs.writeFileSync(path.join(outDir, "testnet.json"), JSON.stringify(summary, null, 2));
  console.log("\nSaved contracts/deployments/testnet.json");
  console.log(JSON.stringify(summary.contracts, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
