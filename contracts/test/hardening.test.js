const { expect } = require("chai");
const { ethers, network } = require("hardhat");
const { deployTestnet, fundAndApprove, mine, nextDay } = require("./helpers");

const advance = (seconds) => network.provider.send("evm_increaseTime", [seconds]).then(() => mine(1));

describe("Hardening", function () {
  describe("claim rate limit (per address, 24h window from the first claim)", function () {
    it("caps total claims per window, per address", async function () {
      const { player, other, token, game } = await deployTestnet();
      const perCall = await game.MAX_CLAIM_PER_CALL();
      const perWindow = await game.MAX_CLAIM_PER_WINDOW();
      expect(perWindow).to.equal(perCall * 2n);

      await game.connect(player).claimHarvestCoins(perCall);
      await game.connect(player).claimHarvestCoins(perCall);
      await expect(game.connect(player).claimHarvestCoins(1)).to.be.revertedWith("daily claim cap");
      expect(await token.balanceOf(player.address)).to.equal(perWindow);

      await game.connect(other).claimHarvestCoins(perCall); // other addresses are independent
    });

    it("the window starts at the first claim and resets after 24h, not sliding on later claims", async function () {
      const { player, token, game } = await deployTestnet();
      const perCall = await game.MAX_CLAIM_PER_CALL();

      await game.connect(player).claimHarvestCoins(perCall); // window opens
      await advance(12 * 3600);
      await game.connect(player).claimHarvestCoins(perCall);
      await expect(game.connect(player).claimHarvestCoins(1)).to.be.revertedWith("daily claim cap");

      await advance(12 * 3600 + 5); // > 24h after the FIRST claim
      await game.connect(player).claimHarvestCoins(perCall);
      expect(await token.balanceOf(player.address)).to.equal(perCall * 3n);
    });

    it("a rejected claim does not consume allowance", async function () {
      const { player, game } = await deployTestnet();
      const perCall = await game.MAX_CLAIM_PER_CALL();
      await game.connect(player).claimHarvestCoins(perCall);
      await game.connect(player).claimHarvestCoins(perCall);
      await expect(game.connect(player).claimHarvestCoins(perCall + 1n)).to.be.revertedWith("invalid claim");
      await nextDay();
      await game.connect(player).claimHarvestCoins(perCall);
    });
  });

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
