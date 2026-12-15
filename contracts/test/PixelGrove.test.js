const { expect } = require("chai");
const { ethers } = require("hardhat");
const { deployRigged, mintSeed, breedWith, SALT, pick, findLineRng, findReturnRng, fullSeed } = require("./helpers");

// Spec rev 2: roll on chain, compute fruit in the browser. Uses the test-only game so a test can choose the rng.
const DISCOVER = (d) => d < 400n; // p_disc 0.4 on a new pair
const MISS = (d) => d >= 400n; // new pair, no discovery: falls back to a parent

describe("Pixel Grove Block 1-2 (line registry, breed and harvest rolls)", function () {
  describe("line registry", function () {
    it("starts with the 8 base lines of the spec, in web/src/game/spec data.ts order", async function () {
      const { game } = await deployRigged();
      expect(await game.lineCount()).to.equal(9n); // id 0 is unused
      //        name            V B L  h2   sig1 sig2 genotype (locked allele pairs)
      const expected = [
        ["Apple", 5, 5, 5, 700, 1, 5, 0xa150n],
        ["Pear", 4, 7, 4, 600, 6, 11, 0x70a3112222n],
        ["Plum", 5, 4, 6, 400, 15, 16, 0x1177500055n],
        ["Pine Berry", 7, 4, 4, 500, 4, 10, 0x2266338473n],
        ["Fig", 3, 7, 5, 600, 2, 18, 0x438811a344n],
        ["Lemon", 7, 5, 3, 700, 8, 3, 0x70a2221166n],
        ["Peach", 4, 5, 6, 500, 17, 14, 0x4044501151n],
        ["Moon Lychee", 3, 3, 9, 300, 20, 12, 0x5599338872n],
      ];
      for (const [id, e] of expected.entries()) {
        const l = await game.lines(id + 1);
        expect([l.name, l.muV, l.muB, l.muL, l.h2, l.sig1, l.sig2, l.genotype].map((x) => (typeof x === "string" ? x : Number(x) > 2 ** 31 ? x : Number(x)))).to.deep.equal(
          e.map((x) => (typeof x === "bigint" && x <= 2n ** 31n ? Number(x) : x))
        );
        expect([l.parentA, l.parentB, l.depth, l.w0g, l.part].map(Number)).to.deep.equal([0, 0, 0, 200, 0]);
        expect(l.discoverer).to.equal(ethers.ZeroAddress);
      }
      expect(await game.pairLine(1, 5)).to.equal(0);
    });

    it("pairKey sorts the pair, so either breed order hits the same recipe", async function () {
      const { game } = await deployRigged();
      expect(await game.pairKey(5, 1)).to.equal(await game.pairKey(1, 5));
      expect(await game.pairKey(1, 1)).to.equal((1n << 16n) | 1n);
    });

    it("alleleOf reads the 10 packed nibbles of a genotype", async function () {
      const { game } = await deployRigged();
      const g = (await game.lines(2)).genotype; // Pear 0x70A3112222
      const read = [];
      for (let locus = 0; locus < 5; locus++) read.push([await game.alleleOf(g, locus, 0), await game.alleleOf(g, locus, 1)].map(Number));
      expect(read).to.deep.equal([[2, 2], [2, 2], [1, 1], [3, 10], [0, 7]]);
    });
  });

  describe("line outcome", function () {
    async function setup() {
      const c = await deployRigged();
      await mintSeed(c.game, c.nft, c.player, 1); // 1 Apple
      await mintSeed(c.game, c.nft, c.player, 1); // 2 Apple
      await mintSeed(c.game, c.nft, c.player, 5); // 3 Fig
      await mintSeed(c.game, c.nft, c.player, 4); // 4 Pine Berry
      await mintSeed(c.game, c.nft, c.other, 1); // 5 Apple (other player)
      await mintSeed(c.game, c.nft, c.other, 5); // 6 Fig (other player)
      return c;
    }
    const lineOf = async (c, id) => Number((await c.nft.getSeed(id)).line);

    it("same-line parents: the child is that line, no draw, no new line", async function () {
      const c = await setup();
      const r = findLineRng(DISCOVER); // would discover if the draw were used
      const { rollId, child } = await breedWith(c, 1, 2, r);
      expect(await lineOf(c, child)).to.equal(1);
      expect(await c.game.lineCount()).to.equal(9n);
      expect(await c.game.pairLine(1, 1)).to.equal(0);
      expect(rollId).to.equal(1n);
      await expect(c.game.settleWith(1, r)).to.not.emit(c.game, "BreedResolved"); // settles once
    });

    it("new pair below p_disc: a line is discovered, the recipe is stored, the breeder is the discoverer", async function () {
      const c = await setup();
      const r = findLineRng(DISCOVER);
      await expect(c.game.connect(c.player).breed(1, 3))
        .to.emit(c.game, "BreedRequested")
        .withArgs(1, c.player.address, 1, 3);
      await expect(c.game.settleWith(1, r))
        .to.emit(c.game, "LineDiscovered")
        .withArgs(9, 1, 5, c.player.address, 1)
        .and.to.emit(c.game, "BreedResolved")
        .withArgs(1, c.player.address, 7, 9, false, r);

      const l = await c.game.lines(9);
      expect([l.parentA, l.parentB, l.depth, l.h2].map(Number)).to.deep.equal([1, 5, 1, 650]);
      expect([l.muV, l.muB, l.muL].map(Number), "mu = rounded mean of the real parent genes").to.deep.equal([4, 6, 5]); // Apple 5/5/5, Fig 3/7/5
      expect([1, 5]).to.include(Number(l.sig1)); // one signature trait from Apple
      expect([2, 18]).to.include(Number(l.sig2)); // one from Fig
      expect(l.w0g).to.be.within(180, 220); // mean 200 g x 0.9..1.1
      const pair = ethers.AbiCoder.defaultAbiCoder().encode(["uint32"], [(1 << 16) | 5]);
      expect(l.part).to.equal(BigInt(ethers.keccak256(pair)) % 8n); // hash of the pair: the same for every roll
      expect(l.discoverer).to.equal(c.player.address);
      expect(l.name).to.equal("");
      expect(await c.game.pairLine(1, 5)).to.equal(9);
      expect(await c.game.pairLine(5, 1)).to.equal(9);
      expect(await lineOf(c, 7)).to.equal(9);
      expect(await c.game.rngOf(1)).to.equal(r);
      expect(await c.game.rollResultTokenId(1)).to.equal(7);

      // the locked looks: every allele comes from a parent line, unless it is one of the rare 1% mutations
      const a = (await c.game.lines(1)).genotype;
      const f = (await c.game.lines(5)).genotype;
      const g = l.genotype;
      let fromParents = 0;
      for (let locus = 0; locus < 5; locus++) {
        const pa = [await c.game.alleleOf(a, locus, 0), await c.game.alleleOf(a, locus, 1)].map(Number);
        const pf = [await c.game.alleleOf(f, locus, 0), await c.game.alleleOf(f, locus, 1)].map(Number);
        const child = [await c.game.alleleOf(g, locus, 0), await c.game.alleleOf(g, locus, 1)].map(Number);
        if (pa.includes(child[0]) && pf.includes(child[1])) fromParents++;
      }
      expect(fromParents).to.be.at.least(3);
    });

    it("First Finder: reserved at the breed, confirmed by the finder's first harvest; others before that are co-discoverers", async function () {
      const c = await setup();
      const { child } = await breedWith(c, 1, 3, findLineRng(DISCOVER)); // line 9, found by player
      expect((await c.game.lines(9)).finderConfirmed).to.equal(false);

      const breedAsOther = async () => {
        await c.game.connect(c.other).breed(5, 6);
        const id = await c.game.lastReqId();
        return { tx: c.game.settleWith(id, 7n), id };
      };
      const first = await breedAsOther();
      await expect(first.tx).to.emit(c.game, "CoDiscovered").withArgs(9, c.other.address);
      await expect((await breedAsOther()).tx).to.not.emit(c.game, "CoDiscovered"); // once per player
      expect(await c.game.coDiscoverer(9, c.other.address)).to.equal(true);
      expect(await c.game.coDiscoverer(9, c.player.address)).to.equal(false);

      const harvest = async (signer, seed) => {
        await c.game.connect(signer).harvest(seed);
        return c.game.settleWith(await c.game.lastReqId(), 7n);
      };
      // Someone else's harvest of the line does not confirm or take the title.
      await expect(harvest(c.other, await c.game.rollResultTokenId(first.id))).to.not.emit(c.game, "FirstFinderConfirmed");
      await expect(harvest(c.player, child)).to.emit(c.game, "FirstFinderConfirmed").withArgs(9, c.player.address);
      const l = await c.game.lines(9);
      expect([l.discoverer, l.finderConfirmed]).to.deep.equal([c.player.address, true]);
    });

    it("pair with a recipe: always its line (p_known = 1), no second discovery, known = true", async function () {
      const c = await setup();
      await breedWith(c, 1, 3, findLineRng(DISCOVER));
      for (const r of [findLineRng(MISS), findLineRng((d) => d >= 900n), 7n]) {
        await expect(c.game.connect(c.other).breed(5, 6)).to.emit(c.game, "BreedRequested");
        const id = await c.game.lastReqId();
        await expect(c.game.settleWith(id, r))
          .to.emit(c.game, "BreedResolved")
          .withArgs(id, c.other.address, await c.nft.nextId().then((n) => n + 1n), 9, true, r)
          .and.to.not.emit(c.game, "LineDiscovered");
      }
      expect((await c.game.lines(9)).discoverer).to.equal(c.player.address); // first wins, the discoverer stays
      expect(await c.game.lineCount()).to.equal(10n);
    });

    it("new pair, roll at or above p_disc: the child falls back to parent A or B, in call order, no recipe", async function () {
      const c = await setup();
      const toA = findLineRng((d, r) => MISS(d) && pick(r, SALT.LINE_FALLBACK, 2n) === 0n);
      const toB = findLineRng((d, r) => MISS(d) && pick(r, SALT.LINE_FALLBACK, 2n) === 1n);
      expect(await lineOf(c, (await breedWith(c, 1, 3, toA)).child)).to.equal(1); // Apple
      expect(await lineOf(c, (await breedWith(c, 3, 1, toB)).child)).to.equal(1); // Apple is parent B now
      expect(await lineOf(c, (await breedWith(c, 1, 4, toB)).child)).to.equal(4); // Pine Berry
      expect(await c.game.lineCount()).to.equal(9n); // no discovery
      expect(await c.game.pairLine(1, 5)).to.equal(0);
    });

    it("a seed from breeding is burned when it becomes a parent; a starting seed is not", async function () {
      const c = await setup();
      const { child } = await breedWith(c, 1, 3, findLineRng(DISCOVER)); // 7: line 9, bred
      expect(await c.nft.exists(1)).to.equal(true);
      expect(await c.nft.exists(3)).to.equal(true);
      await c.game.connect(c.player).breed(7, 1); // burned at request time
      expect(await c.nft.exists(7)).to.equal(false);
      expect(Number((await c.nft.getSeed(7)).line)).to.equal(9); // its data stays readable for the family tree
      await expect(c.game.connect(c.player).breed(7, 1)).to.be.revertedWithCustomError(c.nft, "ERC721NonexistentToken");
    });

    it("breed rejects the same seed, a seed that is not yours, and a plant already harvested", async function () {
      const c = await setup();
      await expect(c.game.connect(c.player).breed(1, 1)).to.be.revertedWith("same seed");
      await expect(c.game.connect(c.player).breed(1, 5)).to.be.revertedWith("not owner B");
      await expect(c.game.connect(c.player).breed(5, 1)).to.be.revertedWith("not owner A");
      const { child } = await breedWith(c, 1, 3, findLineRng(DISCOVER));
      await c.game.connect(c.player).harvest(child);
      await c.game.settleWith(await c.game.lastReqId(), 5n);
      await expect(c.game.connect(c.player).breed(child, 1)).to.be.revertedWith("already planted");
    });

    it("the child's genes stay in 0..10, it keeps at most 2 distinct traits, over 60 random reveals", async function () {
      const c = await setup();
      let withTraits = 0;
      for (let i = 1; i <= 60; i++) {
        const r = BigInt(ethers.keccak256(ethers.toBeHex(i, 32)));
        const { child } = await breedWith(c, i % 2 ? 1 : 3, 4, r); // Apple/Fig x Pine Berry, starting seeds survive
        const s = await c.nft.getSeed(child);
        for (const g of [s.v, s.b, s.l]) expect(Number(g)).to.be.within(0, 10);
        expect(Number(s.trait2) === 0 || Number(s.trait1) !== Number(s.trait2)).to.equal(true);
        if (Number(s.trait2) !== 0) expect(Number(s.trait1)).to.not.equal(0);
        for (const t of [s.trait1, s.trait2]) expect(Number(t)).to.be.within(0, 22);
        if (Number(s.trait1) !== 0) withTraits++;
      }
      expect(withTraits).to.be.greaterThan(10); // Apple/Fig/Pine Berry seeds carry a trait, each passes 50%
    });
  });

  describe("nameLine", function () {
    async function discovered() {
      const c = await deployRigged();
      await mintSeed(c.game, c.nft, c.player, 1);
      await mintSeed(c.game, c.nft, c.player, 5);
      await breedWith(c, 1, 2, findLineRng(DISCOVER)); // line 9 by player
      return c;
    }

    it("only the discoverer names a line, once, 1..14 characters", async function () {
      const c = await discovered();
      await expect(c.game.connect(c.other).nameLine(9, "Aurora")).to.be.revertedWith("not discoverer");
      await expect(c.game.connect(c.player).nameLine(9, "")).to.be.revertedWith("bad name");
      await expect(c.game.connect(c.player).nameLine(9, "a".repeat(15))).to.be.revertedWith("bad name");
      await expect(c.game.connect(c.player).nameLine(9, "ก".repeat(15))).to.be.revertedWith("bad name"); // characters, not bytes
      await expect(c.game.connect(c.player).nameLine(9, "ก".repeat(14)))
        .to.emit(c.game, "LineNamed")
        .withArgs(9, c.player.address, "ก".repeat(14)); // 14 Thai characters = 42 bytes
      expect((await c.game.lines(9)).name).to.equal("ก".repeat(14));
      await expect(c.game.connect(c.player).nameLine(9, "Again")).to.be.revertedWith("already named");
    });

    it("names are unique, ASCII case-insensitive, and the base line names are taken", async function () {
      const c = await discovered();
      expect(await c.game.nameTaken("apple")).to.equal(true);
      expect(await c.game.nameTaken("MOON LYCHEE")).to.equal(true);
      expect(await c.game.nameTaken("Aurora")).to.equal(false);
      await expect(c.game.connect(c.player).nameLine(9, "aPpLe")).to.be.revertedWith("name taken");
      await c.game.connect(c.player).nameLine(9, "Aurora");
      expect(await c.game.nameTaken("AURORA")).to.equal(true);
    });

    it("base lines come named, and unknown ids are rejected", async function () {
      const c = await discovered();
      await expect(c.game.connect(c.player).nameLine(1, "Not Apple")).to.be.revertedWith("not discoverer");
      expect((await c.game.lines(1)).name).to.equal("Apple");
      await expect(c.game.nameLine(0, "x")).to.be.revertedWith("no such line");
      await expect(c.game.nameLine(999, "x")).to.be.revertedWith("no such line");
    });
  });

  describe("harvest", function () {
    async function setup() {
      const c = await deployRigged();
      await mintSeed(c.game, c.nft, c.player, 1); // 1 Apple
      await mintSeed(c.game, c.nft, c.player, 5); // 2 Fig
      await mintSeed(c.game, c.nft, c.other, 1); // 3 Apple (other)
      const { child } = await breedWith(c, 1, 2, findLineRng(DISCOVER)); // 4: line 9 (Apple+Fig), bred
      return { ...c, bred: child };
    }
    const request = async (c, seedId, signer = c.player) => {
      await c.game.connect(signer).harvest(seedId);
      return c.game.lastReqId();
    };

    it("stores and emits the rng; a starting seed is never used up and returns nothing", async function () {
      const c = await setup();
      await expect(c.game.connect(c.player).harvest(1)).to.emit(c.game, "HarvestRequested").withArgs(2, c.player.address, 1);
      await expect(c.game.settleWith(2, 123n))
        .to.emit(c.game, "HarvestResolved")
        .withArgs(2, c.player.address, 1, 0, 123n);
      expect(await c.game.rngOf(2)).to.equal(123n);
      expect(await c.nft.nextId()).to.equal(4n);
      expect(Number((await c.nft.getSeed(1)).harvestsUsed)).to.equal(0);
      for (let i = 0; i < 5; i++) await c.game.settleWith(await request(c, 1), BigInt(i + 1)); // no cycle limit
    });

    it("a bred plant returns a seed only on the 10% draw, and the copy keeps its line, genes and traits", async function () {
      const c = await setup();
      const plant = await c.nft.getSeed(c.bred);
      const none = findReturnRng((d) => d >= 10n);
      await expect(c.game.settleWith(await request(c, c.bred), none))
        .to.emit(c.game, "HarvestResolved")
        .withArgs(2, c.player.address, c.bred, 0, none);
      expect(await c.nft.nextId()).to.equal(4n);
      expect(Number((await c.nft.getSeed(c.bred)).harvestsUsed)).to.equal(1);

      // the plant has 1 cycle, so use a fresh bred plant for the hit
      const c2 = await setup();
      const hit = findReturnRng((d) => d < 10n);
      await c2.game.settleWith(await request(c2, c2.bred), hit);
      const clone = await c2.nft.getSeed(5);
      expect([clone.line, clone.v, clone.b, clone.l, clone.trait1, clone.trait2, clone.cloneOf, clone.harvestsUsed].map(Number)).to.deep.equal(
        [plant.line, plant.v, plant.b, plant.l, plant.trait1, plant.trait2, c2.bred, 0].map(Number)
      );
      expect(await c2.nft.ownerOf(5)).to.equal(c2.player.address);
    });

    it("cycles come from traits: none 1, Perennial 2, Evergreen 3, the higher wins; then 'plant exhausted'", async function () {
      const c = await setup();
      const cases = [[0, 0, 1], [11, 0, 2], [0, 18, 3], [11, 18, 3], [4, 11, 2]];
      for (const [t1, t2, cycles] of cases) {
        await c.game.mintFor(c.player.address, fullSeed({ line: 9, trait1: t1, trait2: t2, parentA: 1, parentB: 2, breeder: c.player.address }));
        const id = await c.nft.nextId();
        for (let i = 0; i < cycles; i++) {
          await c.game.settleWith(await request(c, id), findReturnRng((d) => d >= 10n, BigInt(i + 1)));
          expect(Number((await c.nft.getSeed(id)).harvestsUsed)).to.equal(i + 1);
        }
        await expect(c.game.connect(c.player).harvest(id), `traits ${t1}/${t2}`).to.be.revertedWith("plant exhausted");
      }
    });

    it("rejects a non-owner and a second pending harvest of the same plant", async function () {
      const c = await setup();
      await expect(c.game.connect(c.other).harvest(1)).to.be.revertedWith("not owner");
      await c.game.connect(c.player).harvest(1);
      await expect(c.game.connect(c.player).harvest(1)).to.be.revertedWith("harvest pending");
      await c.game.settleWith(2, 1n); // settled by a stranger: still fine
      await c.game.connect(c.player).harvest(1);
    });

    it("a plant with a pending harvest cannot be bred, in either parent slot, until the harvest settles", async function () {
      const c = await setup();
      await c.game.connect(c.player).harvest(c.bred);
      const rollId = await c.game.lastReqId();
      await expect(c.game.connect(c.player).breed(c.bred, 1)).to.be.revertedWith("harvest pending");
      await expect(c.game.connect(c.player).breed(1, c.bred)).to.be.revertedWith("harvest pending");
      expect(await c.nft.exists(c.bred)).to.equal(true);

      // Settled with a seed return: the returned seed copies a plant that still exists
      await c.game.settleWith(rollId, findReturnRng((d) => d < 10n));
      expect(await c.nft.exists(c.bred)).to.equal(true);
      expect(Number((await c.nft.getSeed(await c.nft.nextId())).cloneOf)).to.equal(c.bred);
      await expect(c.game.connect(c.player).breed(c.bred, 1)).to.be.revertedWith("already planted");

      await c.game.connect(c.player).harvest(1); // a starting seed is protected the same way
      await expect(c.game.connect(c.player).breed(1, 2)).to.be.revertedWith("harvest pending");
      await c.game.settleWith(await c.game.lastReqId(), 1n);
      await c.game.connect(c.player).breed(1, 2); // breedable again once the harvest settled
    });

    it("a child that fell back to a base line is still a bred seed: it burns when bred, returns seeds and runs out of cycles", async function () {
      const c = await setup();
      const plum = await mintSeed(c.game, c.nft, c.player, 3); // 5: Apple x Plum has no recipe yet
      const toApple = findLineRng((d, r) => MISS(d) && pick(r, SALT.LINE_FALLBACK, 2n) === 0n);
      const fallbackChild = async () => {
        const { child } = await breedWith(c, 1, plum, toApple);
        const s = await c.nft.getSeed(child);
        expect([s.line, s.parentA, s.parentB].map(Number), "bred, on the Apple line").to.deep.equal([1, 1, plum]);
        return child;
      };

      const burned = await fallbackChild();
      await c.game.connect(c.player).breed(burned, 1);
      expect(await c.nft.exists(burned)).to.equal(false);

      const plant = await fallbackChild();
      const s = await c.nft.getSeed(plant);
      const cycles = Math.max(...[s.trait1, s.trait2].map((t) => (t === 18n ? 3 : t === 11n ? 2 : 1)));
      await c.game.settleWith(await request(c, plant), findReturnRng((d) => d < 10n)); // seed back, like any bred plant
      expect(Number((await c.nft.getSeed(await c.nft.nextId())).cloneOf)).to.equal(plant);
      for (let i = 1; i < cycles; i++) await c.game.settleWith(await request(c, plant), findReturnRng((d) => d >= 10n, BigInt(i)));
      expect(Number((await c.nft.getSeed(plant)).harvestsUsed)).to.equal(cycles);
      await expect(c.game.connect(c.player).harvest(plant)).to.be.revertedWith("plant exhausted");
    });

    it("seeds that did not come from a breed (mint, pod) are never used up", async function () {
      const c = await deployRigged();
      await c.usdt.connect(c.player).faucet(1_000_000);
      await c.usdt.connect(c.player).approve(await c.game.getAddress(), 50_000);
      await c.game.connect(c.player).buyUsdtBooster(3);
      await c.game.settleWith(await c.game.lastReqId(), 1n); // pod
      await c.game.connect(c.player).mintBaseSeed(8);
      for (const id of [1, 2]) {
        expect(Number((await c.nft.getSeed(id)).parentA)).to.equal(0);
        for (let i = 0; i < 3; i++) await c.game.settleWith(await request(c, id), findReturnRng((d) => d >= 10n, BigInt(i)));
        expect(Number((await c.nft.getSeed(id)).harvestsUsed)).to.equal(0);
      }
      expect(await c.nft.nextId()).to.equal(2n); // nothing returned, nothing burned
    });
  });

  describe("world records (heaviest fruit per line)", function () {
    // Fruit weights of given reveals, computed by the browser module (spec-vectors.test.js checks the maths itself).
    const vectors = require("./fixtures/spec-vectors.json");
    const appleRoll = vectors.weights.find((w) => w.w0g === 200 && w.b === 5 && w.weights[0] !== w.weights[1]); // 2 fruits
    const plumRoll = vectors.weights.find((w) => w.w0g === 200 && w.b === 4); // 1 fruit

    async function setup() {
      const c = await deployRigged();
      await mintSeed(c.game, c.nft, c.player, 1); // 1 Apple, B = 5 -> 2 fruits
      await mintSeed(c.game, c.nft, c.player, 5); // 2 Fig
      await mintSeed(c.game, c.nft, c.player, 3); // 3 Plum, B = 4 -> 1 fruit
      await mintSeed(c.game, c.nft, c.other, 1); // 4 Apple (other)
      const harvestRoll = async (seed, r, signer = c.player) => {
        await c.game.connect(signer).harvest(seed);
        const id = await c.game.lastReqId();
        await c.game.settleWith(id, r);
        return id;
      };
      return { ...c, harvestRoll };
    }

    it("stores the weight recomputed on chain: a heavier fruit replaces the record, an equal or lighter one is rejected", async function () {
      const c = await setup();
      const [light, heavy] = appleRoll.weights[0] < appleRoll.weights[1] ? [0, 1] : [1, 0];
      const r1 = await c.harvestRoll(1, appleRoll.r);
      await expect(c.game.connect(c.player).claimRecord(r1, light))
        .to.emit(c.game, "RecordBroken")
        .withArgs(1, c.player.address, appleRoll.weights[light], r1, light, 0);
      let rec = await c.game.records(1);
      expect([rec.weightG, rec.fruit, rec.rollId].map(Number)).to.deep.equal([appleRoll.weights[light], light, Number(r1)]);
      expect(rec.owner).to.equal(c.player.address);

      const r2 = await c.harvestRoll(4, appleRoll.r, c.other);
      await expect(c.game.connect(c.other).claimRecord(r2, heavy))
        .to.emit(c.game, "RecordBroken")
        .withArgs(1, c.other.address, appleRoll.weights[heavy], r2, heavy, appleRoll.weights[light]);
      expect((await c.game.records(1)).owner).to.equal(c.other.address);
      await expect(c.game.connect(c.player).claimRecord(r1, heavy)).to.be.revertedWith("not heavier"); // equal
      await expect(c.game.connect(c.player).claimRecord(r1, light)).to.be.revertedWith("not heavier");
      await expect(c.game.connect(c.player).claimRecord(r1, heavy)).to.be.revertedWith("not heavier"); // same fruit again
    });

    it("rejects a wrong owner, an unsettled or non-harvest roll and a missing fruit", async function () {
      const c = await setup();
      const r1 = await c.harvestRoll(1, appleRoll.r);
      await expect(c.game.connect(c.other).claimRecord(r1, 0)).to.be.revertedWith("not your harvest");
      await expect(c.game.connect(c.player).claimRecord(999, 0)).to.be.revertedWith("not a settled harvest");
      await c.game.connect(c.player).breed(1, 2); // a breed roll, even once settled
      const breedRoll = await c.game.lastReqId();
      await c.game.settleWith(breedRoll, 7n);
      await expect(c.game.connect(c.player).claimRecord(breedRoll, 0)).to.be.revertedWith("not a settled harvest");
      await c.game.connect(c.player).harvest(1); // pending, not settled
      await expect(c.game.connect(c.player).claimRecord(await c.game.lastReqId(), 0)).to.be.revertedWith("not a settled harvest");
      await expect(c.game.connect(c.player).claimRecord(r1, 2)).to.be.revertedWith("no such fruit"); // Apple B 5 -> 2 fruits
      expect(Number((await c.game.records(1)).weightG)).to.equal(0);
    });

    it("a record belongs to the harvested plant's line and uses that line's W0; allRecords lists every line", async function () {
      const c = await setup();
      await c.game.connect(c.player).claimRecord(await c.harvestRoll(3, plumRoll.r), 0); // Plum
      await c.game.connect(c.player).claimRecord(await c.harvestRoll(1, appleRoll.r), 0); // Apple
      const { child } = await breedWith(c, 1, 2, findLineRng(DISCOVER)); // line 9 has its own W0
      const plant = await c.nft.getSeed(child);
      const r = await c.harvestRoll(child, 77n);
      await c.game.connect(c.player).claimRecord(r, 0);
      const w0g = (await c.game.lines(9)).w0g;
      expect(Number((await c.game.records(9)).weightG)).to.equal(Number(await c.game.fruitWeightG.staticCall(77n, w0g, plant.b, 0)));

      const all = await c.game.allRecords();
      expect(all.length).to.equal(9);
      expect(all.slice(0, 8).map((x) => Number(x.weightG))).to.deep.equal([appleRoll.weights[0], 0, plumRoll.weights[0], 0, 0, 0, 0, 0]);
      await expect(c.game.connect(c.player).claimRecord(1, 1)).to.be.revertedWith("no such fruit"); // roll 1 = Plum, 1 fruit
    });
  });
});
