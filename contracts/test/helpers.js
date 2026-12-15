const { ethers, network } = require("hardhat");

const GWEI = 10n ** 9n;

// Durian config used by every mainnet-path test (fee floor makes fees independent of hardhat's gas price)
const DURIAN = { bountyGas: 120_000, protocolBps: 10_000, minGasPrice: 20n * GWEI };

// Full PixelGroveNFT.SeedData (for calling NFT functions directly)
function fullSeed(o = {}) {
  return {
    line: 1,
    v: 5,
    b: 5,
    l: 5,
    trait1: 0,
    trait2: 0,
    harvestsUsed: 0,
    parentA: 0,
    parentB: 0,
    cloneOf: 0,
    rollId: 0,
    breeder: ethers.ZeroAddress,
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

async function coreArgs(c) {
  return [await c.token.getAddress(), await c.nft.getAddress(), await c.usdt.getAddress(), c.treasury.address];
}

function deployTestnet() {
  return deployCore("PixelGroveGameTestnet", async (c) => ({ gameArgs: await coreArgs(c), extra: {} }));
}

function deployMainnet() {
  return deployCore("PixelGroveGameMainnet", async (c) => {
    const entropy = await ethers.deployContract("DurianEntropyV21", [
      c.deployer.address,
      DURIAN.bountyGas,
      DURIAN.protocolBps,
      DURIAN.minGasPrice,
    ]);
    return { gameArgs: [await entropy.getAddress(), ...(await coreArgs(c))], extra: { entropy } };
  });
}

// Test-only game whose rolls are settled with a chosen rng (settleWith), for tests that need a given draw.
function deployRigged() {
  return deployCore("PixelGroveGameRigged", async (c) => ({ gameArgs: await coreArgs(c), extra: {} }));
}

// Fund `signer` with USDT and approve exactly `amount` to the game (mock USDT forbids non-zero -> non-zero)
async function fundAndApprove(usdt, game, signer, amount) {
  await usdt.connect(signer).faucet(100_000_000);
  await usdt.connect(signer).approve(await game.getAddress(), amount);
}

// Mints a starting seed of base line `lineId` (1 Apple .. 8 Moon Lychee). Returns the token id.
async function mintSeed(game, nft, signer, lineId = 1) {
  await game.connect(signer).mintBaseSeed(lineId);
  return nft.nextId();
}

// ---- Chosen reveals (rigged game) ----

// EntropyLib.pick: keccak256(abi.encode("DurianEntropy.pick", r, salt)) % max
const PICK_TAG = ethers.encodeBytes32String("DurianEntropy.pick");
const SALT = {
  LINE: 1n << 24n,
  LINE_FALLBACK: (1n << 24n) | (1n << 16n),
  SEED_RETURN: 15n << 24n,
  POD_LINE: 255n << 24n,
};
function pick(r, salt, max) {
  const h = ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(["bytes32", "uint256", "uint256"], [PICK_TAG, r, salt]));
  return BigInt(h) % max;
}

// First reveal (counting from `from`) that satisfies `pred(draw, reveal)` for the LINE draw.
function findLineRng(pred, from = 1n) {
  for (let r = from; ; r++) if (pred(pick(r, SALT.LINE, 1000n), r)) return r;
}

// First reveal whose SEED_RETURN draw (max 100) satisfies `pred`.
function findReturnRng(pred, from = 1n) {
  for (let r = from; ; r++) if (pred(pick(r, SALT.SEED_RETURN, 100n), r)) return r;
}

async function breedWith(c, a, b, rng, signer = c.player) {
  await c.game.connect(signer).breed(a, b);
  const rollId = await c.game.lastReqId();
  await c.game.settleWith(rollId, rng);
  return { rollId, child: await c.game.rollResultTokenId(rollId) };
}

async function harvestWith(c, seedId, rng, signer = c.player) {
  await c.game.connect(signer).harvest(seedId);
  const rollId = await c.game.lastReqId();
  await c.game.settleWith(rollId, rng);
  return rollId;
}

// Move past the per-address daily claim window
async function nextDay() {
  await network.provider.send("evm_increaseTime", [24 * 3600 + 1]);
  await mine(1);
}

module.exports = {
  GWEI, DURIAN, SALT, fullSeed, mine, lcg, nextDay, pick, findLineRng, findReturnRng,
  deployTestnet, deployMainnet, deployRigged, fundAndApprove, mintSeed, breedWith, harvestWith,
};
