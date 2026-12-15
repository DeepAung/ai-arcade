const { expect } = require("chai");
const { deployTestnet, fundAndApprove } = require("./helpers");

describe("Game logic (shared base)", function () {
  describe("mintBaseSeed", function () {
    it("mints a free starting seed of a base line with the line's centre genes", async function () {
      const { player, nft, game } = await deployTestnet();
      await expect(game.connect(player).mintBaseSeed(5)).to.emit(nft, "SeedMinted").withArgs(1, player.address, 5);
      const s = await nft.getSeed(1);
      expect([s.line, s.v, s.b, s.l, s.harvestsUsed, s.parentA, s.parentB, s.cloneOf, s.rollId].map(Number)).to.deep.equal(
        [5, 3, 7, 5, 0, 0, 0, 0, 0]
      );
      expect(s.breeder).to.equal(player.address);
      expect(await nft.ownerOf(1)).to.equal(player.address);
      expect(await nft.tokenURI(1)).to.equal("https://example.com/api/metadata/1");
    });

    it("rejects line 0 and ids beyond the 8 base lines", async function () {
      const { player, nft, game } = await deployTestnet();
      await expect(game.connect(player).mintBaseSeed(0)).to.be.revertedWith("not a base line");
      await expect(game.connect(player).mintBaseSeed(9)).to.be.revertedWith("not a base line");
      expect(await nft.nextId()).to.equal(0);
      await game.connect(player).mintBaseSeed(8);
    });
  });

  describe("USDT shop", function () {
    it("items 1 and 2 pay the treasury the exact price and emit the purchase event", async function () {
      const { player, treasury, usdt, game } = await deployTestnet();
      await fundAndApprove(usdt, game, player, 50_000);
      await expect(game.connect(player).buyUsdtBooster(1))
        .to.emit(game, "UsdtBoosterPurchased")
        .withArgs(player.address, 1, 50_000, 0);
      expect(await usdt.balanceOf(treasury.address)).to.equal(50_000);

      await usdt.connect(player).approve(await game.getAddress(), 100_000);
      await expect(game.connect(player).buyUsdtBooster(2))
        .to.emit(game, "UsdtBoosterPurchased")
        .withArgs(player.address, 2, 100_000, 0);
      expect(await usdt.balanceOf(treasury.address)).to.equal(150_000);
    });

    it("an exact approval is fully consumed, so the next approve is legal under the Tether reset rule", async function () {
      const { player, usdt, game } = await deployTestnet();
      const gameAddr = await game.getAddress();
      await fundAndApprove(usdt, game, player, 50_000);
      await game.connect(player).buyUsdtBooster(1);
      expect(await usdt.allowance(player.address, gameAddr)).to.equal(0);
      await usdt.connect(player).approve(gameAddr, 50_000); // would revert if allowance leaked
    });

    it("reverts without allowance or balance, and leaves the buyer's USDT untouched", async function () {
      const { player, other, usdt, game } = await deployTestnet();
      await usdt.connect(player).faucet(1_000_000);
      await expect(game.connect(player).buyUsdtBooster(1)).to.be.reverted; // no allowance
      expect(await usdt.balanceOf(player.address)).to.equal(1_000_000);

      await usdt.connect(other).approve(await game.getAddress(), 50_000); // allowance but 0 balance
      await expect(game.connect(other).buyUsdtBooster(1)).to.be.reverted;
    });

    it("rejects unknown item types", async function () {
      const { player, game } = await deployTestnet();
      await expect(game.connect(player).buyUsdtBooster(0)).to.be.revertedWith("unknown item");
      await expect(game.connect(player).buyUsdtBooster(4)).to.be.revertedWith("unknown item");
    });
  });
});
