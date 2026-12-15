const { expect } = require("chai");
const { ethers } = require("hardhat");
const { deployTestnet, fundAndApprove, mine } = require("./helpers");

describe("Hardening", function () {
  describe("no stranded KUB in the USDT shop", function () {
    it("items 1 and 2 reject any KUB and take no USDT", async function () {
      const { player, usdt, treasury, game } = await deployTestnet();
      await fundAndApprove(usdt, game, player, 100_000);
      for (const item of [1, 2]) {
        await expect(game.connect(player).buyUsdtBooster(item, { value: 1 })).to.be.revertedWith(
          "no KUB for this item"
        );
      }
      expect(await usdt.balanceOf(treasury.address)).to.equal(0);
      expect(await ethers.provider.getBalance(await game.getAddress())).to.equal(0);
      await game.connect(player).buyUsdtBooster(1); // still purchasable with zero value
    });
  });

  describe("breed and harvest need the entropy fee and a real owner", function () {
    it("a testnet breed or harvest is free of fee, and refunds any KUB sent with it", async function () {
      const c = await deployTestnet();
      await c.game.connect(c.player).mintBaseSeed(1);
      await c.game.connect(c.player).mintBaseSeed(5);
      const before = await ethers.provider.getBalance(c.player.address);
      const tx = await c.game.connect(c.player).breed(1, 2, { value: ethers.parseEther("1") });
      const rc = await tx.wait();
      expect(before - (await ethers.provider.getBalance(c.player.address))).to.equal(rc.gasUsed * tx.gasPrice);
      expect(await ethers.provider.getBalance(await c.game.getAddress())).to.equal(0);
    });
  });

  describe("testnet rolls expire like Durian's (no fixed-outcome exploit)", function () {
    async function requestPod(c) {
      await c.usdt.connect(c.player).faucet(1_000_000);
      await c.usdt.connect(c.player).approve(await c.game.getAddress(), 50_000);
      await c.game.connect(c.player).buyUsdtBooster(3);
      return c.game.lastReqId();
    }

    it("settle reverts with 'expired' past the 256-block hash window and mints nothing", async function () {
      const c = await deployTestnet();
      const id = await requestPod(c);
      await mine(300);
      await expect(c.game.settle(id)).to.be.revertedWith("expired");
      expect(await c.nft.nextId()).to.equal(0);
      expect((await c.game.pendingRolls(id)).settled).to.equal(false);
    });

    it("window boundary: 256 blocks after the request still settles, 257 does not", async function () {
      const c = await deployTestnet();
      const inWindow = await requestPod(c);
      await mine(256);
      await c.game.settle(inWindow);
      expect(await c.game.rollResultTokenId(inWindow)).to.equal(1);

      const late = await requestPod(c);
      await mine(257);
      await expect(c.game.settle(late)).to.be.revertedWith("expired");
    });
  });
});
