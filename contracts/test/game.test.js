const { expect } = require("chai");
const { ethers } = require("hardhat");
const { deployTestnet, seedParams, fundAndApprove, mintSeed, mintWith } = require("./helpers");

const E = (n) => ethers.parseEther(String(n));

describe("Game logic (shared base)", function () {
  describe("claimHarvestCoins", function () {
    it("rejects zero and over-cap claims, accepts the cap exactly", async function () {
      const { player, token, game } = await deployTestnet();
      await expect(game.connect(player).claimHarvestCoins(0)).to.be.revertedWith("invalid claim");
      const cap = await game.MAX_CLAIM_PER_CALL();
      await expect(game.connect(player).claimHarvestCoins(cap + 1n)).to.be.revertedWith("invalid claim");
      await expect(game.connect(player).claimHarvestCoins(cap))
        .to.emit(game, "HarvestCoinsClaimed")
        .withArgs(player.address, cap);
      expect(await token.balanceOf(player.address)).to.equal(cap);
    });
  });

  describe("mintHeritageSeed", function () {
    it("burns the tier fee: 50 / 50 / 100 / 150 / 250 / 500 GROVE", async function () {
      const { player, token, game } = await deployTestnet();
      await game.connect(player).claimHarvestCoins(E(2000));
      const fees = [50, 50, 100, 150, 250, 500];
      for (let tier = 0; tier <= 5; tier++) {
        expect(await game.mintFeeForTier(tier)).to.equal(E(fees[tier]));
        await expect(game.connect(player).mintHeritageSeed(seedParams({ tier, cultivarName: "" }))).to.changeTokenBalance(
          token,
          player,
          -E(fees[tier])
        );
      }
    });

    it("stores the genome and breeder exactly as submitted", async function () {
      const { player, nft, game } = await deployTestnet();
      await mintWith(
        game,
        player,
        seedParams({ speciesCode: 22, tier: 3, v: 9, b: 8, l: 7, leafColor: 5, fruitColor: 4, trait1: 18, trait2: 12, generation: 4, cultivarName: "Gene Test" })
      );
      const s = await nft.getSeed(1);
      expect([s.speciesCode, s.tier, s.v, s.b, s.l, s.leafColor, s.fruitColor, s.trait1, s.trait2, s.generation]).to.deep.equal(
        [22n, 3n, 9n, 8n, 7n, 5n, 4n, 18n, 12n, 4n]
      );
      expect(s.breeder).to.equal(player.address);
      expect(s.cultivarName).to.equal("Gene Test");
      expect(s.harvestsUsed).to.equal(0);
      expect(s.parentA).to.equal(0);
    });

    it("rejects out-of-range species, tier, genes and colors (boundaries accepted)", async function () {
      const { player, game } = await deployTestnet();
      const bad = (o, msg) => expect(game.connect(player).mintHeritageSeed(seedParams(o))).to.be.revertedWith(msg);
      await bad({ speciesCode: 31 }, "bad species/tier");
      await bad({ tier: 6 }, "bad species/tier");
      await bad({ v: 11 }, "bad genes");
      await bad({ b: 11 }, "bad genes");
      await bad({ l: 11 }, "bad genes");
      await bad({ leafColor: 6 }, "bad colors");
      await bad({ fruitColor: 6 }, "bad colors");
      await mintWith(game, player, seedParams({ speciesCode: 30, tier: 5, v: 10, b: 10, l: 10, leafColor: 5, fruitColor: 5 }));
    });

    it("First-Discoverer: first named mint of (species, trait1) wins and is never overwritten", async function () {
      const { player, other, game } = await deployTestnet();
      const key = ethers.keccak256(ethers.solidityPacked(["uint16", "uint8"], [19, 18]));
      const p = seedParams({ speciesCode: 19, trait1: 18 });

      await expect(mintWith(game, player, { ...p, cultivarName: "First" }))
        .to.emit(game, "CultivarDiscovered")
        .withArgs(key, player.address, 19, "First");
      await expect(mintWith(game, other, { ...p, cultivarName: "Second" })).to.not.emit(
        game,
        "CultivarDiscovered"
      );
      const d = await game.discoveries(key);
      expect(d.discoverer).to.equal(player.address);
      expect(d.cultivarName).to.equal("First");
    });

    it("an unnamed mint does not claim the discovery slot", async function () {
      const { player, other, game } = await deployTestnet();
      const key = ethers.keccak256(ethers.solidityPacked(["uint16", "uint8"], [20, 16]));
      const p = seedParams({ speciesCode: 20, trait1: 16 });
      await mintWith(game, player, { ...p, cultivarName: "" });
      expect((await game.discoveries(key)).discoverer).to.equal(ethers.ZeroAddress);
      await mintWith(game, other, { ...p, cultivarName: "Named Later" });
      expect((await game.discoveries(key)).discoverer).to.equal(other.address);
    });
  });

  describe("recordTreeHarvest", function () {
    it("only the current owner can record, including after a transfer", async function () {
      const { player, other, game, nft } = await deployTestnet();
      const id = await mintSeed(game, nft, player);
      await expect(game.connect(other).recordTreeHarvest(id, 100)).to.be.revertedWith("not owner");

      await nft.connect(player).transferFrom(player.address, other.address, id);
      await expect(game.connect(player).recordTreeHarvest(id, 100)).to.be.revertedWith("not owner");
      await game.connect(other).recordTreeHarvest(id, 100);
      expect((await nft.getSeed(id)).harvestsUsed).to.equal(1);
    });

    it("accepts weights 80..160 only", async function () {
      const { player, game, nft } = await deployTestnet();
      const id = await mintSeed(game, nft, player);
      await expect(game.connect(player).recordTreeHarvest(id, 79)).to.be.revertedWith("weight 0.80-1.60kg");
      await expect(game.connect(player).recordTreeHarvest(id, 161)).to.be.revertedWith("weight 0.80-1.60kg");
      await game.connect(player).recordTreeHarvest(id, 80);
      await game.connect(player).recordTreeHarvest(id, 160);
    });

    it("bestWeight tracks the maximum, not the latest; a 4th harvest reverts", async function () {
      const { player, game, nft } = await deployTestnet();
      const id = await mintSeed(game, nft, player);
      await game.connect(player).recordTreeHarvest(id, 150);
      await game.connect(player).recordTreeHarvest(id, 90);
      expect((await nft.getSeed(id)).bestWeightCg).to.equal(150);
      await game.connect(player).recordTreeHarvest(id, 120);
      expect((await nft.getSeed(id)).harvestsUsed).to.equal(3);
      await expect(game.connect(player).recordTreeHarvest(id, 100)).to.be.revertedWith("dried heritage");
    });

    it("world record changes hands only on a strictly heavier fruit", async function () {
      const { player, other, game, nft } = await deployTestnet();
      const a = await mintSeed(game, nft, player);
      const b = await mintSeed(game, nft, other);

      await game.connect(player).recordTreeHarvest(a, 140);
      expect(await game.recordHolder()).to.equal(player.address);
      expect(await game.recordTokenId()).to.equal(a);

      await game.connect(other).recordTreeHarvest(b, 140); // tie: holder unchanged
      expect(await game.recordHolder()).to.equal(player.address);

      await game.connect(other).recordTreeHarvest(b, 141);
      expect(await game.recordHolder()).to.equal(other.address);
      expect(await game.recordTokenId()).to.equal(b);
      expect(await game.recordWeightCg()).to.equal(141);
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

  describe("Solana cross-chain", function () {
    const sig = (n, c = "a") => c.repeat(n);

    it("requires a signature of at least 32 chars", async function () {
      const { player, game } = await deployTestnet();
      await expect(game.connect(player).claimSolanaSunberry(sig(31))).to.be.revertedWith("invalid solana sig");
      await game.connect(player).claimSolanaSunberry(sig(32));
    });

    it("mints the Sunberry with the proof attached and blocks replay by anyone", async function () {
      const { player, other, nft, game } = await deployTestnet();
      await expect(game.connect(player).claimSolanaSunberry(sig(40)))
        .to.emit(game, "SolanaSunberryClaimed")
        .withArgs(player.address, 1, sig(40));
      const s = await nft.getSeed(1);
      expect([s.speciesCode, s.tier, s.trait1]).to.deep.equal([30n, 3n, 18n]);
      expect(s.solanaPassport).to.equal(sig(40));
      expect(s.breeder).to.equal(player.address);
      expect(await game.usedSolanaTx(ethers.keccak256(ethers.toUtf8Bytes(sig(40))))).to.equal(true);

      await expect(game.connect(other).claimSolanaSunberry(sig(40))).to.be.revertedWith("solana tx already used");
      await game.connect(other).claimSolanaSunberry(sig(41)); // different sig is fine
    });

    it("stampSolanaPassport: owner only, signature longer than 16 chars", async function () {
      const { player, other, nft, game } = await deployTestnet();
      const id = await mintSeed(game, nft, player);
      await expect(game.connect(other).stampSolanaPassport(id, sig(40))).to.be.revertedWith("not owner");
      await expect(game.connect(player).stampSolanaPassport(id, sig(16))).to.be.revertedWith("bad solana tx");
      await expect(game.connect(player).stampSolanaPassport(id, sig(17)))
        .to.emit(nft, "SolanaPassportLinked")
        .withArgs(id, sig(17));
      expect((await nft.getSeed(id)).solanaPassport).to.equal(sig(17));
    });
  });
});
