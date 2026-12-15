const { expect } = require("chai");
const { deployTestnet, fundAndApprove, mintSeed, mine } = require("./helpers");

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
      expect(Number(s.line)).to.be.within(1, 8);
      await mine(300);
      const late = await buyPod(c);
      await mine(300);
      await expect(c.game.settle(late)).to.be.revertedWith("expired");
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
      expect(r.rollKind).to.equal(3);
      expect(r.settled).to.equal(false);
      expect(await c.game.rollResultTokenId(1)).to.equal(0);
    });

    it("every pod over 40 rolls is a base-line seed with its centre genes and first signature trait", async function () {
      const c = await deployTestnet();
      await c.usdt.connect(c.player).faucet(100_000_000);
      const seen = new Set();
      for (let i = 0; i < 40; i++) {
        const id = await buyPod(c);
        const s = await c.nft.getSeed(await settleAfterMining(c.game, id, c.player));
        const line = await c.game.lines(s.line);
        seen.add(Number(s.line));
        expect(Number(s.line)).to.be.within(1, 8);
        expect([s.v, s.b, s.l, s.trait1].map(Number)).to.deep.equal([line.muV, line.muB, line.muL, line.sig1].map(Number));
        expect(Number(s.rollId)).to.equal(Number(id));
        expect(await c.game.rngOf(id)).to.not.equal(0n);
      }
      expect(seen.size).to.be.greaterThan(3);
    });
  });

  describe("Breed and harvest through the testnet stand-in", function () {
    async function setup() {
      const c = await deployTestnet();
      const a = await mintSeed(c.game, c.nft, c.player, 1);
      const b = await mintSeed(c.game, c.nft, c.player, 5);
      return { ...c, a, b };
    }

    it("a breed is requested, then settled by anyone, and the rng is stored and emitted", async function () {
      const c = await setup();
      await expect(c.game.connect(c.player).breed(c.a, c.b)).to.emit(c.game, "BreedRequested").withArgs(1, c.player.address, c.a, c.b);
      expect(await c.game.rollResultTokenId(1)).to.equal(0);
      await mine(2);
      const tx = await c.game.connect(c.other).settle(1);
      const rc = await tx.wait();
      const ev = rc.logs.map((l) => { try { return c.game.interface.parseLog(l); } catch { return null; } }).find((e) => e && e.name === "BreedResolved");
      expect(ev.args.player).to.equal(c.player.address);
      expect(ev.args.rng).to.equal(await c.game.rngOf(1));
      expect(await c.nft.ownerOf(ev.args.tokenId)).to.equal(c.player.address);
      expect(Number((await c.nft.getSeed(ev.args.tokenId)).line)).to.equal(Number(ev.args.line));
    });

    it("40 breeds: a known recipe never needs a second discovery, and every child is a valid seed", async function () {
      const c = await setup();
      let lines = 0;
      for (let i = 0; i < 40; i++) {
        await c.game.connect(c.player).breed(c.a, c.b);
        const id = await c.game.lastReqId();
        const child = await settleAfterMining(c.game, id, c.player);
        const s = await c.nft.getSeed(child);
        const known = Number(await c.game.pairLine(1, 5));
        if (known !== 0) lines = known;
        for (const g of [s.v, s.b, s.l]) expect(Number(g)).to.be.within(0, 10);
        if (lines) expect(Number(s.line)).to.be.oneOf([lines, 1, 5]);
      }
      expect(await c.game.lineCount()).to.be.lessThanOrEqual(10n); // never more than one line for this pair
    });

    it("harvest is requested and settled; the rng is stored and emitted", async function () {
      const c = await setup();
      await c.game.connect(c.player).harvest(c.a);
      await mine(2);
      await expect(c.game.connect(c.other).settle(1)).to.emit(c.game, "HarvestResolved");
      expect(await c.game.rngOf(1)).to.not.equal(0n);
      await c.game.connect(c.player).harvest(c.a); // a starting seed is never used up
    });
  });
});
