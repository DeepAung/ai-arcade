import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const target = path.resolve(here, "..", "src", "lib", "kub", "durian-entropy.js");

if (fs.existsSync(target) && fs.statSync(target).size > 200) {
  process.exit(0);
}

fs.mkdirSync(path.dirname(target), { recursive: true });

try {
  const res = await fetch("https://entropy.durianfun.xyz/sdk/durian-entropy.js");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  fs.writeFileSync(target, text, "utf8");
  console.log("Downloaded durian-entropy.js for build.");
} catch (err) {
  console.warn("Could not fetch durian-entropy.js, writing testnet stub:", err?.message);
  fs.writeFileSync(
    target,
    `export class DurianEntropy {
  constructor() {}
  idFromReceipt() { return 0n; }
  async settle() { throw new Error("Durian Entropy SDK unavailable in this build"); }
}\n`,
    "utf8"
  );
}
