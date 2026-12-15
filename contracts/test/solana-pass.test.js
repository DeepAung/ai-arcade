const { expect } = require("chai");
const { ethers } = require("hardhat");

const SOL_TX = "5h6xBEauJ3PK6SWCZ1PGjBvj8vDdWG3KpwATGy1ARAXFSDwt8GFXM7W5Ncn16wmqokgpiKRLuS83KUxyZyv2sUYv";
const PAYER = ethers.hexlify(ethers.randomBytes(32));

// Same encoding as web/src/lib/solana/pass.ts (the server that signs attestations)
function digest(chainId, pass, player, solanaTx, payer, deadline) {
  return ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ["uint256", "address", "address", "bytes32", "bytes32", "uint256"],
      [chainId, pass, player, ethers.keccak256(ethers.toUtf8Bytes(solanaTx)), payer, deadline]
    )
  );
}

async function setup() {
  const [deployer, player, other] = await ethers.getSigners();
  const attester = ethers.Wallet.createRandom();
  const pass = await ethers.deployContract("SolanaGreenhousePass", [attester.address]);
  const { chainId } = await ethers.provider.getNetwork();
  const now = (await ethers.provider.getBlock("latest")).timestamp;
  const sign = async (who, solanaTx = SOL_TX, payer = PAYER, deadline = now + 600, signer = attester) => ({
    args: [solanaTx, payer, deadline],
    sig: await signer.signMessage(ethers.getBytes(digest(chainId, await pass.getAddress(), who, solanaTx, payer, deadline))),
  });
  return { deployer, player, other, attester, pass, sign, now };
}

describe("SolanaGreenhousePass (Solana payment -> perk on KUB)", function () {
  it("records the pass, the Solana tx and the paying Solana wallet for the player", async function () {
    const { player, pass, sign } = await setup();
    expect(await pass.hasPass(player.address)).to.equal(false);
    const a = await sign(player.address);
    await expect(pass.connect(player).claim(...a.args, a.sig))
      .to.emit(pass, "PassClaimed")
      .withArgs(player.address, PAYER, SOL_TX);
    expect(await pass.hasPass(player.address)).to.equal(true);
    const p = await pass.passOf(player.address);
    expect(p.solanaPayer).to.equal(PAYER);
    expect(p.solanaTx).to.equal(SOL_TX);
    expect(await pass.usedSolanaTx(ethers.keccak256(ethers.toUtf8Bytes(SOL_TX)))).to.equal(true);
  });

  it("matches the server's digest encoding", async function () {
    const { player, pass, now } = await setup();
    const { chainId } = await ethers.provider.getNetwork();
    expect(await pass.attestationDigest(player.address, SOL_TX, PAYER, now + 600)).to.equal(
      digest(chainId, await pass.getAddress(), player.address, SOL_TX, PAYER, now + 600)
    );
  });

  it("an attestation for one player cannot be used by another", async function () {
    const { player, other, pass, sign } = await setup();
    const a = await sign(player.address);
    await expect(pass.connect(other).claim(...a.args, a.sig)).to.be.revertedWith("bad attestation");
  });

  it("a Solana tx buys one pass only, even with a fresh attestation for another player", async function () {
    const { player, other, pass, sign } = await setup();
    const a = await sign(player.address);
    await pass.connect(player).claim(...a.args, a.sig);
    const b = await sign(other.address);
    await expect(pass.connect(other).claim(...b.args, b.sig)).to.be.revertedWith("solana tx already used");
  });

  it("one pass per player", async function () {
    const { player, pass, sign } = await setup();
    const a = await sign(player.address);
    await pass.connect(player).claim(...a.args, a.sig);
    const b = await sign(player.address, SOL_TX.slice(0, -1) + "w");
    await expect(pass.connect(player).claim(...b.args, b.sig)).to.be.revertedWith("already has pass");
  });

  it("rejects expired attestations, tampered fields and other signers", async function () {
    const { player, pass, sign, now } = await setup();
    const expired = await sign(player.address, SOL_TX, PAYER, now - 1);
    await expect(pass.connect(player).claim(...expired.args, expired.sig)).to.be.revertedWith("attestation expired");

    const a = await sign(player.address);
    const otherPayer = ethers.hexlify(ethers.randomBytes(32));
    await expect(pass.connect(player).claim(SOL_TX, otherPayer, a.args[2], a.sig)).to.be.revertedWith("bad attestation");
    await expect(pass.connect(player).claim(SOL_TX, PAYER, a.args[2] + 1, a.sig)).to.be.revertedWith("bad attestation");

    const forged = await sign(player.address, SOL_TX, PAYER, a.args[2], ethers.Wallet.createRandom());
    await expect(pass.connect(player).claim(...forged.args, forged.sig)).to.be.revertedWith("bad attestation");
  });

  it("rejects a zero attester at deploy", async function () {
    await expect(ethers.deployContract("SolanaGreenhousePass", [ethers.ZeroAddress])).to.be.revertedWith("no attester");
  });
});
