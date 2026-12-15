const { expect } = require("chai");
const { ethers } = require("hardhat");
const { deployRigged, mintSeed, breedWith, harvestWith, findLineRng } = require("./helpers");

const DISCOVER = (d) => d < 400n;
const USDT = (n) => BigInt(Math.round(n * 1e6));

async function deployWithMarket() {
  const c = await deployRigged();
  const market = await ethers.deployContract("PixelGroveMarket", [
    await c.nft.getAddress(),
    await c.game.getAddress(),
    await c.usdt.getAddress(),
    c.treasury.address,
  ]);
  await c.nft.connect(c.player).setApprovalForAll(await market.getAddress(), true);
  return { ...c, market };
}

// A bred child of a new line (depth 1): the kind of seed the market is for.
async function bredSeed(c, signer = c.player) {
  const a = await mintSeed(c.game, c.nft, signer, 1);
  const b = await mintSeed(c.game, c.nft, signer, 2);
  const { child } = await breedWith(c, a, b, findLineRng(DISCOVER), signer);
  return child;
}

async function fundBuyer(c, buyer, approve) {
  await c.usdt.connect(buyer).faucet(USDT(100));
  await c.usdt.connect(buyer).approve(await c.market.getAddress(), approve);
}

describe("PixelGroveMarket (USDT seed market)", function () {
  it("rejects starting seeds, other people's seeds and prices out of range", async function () {
    const c = await deployWithMarket();
    const starter = await mintSeed(c.game, c.nft, c.player, 3);
    await expect(c.market.connect(c.player).list(starter, USDT(1))).to.be.revertedWith("starting seeds are free");

    const child = await bredSeed(c);
    await expect(c.market.connect(c.other).list(child, USDT(1))).to.be.revertedWith("not owner");
    await expect(c.market.connect(c.player).list(child, USDT(0.009))).to.be.revertedWith("bad price");
    await expect(c.market.connect(c.player).list(child, USDT(10_001))).to.be.revertedWith("bad price");
  });

  it("rejects a seed that was planted or has a harvest waiting", async function () {
    const c = await deployWithMarket();
    const pending = await bredSeed(c);
    await c.game.connect(c.player).harvest(pending); // requested, not settled
    await expect(c.market.connect(c.player).list(pending, USDT(1))).to.be.revertedWith("already planted");

    const planted = await bredSeed(c);
    await harvestWith(c, planted, 1n);
    expect((await c.nft.getSeed(planted)).harvestsUsed).to.equal(1);
    await expect(c.market.connect(c.player).list(planted, USDT(1))).to.be.revertedWith("already planted");
  });

  it("escrows a listed seed so the seller cannot breed or harvest it", async function () {
    const c = await deployWithMarket();
    const child = await bredSeed(c);
    const other = await bredSeed(c);
    await expect(c.market.connect(c.player).list(child, USDT(2.5)))
      .to.emit(c.market, "Listed")
      .withArgs(child, c.player.address, USDT(2.5));
    expect(await c.nft.ownerOf(child)).to.equal(await c.market.getAddress());
    await expect(c.game.connect(c.player).harvest(child)).to.be.revertedWith("not owner");
    await expect(c.game.connect(c.player).breed(child, other)).to.be.revertedWith("not owner A");
  });

  it("a sale pays the seller 95% and the treasury 5% in USDT and hands the seed to the buyer", async function () {
    const c = await deployWithMarket();
    const child = await bredSeed(c);
    const price = USDT(2.5);
    await c.market.connect(c.player).list(child, price);
    await fundBuyer(c, c.other, price);

    await expect(c.market.connect(c.player).buy(child, price)).to.be.revertedWith("own listing");
    await expect(c.market.connect(c.other).buy(child, price + 1n)).to.be.revertedWith("price changed");

    const fee = (price * 5n) / 100n;
    await expect(c.market.connect(c.other).buy(child, price))
      .to.emit(c.market, "Sold")
      .withArgs(child, c.player.address, c.other.address, price, fee);
    expect(await c.usdt.balanceOf(c.player.address)).to.equal(price - fee);
    expect(await c.usdt.balanceOf(c.treasury.address)).to.equal(fee);
    expect(await c.nft.ownerOf(child)).to.equal(c.other.address);
    expect(await c.market.listingCount()).to.equal(0);
    await expect(c.market.listingOf(child)).to.be.revertedWith("not listed");

    // the buyer's seed list (what the web app reads) includes the bought seed; the buyer can plant it
    expect((await c.nft.getSeedHistoryIds(c.other.address)).map(Number)).to.include(Number(child));
    await c.game.connect(c.other).harvest(child);
  });

  it("a sale without enough approved USDT reverts and keeps the listing", async function () {
    const c = await deployWithMarket();
    const child = await bredSeed(c);
    await c.market.connect(c.player).list(child, USDT(2));
    await fundBuyer(c, c.other, USDT(1.99));
    await expect(c.market.connect(c.other).buy(child, USDT(2))).to.be.reverted;
    expect((await c.market.listingOf(child)).seller).to.equal(c.player.address);
  });

  it("cancel returns the seed to the seller only, and other listings stay intact", async function () {
    const c = await deployWithMarket();
    const ids = [await bredSeed(c), await bredSeed(c), await bredSeed(c)];
    for (const [i, id] of ids.entries()) await c.market.connect(c.player).list(id, USDT(1 + i));

    await expect(c.market.connect(c.other).cancel(ids[0])).to.be.revertedWith("not seller");
    await expect(c.market.connect(c.player).cancel(ids[0])).to.emit(c.market, "Cancelled").withArgs(ids[0], c.player.address);
    expect(await c.nft.ownerOf(ids[0])).to.equal(c.player.address);
    await expect(c.market.connect(c.player).cancel(ids[0])).to.be.revertedWith("not listed");

    const rest = await c.market.listings(0, 10);
    expect(rest.map((l) => [Number(l.tokenId), l.price]).sort((a, b) => a[0] - b[0])).to.deep.equal([
      [Number(ids[1]), USDT(2)],
      [Number(ids[2]), USDT(3)],
    ]);
    for (const [i, id] of ids.slice(1).entries()) expect((await c.market.listingOf(id)).price).to.equal(USDT(2 + i));
    expect(await c.market.listings(5, 10)).to.deep.equal([]);

    // a cancelled seed can be listed again
    await c.market.connect(c.player).list(ids[0], USDT(4));
    expect(await c.market.listingCount()).to.equal(3);
  });
});
