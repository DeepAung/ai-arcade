# Crypto plan: KUB, USDT, Solana, coins

Status: 15 Dec. Built on branch `feat/crypto-market-solana`, cut from `main` and built on top of `grove.ts` / `useGroveChain`. Not deployed: testnet still runs the previous contracts until someone redeploys.

## Why
Judging: KUB on-chain design 350, Solana +250, USDT +250. The old setup had weak spots a judge could find:
- **GROVE was a faucet.** `claimHarvestCoins` minted any amount the client asked for, up to 10k a day, and the coins stayed spendable in the game too, so they counted twice.
- **The Solana claim checked nothing.** Any 32-character string minted a seed, and anyone could reuse someone else's signature.
- **USDT only went one way:** to the treasury.

## Who does what

| Asset | Where it lives | Role |
|---|---|---|
| Coins | browser | Fast play loop: seeds, splicing, selling fruit. Never minted on-chain. |
| KUB | KUB native | Gas and the Durian randomness fee. Swaps to USDT on KUBLERX. |
| Seed NFT | KUB, ERC-721 | The asset. Line, genes and traits are all rolled on-chain. |
| USDT | KUB, bridged `0x21Cd…350B`, 6 decimals | Player-to-player money (seed market) and boosters (Mystery Pod and others). |
| SOL | Solana devnet | Pays for the Greenhouse Pass, a perk recorded on KUB. |

## Decisions
1. **Drop GROVE**: the token, `claimHarvestCoins`, the claim UI and `unclaimedOnChainCoins`.
2. **Seed market in USDT** (`PixelGroveMarket.sol`):
   - Listing moves the seed into the contract until it sells or is cancelled.
   - The buyer pays the listed price; 95% goes to the seller and 5% to the treasury (the spec's `auctionFeePct`).
   - Only bred seeds that haven't been planted can be listed. Starting seeds (both parent ids 0) are free to mint, so they have no market.
   - The NFT now adds received seeds to `getSeedHistoryIds`, so a buyer sees what they bought.
3. **KUB ↔ USDT in the game** (mainnet only, KUBLERX KKUB/USDT pool, 0.05% fee):
   - KUB → USDT: one transaction.
   - USDT → KUB: swap to KKUB, then unwrap through the Unwrapper. Don't use the router's `unwrapWETH9`: it reverts on mainnet (KYC).
   - A KUB Wallet can't receive KUB from the Unwrapper, so those players keep KKUB (always worth 1 KUB).
4. **Solana Greenhouse Pass** (`SolanaGreenhousePass.sol` and `/api/solana/pass`):
   1. The player pays 0.01 SOL on devnet. The memo says `PIXELGROVE:PASS:KUB=<addr>`.
   2. The server checks the transaction succeeded, paid the treasury, and the memo address matches. Then it signs an attestation.
   3. The contract checks the attestation and records the pass for `msg.sender`.
   - Each Solana transaction works once, and only for the KUB address in its memo.
   - The perk is "Summon Rainbow weather", not an item.
   - Remove the old Sunberry claim, `stampSolanaPassport` and the `solanaPassport` field.
5. **Solana wallets go through the Wallet Standard** (`@wallet-standard/app`): MetaMask, Phantom, Solflare and Backpack all work. MetaMask is listed first because one wallet then holds both KUB and Solana. Phantom isn't removed.

## What's in the branch
- Contracts: `PixelGroveMarket.sol`, `SolanaGreenhousePass.sol`; GROVE, the Sunberry claim and the passport removed from the game contract and NFT. The NFT now adds received seeds to `getSeedHistoryIds`. Contract tests pass; `check:kub` is clean (istanbul).
- Web: `lib/kub/market.ts`, `lib/kub/solanaPass.ts`, market and pass actions in `useGroveChain`, `MarketPanel`, `SolanaPassPanel`, two-way swap in the USDT shop, `lib/solana/*` on the Wallet Standard, `/api/solana/pass` (replaces `/api/solana/verify`).

## Before it works on testnet
1. In `contracts/.env`, set `SOLANA_ATTESTER_ADDRESS` (or `SOLANA_ATTESTER_PRIVATE_KEY`).
2. Run `pnpm --dir contracts deploy:testnet`; it rewrites `contracts/deployments/testnet.json`, which the web app reads.
3. Web env (local `.env.local` and Vercel):
   - `NEXT_PUBLIC_SOLANA_TREASURY`: our own Solana address.
   - `SOLANA_ATTESTER_PRIVATE_KEY`: server only, the matching key.
   - Remove `NEXT_PUBLIC_GROVE_TOKEN_ADDRESS`.

Until the redeploy, the seed panel can't read seeds from the old testnet NFT: its `getSeed` still returns the removed `solanaPassport` field. The market and pass panels show "not deployed yet".

## Open questions
- Does MetaMask's Solana support offer devnet? Not confirmed. If it doesn't, players use Phantom.
- Treasury: today it's the deployer address, for both USDT fees and SOL.

## Not part of this plan: Blocks 1–2 still open
- Left out, per `web/src/game/spec/README.md`: the AI image pipeline for new lines, the harvest sweet-spot window, affixes, buffs.
- The Garden, Bag and Breed tabs still use the old `@/game/engine` and `@/game/data`. The rev 2 `@/game/spec` logic is only used in the on-chain panel.
