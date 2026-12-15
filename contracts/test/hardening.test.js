const { expect } = require("chai");
const { ethers, network } = require("hardhat");
const {
  deployTestnet, seedParams, fundAndApprove, mintWith, mintSeed, topUpGrove, mine, nextDay,
} = require("./helpers");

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

  describe("mint fee is mandatory", function () {
    it("reverts below the fee, mints nothing, and leaves the balance untouched", async function () {
      const { player, token, nft, game } = await deployTestnet();
      await expect(game.connect(player).mintHeritageSeed(seedParams({ tier: 2 }))).to.be.revertedWith(
        "insufficient GROVE"
      );

      const fee = await game.mintFeeForTier(2);
      await game.connect(player).claimHarvestCoins(fee - 1n);
      await expect(game.connect(player).mintHeritageSeed(seedParams({ tier: 2 }))).to.be.revertedWith(
        "insufficient GROVE"
      );
      expect(await token.balanceOf(player.address)).to.equal(fee - 1n);
      expect(await nft.nextId()).to.equal(0);
    });

    it("a balance of exactly the fee mints and burns it all", async function () {
      const { player, token, nft, game } = await deployTestnet();
      await topUpGrove(game, player, 3);
      await game.connect(player).mintHeritageSeed(seedParams({ tier: 3 }));
      expect(await token.balanceOf(player.address)).to.equal(0);
      expect(await nft.nextId()).to.equal(1);
    });

    it("an insufficient-balance mint does not register a First-Discoverer entry", async function () {
      const { player, game } = await deployTestnet();
      const key = ethers.keccak256(ethers.solidityPacked(["uint16", "uint8"], [13, 11]));
      await expect(game.connect(player).mintHeritageSeed(seedParams({ speciesCode: 13, trait1: 11 }))).to.be.reverted;
      expect((await game.discoveries(key)).discoverer).to.equal(ethers.ZeroAddress);
    });
  });

  describe("cultivar name cap (128 bytes)", function () {
    it("mintHeritageSeed accepts 128 bytes and rejects 129", async function () {
      const { player, game } = await deployTestnet();
      expect(await game.MAX_NAME_BYTES()).to.equal(128);
      await mintWith(game, player, seedParams({ cultivarName: "a".repeat(128) }));
      await topUpGrove(game, player, 2);
      await expect(
        game.connect(player).mintHeritageSeed(seedParams({ cultivarName: "a".repeat(129) }))
      ).to.be.revertedWith("name too long");
    });

    it("counts UTF-8 bytes, not characters (Thai is 3 bytes per char)", async function () {
      const { player, game } = await deployTestnet();
      await mintWith(game, player, seedParams({ cultivarName: "ก".repeat(42) })); // 126 bytes
      await topUpGrove(game, player, 2);
      await expect(
        game.connect(player).mintHeritageSeed(seedParams({ cultivarName: "ก".repeat(43) })) // 129 bytes
      ).to.be.revertedWith("name too long");
    });

    it("burnToBreed rejects an over-long name before burning the parents", async function () {
      const { player, nft, game } = await deployTestnet();
      const a = await mintSeed(game, nft, player);
      const b = await mintSeed(game, nft, player);
      await expect(game.connect(player).burnToBreed(a, b, "x".repeat(129))).to.be.revertedWith("name too long");
      expect(await nft.exists(a)).to.equal(true);
      expect(await nft.exists(b)).to.equal(true);
      await game.connect(player).burnToBreed(a, b, "x".repeat(128));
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
