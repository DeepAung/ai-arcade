#!/usr/bin/env bash
set -euo pipefail

# Downloads proprietary Durian Entropy V2.1 SDK files (not committed to public repo per Durian LICENSE)
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$ROOT_DIR/contracts/entropy"
mkdir -p "$ROOT_DIR/../web/src/lib/kub"

for f in EntropyConsumerV21.sol IEntropyConsumer.sol DurianEntropyV21.sol EntropyLib.sol; do
  echo "Downloading $f..."
  curl -fsSL "https://entropy.durianfun.xyz/sdk/$f" -o "$ROOT_DIR/contracts/entropy/$f"
done

echo "Downloading durian-entropy.js..."
curl -fsSL "https://entropy.durianfun.xyz/sdk/durian-entropy.js" -o "$ROOT_DIR/../web/src/lib/kub/durian-entropy.js"
echo "Done!"
