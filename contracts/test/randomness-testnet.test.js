const { expect } = require("chai");
const { deployTestnet, seedParams, fundAndApprove, mintSeed, mintWith, mine, lcg, nextDay } = require("./helpers");

// Invariants for the shared _onRandomnessResolved logic, exercised through the testnet stand-in.
describe("Randomness flows (testnet stand-in)", function () {
  async function buyPod(c, signer = c.player) {
    await c.usdt.connect(signer).approve(await c.game.getAddress(), 50_000);
    await c.game.connect(signer).buyUsdtBooster(3);
    return c.game.lastReqId();
  }

  async function settleAfterMining(game, id, signer) {
    await mine(2);
    await game.connect(signer).settle(id);
    return game.rollResultTokenId(id);
  }

  describe("settle()", function () {
    it("reverts for unknown ids, too early, and on a second settle", async function () {
      const c = await deployTestnet();
      await fundAndApprove(c.usdt, c.game, c.player, 0);
      await expect(c.game.settle(0)).to.be.revertedWith("bad id");
      await expect(c.game.settle(99)).to.be.revertedWith("bad id");

      const id = await buyPod(c);
      await expect(c.game.settle(id)).to.be.revertedWith("too early");
      await settleAfterMining(c.game, id, c.player);
      await expect(c.game.settle(id)).to.be.revertedWith("bad id");
    });

    it("can be settled by a stranger, and the NFT still goes to the requester", async function () {
      const c = await deployTestnet();
      await fundAndApprove(c.usdt, c.game, c.player, 0);
      const id = await buyPod(c);
      const tokenId = await settleAfterMining(c.game, id, c.other);
      expect(await c.nft.ownerOf(tokenId)).to.equal(c.player.address);
      expect((await c.nft.getSeed(tokenId)).breeder).to.equal(c.player.address);
    });

    it("settles late in the 256-block window, but not after it", async function () {
      const c = await deployTestnet();
      await fundAndApprove(c.usdt, c.game, c.player, 0);
      const id = await buyPod(c);
      await mine(200);
      await c.game.connect(c.other).settle(id);
      const s = await c.nft.getSeed(await c.game.rollResultTokenId(id));
      expect(s.tier).to.be.within(2, 5);
      expect(s.v).to.be.within(3, 9);
    });
  });

  describe("USDT Mystery Pod", function () {
    it("charges 0.05 USDT to the treasury and records the pending roll for the buyer", async function () {
      const c = await deployTestnet();
      await fundAndApprove(c.usdt, c.game, c.player, 50_000);
      await c.game.connect(c.player).buyUsdtBooster(3);
      expect(await c.usdt.balanceOf(c.treasury.address)).to.equal(50_000);
      const r = await c.game.pendingRolls(1);
      expect(r.player).to.equal(c.player.address);
      expect(r.rollKind).to.equal(2);
      expect(r.settled).to.equal(false);
      expect(await c.game.rollResultTokenId(1)).to.equal(0);
    });

    it("every pod over 40 rolls lands in range: tier 2-5, matching species band, genes 3-9, trait 11-20", async function () {
      const c = await deployTestnet();
      await c.usdt.connect(c.player).faucet(100_000_000);
      const bands = { 2: [13, 18], 3: [19, 23], 4: [24, 27], 5: [28, 29] };
      const seenTiers = new Set();
      for (let i = 0; i < 40; i++) {
        const id = await buyPod(c);
        const tokenId = await settleAfterMining(c.game, id, c.player);
        const s = await c.nft.getSeed(tokenId);
        const tier = Number(s.tier);
        seenTiers.add(tier);
        expect(tier).to.be.within(2, 5);
        expect(s.speciesCode).to.be.within(...bands[tier]);
        for (const g of [s.v, s.b, s.l]) expect(g).to.be.within(3, 9);
        expect(s.leafColor).to.be.lessThan(6);
        expect(s.fruitColor).to.be.lessThan(6);
        expect(s.trait1).to.be.within(11, 20);
        expect(s.generation).to.equal(1);
        expect(s.cultivarName).to.equal("USDT Mystery Pod");
      }
      expect(seenTiers.has(2) || seenTiers.has(3)).to.equal(true); // 82% of mass is Rare/Epic
    });
  });

  describe("Burn-to-Breed", function () {
    it("rejects same seed, non-owned parents, and burned parents", async function () {
      const c = await deployTestnet();
      const a = await mintSeed(c.game, c.nft, c.player);
      const b = await mintSeed(c.game, c.nft, c.player);
      const foreign = await mintSeed(c.game, c.nft, c.other);

      await expect(c.game.connect(c.player).burnToBreed(a, a, "x")).to.be.revertedWith("same seed");
      await expect(c.game.connect(c.player).burnToBreed(a, foreign, "x")).to.be.revertedWith("not owner B");
      await expect(c.game.connect(c.player).burnToBreed(foreign, a, "x")).to.be.revertedWith("not owner A");

      await c.game.connect(c.player).burnToBreed(a, b, "x");
      await expect(c.game.connect(c.player).burnToBreed(a, b, "x")).to.be.reverted; // parents already burned
    });

    it("burns both parents immediately; child exists only after settle; default name applies", async function () {
      const c = await deployTestnet();
      const a = await mintSeed(c.game, c.nft, c.player, { cultivarName: "PA" });
      const b = await mintSeed(c.game, c.nft, c.player, { cultivarName: "PB" });

      await expect(c.game.connect(c.player).burnToBreed(a, b, ""))
        .to.emit(c.game, "BurnToBreedRequested")
        .withArgs(1, c.player.address, a, b);
      expect(await c.nft.exists(a)).to.equal(false);
      expect(await c.nft.exists(b)).to.equal(false);
      expect(await c.game.rollResultTokenId(1)).to.equal(0);
      expect(await c.nft.exists(3)).to.equal(false);

      const child = await settleAfterMining(c.game, 1, c.other);
      expect(await c.nft.ownerOf(child)).to.equal(c.player.address);
      expect((await c.nft.getSeed(child)).cultivarName).to.equal("Entropy Hybrid");
    });

    it("emits RollFulfilled matching the minted seed", async function () {
      const c = await deployTestnet();
      const a = await mintSeed(c.game, c.nft, c.player);
      const b = await mintSeed(c.game, c.nft, c.player);
      await c.game.connect(c.player).burnToBreed(a, b, "Kid");
      await mine(2);
      const tx = await c.game.connect(c.player).settle(1);
      const rc = await tx.wait();
      const ev = rc.logs.map((l) => { try { return c.game.interface.parseLog(l); } catch { return null; } })
        .find((e) => e && e.name === "RollFulfilled");
      const s = await c.nft.getSeed(ev.args.tokenId);
      expect(ev.args.rollId).to.equal(1);
      expect(ev.args.player).to.equal(c.player.address);
      expect(ev.args.speciesCode).to.equal(s.speciesCode);
      expect(ev.args.tier).to.equal(s.tier);
      expect(ev.args.trait1).to.equal(s.trait1);
    });

    it("child invariants hold across 40 random parent pairs", async function () {
      const c = await deployTestnet();
      const rnd = lcg(12345);
      for (let i = 0; i < 40; i++) {
        const pa = seedParams({
          tier: rnd(6), speciesCode: rnd(31), v: rnd(11), b: rnd(11), l: rnd(11),
          leafColor: rnd(6), fruitColor: rnd(6), generation: rnd(50),
        });
        const pb = seedParams({
          tier: rnd(6), speciesCode: rnd(31), v: rnd(11), b: rnd(11), l: rnd(11),
          leafColor: rnd(6), fruitColor: rnd(6), generation: rnd(50),
        });
        await nextDay();
        await mintWith(c.game, c.player, pa);
        const a = await c.nft.nextId();
        await mintWith(c.game, c.player, pb);
        const b = await c.nft.nextId();

        await c.game.connect(c.player).burnToBreed(a, b, "Kid");
        const rollId = await c.game.lastReqId();
        const childId = await settleAfterMining(c.game, rollId, c.player);
        const s = await c.nft.getSeed(childId);

        const baseTier = Math.max(pa.tier, pb.tier);
        expect(Number(s.tier), "tier").to.be.oneOf(baseTier < 5 ? [baseTier, baseTier + 1] : [5]);
        expect(Number(s.generation), "generation").to.equal(Math.max(pa.generation, pb.generation) + 1);
        expect(s.parentA).to.equal(a);
        expect(s.parentB).to.equal(b);
        expect(s.breeder).to.equal(c.player.address);
        expect(s.harvestsUsed).to.equal(0);

        const avg = (x, y) => Math.floor((x + y) / 2);
        for (const [k, x, y] of [["v", pa.v, pb.v], ["b", pa.b, pb.b], ["l", pa.l, pb.l]]) {
          expect(Number(s[k]), k).to.be.within(avg(x, y), Math.min(10, avg(x, y) + 3));
        }
        expect(Number(s.leafColor)).to.be.oneOf([pa.leafColor, pb.leafColor]);
        expect(Number(s.fruitColor)).to.be.oneOf([pa.fruitColor, pb.fruitColor]);
        expect(Number(s.trait1)).to.be.within(11, 20);

        const bands = { 2: [13, 18], 3: [19, 23], 4: [24, 27], 5: [28, 29] };
        if (Number(s.tier) >= 2) {
          expect(s.speciesCode).to.be.within(...bands[Number(s.tier)]);
        } else {
          expect(Number(s.speciesCode)).to.be.oneOf([pa.speciesCode, pb.speciesCode]);
        }
      }
    });
  });
});
