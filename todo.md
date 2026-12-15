# Pixel Grove — Pipeline & Requirement Checklist

> **Deadline:** 15 Dec 2026, 17:40 GMT+7 (KUB Mainnet + Live URL + KubScan TX + Demo Video)

## Pipeline Order
We are building section-by-section so each loop feels crisp, clear, and fun before layering the next.

---

## 0. UI & Visual Direction Overhaul
- [ ] Replace "cursed" cluttered dashboard layout with a clean, cozy, game-first single-page layout
- [ ] Define visual hierarchy: main garden canvas/stage first, clear focused actions (no text walls)
- [ ] Polish pixel-art assets, animations, and tactile feedback (desktop + mobile)
- [ ] *(Pending user requirement details)*

---

## 1. Seed Creation (Priority #1)
- [ ] *(Pending user requirement changes — discuss & lock exact rules here)*
- [ ] Seed acquisition / creation flow
- [ ] Splicing / hybrid mechanics & clear feedback
- [ ] Genome / traits / visual identity
- [ ] On-chain touchpoint (KUB Mainnet / Durian Entropy / AI naming)

---

## 2. Fruit Harvesting (Priority #2)
- [ ] *(Pending user requirement changes — discuss & lock exact rules here)*
- [ ] Growth stages & timing feel
- [ ] Harvesting interaction & reward loop (quality, mutations, weight, coins)
- [ ] Selling / fruit utility

---

## 3. Goal & Progression (Priority #3)
- [ ] Clear win/session goal & progression loop (Almanac / Rare milestones / Contests / Heritage NFTs)
- [ ] *(Pending user requirement details)*

---

## 4. Chain Integration, Polish & Submission (Priority #4 — before 17:40)
- [ ] Wire finalized Sections 1–3 to **KUB Mainnet** contracts (`PixelGroveNFT`, `PixelGroveGameMainnet` + **Durian Entropy V2.1**, `PixelGroveMarket`, `SolanaGreenhousePass`)
- [x] **USDT In-Game Utility**: seed market in USDT + boosters, KUBLERX KUB ↔ USDT swap (+250 bonus) — `docs/crypto-plan.md`
- [x] **Solana Cross-Chain Integration**: Greenhouse Pass, SOL on devnet → server attestation → pass on KUB; any Wallet Standard wallet (+250 bonus)
- [ ] Redeploy testnet with the market and the pass (`pnpm --dir contracts deploy:testnet`; needs `SOLANA_ATTESTER_ADDRESS`)
- [ ] Deploy & verify contracts on **KUB Mainnet (chain ID 96)** (`pnpm --dir contracts deploy:mainnet`)
- [ ] Deploy live web app (Vercel / EdgeOne Pages) & test on mobile
- [ ] Run live Mainnet playthrough (capture Contract Address, Game Tx, USDT Tx, Solana Proof)
- [ ] Register on **KUB Developer Center** (`developers.kubchain.com`)
- [ ] Capture 16:9 cover image, 1–3 screenshots, and <3 min backup demo video
- [ ] Submit before **17:40**
