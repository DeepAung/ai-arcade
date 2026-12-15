import fs from "node:fs";
import path from "node:path";

const mode = process.argv[2] === "mainnet" ? "mainnet" : "testnet";
const solanaCluster = process.argv[3] || "devnet";

const deployPath = path.resolve("contracts", "deployments", `${mode}.json`);
if (!fs.existsSync(deployPath)) {
  console.error(`Missing ${deployPath}. Run pnpm --dir contracts deploy:${mode} first.`);
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(deployPath, "utf8"));
const c = data.contracts;
const usdtAddr = c.USDT || c.MockUSDT || "";

const managed = {
  NEXT_PUBLIC_KUB_NETWORK: mode,
  NEXT_PUBLIC_USDT_ADDRESS: usdtAddr,
  NEXT_PUBLIC_GROVE_NFT_ADDRESS: c.PixelGroveNFT,
  NEXT_PUBLIC_GROVE_GAME_ADDRESS: c.PixelGroveGame,
  NEXT_PUBLIC_GROVE_MARKET_ADDRESS: c.PixelGroveMarket,
  NEXT_PUBLIC_SOLANA_PASS_ADDRESS: c.SolanaGreenhousePass,
  NEXT_PUBLIC_SOLANA_CLUSTER: solanaCluster,
};
const envLines = Object.entries(managed).map(([k, v]) => `${k}=${v}`);

const envPath = path.resolve("web", ".env.local");
let existingExtra = "";
if (fs.existsSync(envPath)) {
  const prev = fs.readFileSync(envPath, "utf8").split("\n");
  existingExtra = prev
    .filter(
      (line) =>
        line.trim() &&
        !line.startsWith("NEXT_PUBLIC_GROVE_TOKEN_ADDRESS=") && // GROVE token was dropped
        !Object.keys(managed).some((k) => line.startsWith(`${k}=`))
    )
    .join("\n");
}

const finalEnv = [envLines.join("\n"), existingExtra].filter(Boolean).join("\n") + "\n";
fs.writeFileSync(envPath, finalEnv);
console.log(`Synced ${mode} deployment to web/.env.local:\n`);
console.log(finalEnv);
