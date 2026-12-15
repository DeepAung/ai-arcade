const { expect } = require("chai");
const { ethers } = require("hardhat");
const { deployMainnet, fundAndApprove, mintSeed, mine, DURIAN } = require("./helpers");

// Runs PixelGroveGameMainnet against the real DurianEntropyV21 source (vendored in contracts/entropy).
// Explicit gasLimit on reveal/settle: estimateGas can under-provision a try/catch'd callback.
const REVEAL_GAS = { gasLimit: 3_000_000 };
// Window where the outer reveal succeeds but Durian forwards too little gas for the callback (250k-290k; a full reveal needs ~315k)
const STARVED_REVEAL_GAS = 270_000;

describe("Mainnet game + Durian Entropy V2.1 (local)", function () {
  async function buyPod(c, signer = c.player, value) {
    const fee = await c.game.randomnessFee();
    await c.usdt.connect(signer).approve(await c.game.getAddress(), 50_000);
    const opts = { value: value ?? fee };
    const id = await c.game.connect(signer).buyUsdtBooster.staticCall(3, opts);
    await c.game.connect(signer).buyUsdtBooster(3, opts);
    return id;
  }

  async function reveal(c, id) {
    await mine(1);
    return c.entropy.connect(c.keeper).reveal(id, REVEAL_GAS);
  }

  it("randomnessFee equals entropy.fee(CB_GAS) and is above zero", async function () {
    const c = await deployMainnet();
    const cb = await c.game.CB_GAS();
    expect(await c.game.randomnessFee()).to.equal(await c.entropy.fee(cb));
    expect(await c.game.randomnessFee()).to.be.greaterThan(0n);
  });

  describe("USDT Mystery Pod", function () {
    it("request -> keeper reveal -> NFT minted to the buyer; keeper is paid the bounty", async function () {
      const c = await deployMainnet();
      await fundAndApprove(c.usdt, c.game, c.player, 0);
      const id = await buyPod(c);

      expect(await c.entropy.status(id)).to.equal(1); // WAITING
      await expect(c.entropy.connect(c.keeper).reveal(id, REVEAL_GAS)).to.be.revertedWith("too early");

      await mine(1);
      await expect(c.entropy.connect(c.keeper).reveal(id, REVEAL_GAS)).to.not.emit(c.entropy, "CallbackFailed");

      const tokenId = await c.game.rollResultTokenId(id);
      expect(tokenId).to.equal(1);
      expect(await c.nft.ownerOf(tokenId)).to.equal(c.player.address);
      expect(await c.game.delivered(id)).to.equal(true);
      expect(await c.entropy.withdrawable(c.keeper.address)).to.be.greaterThan(0n);
      expect(await c.usdt.balanceOf(c.treasury.address)).to.equal(50_000);
    });

    it("reverts when the entropy fee is missing or short, and takes no USDT", async function () {
      const c = await deployMainnet();
      await fundAndApprove(c.usdt, c.game, c.player, 50_000);
      const fee = await c.game.randomnessFee();
      await expect(c.game.connect(c.player).buyUsdtBooster(3)).to.be.revertedWith("entropy fee");
      await expect(c.game.connect(c.player).buyUsdtBooster(3, { value: fee - 1n })).to.be.revertedWith("entropy fee");
      expect(await c.usdt.balanceOf(c.treasury.address)).to.equal(0);
    });

    it("refunds overpayment: the buyer pays exactly fee + gas, the game keeps no KUB", async function () {
      const c = await deployMainnet();
      await fundAndApprove(c.usdt, c.game, c.player, 50_000);
      const fee = await c.game.randomnessFee();
      const before = await ethers.provider.getBalance(c.player.address);
      const tx = await c.game.connect(c.player).buyUsdtBooster(3, { value: fee * 3n });
      const rc = await tx.wait();
      const after = await ethers.provider.getBalance(c.player.address);

      expect(before - after).to.equal(fee + rc.gasUsed * tx.gasPrice);
      expect(await ethers.provider.getBalance(await c.game.getAddress())).to.equal(0);
    });
  });

  describe("Burn-to-Breed", function () {
    it("full flow through Durian: parents burned at request, child minted on reveal with lineage", async function () {
      const c = await deployMainnet();
      const a = await mintSeed(c.game, c.nft, c.player, { generation: 2, tier: 2 });
      const b = await mintSeed(c.game, c.nft, c.player, { generation: 5, tier: 3 });
      const fee = await c.game.randomnessFee();

      const rollId = await c.game.connect(c.player).burnToBreed.staticCall(a, b, "Durian Kid", { value: fee });
      await c.game.connect(c.player).burnToBreed(a, b, "Durian Kid", { value: fee });
      expect(await c.nft.exists(a)).to.equal(false);
      expect(await c.nft.exists(b)).to.equal(false);

      await reveal(c, rollId);
      const child = await c.nft.getSeed(await c.game.rollResultTokenId(rollId));
      expect(child.parentA).to.equal(a);
      expect(child.parentB).to.equal(b);
      expect(child.generation).to.equal(6);
      expect(child.cultivarName).to.equal("Durian Kid");
      expect(child.tier).to.be.within(3, 4);
    });

    it("reverts without the entropy fee before burning anything", async function () {
      const c = await deployMainnet();
      const a = await mintSeed(c.game, c.nft, c.player);
      const b = await mintSeed(c.game, c.nft, c.player);
      await expect(c.game.connect(c.player).burnToBreed(a, b, "x")).to.be.revertedWith("entropy fee");
      expect(await c.nft.exists(a)).to.equal(true);
      expect(await c.nft.exists(b)).to.equal(true);
    });
  });

  describe("Callback safety", function () {
    it("a foreign request pointed at the game is rejected and mints nothing (spoof protection)", async function () {
      const c = await deployMainnet();
      const cb = await c.game.CB_GAS();
      const fee = await c.entropy.fee(cb);
      await c.entropy.connect(c.attacker).requestCallback(ethers.id("spoof"), await c.game.getAddress(), cb, { value: fee });
      const foreignId = 0n; // first request on this Durian instance
      await mine(1);

      await expect(c.entropy.connect(c.keeper).reveal(foreignId, REVEAL_GAS))
        .to.emit(c.entropy, "CallbackFailed")
        .withArgs(foreignId, await c.game.getAddress());
      expect(await c.nft.nextId()).to.equal(0);
      expect(await c.game.delivered(foreignId)).to.equal(false);
    });

    it("onRandomness cannot be called directly", async function () {
      const c = await deployMainnet();
      await expect(c.game.connect(c.attacker).onRandomness(0, 1)).to.be.revertedWith("only entropy");
    });

    it("a callback that runs out of gas is recoverable via settle(), and settles exactly once", async function () {
      const c = await deployMainnet();
      const a = await mintSeed(c.game, c.nft, c.player);
      const b = await mintSeed(c.game, c.nft, c.player);
      const fee = await c.game.randomnessFee();

      const rollId = await c.game.connect(c.player).burnToBreed.staticCall(a, b, "Kid", { value: fee });
      await c.game.connect(c.player).burnToBreed(a, b, "Kid", { value: fee });
      await mine(1);
      // A keeper that under-provisions gas: Durian forwards < what the callback needs, so it fails (caught)
      await expect(c.entropy.connect(c.keeper).reveal(rollId, { gasLimit: STARVED_REVEAL_GAS })).to.emit(
        c.entropy,
        "CallbackFailed"
      );
      expect(await c.game.rollResultTokenId(rollId)).to.equal(0);

      await c.game.connect(c.other).settle(rollId, { gasLimit: 3_000_000 });
      const child = await c.game.rollResultTokenId(rollId);
      expect(await c.nft.ownerOf(child)).to.equal(c.player.address);
      await expect(c.game.settle(rollId, { gasLimit: 3_000_000 })).to.be.revertedWith("already delivered");
    });

    it("callbacks fit the 300k budget for 20 pods and 10 breeds with maximum-length (128 byte) names", async function () {
      const c = await deployMainnet();
      const ids = [];
      await c.usdt.connect(c.player).faucet(100_000_000);
      for (let i = 0; i < 20; i++) ids.push(await buyPod(c));

      const name = "A".repeat(Number(await c.game.MAX_NAME_BYTES()));
      const fee = await c.game.randomnessFee();
      for (let i = 0; i < 10; i++) {
        const a = await mintSeed(c.game, c.nft, c.player, { tier: i % 6, speciesCode: i });
        const b = await mintSeed(c.game, c.nft, c.player, { tier: (i + 3) % 6, speciesCode: i + 5 });
        ids.push(await c.game.connect(c.player).burnToBreed.staticCall(a, b, name, { value: fee }));
        await c.game.connect(c.player).burnToBreed(a, b, name, { value: fee });
      }

      await mine(1);
      for (const id of ids) {
        await expect(c.entropy.connect(c.keeper).reveal(id, REVEAL_GAS), `roll ${id}`).to.not.emit(
          c.entropy,
          "CallbackFailed"
        );
        expect(await c.game.rollResultTokenId(id), `roll ${id} result`).to.be.greaterThan(0n);
      }
    });
  });

  it("Durian protocol cut is booked to the owner at request time", async function () {
    const c = await deployMainnet();
    await fundAndApprove(c.usdt, c.game, c.player, 50_000);
    const cb = await c.game.CB_GAS();
    const bounty = await c.entropy.bounty(cb);
    await c.game.connect(c.player).buyUsdtBooster(3, { value: await c.game.randomnessFee() });
    expect(await c.entropy.withdrawable(c.deployer.address)).to.equal((bounty * BigInt(DURIAN.protocolBps)) / 10_000n);
  });
});
