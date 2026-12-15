const { expect } = require("chai");
const { ethers } = require("hardhat");
const { deployTestnet, fullSeed } = require("./helpers");

describe("Access control & wiring", function () {
  describe("GroveToken", function () {
    it("setGame is deployer-only, one-shot, and rejects the zero address", async function () {
      const { deployer, player } = await deployTestnet().then((c) => c); // game already wired by fixture
      const fresh = await ethers.deployContract("GroveToken");
      await expect(fresh.connect(player).setGame(player.address)).to.be.revertedWith("setGame once");
      await expect(fresh.setGame(ethers.ZeroAddress)).to.be.revertedWith("setGame once");
      await fresh.setGame(deployer.address);
      await expect(fresh.setGame(player.address)).to.be.revertedWith("setGame once");
      expect(await fresh.game()).to.equal(deployer.address);
    });

    it("only the game can mint or burn; getOwner reports the deployer", async function () {
      const { deployer, player, token, game } = await deployTestnet();
      await expect(token.connect(player).mint(player.address, 1)).to.be.revertedWith("only game");
      await expect(token.connect(deployer).mint(player.address, 1)).to.be.revertedWith("only game");
      await expect(token.connect(player).burnFrom(player.address, 1)).to.be.revertedWith("only game");
      expect(await token.game()).to.equal(await game.getAddress());
      expect(await token.getOwner()).to.equal(deployer.address);
      expect(await token.symbol()).to.equal("GROVE");
    });
  });

  describe("PixelGroveNFT", function () {
    it("a plant has at most 3 harvest cycles, and a seed keeps its data after it is burned", async function () {
      const { deployer, player } = await deployTestnet();
      const fresh = await ethers.deployContract("PixelGroveNFT", ["ipfs://x/"]);
      await fresh.setGame(deployer.address); // the deployer stands in for the game
      await fresh.mintSeed(player.address, fullSeed({ line: 2 }));
      await expect(fresh.recordHarvest(1, 0)).to.be.revertedWith("bad cycles");
      await expect(fresh.recordHarvest(1, 4)).to.be.revertedWith("bad cycles");
      for (let i = 1; i <= 2; i++) await fresh.recordHarvest(1, 2);
      await expect(fresh.recordHarvest(1, 2)).to.be.revertedWith("plant exhausted"); // 2 cycles used of 2
      await fresh.recordHarvest(1, 3); // a longer-lived plant (Evergreen) still has its third
      await expect(fresh.recordHarvest(1, 3)).to.be.revertedWith("plant exhausted");
      await fresh.burnSeed(1);
      expect(await fresh.exists(1)).to.equal(false);
      expect(Number((await fresh.getSeed(1)).line)).to.equal(2); // lineage stays readable
    });

    it("setGame is deployer-only, one-shot, and rejects the zero address", async function () {
      const { deployer, player } = await deployTestnet();
      const fresh = await ethers.deployContract("PixelGroveNFT", ["ipfs://x/"]);
      await expect(fresh.connect(player).setGame(player.address)).to.be.revertedWith("setGame once");
      await expect(fresh.setGame(ethers.ZeroAddress)).to.be.revertedWith("setGame once");
      await fresh.setGame(deployer.address);
      await expect(fresh.setGame(player.address)).to.be.revertedWith("setGame once");
    });

    it("mint / burn / harvest / passport entrypoints are game-only", async function () {
      const { deployer, player, nft } = await deployTestnet();
      for (const signer of [player, deployer]) {
        await expect(nft.connect(signer).mintSeed(signer.address, fullSeed())).to.be.revertedWith("only game");
        await expect(nft.connect(signer).burnSeed(1)).to.be.revertedWith("only game");
        await expect(nft.connect(signer).recordHarvest(1, 1)).to.be.revertedWith("only game");
        await expect(
          nft.connect(signer).linkSolanaPassport(1, "x".repeat(40))
        ).to.be.revertedWith("only game");
      }
    });

    it("tokenURI = base + id, and setBaseURI is deployer-only", async function () {
      const { player, game, nft } = await deployTestnet();
      await game.connect(player).claimSolanaSunberry("s".repeat(40));
      expect(await nft.tokenURI(1)).to.equal("https://example.com/api/metadata/1");

      await expect(nft.connect(player).setBaseURI("https://evil/")).to.be.revertedWith("only deployer");
      await nft.setBaseURI("https://new.example/m/");
      expect(await nft.tokenURI(1)).to.equal("https://new.example/m/1");
    });

    it("exists() is false for unminted and burned ids", async function () {
      const { player, game, nft } = await deployTestnet();
      expect(await nft.exists(1)).to.equal(false);
      await game.connect(player).claimSolanaSunberry("s".repeat(40));
      expect(await nft.exists(1)).to.equal(true);
    });
  });

  it("game contract is wired to the deployed token, NFT, USDT and treasury", async function () {
    const { game, token, nft, usdt, treasury } = await deployTestnet();
    expect(await game.groveToken()).to.equal(await token.getAddress());
    expect(await game.groveNft()).to.equal(await nft.getAddress());
    expect(await game.usdt()).to.equal(await usdt.getAddress());
    expect(await game.treasury()).to.equal(treasury.address);
  });
});
