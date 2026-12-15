# Pixel Grove — On-Chain Seed Splicing Game on KUB Chain

Built in one day for **AI Arcade on KUB Chain (15 Dec 2026)**.

Pixel Grove is a mobile-first, single-page pixel-art botanical breeding game inspired by Growtopia seed splicing. Breed seeds into new lines, evolve **Vigor / Bounty / Luster** genes and traits, and own your seeds as NFTs on **KUB Chain**, where every breed is rolled with provably-fair **Durian Entropy V2.1**. Sell bred seeds to other players for **Bridged USDT** on the in-game market, swap **KUB ↔ USDT** on **KUBLERX**, and unlock the **Solana Greenhouse Pass** by paying SOL on Solana (any Wallet Standard wallet: MetaMask, Phantom, Solflare).

Currencies: in-game coins stay in the browser (fast play loop). KUB pays gas and randomness fees. USDT is player-to-player money (seed market) and buys boosters. Solana pays for a perk recorded on KUB.

## Architecture

- **`web/`** — Single-page Next.js 15 App Router game + Tailwind CSS v4 + procedural SVG pixel art + Web Audio SFX + Next.js backend APIs (`/api/name-cultivar`, `/api/solana/pass`, `/api/metadata/[tokenId]`).
- **`contracts/`** — Solidity `0.8.24` (`evmVersion: "istanbul"`, Hardhat 2, `@openzeppelin/contracts@5.0.2`), verified with `kub-compat-check.js` (zero `PUSH0`/`MCOPY`/`TSTORE`/`BASEFEE` opcodes):
  - `PixelGroveNFT.sol` — ERC-721 seed NFTs: line, genes, traits and lineage, all settled on chain (`_mint` for KUB Wallet smart-account compatibility).
  - `PixelGroveGameMainnet.sol` — Inherits **Durian Entropy V2.1** (`EntropyConsumerV21`): line registry, breed and harvest rolls, **USDT Mystery Seed Pods** (`SafeERC20` for 6-decimal Bridged USDT `0x21Cd…350B`).
  - `PixelGroveMarket.sol` — escrow market: bred seeds for USDT, 95% to the seller, 5% to the treasury.
  - `SolanaGreenhousePass.sol` — records a pass for a KUB address once the server attests (EIP-191 signature) a SOL payment whose memo names that address.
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
