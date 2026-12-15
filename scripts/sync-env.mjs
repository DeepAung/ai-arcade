import fs from "node:fs";
import path from "node:path";

const mode = process.argv[2] === "mainnet" ? "mainnet" : "testnet";
const solanaCluster = process.argv[3] || (mode === "mainnet" ? "devnet" : "devnet");

const deployPath = path.resolve("contracts", "deployments", `${mode}.json`);
if (!fs.existsSync(deployPath)) {
  console.error(`Missing ${deployPath}. Run pnpm --dir contracts deploy:${mode} first.`);
  process.exit(1);
}

const data = JSON.parse(fs.readFileSync(deployPath, "utf8"));
const c = data.contracts;
const usdtAddr = c.USDT || c.MockUSDT || "";

const envLines = [
  `NEXT_PUBLIC_KUB_NETWORK=${mode}`,
  `NEXT_PUBLIC_USDT_ADDRESS=${usdtAddr}`,
  `NEXT_PUBLIC_GROVE_TOKEN_ADDRESS=${c.GroveToken}`,
  `NEXT_PUBLIC_GROVE_NFT_ADDRESS=${c.PixelGroveNFT}`,
  `NEXT_PUBLIC_GROVE_GAME_ADDRESS=${c.PixelGroveGame}`,
  `NEXT_PUBLIC_SOLANA_CLUSTER=${solanaCluster}`,
];

const envPath = path.resolve("web", ".env.local");
let existingExtra = "";
if (fs.existsSync(envPath)) {
  const prev = fs.readFileSync(envPath, "utf8").split("\n");
  existingExtra = prev
    .filter(
      (line) =>
        line.trim() &&
        !line.startsWith("NEXT_PUBLIC_KUB_NETWORK=") &&
        !line.startsWith("NEXT_PUBLIC_USDT_ADDRESS=") &&
        !line.startsWith("NEXT_PUBLIC_GROVE_TOKEN_ADDRESS=") &&
        !line.startsWith("NEXT_PUBLIC_GROVE_NFT_ADDRESS=") &&
        !line.startsWith("NEXT_PUBLIC_GROVE_GAME_ADDRESS=") &&
        !line.startsWith("NEXT_PUBLIC_SOLANA_CLUSTER=")
    )
    .join("\n");
}

const finalEnv = [envLines.join("\n"), existingExtra].filter(Boolean).join("\n") + "\n";
fs.writeFileSync(envPath, finalEnv);
console.log(`Synced ${mode} deployment to web/.env.local:\n`);
console.log(finalEnv);
