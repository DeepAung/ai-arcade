const { ethers, network } = require("hardhat");

const GWEI = 10n ** 9n;

// Durian config used by every mainnet-path test (fee floor makes fees independent of hardhat's gas price)
const DURIAN = { bountyGas: 120_000, protocolBps: 10_000, minGasPrice: 20n * GWEI };

function seedParams(o = {}) {
  return {
    speciesCode: 13,
    tier: 2,
    v: 4,
    b: 4,
    l: 4,
    leafColor: 1,
    fruitColor: 2,
    trait1: 11,
    trait2: 0,
    generation: 1,
    cultivarName: "Test Cultivar",
    ...o,
  };
}

// Full PixelGroveNFT.SeedData (for calling NFT functions directly)
function fullSeed(o = {}) {
  return {
    speciesCode: 1,
    tier: 0,
    v: 1,
    b: 1,
    l: 1,
    leafColor: 0,
    fruitColor: 0,
    trait1: 0,
    trait2: 0,
    generation: 0,
    parentA: 0,
    parentB: 0,
    harvestsUsed: 0,
    bestWeightCg: 0,
    breeder: ethers.ZeroAddress,
    cultivarName: "x",
    solanaPassport: "",
    ...o,
  };
}

async function mine(n) {
  await network.provider.send("hardhat_mine", ["0x" + n.toString(16)]);
}

// Deterministic PRNG so fuzz-style tests are reproducible
function lcg(seed) {
  let s = BigInt(seed);
  return (max) => {
    s = (s * 6364136223846793005n + 1442695040888963407n) & ((1n << 64n) - 1n);
    return Number((s >> 33n) % BigInt(max));
  };
}

async function deployCore(gameName, makeGameArgs) {
  const [deployer, player, other, treasury, keeper, attacker] = await ethers.getSigners();
  const usdt = await ethers.deployContract("MockUSDT");
  const token = await ethers.deployContract("GroveToken");
  const nft = await ethers.deployContract("PixelGroveNFT", ["https://example.com/api/metadata/"]);
  const base = {
    deployer, player, other, treasury, keeper, attacker, usdt, token, nft,
  };
  const args = await makeGameArgs({ ...base });
  const game = await ethers.deployContract(gameName, args.gameArgs);
  await token.setGame(await game.getAddress());
  await nft.setGame(await game.getAddress());
  return { ...base, ...args.extra, game };
}

function deployTestnet() {
  return deployCore("PixelGroveGameTestnet", async (c) => ({
    gameArgs: [
      await c.token.getAddress(),
      await c.nft.getAddress(),
      await c.usdt.getAddress(),
      c.treasury.address,
    ],
    extra: {},
  }));
}

function deployMainnet() {
  return deployCore("PixelGroveGameMainnet", async (c) => {
    const entropy = await ethers.deployContract("DurianEntropyV21", [
      c.deployer.address,
      DURIAN.bountyGas,
      DURIAN.protocolBps,
      DURIAN.minGasPrice,
    ]);
    return {
      gameArgs: [
        await entropy.getAddress(),
        await c.token.getAddress(),
        await c.nft.getAddress(),
        await c.usdt.getAddress(),
        c.treasury.address,
      ],
      extra: { entropy },
    };
  });
}

// Fund `signer` with USDT and approve exactly `amount` to the game (mock USDT forbids non-zero -> non-zero)
async function fundAndApprove(usdt, game, signer, amount) {
  await usdt.connect(signer).faucet(100_000_000);
  await usdt.connect(signer).approve(await game.getAddress(), amount);
}

// Claim just enough GROVE to cover the mint fee for `tier` (mints now require the fee; claims are rate-limited)
async function topUpGrove(game, signer, tier) {
  const token = await ethers.getContractAt("GroveToken", await game.groveToken());
  const fee = await game.mintFeeForTier(tier);
  const bal = await token.balanceOf(signer.address);
  if (bal < fee) await game.connect(signer).claimHarvestCoins(fee - bal);
}

// Tops up GROVE, then mints. Returns the mint tx promise so callers can chain `expect(...)`.
async function mintWith(game, signer, params) {
  await topUpGrove(game, signer, params.tier);
  return game.connect(signer).mintHeritageSeed(params);
}

async function mintSeed(game, nft, signer, o = {}) {
  await mintWith(game, signer, seedParams(o));
  return nft.nextId();
}

// Move past the per-address daily claim window
async function nextDay() {
  await network.provider.send("evm_increaseTime", [24 * 3600 + 1]);
  await mine(1);
}

module.exports = {
  GWEI, DURIAN, seedParams, fullSeed, mine, lcg, nextDay,
  deployTestnet, deployMainnet, fundAndApprove, mintSeed, mintWith, topUpGrove,
};
