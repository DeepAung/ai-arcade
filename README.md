# Pixel Grove — On-Chain Seed Splicing Game on KUB Chain

Built in one day for **AI Arcade on KUB Chain (15 Dec 2026)**.

Pixel Grove is a mobile-first, single-page pixel-art botanical breeding game inspired by Growtopia seed splicing. Combine two seeds in a single pot to discover 30+ species from Common to Mythic, evolve **Vigor / Bounty / Luster** genes, roll rare visual traits, name brand-new cultivars with AI, mint **Heritage Seed NFTs** on **KUB Mainnet**, **Burn-to-Breed** with provably-fair **Durian Entropy V2.1** randomness, use **Bridged USDT** + **KUBLERX** in-game swaps, and bridge cross-chain **Solana Sunberries & Grove Passports** via Phantom.

## Architecture

- **`web/`** — Single-page Next.js 15 App Router game + Tailwind CSS v4 + procedural SVG pixel art + Web Audio SFX + Next.js backend APIs (`/api/name-cultivar`, `/api/solana/verify`, `/api/metadata/[tokenId]`).
- **`contracts/`** — Solidity `0.8.24` (`evmVersion: "istanbul"`, Hardhat 2, `@openzeppelin/contracts@5.0.2`), verified with `kub-compat-check.js` (zero `PUSH0`/`MCOPY`/`TSTORE`/`BASEFEE` opcodes):
  - `GroveToken.sol` — ERC-20 reward & sink token (`GROVE`) with KAP-20 `getOwner()` and game-only `burnFrom`.
  - `PixelGroveNFT.sol` — ERC-721 Heritage Seed NFTs storing full genome, AI cultivar name, 3-harvest lifecycle (`Heritage Seed → Heritage Tree → Dried Heritage`), best fruit weight, and `solanaPassport` link (`_mint` for KUB Wallet smart-account compatibility).
  - `PixelGroveGameMainnet.sol` — Inherits **Durian Entropy V2.1** (`EntropyConsumerV21`) for provably-fair **Burn-to-Breed** & **USDT Mystery Seed Pods**, uses `SafeERC20` for 6-decimal Bridged USDT (`0x21Cd…350B`), and records **First-Discoverer** cultivars + **Solana Cross-Chain** proofs.
  - `PixelGroveGameTestnet.sol` + `MockUSDT.sol` — Testnet mirror using `TestnetRandomness` commit-reveal stand-in.

## Quick Start

```bash
# 1. Download proprietary Durian Entropy V2.1 SDK (not committed per Durian LICENSE)
bash contracts/scripts/fetch-durian.sh

# 2. Compile, check KUB istanbul opcode safety, and run unit tests
pnpm --dir contracts check:kub
pnpm --dir contracts test

# 3. Deploy contracts (set PRIVATE_KEY in contracts/.env first)
pnpm --dir contracts deploy:testnet   # KUB Testnet (25925)
pnpm --dir contracts deploy:mainnet   # KUB Mainnet (96)

# 4. Sync deployed contract addresses into web/.env.local & run the game
node scripts/sync-env.mjs testnet     # or: mainnet
pnpm --dir web dev
```

## KUB Chain Engineering Guardrails Applied

- **Legacy (`type: 0`) transactions** with live `eth_gasPrice` on every write.
- **Solidity `evmVersion: "istanbul"`** + `@openzeppelin/contracts@5.0.2` (zero `PUSH0`/`MCOPY`).
- **Cloudflare RPC rate-limit safety:** `pollingInterval: 12_000`, read-on-demand only (no tight polling loops).
- **Tether 6-decimal USDT safety:** `SafeERC20`, void-return ABI, automatic allowance reset-to-`0` before re-approving.
- **KUB Wallet smart-account safety:** `_mint` instead of `_safeMint`, no `tx.origin == msg.sender`, transaction-only flows.
