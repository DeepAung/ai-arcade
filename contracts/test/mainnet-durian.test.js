const { expect } = require("chai");
const { ethers, network } = require("hardhat");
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

  describe("Breed and harvest through Durian", function () {
    async function setup() {
      const c = await deployMainnet();
      c.a = await mintSeed(c.game, c.nft, c.player, 1); // Apple
      c.b = await mintSeed(c.game, c.nft, c.player, 5); // Fig
      c.fee = await c.game.randomnessFee();
      return c;
    }

    it("breed: request, keeper reveal, child minted, the rng stored and emitted", async function () {
      const c = await setup();
      const rollId = await c.game.connect(c.player).breed.staticCall(c.a, c.b, { value: c.fee });
      await expect(c.game.connect(c.player).breed(c.a, c.b, { value: c.fee }))
        .to.emit(c.game, "BreedRequested")
        .withArgs(rollId, c.player.address, c.a, c.b);
      expect(await c.game.rollResultTokenId(rollId)).to.equal(0);

      await mine(1);
      const rc = await (await c.entropy.connect(c.keeper).reveal(rollId, REVEAL_GAS)).wait();
      const ev = rc.logs.map((l) => { try { return c.game.interface.parseLog(l); } catch { return null; } }).find((e) => e && e.name === "BreedResolved");
      expect(ev.args.rng).to.equal(await c.game.rngOf(rollId));
      expect(await c.nft.ownerOf(await c.game.rollResultTokenId(rollId))).to.equal(c.player.address);
      expect((await c.nft.getSeed(await c.game.rollResultTokenId(rollId))).rollId).to.equal(rollId);
    });

    it("harvest: request, reveal, rng stored; a pending harvest blocks a second one", async function () {
      const c = await setup();
      const rollId = await c.game.connect(c.player).harvest.staticCall(c.a, { value: c.fee });
      await c.game.connect(c.player).harvest(c.a, { value: c.fee });
      await expect(c.game.connect(c.player).harvest(c.a, { value: c.fee })).to.be.revertedWith("harvest pending");
      await reveal(c, rollId);
      expect(await c.game.rngOf(rollId)).to.not.equal(0n);
      await c.game.connect(c.player).harvest(c.a, { value: c.fee });
    });

    it("breed and harvest revert without the entropy fee, before burning or changing anything", async function () {
      const c = await setup();
      await expect(c.game.connect(c.player).breed(c.a, c.b)).to.be.revertedWith("entropy fee");
      await expect(c.game.connect(c.player).breed(c.a, c.b, { value: c.fee - 1n })).to.be.revertedWith("entropy fee");
      await expect(c.game.connect(c.player).harvest(c.a)).to.be.revertedWith("entropy fee");
      expect(await c.nft.exists(c.a)).to.equal(true);
      expect(await c.nft.exists(c.b)).to.equal(true);
    });

    it("a bred seed used as a parent is burned at request; a refund returns any overpayment", async function () {
      const c = await setup();
      const r1 = await c.game.connect(c.player).breed.staticCall(c.a, c.b, { value: c.fee });
      await c.game.connect(c.player).breed(c.a, c.b, { value: c.fee });
      await reveal(c, r1);
      const child = await c.game.rollResultTokenId(r1);
      const lineOfChild = (await c.nft.getSeed(child)).line;
      const before = await ethers.provider.getBalance(c.player.address);
      const tx = await c.game.connect(c.player).breed(child, c.a, { value: c.fee * 4n });
      const rc = await tx.wait();
      expect(before - (await ethers.provider.getBalance(c.player.address))).to.equal(c.fee + rc.gasUsed * tx.gasPrice);
      if (Number(lineOfChild) > 8) expect(await c.nft.exists(child)).to.equal(false);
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
      const a = await mintSeed(c.game, c.nft, c.player, 1);
      const b = await mintSeed(c.game, c.nft, c.player, 5);
      const fee = await c.game.randomnessFee();

      const rollId = await c.game.connect(c.player).breed.staticCall(a, b, { value: fee });
      await c.game.connect(c.player).breed(a, b, { value: fee });
      await mine(1);
      // A keeper that under-provisions gas: Durian forwards less than the callback needs, so it fails (caught).
      // Find the starved window by trying limits from a snapshot (the exact numbers shift with the code).
      let starved = 0;
      for (let gas = 200_000; gas <= 460_000 && !starved; gas += 10_000) {
        const snap = await network.provider.send("evm_snapshot");
        try {
          const rc = await (await c.entropy.connect(c.keeper).reveal(rollId, { gasLimit: gas })).wait();
          if (rc.logs.some((l) => l.fragment?.name === "CallbackFailed")) starved = gas;
        } catch (e) { /* outer call ran out of gas: below the window */ }
        await network.provider.send("evm_revert", [snap]);
      }
      expect(starved, "a reveal gas limit where the callback is starved").to.be.greaterThan(0);
      await expect(c.entropy.connect(c.keeper).reveal(rollId, { gasLimit: starved })).to.emit(c.entropy, "CallbackFailed");
      expect(await c.game.rollResultTokenId(rollId)).to.equal(0);

      await c.game.connect(c.other).settle(rollId, { gasLimit: 3_000_000 });
      const child = await c.game.rollResultTokenId(rollId);
      expect(await c.nft.ownerOf(child)).to.equal(c.player.address);
      await expect(c.game.settle(rollId, { gasLimit: 3_000_000 })).to.be.revertedWith("already delivered");
    });

    it("callbacks fit CB_GAS for 20 pods, 40 breeds (new lines, falls, known recipes) and 20 harvests", async function () {
      const c = await deployMainnet();
      const cb = Number(await c.game.CB_GAS());
      const ids = [];
      await c.usdt.connect(c.player).faucet(100_000_000);
      for (let i = 0; i < 20; i++) ids.push(await buyPod(c));

      const fee = await c.game.randomnessFee();
      const seeds = [];
      for (let k = 0; k < 8; k++) seeds.push(await mintSeed(c.game, c.nft, c.player, k + 1));
      for (let i = 0; i < 40; i++) {
        const a = seeds[i % 8];
        const b = seeds[(i * 3 + 1) % 8 === i % 8 ? (i + 1) % 8 : (i * 3 + 1) % 8];
        ids.push(await c.game.connect(c.player).breed.staticCall(a, b, { value: fee }));
        await c.game.connect(c.player).breed(a, b, { value: fee });
      }
      for (let i = 0; i < 20; i++) {
        const s = seeds[i % 8];
        if (await c.game.harvestPending(s)) continue;
        ids.push(await c.game.connect(c.player).harvest.staticCall(s, { value: fee }));
        await c.game.connect(c.player).harvest(s, { value: fee });
      }

      await mine(1);
      let maxGas = 0n;
      for (const id of ids) {
        const tx = await c.entropy.connect(c.keeper).reveal(id, REVEAL_GAS);
        const rc = await tx.wait();
        maxGas = rc.gasUsed > maxGas ? rc.gasUsed : maxGas;
        await expect(tx, `roll ${id}`).to.not.emit(c.entropy, "CallbackFailed");
        expect(await c.game.rngOf(id), `roll ${id} settled`).to.not.equal(0n);
      }
      console.log(`      worst reveal tx over ${ids.length} rolls: ${maxGas} gas (callback budget CB_GAS ${cb})`);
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
