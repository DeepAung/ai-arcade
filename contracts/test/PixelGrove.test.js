const { expect } = require("chai");
const { ethers, network } = require("hardhat");

describe("Pixel Grove Contracts (KUB istanbul hardfork)", function () {
  async function deployFixture() {
    const [deployer, player] = await ethers.getSigners();
    const usdt = await ethers.deployContract("MockUSDT");
    const token = await ethers.deployContract("GroveToken");
    const nft = await ethers.deployContract("PixelGroveNFT", ["https://example.com/api/metadata/"]);
    const game = await ethers.deployContract("PixelGroveGameTestnet", [
      await token.getAddress(),
      await nft.getAddress(),
      await usdt.getAddress(),
      deployer.address,
    ]);

    await token.setGame(await game.getAddress());
    await nft.setGame(await game.getAddress());
    return { deployer, player, usdt, token, nft, game };
  }

  it("claims GROVE coins, mints Heritage NFT, records First Discoverer, and tracks 3 harvests", async function () {
    const { player, token, nft, game } = await deployFixture();

    await game.connect(player).claimHarvestCoins(ethers.parseEther("500"));
    expect(await token.balanceOf(player.address)).to.equal(ethers.parseEther("500"));

    // Mint Epic Starfruit (speciesCode 19, tier 3 -> 150 GROVE burned)
    await game.connect(player).mintHeritageSeed({
      speciesCode: 19,
      tier: 3,
      v: 6,
      b: 5,
      l: 7,
      leafColor: 4,
      fruitColor: 1,
      trait1: 18,
      trait2: 0,
      generation: 2,
      cultivarName: "Astral Starfruit",
    });

    expect(await token.balanceOf(player.address)).to.equal(ethers.parseEther("350"));
    expect(await nft.ownerOf(1)).to.equal(player.address);

    const sd = await nft.getSeed(1);
    expect(sd.speciesCode).to.equal(19);
    expect(sd.cultivarName).to.equal("Astral Starfruit");

    // Record 3 harvests -> Dried Heritage
    await game.connect(player).recordTreeHarvest(1, 138);
    await game.connect(player).recordTreeHarvest(1, 152);
    await game.connect(player).recordTreeHarvest(1, 110);
    await expect(game.connect(player).recordTreeHarvest(1, 120)).to.be.revertedWith("dried heritage");

    expect(await game.recordWeightCg()).to.equal(152);
    expect(await game.recordHolder()).to.equal(player.address);
  });

  it("handles 6-decimal USDT approve-reset-to-0 trap and USDT Mystery Pod randomness", async function () {
    const { deployer, player, usdt, nft, game } = await deployFixture();
    const gameAddr = await game.getAddress();

    await usdt.connect(player).faucet(10_000_000); // 10 USDT
    await usdt.connect(player).approve(gameAddr, 50_000); // 0.05 USDT
    // Verify Tether trap: approving non-zero over non-zero reverts
    await expect(usdt.connect(player).approve(gameAddr, 100_000)).to.be.revertedWith(
      "USDT: reset allowance to 0 first"
    );

    // Buy itemType 1: Starlit Weather (0.05 USDT)
    await game.connect(player).buyUsdtBooster(1);
    expect(await usdt.balanceOf(deployer.address)).to.equal(50_000);

    // Buy itemType 3: Mystery Rare Seed Pod (0.05 USDT + randomness)
    await usdt.connect(player).approve(gameAddr, 50_000);
    await game.connect(player).buyUsdtBooster(3);
    const reqId = await game.lastReqId();

    await network.provider.send("hardhat_mine", ["0x2"]);
    await game.connect(player).settle(reqId);

    const mintedId = await game.rollResultTokenId(reqId);
    expect(mintedId).to.equal(1);
    expect(await nft.ownerOf(1)).to.equal(player.address);
  });

  it("executes Burn-to-Breed with provably-fair randomness and Solana Cross-Chain Sunberry", async function () {
    const { player, nft, game } = await deployFixture();
    await game.connect(player).claimHarvestCoins(ethers.parseEther("500"));

    await game.connect(player).mintHeritageSeed({
      speciesCode: 13, tier: 2, v: 4, b: 4, l: 4, leafColor: 1, fruitColor: 2, trait1: 11, trait2: 0, generation: 1, cultivarName: "Moon Alpha",
    });
    await game.connect(player).mintHeritageSeed({
      speciesCode: 19, tier: 3, v: 6, b: 6, l: 6, leafColor: 3, fruitColor: 4, trait1: 18, trait2: 0, generation: 2, cultivarName: "Star Beta",
    });

    await game.connect(player).burnToBreed(1, 2, "Cosmic Child");
    expect(await nft.exists(1)).to.equal(false);
    expect(await nft.exists(2)).to.equal(false);

    const reqId = await game.lastReqId();
    await network.provider.send("hardhat_mine", ["0x2"]);
    await game.connect(player).settle(reqId);

    const childId = await game.rollResultTokenId(reqId);
    expect(childId).to.equal(3);
    const child = await nft.getSeed(3);
    expect(child.parentA).to.equal(1);
    expect(child.parentB).to.equal(2);
    expect(child.generation).to.equal(3);

    // Solana Sunberry + Passport Stamp
    const fakeSolSig = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d6hW7q9mZ3x2y1k";
    await game.connect(player).claimSolanaSunberry(fakeSolSig);
    expect(await nft.ownerOf(4)).to.equal(player.address);
    expect((await nft.getSeed(4)).speciesCode).to.equal(30);

    await expect(game.connect(player).claimSolanaSunberry(fakeSolSig)).to.be.revertedWith(
      "solana tx already used"
    );

    const passportSig = "4xYz9UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d6hW7q9mZ3x2y9p";
    await game.connect(player).stampSolanaPassport(3, passportSig);
    expect((await nft.getSeed(3)).solanaPassport).to.equal(passportSig);
  });
});
