# AI Arcade on KUB Chain: Builder Hub kits

> Kits and links for building a game on KUB Chain (KUB Mainnet, chain id 96) with an AI coding agent during the AI Arcade hackathon, 15 Dec 2026.

Key facts: KUB Mainnet chain id 96, RPC https://rpc.bitkubchain.io, explorer https://www.kubscan.com. KUB Mainnet has no EIP-1559: send legacy transactions with gasPrice read from eth_gasPrice (30 gwei on 2026-12-09; never hard-code it). Compile Solidity with evmVersion "istanbul" (KUB Mainnet rejects PUSH0, MCOPY, TSTORE and BASEFEE).

KUB Testnet (build and test here first): chain id 25925, RPC https://rpc-testnet.bitkubchain.io, explorer https://testnet.kubscan.com, faucet https://faucet.kubchain.com. Testnet has EIP-1559 with a 30 gwei base fee (a legacy tx needs gasPrice >= 30 gwei) and accepts PUSH0, so it does not catch a wrong evmVersion: still compile with "istanbul". Mainnet contract addresses in the kits (KKUB, KUBLERX, launchpads, Durian Entropy) have no code on testnet; defi-master.md lists the testnet KUBLERX and Junoswap sets, and Durian Entropy has no testnet deployment.

RPC limits: the public KUB RPCs (Cloudflare) ban IPs that send too many requests: the symptom is HTTP 403 with body "error code: 1006". At the event every team shares the venue IP. Poll no faster than every 10-15 s (viem/wagmi pollingInterval: 12_000, ethers provider.pollingInterval = 12000), batch reads (Multicall3 0xcA11bde05977b3631167028862bE2a173976CA11 on mainnet and testnet, or http(url, { batch: true })), use waitForTransactionReceipt with a sane pollingInterval instead of tight loops, and back off on 403/429. Mainnet fallback RPC: https://rpc.kubchain.io. If your testnet IP is banned, a small serverless JSON-RPC relay on another IP is a dev-only stopgap (see privy-kub.md, "RPC limits").

KUB Wallet: every account is a smart account. Over WalletConnect it supports eth_sendTransaction on mainnet only (no testnet). Its message signatures are ERC-1271, so ecrecover and Privy SIWE login reject them: design flows that need only transactions. Hardhat: the kits use Hardhat 2 configs, install with npm install --save-dev hardhat@2 @nomicfoundation/hardhat-toolbox@5. Pin @openzeppelin/contracts@5.0.2: newer versions use mcopy, which does not compile under istanbul (breaks ERC721).

## The event (brief, rules, judging, prizes)
Brief
## The brief
One day, one game. Learn the tools in the morning, build in the afternoon, pitch in the evening.
The prompt
Build a playable game on KUB Chain, using AI to build it.
Most points come from using KUB on-chain. Any genre, and the game itself doesn't need AI features. Solana and USDT are bonus points.
- ( Team ) Solo, or up to 3
- ( Network ) KUB Mainnet only
- ( Deadline ) 17:40, one entry per team
- ( Experience ) No blockchain experience needed
### Schedule
15 Dec 2026 · FYI Center, Bangkok
- 09:30 **Opening keynote**
- 09:45 **Challenge reveal**
- 12:30 **Build & mentor**
- 17:40 **Submissions close**
- 18:00 **Final 30 announced, pitches begin**
- 20:30 **Awards**
### Judging
Up to 1,500 points
1,500 max points
Base Criteria 1–4 **1,000**
1. KUB On-Chain Design & Utility **350**
2. Gameplay & Fun Factor **250**
3. AI-Assisted Build & Technical Execution **250**
4. User Experience & Live Demo **150**
Bonus Partner Integration Booster **+500**
Solana Cross-Chain Integration **+250**
USDT In-Game Utility **+250**
The bonus only counts once criteria 1–4 are in place.
Maximum **1,500**
### Prizes
20,000 THB in prizes + ElevenLabs rewards
(1ST)**10,000** THB
(2ND)**6,000** THB
(3RD)**4,000** THB

## AI agent kits (read these before writing code)
- [KUB Wallet connect](https://builder-hub-three.vercel.app/kits/kub-wallet-connect.md): Connect your game to KUB Wallet
- [DeFi Master](https://builder-hub-three.vercel.app/kits/defi-master.md): Wrap, swap, liquidity, launch a coin
- [Multi-wallet Connect](https://builder-hub-three.vercel.app/kits/tougue-wallet-kit.md): One button for every wallet
- [Privy on KUB](https://builder-hub-three.vercel.app/kits/privy-kub.md): Google/email login, instant wallet
- [KAP20 + Launchpad](https://builder-hub-three.vercel.app/kits/defi-kap20-launchpad.md): Make and launch your game coin
- [Durian Entropy](https://builder-hub-three.vercel.app/kits/durian-entropy.md): Fair randomness for loot boxes

## Tools
### KUB Official
- [KUB Docs MCP](https://docs.kubchain.com/build-with-ai/kub-docs-mcp): Lets your AI search the KUB docs
- [KUB LLM docs](https://docs.kubchain.com/build-with-ai/llm-docs-file): Every KUB doc in one file
- [Chainlist · KUB Mainnet](https://chainlist.org/chain/96): Add KUB Mainnet to your wallet
- [Chainlist · KUB Testnet](https://chainlist.org/chain/25925): Add KUB Testnet to your wallet
### Solana
- [Solana MCP](https://mcp.solana.com): Lets your AI search the Solana docs
- [Solana quick start](https://solana.com/docs/intro/quick-start): Official getting-started guide
### Hosting
- [EdgeOne Pages](https://pages.edgeone.ai): Web hosting by Tencent Cloud
- [Vercel](https://vercel.com/docs): Connect GitHub, get a live link
- [Cloudflare Pages](https://developers.cloudflare.com/pages/): Free web hosting by Cloudflare

## Templates and samples
- [ROBO Vault Demo · Testnet](https://robo-vault-testnet.vercel.app): Pay 1 tKUB, collect coins, get paid
- [Neon Courier Demo · Testnet](https://neon-courier-kub.vercel.app): A racing game built with these kits
- [KAP token interfaces](https://docs.kubchain.com/quickstart/launching-a-token-on-kub/kap-token-interfaces): Token and item standards on KUB
- [Solana game examples](https://github.com/solana-developers/solana-game-examples): Open-source games from Solana

## Steps
### 1. Set up KUB
Add KUB Mainnet to your wallet and get some KUB for gas.
- [Add KUB Mainnet via Chainlist ↗](https://chainlist.org/chain/96)
- [Testnet ↗](https://chainlist.org/chain/25925)
- Tip: tKUB is for testing on Testnet only. Your entry must be deployed on KUB Mainnet, which uses real KUB for gas.

### 2. Build the game with AI
Let AI help with code, art and sound. Deploy as soon as it's playable, so you always have a working URL.

### 3. Put it on KUB Mainnet
Deploy a smart contract and connect your game to it.
- [Deploy smart contracts](https://docs.kubchain.com/quickstart/deploy-smart-contracts-on-kub): Deploy a contract on KUB
- [Build an app on KUB](https://docs.kubchain.com/quickstart/build-an-app-on-kub): Connect your game to a contract
- [KUB Scan](https://www.kubscan.com): See txs and verify contracts
- Tip: "invalid opcode" on deploy? Set the compiler's evmVersion to istanbul and recompile.
- Tip: Transaction fails on fees? KUB doesn't support EIP-1559. Send a legacy transaction with an explicit gasPrice.
- Tip: Using AppKit for Connect Wallet? KUB Mainnet is built in: import { bitkub } from '@reown/appkit/networks'

### 4. Solana Bonus +250
Add one Solana feature you can demo clearly.
- [Solana Quick Start](https://solana.com/docs/intro/quick-start): Your first tx in the browser

### 5. USDT Bonus +250
Use USDT in one place: an item, an entry fee or a reward.
- [Swap KUB ↔ USDT](https://builder-hub-three.vercel.app/kits/defi-master.md): KUB to USDT in one tx, with code
- [KUBLERX](https://www.kublerx.com): Swap and add liquidity on KUB
- [Tether integration](https://tether.to/en/supported-protocols/): USDT info and networks
- Tip: The right order: check balance → approve → pay → wait for confirmation, then unlock. Read decimals from the contract; don't assume them.

## Submitting and pitching
Submit and pitch
## Submit your game
One entry per team. Open now: submit as soon as you're done. Closes 15 Dec, 17:40, and anyone in your team can edit until then. Your team details come from your account automatically. Every field is optional (* marks what judges look at, so the more you fill in, the easier it is to score).
Loading status…
### 1 Team
Loading your team…
LINE / Telegram / phone optional
### 2 Game
Game name *
One-line pitch *
About the game *
How to play, and what makes it fun.
Genre *
Cover image *
**+** Upload a 16:9 cover
This is your game's cover on the Showcase. Make it look store-ready.
Screenshots * 1 to 3
**+** Shot 1
**+** Shot 2
**+** Shot 3
### 3 Links
Playable game link *
It must open and play straight away, including on mobile.
Source code *
A public repo is easiest for the judges.
Demo video *
YouTube, Google Drive or Loom, viewable by anyone with the link. Under 3 minutes is best.
KUB Developer Center project link *
Register and submit your project at [developers.kubchain.com](https://developers.kubchain.com/), then paste the project link here.
Pitch deck optional
### 4 On KUB Mainnet
Contract address *
A game transaction (tx hash) *
A transaction your game sent to the contract above, e.g. saving a score or minting an item.
What's on-chain, and why *
### 5 Built with AI
AI tools you used *
Claude Code
Claude
Cursor
Codex
ChatGPT
Gemini
GitHub Copilot
Windsurf
v0
Lovable
ElevenLabs
Suno
Midjourney
Other
What AI helped you build *
For example game code, the smart contract, art, sound, testing.
### 6 Bonus optional
Solana feature
Solana proof
USDT in the game
USDT transaction on KUB (tx hash)
### 7 Confirm and submit
This game was built at AI Arcade 2026 and runs on KUB Mainnet. We agree the organizers may show our team name, game name and game link publicly.
Website
Contact details are only visible to the organizers and judges, and are only used for this event.
### Ready to submit 0 / 8
- Signed in, with a team
- Game name and description
- Game, code, video and Developer Center links
- Contract is on KUB Mainnet
- A successful game transaction
- What's on-chain
- How you built it with AI
- Confirmation
- Opens : Open now
- Closes / edit until : 15 Dec, 17:40
- Team : Solo, or up to 3
- Final 30 : 18:00
### Pitch
The final 30 are announced at 18:00 and pitches begin; awards at 20:30. The pitch order and times appear here.
### Present in this order
- 1
**Hook** What the game is, in one sentence
- 2
**Live demo** Play one round live Gameplay · UX & Live Demo
- 3
**On-chain** Open a transaction on KUB Scan and show what's on Mainnet KUB On-Chain Design
- 4
**Built with AI** Show which parts AI helped you build, and how much it helped AI-Assisted Build
- 5
**Bonus** Show Solana and USDT, if you built them Partner Integration Booster
- 6
**Next** What you'd build next
### Before you go on stage
- Record a backup demo video in case the network or wallet fails
- Open the game and KUB Scan tabs in advance
- The demo wallet has enough KUB and USDT
- Log in and connect the wallet beforehand
- Have a phone hotspot as backup
- Rehearse with a timer at least once

## Optional
- [Everything on this site plus every kit, in one file](https://builder-hub-three.vercel.app/llms-full.txt)



---

# File: https://builder-hub-three.vercel.app/kits/defi-kap20-launchpad.md

# DeFi on KUB Chain: create a KAP20 or ERC-20 token, and launch a coin on a launchpad

> **For AI coding agents.** This guide covers (A) deploying your own fungible token on **KUB Chain mainnet**
> (chain ID `96`) and (B) launching a coin through an existing **launchpad** contract by sending one transaction.
> Read the "Chain rules" box first: most failed deploys on KUB come from breaking one of them.
>
> **Newer combined kit:** [`defi-master.md`](defi-master.md) covers wrap/unwrap, KUBLERX + Junoswap swaps, liquidity and every launch path (Durian.fun V5, Junoswap Launchpad, tougue.) with on-chain checks from 2026-12-11. Part A below (Hardhat, token and NFT contracts) is still the reference for deploying your own token.

## Chain rules (read first)

| Rule | What to do |
|---|---|
| Chain ID `96`, RPC `https://rpc.bitkubchain.io`, explorer `https://www.kubscan.com` | Use these in every config |
| **No `PUSH0` / `MCOPY` / `TSTORE`** (pre-Shanghai EVM) | Compile with `evmVersion: "istanbul"`. solc ≥ 0.8.20 defaults to `shanghai`; that build **compiles but fails at deploy** with `invalid opcode: opcode 0x5f not defined`. |
| **No EIP-1559** on mainnet | Send legacy (type 0) txs with `gasPrice` read from the chain (`eth_gasPrice`, 30 gwei on 2026-12-09). Don't hard-code 25 gwei: testnet rejects it. |
| **Testnet** chain ID `25925`, RPC `https://rpc-testnet.bitkubchain.io`, explorer `https://testnet.kubscan.com`, faucet https://faucet.kubchain.com | Deploy here first. Testnet has EIP-1559 (base fee 30 gwei) and **accepts PUSH0**, so it will not catch a wrong `evmVersion`. KKUB, KUBLERX mainnet addresses and both launchpads are **mainnet-only** (no code on testnet). |
| EIP-170 enforced | Runtime bytecode ≤ 24,576 bytes |
| Wrapped KUB = **KKUB** `0x67eBD850304c70d983B2d1b93ea79c7CD6c3F6b5` (18 dec) | Direct `KKUB.withdraw` needs Bitkub KYC level > `KKUB.kycsLevel()` (1 today, so ≥ 2); normal wallets and contracts are level 0. **Anyone, EOA or contract, can unwrap via the Unwrapper** `0xff76DD8086428EBC4Ed1b14B0e56E95eDc46a315` (`approve` + `withdraw(amount)`; it pays with `transfer()`, so the receiver's `receive()` must be empty). |

---

## Part A: Create a token

### A1. KAP20 vs plain ERC-20: which one?

**KAP20** is Bitkub's fungible-token standard. It is ERC-20-compatible (`totalSupply`, `balanceOf`, `transfer`,
`approve`, `transferFrom`, `allowance`, the same `Transfer`/`Approval` events), plus admin and KYC hooks. The
interface below comes from Bitkub's own KKUB source (`// KAP20 Project KKUB`, solidity 0.6.6):

```solidity
interface IKAP20 {
    event Transfer(address indexed from, address indexed to, uint256 tokens);
    event Approval(address indexed tokenOwner, address indexed spender, uint256 tokens);
    function totalSupply() external view returns (uint256);
    function balanceOf(address tokenOwner) external view returns (uint256 balance);
    function allowance(address tokenOwner, address spender) external view returns (uint256 remaining);
    function transfer(address to, uint256 tokens) external returns (bool success);
    function approve(address spender, uint256 tokens) external returns (bool success);
    function transferFrom(address from, address to, uint256 tokens) external returns (bool success);
    function getOwner() external view returns (address);
    function batchTransfer(address[] calldata _from, address[] calldata _to, uint256[] calldata _value) external returns (bool success);
    function adminTransfer(address _from, address _to, uint256 _value) external returns (bool success);
}
```

KKUB also has a super-admin role (checked through an admin contract), `pause`, a blacklist and a KYC-level
gate. These are features for **regulated or bridged assets**.

**For a hackathon game token, deploy a plain ERC-20.** KUB DEXes and launchpads use plain ERC-20s: launchpad
tokens are "plain ERC-20, 18 decimals, no tax". Wallets, KUBLERX (Uniswap V3 fork) and explorers handle them
like any ERC-20. Add the extra KAP20 view `getOwner()` if you want the KAP20 surface (A3).

`[UNVERIFIED]` A fully official KAP20 that plugs into Bitkub's admin-project router and KYC contracts needs
their addresses and base contracts. These were not confirmed in the sources. Start from
https://github.com/bitkub-blockchain/bkc-official-contracts if you need it.

### A2. Project setup (Hardhat)

```bash
npm init -y
npm install --save-dev hardhat@2 @nomicfoundation/hardhat-toolbox@5   # Hardhat 2: the config below is CommonJS
npm install @openzeppelin/contracts@5.0.2   # pinned: newer OZ uses MCOPY, which istanbul cannot compile
npx hardhat init   # choose "Create a JavaScript project"
```

Plain `npm install hardhat` now installs **Hardhat 3**, which needs `"type": "module"` and a different config. The
config below only loads on Hardhat 2 (tested 2026-12-09: hardhat 2.30.0 + toolbox 5.0.0 compile it as-is).

```js
// hardhat.config.js
require("@nomicfoundation/hardhat-toolbox");
const accounts = process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : []; // env only, never commit

module.exports = {
  solidity: {
    version: "0.8.24",
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "istanbul" }, // KUB: no PUSH0
  },
  networks: {
    hardhat: { hardfork: "istanbul", chains: { 96: { hardforkHistory: { merge: 0 } } } },
    kubMainnet: { url: "https://rpc.bitkubchain.io", chainId: 96, accounts }, // gas price read from the chain
    kubTestnet: { url: "https://rpc-testnet.bitkubchain.io", chainId: 25925, accounts },
  },
  etherscan: {
    apiKey: { kubMainnet: "no-api-key", kubTestnet: "no-api-key" },
    customChains: [
      { network: "kubMainnet", chainId: 96,
        urls: { apiURL: "https://www.kubscan.com/api", browserURL: "https://www.kubscan.com" } },
      { network: "kubTestnet", chainId: 25925,
        urls: { apiURL: "https://testnet.kubscan.com/api", browserURL: "https://testnet.kubscan.com" } },
    ],
  },
};
```

### A3. Token contract: fixed supply, no tax, no owner powers

```solidity
// contracts/GameToken.sol
// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// Fixed-supply ERC-20 with the KAP20 `getOwner()` view. No mint after deploy, no tax, no blacklist.
contract GameToken is ERC20 {
    address private immutable _creator;

    constructor(string memory name_, string memory symbol_, uint256 supply, address to)
        ERC20(name_, symbol_)
    {
        _creator = msg.sender;
        _mint(to, supply); // e.g. 1_000_000_000 ether for 1B tokens at 18 decimals
    }

    /// KAP20-style owner view (informational only; grants no powers).
    function getOwner() external view returns (address) {
        return _creator;
    }
}
```

Why this shape: fee-on-transfer or rebasing tokens break DEX pools and aggregators, which check exact balance
changes. A fixed, ownerless supply is also what players and launch analysts trust.

> **Pin OpenZeppelin to 5.0.2.** From 5.2 on, `utils/Bytes.sol` uses the Cancun `mcopy` opcode, and from 5.5 on
> `Strings.sol` imports it, so anything that imports `ERC721` fails with
> `DeclarationError: Function "mcopy" not found` under `evmVersion: "istanbul"`. 5.0.2 compiles cleanly
> (tested 2026-12-09, no banned opcodes in the output).

### A3b. Game reward token (minted by your game contract)

Most games pay tokens per win, so the game contract needs to mint. Give that right to one contract, once:

```solidity
// contracts/RewardToken.sol
// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC20} from "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract RewardToken is ERC20 {
    address public game;                     // the only minter, set once
    address private immutable _deployer;

    constructor() ERC20("Arcade Coin", "ARC") { _deployer = msg.sender; }

    function setGame(address game_) external {
        require(msg.sender == _deployer && game == address(0) && game_ != address(0), "setGame once");
        game = game_;
    }

    modifier onlyGame() { require(msg.sender == game, "only game"); _; }

    function mint(address to, uint256 amount) external onlyGame { _mint(to, amount); }

    /// The game spends the player's tokens directly: no approve tx needed (one phone trip fewer for KUB Wallet).
    function burnFrom(address from, uint256 amount) external onlyGame { _burn(from, amount); }

    function getOwner() external view returns (address) { return _deployer; } // KAP20-style view
}
```

Deploy the token, deploy your game with the token address, then call `token.setGame(gameAddress)` once.
In the game contract, only mint or burn for `msg.sender` (the player), never for an address the caller passes in.
Anyone can call your game, so put the real rules (cooldowns, score checks, caps per call) there, or a player can mint freely.

### A4. Game items as NFTs (ERC-721, KAP721-compatible)

```solidity
// contracts/GameItem.sol
// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol"; // needs @openzeppelin/contracts@5.0.2

contract GameItem is ERC721 {
    address public game;
    address private immutable _deployer;
    uint256 public nextId;
    string private _base;

    constructor(string memory baseURI_) ERC721("Arcade Items", "ITEM") {
        _deployer = msg.sender;
        _base = baseURI_;                     // e.g. "https://your-game.vercel.app/items/" -> items/1, items/2 ...
    }

    function setGame(address game_) external {
        require(msg.sender == _deployer && game == address(0) && game_ != address(0), "setGame once");
        game = game_;
    }

    function mintTo(address to) external returns (uint256 id) {
        require(msg.sender == game, "only game");
        id = ++nextId;
        _mint(to, id);                        // _mint, not _safeMint: see the note below
    }

    function _baseURI() internal view override returns (string memory) { return _base; }
}
```

- `_safeMint` calls `onERC721Received` on contract recipients. KUB Wallet accounts are smart accounts, and
  `[UNVERIFIED]` whether they implement it, so `_mint` avoids a revert for those players.
- KAP721 is Bitkub's NFT standard with admin/KYC hooks, like KAP20. Wallets and explorers handle a plain ERC-721 fine.
- For many item types with stacks, use `ERC1155` from the same OZ version.

### A5. Deploy and verify

```js
// scripts/deploy.js
const hre = require("hardhat");
async function main() {
  const [me] = await hre.ethers.getSigners();
  const supply = hre.ethers.parseUnits("1000000000", 18);
  const { gasPrice } = await hre.ethers.provider.getFeeData(); // 30 gwei on 2026-12-09, on both chains
  const t = await hre.ethers.deployContract("GameToken", ["Arcade Coin", "ARC", supply, me.address], {
    gasPrice, type: 0,
  });
  await t.waitForDeployment();
  console.log("GameToken:", await t.getAddress());
}
main().catch((e) => { console.error(e); process.exit(1); });
```

```bash
export PRIVATE_KEY=YOUR_TEST_WALLET_PRIVATE_KEY   # a throwaway wallet with a little KUB / tKUB
npx hardhat run scripts/deploy.js --network kubTestnet   # first, with tKUB from the faucet
npx hardhat run scripts/deploy.js --network kubMainnet   # then for the submission
npx hardhat verify --network kubTestnet <TOKEN_ADDRESS> "Arcade Coin" "ARC" 1000000000000000000000000000 <YOUR_ADDRESS>
npx hardhat verify --network kubMainnet <TOKEN_ADDRESS> "Arcade Coin" "ARC" 1000000000000000000000000000 <YOUR_ADDRESS>
```

Then open `https://www.kubscan.com/address/<TOKEN_ADDRESS>` (testnet: `https://testnet.kubscan.com/address/...`).
Verify works on both explorers with the `etherscan.customChains` config above (tested on testnet 2026-12-09; it
prints a harmless deprecation warning about per-network API keys).

**Before deploying,** scan the bytecode for `0x5f` (PUSH0). See the `kub-compat-check.js` script in the Privy
guide (`privy-kub.md`, section 5).

---

## Part B: Launch a coin on a launchpad by sending a transaction

A launchpad lets anyone create a coin in **one transaction**. The launchpad contract deploys the token
(usually 1,000,000,000 supply, 18 decimals) and either starts a **bonding curve** or opens a **KUBLERX V3 pool** right away.
You pay a small create fee in KUB with the call.

### B1. Known launchpads on KUB mainnet

Both launchpads exist **only on mainnet** (no code at these addresses on testnet, checked 2026-12-09). On testnet,
use Part A plus your own pool (B6) instead.

| Launchpad | Contract | Model | Notes from on-chain reads |
|---|---|---|---|
| **tougue. Launch** (https://launch.tougue.xyz) | `0xf241dc5f05A711E4b53Bc436BC95f699b0391381` | Each coin trades on its own **KUBLERX V3 pool (token/KKUB, 0.30%)** from its first block. No separate curve. | First launch at block 37,062,294. Contract **not verified** on KubScan. |
| **Durian.fun V5** (current, https://durianfun.xyz) | `0xE3861e300043d8c20A927340cbA6379D0BECb793` | pump.fun-style bonding curve traded in native KUB. Graduates at 4,400 KUB raised to a KUBLERX V3 pool (0.30%, bounded range, LP locked). | `CREATE_COST` 0.1 KUB. 1B supply, 729M on the curve. Curve fee 1.167%. **Verified** on KubScan (`DuriandotfunFactoryV5`). The older V4.6.7 factory `0x0480…0e8F` is superseded: don't use it. Full code: `defi-master.md` §10B. |

Related KUBLERX (Uniswap V3 fork) addresses: factory `0xD679d310008A2595B8d3DeB83bb93EB23F9b0942`,
NonfungiblePositionManager `0xA8fa5d2774f850Fba2bC572e38b1dB340233e837`.

> **ABI warning.** Durian.fun V5 is verified on KubScan (`createToken(string,string,string,address,uint8)`, see `defi-master.md` §10B). tougue.'s create function is not published as verified source. Get the exact ABI from
> the launchpad team or its docs, or build it from its web app. Do not guess a signature. A wrong selector just
> reverts and still costs gas.

### B2. What a create call looks like (tougue. Launch, observed on-chain)

Decoded from real successful `createToken` transactions to `0xf241…1381`:

- Method selector **`0x32fc2298`**. It takes **one struct (tuple) argument**: name, symbol, logo URL, total
  supply (1e27 = 1B × 1e18), a random 32-byte salt, a deadline timestamp and several pricing fields.
- `msg.value` = **0.1 KUB + 1 wei** (`100000000000000001`): the create fee plus 1 wei that seeds the pool.
- Logos must be the launchpad's own hosted format: `https://launch.tougue.xyz/m/<64-hex>.png`. In practice you
  upload the logo through their site first.
- `[UNVERIFIED]` The exact struct field names and order. Get them from the tougue. team before you code against them.

Because of the hosted logo and the deadline/salt fields, the easiest path for a hackathon is to **create the
coin in the launchpad's web UI**. Your game then **reads and trades** it on-chain (B3).

### B3. Generic create-and-read pattern (viem)

```js
import { createPublicClient, http, parseEther, decodeEventLog } from "viem";
import { KUB } from "./chain.js"; // defineChain({ id: 96, ... }) as in privy-kub.md

const LAUNCHPAD = "0xf241dc5f05A711E4b53Bc436BC95f699b0391381";
const LAUNCHPAD_ABI = [/* PASTE THE VERIFIED ABI FROM THE LAUNCHPAD TEAM */];

const pub = createPublicClient({ chain: KUB, transport: http() });

export async function launchCoin(wallet /* viem WalletClient */, args) {
  const hash = await wallet.writeContract({
    address: LAUNCHPAD, abi: LAUNCHPAD_ABI, functionName: "createToken", args,
    value: parseEther("0.1") + 1n,     // fee + 1 wei, as observed (confirm with the team)
    gasPrice: await pub.getGasPrice(), type: "legacy",
  });
  const receipt = await pub.waitForTransactionReceipt({ hash });
  if (receipt.status !== "success") throw new Error("create reverted");
  // Read the new token from the TokenCreated event. Do not predict it before the tx is mined.
  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== LAUNCHPAD.toLowerCase()) continue;
    try {
      const ev = decodeEventLog({ abi: LAUNCHPAD_ABI, data: log.data, topics: log.topics });
      if (ev.eventName === "TokenCreated") return ev.args; // { token, pool, creator, ... }
    } catch { /* not this event */ }
  }
  throw new Error("TokenCreated not found");
}
```

### B4. Read tougue. Launch coins (confirmed read ABI)

```js
// TokenCreated(address indexed token, address indexed pool, address indexed creator, ...)
const TOKEN_CREATED_TOPIC = "0xe0388d75b312d7369179ff5c4308d646bffe4f5b00289404ab72c82a4a21befc";
const LAUNCHPAD_READ_ABI = [
  "function tokenInfo(address) view returns (address creator, address pool, uint256 lpTokenId, uint64 createdAt, uint8 curve, int24 tickLower, uint256 totalSupply, uint256 openingMcap)",
];
const FACTORY_ABI = ["function getPool(address, address, uint24) view returns (address)"]; // KUBLERX V3
const TOKEN_ABI = ["function name() view returns (string)", "function symbol() view returns (string)", "function imageUrl() view returns (string)"];
const POOL_ABI = ["function slot0() view returns (uint160 sqrtPriceX96, int24 tick, uint16, uint16, uint16, uint8, bool)"];
```

Recipe:

1. `eth_getLogs` on the launchpad with topic0 = `TOKEN_CREATED_TOPIC` from block `37_000_000`. Walk in chunks of
   about 5,000 blocks and halve the chunk on a range error. Do it once (server side or a script), cache the list, and
   pause ~1 s between calls: a fast full scan is exactly what gets an IP banned. `topics[1]` is the token address.
2. For each token, check that it is genuine: `tokenInfo(token).pool` must equal
   `KUBLERX factory.getPool(token, KKUB, 3000)`. **Anyone can launch any name, so always key on the address, never the symbol.**
3. Price: read `slot0()` on the pool and convert `sqrtPriceX96` (V3 math: `price = (sqrtPriceX96 / 2^96)^2`,
   then adjust for token0/token1 order and decimals).
4. Trade: swap only through the **KUBLERX SwapRouter** `0x6A37687F06780ee8B1b8634b7f7c053cCc58672a` (`kublerx-swap.md` §7).
   KUBLERX pools call `kublerxSwapCallback`, so stock Uniswap V3 routers (and Junoswap's) revert. Buys can send native KUB as
   `value` with `tokenIn = KKUB`; sells return KKUB, which you unwrap via the Unwrapper.

### B5. "Create by message" or bot flows

The sources contain **no chat-bot or message-based launch flow** for KUB launchpads. Every launch found is an
on-chain contract call as above. If your game wants "type a command, get a coin", build it as **your own backend
or bot that submits the same `createToken` transaction**. Keep the bot's key in a server secret store, cap the
spend per user, and never let chat input set the fee or recipient.

### B6. DIY alternative: your own token plus a KUBLERX pool `[UNVERIFIED]`

You can skip launchpads: deploy `GameToken` (Part A), then create and fund a KUBLERX V3 pool. KUBLERX is a
Uniswap V3 fork, so the standard NonfungiblePositionManager flow should apply (`createAndInitializePoolIfNecessary`,
then `mint` with a price range). Exact ABI parity with Uniswap V3 was **not confirmed** in the sources; read the
verified contract at `0xA8fa5d2774f850Fba2bC572e38b1dB340233e837` on KubScan first. For testnet addresses (KUBLERX
has a separate testnet deployment with its own wrapped KUB), see `defi-master.md` §1. A brand-new full-range pool
has **no anti-sniper protection**: bots can buy in the first block at your seed price. Seed small amounts for a demo.

---

## Gotchas checklist

- `evmVersion: "istanbul"` **every time**. Tests on a default Hardhat network will not catch PUSH0 unless you also set `hardfork: "istanbul"`.
- Legacy txs, `gasPrice` from `eth_gasPrice` (never hard-coded). Launchpad creates are heavy, so budget several million gas.
- Read the new token address from the **`TokenCreated` event**, not from a pre-tx prediction.
- **`KKUB.withdraw` is KYC-gated** (level ≥ 2). The permissionless KKUB→KUB path for users and contracts is the
  Unwrapper `0xff76DD8086428EBC4Ed1b14B0e56E95eDc46a315`. It pays with `transfer()` (2,300 gas), so unwrapping straight
  into a KUB Wallet (a proxy smart account) is expected to revert: pay those players in KKUB or tokens.
- KKUB's admin can pause, blacklist or `adminTransfer` balances. Treat any KAP20 with admin hooks as
  **custodial-risk**, and don't build game logic that breaks if a transfer reverts.
- Pool protocol fee: the KUBLERX factory owner sets it per pool. KKUB/USDT pools take 1/4 of LP fees (`slot0.feeProtocol` = 68);
  newer pools (including launchpad pools) were at 0 on 2026-12-11 but can be switched on. Read `slot0().feeProtocol` on your pool.
  This affects LP fee income, not swap amounts.
- USDT on KUB (`0x21Cd…350B`, 6 decimals) is a classic Tether contract: `approve` reverts unless the current allowance
  is 0 (reset to 0 first) and it returns no bool, so use `SafeERC20` in Solidity.
- **RPC limits:** the public RPC bans IPs that send too many requests (HTTP 403, body `error code: 1006`). The
  B4 log scan is the riskiest code here: walk blocks in chunks, pause between requests, and cache results instead of
  rescanning. Poll every 10–15 s, batch reads, back off on 403/429. Details in `privy-kub.md`, "RPC limits".
- Test token deploys on testnet first (tKUB is free). Launchpads are mainnet-only, and mainnet spends real KUB: use a
  throwaway wallet and small amounts. Never commit `PRIVATE_KEY`.
- KUB Wallet players are smart accounts: tokens sent to them arrive normally, but if your contract checks
  `msg.sender == tx.origin` it blocks them.

## Links

- KubScan: https://www.kubscan.com (Blockscout v2 API: `https://www.kubscan.com/api/v2/...`)
- Official Bitkub contracts (KKUB, KAP standards): https://github.com/bitkub-blockchain/bkc-official-contracts
- tougue. Launch: https://launch.tougue.xyz
- OpenZeppelin ERC20: https://docs.openzeppelin.com/contracts/5.x/erc20
- Hardhat verify: https://hardhat.org/hardhat-runner/plugins/nomicfoundation-hardhat-verify



---

# File: https://builder-hub-three.vercel.app/kits/defi-master.md

# DeFi Master: Wrap, Swap, Liquidity และการเปิดเหรียญบน KUB Chain

> **สำหรับ AI coding agent และผู้เข้าร่วม Hackathon** คู่มือรวม DeFi บน KUB Mainnet (chainId 96) ในไฟล์เดียว:
> แปลง KUB ↔ KKUB, swap บน **KUBLERX** และ **Junoswap**, เพิ่มสภาพคล่อง, และ **เปิดเหรียญ** (token ของเกม + pool, **Durian.fun**, **Junoswap Launchpad**, tougue. Launch)
> โค้ดตัวอย่างใช้ ethers v6 · ตรวจกับ mainnet ผ่าน `eth_getCode` / `eth_call` เมื่อ 11 ธ.ค. 2026 (ไม่ได้ส่ง tx จริง) สิ่งที่ยังยืนยันไม่ได้ติดป้าย `[UNVERIFIED]`
> คู่มือเดิม `kublerx-swap.md` และ `defi-kap20-launchpad.md` ยังเปิดได้ (ส่วน Hardhat / สร้าง token / NFT อยู่ใน `defi-kap20-launchpad.md`)

**อยากกดใช้เองก่อนเขียนโค้ด?** KUBLERX https://www.kublerx.com · Junoswap https://junoswap.trade · Durian.fun https://durianfun.xyz · tougue. Launch https://launch.tougue.xyz

## สารบัญ: อยากทำอะไร ไปหัวข้อไหน

| อยากทำ | หัวข้อ |
| --- | --- |
| แปลง KUB → KKUB / KKUB → KUB | 2, 3, 4 |
| ตั้งค่า tx ให้ผ่านบน KUB (gas, legacy) | 5 |
| เช็คราคาและ swap บน KUBLERX | 6, 7 |
| swap บน Junoswap | 8 |
| เพิ่มสภาพคล่อง (LP) | 9 |
| เปิดเหรียญของเกม (เลือกทาง) | 10 |
| ใช้ USDT ในเกม | 7B, 12 |
| ข้อผิดพลาดที่เจอบ่อย | 13 |

---

## 1. เครือข่ายและ Contract

| | Mainnet | Testnet |
| --- | --- | --- |
| Chain ID | `96` | `25925` |
| RPC | `https://rpc.bitkubchain.io` | `https://rpc-testnet.bitkubchain.io` |
| Explorer | https://www.kubscan.com | https://testnet.kubscan.com |
| Native coin | KUB (18 decimals) | tKUB ฟรีที่ https://faucet.kubchain.com |

งานที่ส่งต้องอยู่บน **Mainnet** ทุก address ในหัวข้อนี้ **ใช้ได้เฉพาะ mainnet** (บน testnet ไม่มี code) ยกเว้น Multicall3 และชุด testnet ท้ายหัวข้อ

### Token หลัก

| Token | Address | Decimals | หมายเหตุ |
| --- | --- | --- | --- |
| KKUB (Wrapped KUB) | `0x67eBD850304c70d983B2d1b93ea79c7CD6c3F6b5` | 18 | ทุก pool ใช้ KKUB แทน KUB |
| USDT (Bridged Tether USD) | `0x21CdC3706B8C7B1836Df0E533Dd884069521350B` | **6** | ดูกับดัก approve ในหัวข้อ 7B มี token อื่นชื่อ USDT บน KubScan ด้วย ให้ใช้ address นี้ (ตัวที่มีสภาพคล่อง) |
| kUSDT (Bitkub peg) | `0x7d984C24d2499D840eB3b7016077164e15E5faA6` | 18 | คนละตัวกับ USDT |

### KKUB

| Contract | Address | ใช้ทำอะไร |
| --- | --- | --- |
| KKUB | `0x67eBD850304c70d983B2d1b93ea79c7CD6c3F6b5` | Wrap ด้วย `deposit()` |
| KKUB Unwrapper | `0xff76DD8086428EBC4Ed1b14B0e56E95eDc46a315` | Unwrap KKUB → KUB (ใครก็ใช้ได้, verified บน KubScan) |

### KUBLERX (fork ของ Uniswap V3, callback ชื่อ `kublerxSwapCallback`)

| Contract | Address |
| --- | --- |
| V3 Factory | `0xD679d310008A2595B8d3DeB83bb93EB23F9b0942` |
| SwapRouter (มี `deadline` ใน struct) | `0x6A37687F06780ee8B1b8634b7f7c053cCc58672a` |
| QuoterV2 | `0x63661462C66f13eD121f394Dc57726c1c33672de` |
| Position Manager (NFT) | `0xA8fa5d2774f850Fba2bC572e38b1dB340233e837` |
| Pool KKUB/USDT 0.05% | `0x7b7c3eF4dD11B2C994E5d93468F1E9586713bF0B` |

หน้าเว็บ kublerx.com เองใช้ SwapRouter อีกตัว `0xA6E95481dF6bf7FE8a75EC7A886CC287dD9DB569` (ABI เดียวกัน, `factory()` / `WETH9()` ชี้ KUBLERX Factory / KKUB) ใช้ตัวไหนก็ได้ โค้ดในคู่มือนี้ทดสอบกับ `0x6A37…`

### Junoswap

Junoswap เป็น Uniswap V3 แบบมาตรฐาน (callback `uniswapV3SwapCallback`) แต่ router เป็น **SwapRouter02** (ไม่มี `deadline` ใน struct) ต่างจาก KUBLERX address มาจากหน้าเว็บ junoswap.trade และ verified บน KubScan

| Contract | Address |
| --- | --- |
| V3 Factory | `0x090C6E5fF29251B1eF9EC31605Bdd13351eA316C` |
| SwapRouter02 (ไม่มี `deadline` ใน struct) | `0x3F7582E36843FF79F173c7DC19f517832496f2D8` |
| QuoterV2 | `0xCB0c6E78519f6B4c1b9623e602E831dEf0f5ff7f` |
| Position Manager (NFT) | `0xb6b76870549893c6b59e7e979f254d0f9cca4cc9` |
| Launchpad (`BondingCurveJunoswap`) | `0x65F6EC30A9E70822721585f6Bba15c40c2F8ab4e` |

### Launchpad (เปิดเหรียญ)

| Launchpad | Contract | สถานะ |
| --- | --- | --- |
| Durian.fun V5 Factory | `0xE3861e300043d8c20A927340cbA6379D0BECb793` | ตัวปัจจุบัน, verified บน KubScan |
| Durian.fun V4.6.7 Factory (รุ่นเก่า) | `0x0480017E51dC813a0fad8aA73EAb2f8476ac0e8F` | ยังทำงาน แต่หน้าเว็บใช้ V5 แล้ว อย่าใช้ตัวนี้ |
| tougue. Launch | `0xf241dc5f05A711E4b53Bc436BC95f699b0391381` | ยังทำงาน, **ไม่ verified** |
| Junoswap Launchpad | `0x65F6EC30A9E70822721585f6Bba15c40c2F8ab4e` | ยังทำงาน, verified บน KubScan (คนใช้น้อย tx ล่าสุด ต.ค. 2026) |

### อื่น ๆ

| Contract | Address |
| --- | --- |
| Multicall3 (มีทั้ง mainnet และ testnet) | `0xcA11bde05977b3631167028862bE2a173976CA11` |

### KUB Testnet: KUBLERX ชุดแยก

ชุดที่หน้าเว็บ kublerx.com ใช้กับ chain 25925 (อ่านจาก config ในหน้าเว็บ และเช็ค `factory()` / `WETH9()` แล้ว 11 ธ.ค. 2026):

| Contract (testnet) | Address |
| --- | --- |
| KublerxV3Factory | `0xBeF5727a0B7e1F4EA92b876A7b053E11105A8e2f` |
| SwapRouter (มี `deadline` ใน struct) | `0xC40D6c0655bb11187B5791d26D3A2a38428322cb` |
| KKUB testnet (wrapped token ที่ Router นี้ใช้) | `0x1de8A5c87d421f53eE4ae398cc766e62E88e9518` |
| Position Manager (NFT) | `0x7e29a3a4c23D1E321793DCa643533384ac8a713E` |
| QuoterV2 | `0xED05F8a96c7d35f2Ff64761905Fe816d2bCd247d` |

- **testnet มี wrapped KUB 2 ตัว:** Router `0xC40D…` wrap KUB เป็น **KKUB testnet `0x1de8…`** ส่วน Position Manager `0x7e29…` และ QuoterV2 `0xED05…` ใช้ **WKUB `0x1458609c960aeaba1f41e4a34d4240da19a5a36b`** สร้าง pool ด้วย token ตัวไหน ก็ต้อง swap/quote ด้วยตัวนั้น ถ้าไม่แน่ใจให้ทดสอบเป็นคู่ token ERC-20 ของเกมเอง
- QuoterV2 `0xED05…` ไม่อยู่ใน config ของหน้าเว็บ แต่มี code และชี้ Factory เดียวกัน
- KKUB testnet `0x1de8…` มี `kycsLevel()` = 1 เหมือน mainnet จึงคาดว่า unwrap ตรง ๆ ต้องผ่าน KYC เช่นกัน `[UNVERIFIED]` (ยังไม่ได้จำลอง `withdraw`) ส่วน WKUB `0x1458…` เป็น WETH9 ธรรมดา (unwrap ได้)
- **ไม่มี pool WKUB/USDT บน testnet** ถ้าจะทดสอบ swap ให้ deploy token ของเกมเอง แล้วสร้าง pool WKUB/token ผ่าน Position Manager (หัวข้อ 9)
- ไม่มี Unwrapper, Durian.fun และ tougue. บน testnet ส่วน **Junoswap และ Junoswap Launchpad มีชุด testnet** (หัวข้อ 8)
- **กับดัก testnet → mainnet:** WKUB `0x1458…` และ tKKUB (Junoswap) บน testnet เป็น wrapped token ธรรมดา (`withdraw()` ไม่ติด KYC) ดังนั้น `unwrapWETH9` และ `withdraw()` ตรง ๆ **ใช้ได้บนชุดนั้นบน testnet แต่ revert บน mainnet** ให้เขียน flow แบบ mainnet (หัวข้อ 4 และ 7C) ตั้งแต่แรก

## 2. KUB กับ KKUB ต่างกันยังไง

KUB เป็น native coin (เหมือน ETH) ส่วน KKUB คือ KUB ที่ห่อเป็น token (เหมือน WETH) อัตรา 1:1 เสมอ Pool บน KUBLERX และ Junoswap เทรดด้วย **KKUB** ไม่ใช่ KUB โดยตรง

```
KUB   --KKUB.deposit()-->  KKUB  --swap-->  Token
Token --swap-->            KKUB  --Unwrapper.withdraw()-->  KUB
```

> **ห้ามเรียก `KKUB.withdraw()` ตรง ๆ** KKUB ยอมให้ withdraw เฉพาะ address ที่มี Bitkub KYC level มากกว่า `KKUB.kycsLevel()` (ตอนนี้ = 1 จึงต้อง ≥ 2) wallet และ contract ทั่วไปเป็น level 0 จะ revert ด้วย `"only kyc address registered with phone number can withdraw"`
> ให้ใช้ **Unwrapper** แทน Unwrapper เป็น contract ที่ลงทะเบียน KYC level 2 ไว้แล้ว **ใครก็ใช้ได้ ทั้ง EOA และ contract** (router ของ aggregator บน KUB ก็ใช้ตัวนี้)

## 3. Wrap KUB → KKUB

เรียก `deposit()` พร้อมส่ง KUB เป็น `value` จะได้ KKUB จำนวนเท่ากันทันที ไม่ติด KYC

```js
const kkub = new Contract(KKUB, ["function deposit() payable"], signer);
await (await kkub.deposit({ value: parseEther("1"), ...(await legacy()) })).wait(); // 1 KUB → 1 KKUB, legacy() อยู่ในหัวข้อ 5
```

- จาก wallet ปกติ โอน KUB เข้า address ของ KKUB ตรง ๆ ก็ได้ผลเหมือนกัน (`receive()` เรียก `deposit()`)
- **จาก smart contract ให้เรียก `KKUB.deposit{value: x}()` ตรง ๆ** อย่าใช้ `transfer()` / `send()` เพราะให้ gas แค่ 2,300 ไม่พอให้ `deposit()` เขียน storage
- ถ้าจะ swap KUB → token เลย ไม่ต้อง wrap เอง ส่ง KUB เข้า Router ได้ (หัวข้อ 7A)

## 4. Unwrap KKUB → KUB

1. `KKUB.approve(UNWRAPPER, amount)` อนุญาตให้ Unwrapper ดึง KKUB
2. `UNWRAPPER.withdraw(amount)` Unwrapper แปลงแล้วส่ง KUB กลับให้ผู้เรียก

```js
const kkub = new Contract(KKUB, ["function approve(address,uint256) returns (bool)"], signer);
const unwrapper = new Contract(UNWRAPPER, ["function withdraw(uint256 amount)"], signer);
const amount = parseEther("1");
const gas = await legacy();
await (await kkub.approve(UNWRAPPER, amount, gas)).wait();
await unwrapper.withdraw.staticCall(amount); // จำลองก่อน ถ้า revert จะรู้ตรงนี้ ไม่เสีย gas
await (await unwrapper.withdraw(amount, gas)).wait(); // 1 KKUB → 1 KUB
```

โค้ด Unwrapper (verified บน KubScan, ไม่มี owner, ไม่มีค่าธรรมเนียม):

```solidity
function withdraw(uint256 _amount) external {
    kkub.transferFrom(msg.sender, address(this), _amount);
    kkub.withdraw(_amount);
    payable(msg.sender).transfer(address(this).balance); // ส่งด้วย transfer() = gas 2,300
}
```

- **ถ้าผู้เรียกเป็น smart contract** `receive()` ของ contract ต้องว่าง (ทำงานเกิน 2,300 gas ไม่ได้) และให้นับยอดจากส่วนต่าง balance ก่อน/หลัง เพราะ Unwrapper ส่ง `address(this).balance` ทั้งหมด ไม่ใช่ `_amount`
- **KUB Wallet เป็น smart account (proxy)** ยืนยันด้วย `eth_call` จาก address KUB Wallet จริง (11 ธ.ค. 2026): `Unwrapper.withdraw` และ `sell` ของ Junoswap Launchpad **revert** (ส่ง KUB ด้วย `transfer()` 2,300 gas) ส่วน `swapExactTokensForKub` ของ Durian.fun V5 ผ่าน (ส่งด้วย gas 50,000) ให้เกมจ่ายผู้เล่น KUB Wallet เป็น KKUB หรือ token แทน KUB และ `staticCall` จาก address ผู้เล่นเสมอ
- Unwrapper เป็นทางเดียวที่ unwrap ได้โดยไม่ต้อง KYC ถ้าวันหนึ่งใช้ไม่ได้ ผู้เล่นยังถือ KKUB ได้ ออกแบบเกมให้รับ/จ่าย KKUB เป็นทางสำรองเสมอ

## 5. ตั้งค่า tx ให้ผ่านบน KUB Mainnet

- mainnet **ไม่รองรับ EIP-1559** (block ไม่มี `baseFeePerGas`) ส่ง tx แบบ legacy `type: 0` และอ่าน `gasPrice` จาก chain ทุกครั้ง (11 ธ.ค. 2026 = 30 gwei) อย่า hard-code
- บาง wallet (เช่น Privy, OKX) เห็นว่า `eth_maxPriorityFeePerGas` ตอบกลับมา แล้วสร้าง tx type 2 เอง ใส่ `type: 0` และ `gasPrice` ให้ชัดทุก write
- compile contract ด้วย `evmVersion: "istanbul"`, solc 0.8.24, OpenZeppelin 5.0.2 (ห้าม PUSH0 / MCOPY / TSTORE / BASEFEE)

```js
import { JsonRpcProvider, BrowserProvider, Wallet, Contract, parseEther, parseUnits, formatUnits, solidityPacked, ZeroAddress } from "ethers";
const provider = new JsonRpcProvider("https://rpc.bitkubchain.io", 96, { staticNetwork: true });
// frontend: const signer = await new BrowserProvider(window.ethereum).getSigner();
// backend:  const signer = new Wallet(process.env.PRIVATE_KEY, provider); // key จาก env เท่านั้น ห้าม commit
const me = await signer.getAddress();
const KKUB = "0x67eBD850304c70d983B2d1b93ea79c7CD6c3F6b5", USDT = "0x21CdC3706B8C7B1836Df0E533Dd884069521350B";
const UNWRAPPER = "0xff76DD8086428EBC4Ed1b14B0e56E95eDc46a315";
const FACTORY = "0xD679d310008A2595B8d3DeB83bb93EB23F9b0942", ROUTER = "0x6A37687F06780ee8B1b8634b7f7c053cCc58672a", QUOTER = "0x63661462C66f13eD121f394Dc57726c1c33672de";
// ใช้กับทุก write: { ...(await legacy()) }
async function legacy() {
  const { gasPrice } = await provider.getFeeData(); // ตรวจ 11 ธ.ค.: ได้ 30 gwei, maxFeePerGas = null
  return { type: 0, gasPrice };
}
```

> ตัวแปร `provider`, `signer`, `me`, address ข้างบน, `legacy()`, `quoter` (หัวข้อ 6) และ `router` (หัวข้อ 7) ใช้ร่วมกันทุกหัวข้อ โค้ดแต่ละกล่องประกาศ `const` ชื่อซ้ำกัน (`amountIn`, `deadline`, `quotedOut`, `args`, `rc`, `token` ...) ถ้ารวมไว้ไฟล์เดียวให้ครอบแต่ละกล่องด้วย `{ ... }` หรือเปลี่ยนชื่อ

## 6. เช็คราคาบน KUBLERX

### หา Pool

fee tier: `100` (0.01%), `500` (0.05%), `3000` (0.3%), `10000` (1%) ได้ `0x000…0` แปลว่าไม่มี pool ที่ fee นั้น มี pool ไม่ได้แปลว่ามีสภาพคล่อง ให้ quote ทุก tier (ตอนตรวจ KKUB/USDT มี pool ครบ 4 tier แต่มีแค่ **500** ที่ quote ได้ อีก 3 tier revert ด้วย `Unexpected error`)

```js
const factory = new Contract(FACTORY, ["function getPool(address,address,uint24) view returns (address)"], provider);
for (const fee of [100, 500, 3000, 10000]) console.log(fee, await factory.getPool(KKUB, USDT, fee));
```

### Quote ด้วย QuoterV2

QuoterV2 จำลองการ swap เรียกด้วย `staticCall` (ไม่เสีย gas) และใช้ address ของ KKUB แทน KUB เสมอ

```js
const quoter = new Contract(QUOTER, [
  "function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96)) returns (uint256 amountOut,uint160,uint32,uint256)",
  "function quoteExactInput(bytes path,uint256 amountIn) returns (uint256 amountOut,uint160[],uint32[],uint256)",
], provider);
const [quotedOut] = await quoter.quoteExactInputSingle.staticCall({
  tokenIn: KKUB, tokenOut: USDT, amountIn: parseEther("1"), fee: 500, sqrtPriceLimitX96: 0,
});
console.log(formatUnits(quotedOut, 6), "USDT"); // 11 ธ.ค. 2026: 1 KUB ≈ 0.443 USDT
```

## 7. Swap บน KUBLERX

SwapRouter ของ KUBLERX เป็นรุ่น **SwapRouter ตัวแรก** (`deadline` อยู่ใน struct, selector `0x414bf389`) ไม่ใช่ SwapRouter02 และ pool ของ KUBLERX ใช้ callback `kublerxSwapCallback` **router ของ Uniswap / Junoswap ทั่วไปจึงเทรด pool KUBLERX ไม่ได้** ต้องใช้ Router ของ KUBLERX ตั้ง `amountOutMinimum` จาก quote ลบ slippage เสมอ อย่าใส่ 0 บน mainnet

```js
const router = new Contract(ROUTER, [
  "function exactInputSingle((address tokenIn,address tokenOut,uint24 fee,address recipient,uint256 deadline,uint256 amountIn,uint256 amountOutMinimum,uint160 sqrtPriceLimitX96)) payable returns (uint256)",
  "function exactInput((bytes path,address recipient,uint256 deadline,uint256 amountIn,uint256 amountOutMinimum)) payable returns (uint256)",
], signer);
const deadline = Math.floor(Date.now() / 1000) + 600; // 10 นาที
```

### A. KUB → Token (ส่ง KUB ไปได้เลย)

ใส่ `tokenIn: KKUB` แล้วส่ง KUB เป็น `value` Router wrap ให้เอง ไม่ต้อง approve

```js
const amountIn = parseEther("1");
const [quotedOut] = await quoter.quoteExactInputSingle.staticCall({ tokenIn: KKUB, tokenOut: USDT, amountIn, fee: 500, sqrtPriceLimitX96: 0 });
const params = { tokenIn: KKUB, tokenOut: USDT, fee: 500, recipient: me, deadline,
  amountIn, amountOutMinimum: quotedOut * 995n / 1000n, sqrtPriceLimitX96: 0 }; // slippage 0.5%
await router.exactInputSingle.staticCall(params, { value: amountIn });
await (await router.exactInputSingle(params, { value: amountIn, ...(await legacy()) })).wait();
```

### B. Token → Token (เช่น USDT → KKUB)

approve ให้ Router ก่อน แล้วเรียกแบบเดียวกันโดยไม่ส่ง `value`

> **กับดัก USDT:** USDT บน KUB เป็น contract แบบ Tether รุ่นเก่า
> 1. `approve` จะ **revert ถ้า allowance เดิมไม่ใช่ 0** และจะ approve ค่าใหม่ที่ไม่ใช่ 0 ให้ `approve(spender, 0)` ก่อน แล้วค่อย approve จำนวนจริง
> 2. `approve` / `transfer` / `transferFrom` **ไม่คืนค่า bool** ใน ethers ให้ใช้ ABI ที่ไม่มี `returns (bool)` ใน Solidity ให้ใช้ `SafeERC20` (`forceApprove`, `safeTransfer`, `safeTransferFrom`)

```js
const usdt = new Contract(USDT, [
  "function allowance(address,address) view returns (uint256)",
  "function approve(address,uint256)", // ไม่มี returns: USDT ไม่คืนค่า
], signer);
const amountIn = parseUnits("1", 6); // USDT มี 6 decimals
const gas = await legacy();
const current = await usdt.allowance(me, ROUTER);
if (current < amountIn) {
  if (current > 0n) await (await usdt.approve(ROUTER, 0, gas)).wait(); // reset เป็น 0 ก่อน
  await (await usdt.approve(ROUTER, amountIn, gas)).wait();
}
const [quotedOut] = await quoter.quoteExactInputSingle.staticCall({ tokenIn: USDT, tokenOut: KKUB, amountIn, fee: 500, sqrtPriceLimitX96: 0 });
await (await router.exactInputSingle({ tokenIn: USDT, tokenOut: KKUB, fee: 500, recipient: me, deadline,
  amountIn, amountOutMinimum: quotedOut * 995n / 1000n, sqrtPriceLimitX96: 0 }, gas)).wait();
```

KKUB ไม่มีกับดักนี้ (approve ทับได้ปกติ)

### C. Token → KUB

swap เป็น KKUB โดยตั้ง `recipient` เป็น wallet ตัวเอง แล้ว unwrap ผ่าน Unwrapper (หัวข้อ 4) รวม 2 tx (+ approve)

> **อย่าใช้ `unwrapWETH9` ของ Router** แบบ Uniswap ปกติ (`multicall([exactInputSingle(recipient = router), unwrapWETH9])`) บน mainnet จะ revert เพราะ Router ไม่ได้ KYC กับ KKUB (บน testnet ผ่าน ซึ่งหลอกให้คิดว่าใช้ได้)

### D. Multi-hop (เช่น USDT → KKUB → token ของเกม)

เข้ารหัส path เป็น `token, fee, token, fee, token` แล้วใช้ `exactInput` (quote ด้วย `quoteExactInput` path เดียวกัน) เช็คก่อนว่ามี pool `KKUB/GAME_TOKEN` ที่ fee นั้นจริง

```js
const path = solidityPacked(["address", "uint24", "address", "uint24", "address"], [USDT, 500, KKUB, 3000, GAME_TOKEN]); // GAME_TOKEN = address ของเหรียญเกม (ตัวอย่างที่มี pool 0.3% จริง: PUDDING 0x4805EdB26a5358F8fDE3801bEDd76286759171E8)
const amountIn = parseUnits("1", 6);
const [quoted] = await quoter.quoteExactInput.staticCall(path, amountIn);
await (await router.exactInput({ path, recipient: me, deadline, amountIn, amountOutMinimum: quoted * 99n / 100n }, await legacy())).wait();
```

## 8. Swap บน Junoswap

Junoswap ใช้ **SwapRouter02**: struct ของ `exactInputSingle` **ไม่มี `deadline`** (selector `0x04e45aaf`) ใส่ deadline ผ่าน `multicall(uint256 deadline, bytes[] data)` แทน fee tier ครบ 4 tier (100/500/3000/10000) เหรียญที่ graduate จาก Junoswap Launchpad จะอยู่ใน pool `token/KKUB` fee **10000 (1%)** และ **ไม่มี pool KKUB/USDT บน Junoswap** (มีแต่ KKUB/kUSDT) ใช้ KUBLERX สำหรับ USDT

```js
const TOKEN = "0x3Bc50F3A9F9C6a74830Da1567DC7FeaE5d53A80E"; // HEE (ตัวอย่าง) เปลี่ยนเป็นเหรียญที่ต้องการ
const J_ROUTER = "0x3F7582E36843FF79F173c7DC19f517832496f2D8";
const J_QUOTER = "0xCB0c6E78519f6B4c1b9623e602E831dEf0f5ff7f";
const jQuoter = new Contract(J_QUOTER, [
  "function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96)) returns (uint256 amountOut,uint160,uint32,uint256)",
], provider);
const jRouter = new Contract(J_ROUTER, [
  "function exactInputSingle((address tokenIn,address tokenOut,uint24 fee,address recipient,uint256 amountIn,uint256 amountOutMinimum,uint160 sqrtPriceLimitX96)) payable returns (uint256)",
  "function multicall(uint256 deadline,bytes[] data) payable returns (bytes[])",
], signer);

// KUB → token (ส่ง KUB เป็น value, router wrap เป็น KKUB ให้)
const amountIn = parseEther("1");
const [out] = await jQuoter.quoteExactInputSingle.staticCall({ tokenIn: KKUB, tokenOut: TOKEN, amountIn, fee: 10000, sqrtPriceLimitX96: 0 });
const call = jRouter.interface.encodeFunctionData("exactInputSingle", [{
  tokenIn: KKUB, tokenOut: TOKEN, fee: 10000, recipient: me, amountIn, amountOutMinimum: out * 99n / 100n, sqrtPriceLimitX96: 0,
}]);
const deadline = Math.floor(Date.now() / 1000) + 600;
await jRouter.multicall.staticCall(deadline, [call], { value: amountIn });
await (await jRouter.multicall(deadline, [call], { value: amountIn, ...(await legacy()) })).wait();
```

- ตรวจแล้ว: quote 1 KUB → HEE (`0x3Bc50F3A9F9C6a74830Da1567DC7FeaE5d53A80E`, pool 1%) และ `multicall.staticCall` ผ่านจริงด้วย `eth_call` (11 ธ.ค. 2026) ยังไม่ได้ส่ง tx จริง ให้ `staticCall` ก่อนเสมอ
- **Token → token:** approve token ให้ `J_ROUTER` ก่อน แล้วเรียกแบบเดียวกันโดยไม่ส่ง `value`
- **Token → KUB:** swap เป็น KKUB โดยตั้ง `recipient: me` แล้ว unwrap ผ่าน **Unwrapper** (หัวข้อ 4) **อย่าใช้ `unwrapWETH9` ของ Junoswap Router** เพราะ router มี KYC level 0 (ตรวจแล้ว) `KKUB.withdraw` จะ revert บน mainnet เหมือน KUBLERX
- router ของ Junoswap ใช้กับ pool KUBLERX ไม่ได้ และกลับกัน ใช้ router ให้ตรงกับ DEX ของ pool เสมอ
- **Junoswap testnet** มีชุดแยก (มี code จริง): Factory `0xCBd41F872FD46964bD4Be4d72a8bEBA9D656565b`, SwapRouter02 `0x3C5514335dc4E2B0D9e1cc98ddE219c50173c5Be`, QuoterV2 `0x3F64C4Dfd224a102A4d705193a7c40899Cf21fFe`, Position Manager `0x690f45C21744eCC4ac0D897ACAC920889c3cFa4b`, wrapped native (tKKUB) `0x700D3ba307E1256e509eD3E45D6f9dff441d6907`, Launchpad `0x22Cf23cd7799C3A24D53191C8514Dd7E42fEF790` (จาก config ในหน้าเว็บ junoswap.trade สำหรับ chain 25925 ตรวจ 11 ธ.ค. 2026)

## 9. เพิ่มสภาพคล่อง (Liquidity)

**ง่ายที่สุด: ใช้แอป** KUBLERX https://www.kublerx.com → Pool หรือ Junoswap https://junoswap.trade → เชื่อม wallet → เลือกคู่ (เช่น KKUB กับ token ของเกม), fee tier และช่วงราคา → approve แล้วยืนยัน จะได้ NFT ของตำแหน่งสภาพคล่อง

**ผ่านโค้ด** ใช้ Position Manager ของ DEX นั้น (KUBLERX `0xA8fa5d2774f850Fba2bC572e38b1dB340233e837`, Junoswap `0xb6b76870549893c6b59e7e979f254d0f9cca4cc9`) ตาม flow ของ Uniswap V3 `NonfungiblePositionManager`:

```js
const npm = new Contract(NPM, [
  "function createAndInitializePoolIfNecessary(address token0,address token1,uint24 fee,uint160 sqrtPriceX96) payable returns (address pool)",
  "function mint((address token0,address token1,uint24 fee,int24 tickLower,int24 tickUpper,uint256 amount0Desired,uint256 amount1Desired,uint256 amount0Min,uint256 amount1Min,address recipient,uint256 deadline)) payable returns (uint256 tokenId,uint128 liquidity,uint256 amount0,uint256 amount1)",
], signer);
// token0 ต้องเป็น address ที่น้อยกว่า (เรียงตามตัวเลข) ของสองตัว
// 1) approve token ทั้งสองฝั่งให้ NPM  2) createAndInitializePoolIfNecessary (ถ้ายังไม่มี pool)  3) mint
// ทุก call: staticCall ก่อน แล้วค่อยส่งจริงพร้อม await legacy()
```

ยืนยันแล้วว่า `WETH9()` = KKUB และ `factory()` ของ Position Manager ชี้ถูกตัว (ทั้ง KUBLERX และ Junoswap) และ `createAndInitializePoolIfNecessary` / `mint` ผ่านด้วย `eth_call` (11 ธ.ค. 2026, ถ้า token0/token1 สลับกันจะ revert) แต่ยังไม่ได้ส่ง tx จริง ให้ `staticCall` ก่อนเสมอ

- tick ต้องหารด้วย tick spacing ลงตัว: 1 / 10 / 60 / 200 สำหรับ fee 100 / 500 / 3000 / 10000
- `sqrtPriceX96 = sqrt(price) * 2^96` โดย price = จำนวน token1 ต่อ 1 token0 (หน่วยเล็กสุด รวม decimals แล้ว)
- **protocol fee ของ KUBLERX ตั้งแยกทีละ pool** โดยเจ้าของ factory: pool KKUB/USDT ตั้งไว้ `feeProtocol` = 68 (เก็บ 1/4 ของค่าธรรมเนียม LP) ส่วน pool ใหม่ (รวม pool จาก launchpad) ตอนตรวจเป็น 0 แต่เปิดได้ทุกเมื่อ อ่าน `slot0().feeProtocol` ของ pool ตัวเองก่อนคำนวณรายได้ LP
- pool ใหม่ที่สภาพคล่องน้อย ราคาขยับแรง และ bot ซื้อได้ทันทีที่เปิด ใส่เงินน้อย ๆ สำหรับเดโม
- **อย่าใช้ full range ถ้าอยากให้ถอนฝั่ง KKUB ได้หมด:** pool เล็กแบบ full range ขายเหรียญทั้งหมดกลับยังได้ KKUB คืนแค่ราว 50% (บทเรียนจาก Durian.fun) ใช้ช่วงราคาที่มีพื้นล่าง (bounded floor) แทน

## 10. เปิดเหรียญของเกม: เลือกทางไหนดี

| ทาง | ค่าใช้จ่าย (นอกจาก gas) | ได้อะไร | เหมาะกับ |
| --- | --- | --- | --- |
| **A. Deploy token เอง** (+ pool ถ้าอยากให้เทรด) | 0 | คุม supply / mint / burn ได้เต็มที่ ใช้เป็นเหรียญรางวัลในเกมได้ | เกมส่วนใหญ่ (แนะนำ) |
| **B. Durian.fun V5** | 0.1 KUB | เหรียญ 1B + bonding curve เทรดด้วย KUB ได้ทันที ครบ 4,400 KUB แล้วย้ายไป pool KUBLERX อัตโนมัติ | อยากได้ meme coin ที่คนซื้อขายได้ใน 1 tx |
| **C. Junoswap Launchpad** | 0.1 KUB | เหรียญ 1B + bonding curve เทรดด้วย KUB เมื่อถึงเกณฑ์ต้องมีคนเรียก `graduate()` แล้วย้ายไป pool Junoswap 1% (LP ถูกเผา) | อยากอยู่บน Junoswap / ระบบนิเวศ Junoswap |
| **D. tougue. Launch** | 1 wei + เงินซื้อแรก (ถ้ามี) | เหรียญ + pool KUBLERX 0.3% ทันที LP ล็อกถาวร ค่า fee ของ pool ไปที่ผู้รับที่ตั้งไว้ (ตัวอย่างจริง: เหรียญ Pudding) | อยากได้ pool บน KUBLERX ทันที ไม่ผ่าน curve |

ข้อควรรู้ร่วมกันทุกทาง:
- Durian.fun และ tougue. อยู่บน **mainnet เท่านั้น** ฝึกบน testnet ด้วยทาง A หรือ Junoswap Launchpad ชุด testnet
- ใครก็ตั้งชื่อ/symbol ซ้ำได้ **ให้อ้างเหรียญด้วย address เสมอ** ห้ามใช้ symbol
- อ่าน address ของเหรียญใหม่จาก **event ใน receipt** หลัง tx สำเร็จ อย่าเดาล่วงหน้า
- create tx ใช้ gas หลายล้าน (Durian.fun ราว 4M, tougue. ราว 6.6M) ตั้ง gasLimit ให้พอ
- เหรียญจาก launchpad เป็น ERC-20 ธรรมดา 18 decimals เกมรับ/จ่ายได้เหมือน token ทั่วไป แต่ **เกม mint เพิ่มไม่ได้** ถ้าเกมต้อง mint รางวัล ใช้ทาง A

### A. Deploy token ของเกมเอง

ใช้ OpenZeppelin `ERC20` (5.0.2) แบบ supply คงที่ หรือแบบให้ contract เกม mint ได้ตัวเดียว ตัวอย่างเต็ม (Hardhat config, `GameToken`, `RewardToken`, NFT, deploy + verify) อยู่ใน **`defi-kap20-launchpad.md` Part A**

- ห้ามใส่ภาษี (fee-on-transfer) หรือ rebasing: DEX และ aggregator จะคำนวณผิด
- อยากให้เทรดได้: สร้าง pool `KKUB/token` บน KUBLERX หรือ Junoswap ตามหัวข้อ 9

### B. Durian.fun V5 (bonding curve → KUBLERX)

ตรวจ on-chain แล้ว: `CREATE_COST()` = 0.1 KUB, `graduationKub()` = 4,400 KUB, ค่าธรรมเนียม curve 1.167% ต่อการซื้อ/ขาย (treasury 1% + creator 0.067% + referral 0.1%), supply 1B (729M อยู่บน curve), `paused()` = false Contract verified บน KubScan (`DuriandotfunFactoryV5`)

**สร้างเหรียญ** `createToken(name, symbol, imageUrl, referrer, graduationTarget)` (selector `0x3dcc2a1d`)
- `name` ≤ 50 bytes, `symbol` ≤ 10 bytes, `imageUrl` เป็น string ≤ 512 bytes (contract เช็คแค่ความยาว หน้าเว็บใช้ `ipfs://` ส่วน https ก็ใช้ได้)
- `graduationTarget`: `1` = KUBLERX V3, `0` = Durian V3 pool
- ส่ง `value` = `CREATE_COST()` ส่วนเกินคืนให้ การสร้าง**ไม่รวม**การซื้อครั้งแรก
- ผลลัพธ์: `token` และ `market` (1 market ต่อ 1 เหรียญ)

```js
const DURIAN_FACTORY = "0xE3861e300043d8c20A927340cbA6379D0BECb793";
const f = new Contract(DURIAN_FACTORY, [
  "function CREATE_COST() view returns (uint256)",
  "function createToken(string tokenName,string tokenSymbol,string imageUrl,address referrer,uint8 graduationTarget) payable returns (address token,address market)",
  "event TokenCreated(address indexed token,address indexed market,address indexed creator,string name,string symbol,uint256 totalSupply,uint256 timestamp,uint8 graduationTarget)",
], signer);
const args = ["Arcade Coin", "ARC", "https://your-game.vercel.app/coin.png", ZeroAddress, 1];
const value = await f.CREATE_COST();
await f.createToken.staticCall(...args, { value });
const rc = await (await f.createToken(...args, { value, gasLimit: 6_000_000n, ...(await legacy()) })).wait();
const ev = rc.logs.map((l) => { try { return f.interface.parseLog(l); } catch { return null; } }).find((e) => e?.name === "TokenCreated");
const { token, market } = ev.args;
```

**ซื้อ/ขายบน curve** (เทรดด้วย KUB native ไม่ต้องใช้ KKUB)

```js
const m = new Contract(market, [
  "function quoteBuy(uint256 kubIn) view returns (uint256 tokensOut,uint256 actualKubUsed,uint256 feeKub,uint256 refundKub,bool willGraduate)",
  "function quoteSell(uint256 tokenIn) view returns (uint256 kubOut,uint256 feeKub,bool executable,string reason)",
  "function swapExactKubForTokens(uint256 minTokensOut,address recipient,address referrer,uint256 deadline) payable returns (uint256)",
  "function swapExactTokensForKub(uint256 tokenAmountIn,uint256 minKubOut,address recipient,address referrer,uint256 deadline) returns (uint256)",
], signer);
const kubIn = parseEther("1");
const q = await m.quoteBuy(kubIn);
const deadline = Math.floor(Date.now() / 1000) + 600;
await m.swapExactKubForTokens.staticCall(q.tokensOut * 99n / 100n, me, ZeroAddress, deadline, { value: kubIn });
await (await m.swapExactKubForTokens(q.tokensOut * 99n / 100n, me, ZeroAddress, deadline, { value: kubIn, ...(await legacy()) })).wait();
// ขาย: token.approve(market, amt) ก่อน แล้ว m.swapExactTokensForKub(amt, minKubOut, me, ZeroAddress, deadline)
```

**Graduation:** เมื่อ KUB สุทธิบน curve ครบ 4,400 KUB จะหัก 50 KUB เข้า treasury และ 10 KUB ให้ผู้สร้าง (`graduationTreasuryFee` / `graduationCreatorReward`) แล้วการซื้อครั้งนั้นย้ายสภาพคล่องราว 4,340 KUB ไป pool fee 0.3% (token ที่เหลือถูกเผา) (KUBLERX ถ้า target = 1, ถ้าล้มเหลวจะย้ายไป Durian V3 แทน) LP NFT ถูกล็อกใน Locker และใช้ช่วงราคาแบบมีพื้น (ไม่ใช่ full range) หลังจากนั้น market จะ revert (`BCM__TradeOnKublerx(pool)` / `BCM__MarketGraduated`) ให้เทรดผ่าน KUBLERX Router (หัวข้อ 7) แทน ถ้า curve ปิดแล้วแต่ยังไม่ graduate market จะ revert `BCM__BondingCapReached` ใครก็เรียก `market.graduate()` ได้ การซื้อที่ทำให้ graduate ใช้ gas ราว 5.9M (`estimateGas` ได้ 5,902,137 บน market จริง 11 ธ.ค. 2026) ตั้ง `gasLimit` ≥ 7,000,000 หรือ `estimateGas` × 1.2

ABI มาจาก source ที่ verified และ tx จริง `createToken`, `quoteBuy`, `swapExactKubForTokens` และ `swapExactTokensForKub` (ได้ตรงกับ `quoteSell` ทั้งจาก EOA และ KUB Wallet) ผ่านด้วย `staticCall` (11 ธ.ค. 2026) ยังไม่ได้ส่ง tx จริง ให้ `staticCall` ก่อนเสมอ

### C. Junoswap Launchpad (bonding curve → Junoswap V3)

Contract เดียวทำทุกอย่าง (`BondingCurveJunoswap`, verified บน KubScan): สร้างเหรียญ และเป็นตลาดของทุกเหรียญ เทรดด้วย KUB native ตรวจ on-chain แล้ว: `createFee()` = 0.1 KUB, `initialNative()` = 0, `pumpFee()` = 100 (1%), `virtualAmount()` = 3,400 KUB, `graduationAmount()` = 4,000e18, supply 1B ค่าเหล่านี้เจ้าของเปลี่ยนได้ ให้อ่านสดทุกครั้ง

- ค่าธรรมเนียมจริงราว **2% ต่อการซื้อ/ขาย**: 1% ไปที่ fee collector (ตอนซื้อหักเป็น KUB ตอนขายหักเป็น token) และสูตร `getAmountOut` หักอีก 1% ทิ้งไว้ใน curve
- `graduationAmount` เป็นเกณฑ์ **ราคา** (KUB จริงบน curve / token ที่เหลือ ≥ 4e-6) ไม่ใช่จำนวน KUB ซื้อครั้งเดียวจาก curve ใหม่ต้องใช้ **≈ 2,392 KUB** (สุทธิ ≈ 2,368 KUB เข้า curve) ถ้าซื้อทีละน้อยหลายครั้งจะถึงเกณฑ์ที่ราว 2,165–2,200 KUB (คำนวณจาก source และยืนยัน `buy` / `graduate` ด้วย `eth_call` + state override 11 ธ.ค. 2026)
- **`sell` จ่าย KUB ด้วย `transfer()` (gas 2,300)** ผู้ขายที่เป็น KUB Wallet จะ revert (ยืนยันด้วย `eth_call`) รวมถึง contract ที่ `receive()` ทำงาน ให้ `staticCall` จาก address ผู้เล่นก่อน
- `createToken` ต้องส่ง `value` **เท่ากับ** `createFee + initialNative` พอดี (ไม่ใช่มากกว่า) และไม่รวมการซื้อครั้งแรก
- **Graduation ไม่อัตโนมัติ:** เมื่อราคาบน curve ถึงเกณฑ์ ใครก็ได้ต้องเรียก `graduate(token)` จากนั้นสภาพคล่องย้ายไป pool Junoswap `token/KKUB` fee 1% แบบ full range, LP NFT ถูกส่งไป `0x…dEaD` (ล็อกถาวร) และ token ที่เหลือไปที่ fee collector หลัง graduate แล้ว `buy`/`sell` จะ revert `"token already graduated"` ให้เทรดผ่าน Junoswap Router (หัวข้อ 8)

```js
const J_LAUNCH = "0x65F6EC30A9E70822721585f6Bba15c40c2F8ab4e";
const lp = new Contract(J_LAUNCH, [
  "function createToken(string _name,string _symbol,string _logo,string _description,string _link1,string _link2,string _link3) payable returns (address)",
  "function buy(address _tokenAddr,uint256 _minToken) payable returns (uint256)",
  "function sell(address _tokenAddr,uint256 _tokenSold,uint256 _minToken) returns (uint256)",
  "function createFee() view returns (uint256)", "function initialNative() view returns (uint256)",
  "function pumpFee() view returns (uint256)", "function virtualAmount() view returns (uint256)",
  "function pumpReserve(address) view returns (uint256 native,uint256 token)",
  "function isGraduate(address) view returns (bool)",
  "function getAmountOut(uint256,uint256,uint256) pure returns (uint256)",
  "event Creation(address indexed creator,address tokenAddr,string logo,string description,string link1,string link2,string link3,uint256 createdTime)",
], signer);

// สร้างเหรียญ: (name, symbol, logo URL, description, link1, link2, link3)
const cost = (await lp.createFee()) + (await lp.initialNative()); // 0.1 KUB ตอนตรวจ
const args = ["Arcade Coin", "ARC", "https://your-game.vercel.app/coin.png", "Coin of my game", "https://your-game.vercel.app", "", ""];
await lp.createToken.staticCall(...args, { value: cost });
const rc = await (await lp.createToken(...args, { value: cost, ...(await legacy()) })).wait();
const token = rc.logs.map((l) => { try { return lp.interface.parseLog(l); } catch { return null; } })
  .find((e) => e?.name === "Creation").args.tokenAddr;

// ซื้อด้วย KUB: quote = getAmountOut(kubIn - fee, virtualAmount + reserve.native, reserve.token)
const kubIn = parseEther("1");
const fee = kubIn * (await lp.pumpFee()) / 10000n;
const r = await lp.pumpReserve(token);
const q = await lp.getAmountOut(kubIn - fee, (await lp.virtualAmount()) + r.native, r.token);
await lp.buy.staticCall(token, q * 98n / 100n, { value: kubIn });
await (await lp.buy(token, q * 98n / 100n, { value: kubIn, ...(await legacy()) })).wait();
// ขาย: token.approve(J_LAUNCH, amt) ก่อน แล้ว lp.sell(token, amt, minKubOut) ได้ KUB native กลับ
```

ตรวจแล้ว: signature ตรงกับ source ที่ verified และ tx สร้างเหรียญจริง (selector `0xbc95ef4a`, value 0.1 KUB), สูตร quote ตรงกับ `eth_call` บนเหรียญจริง `createToken` (value ต้องพอดี ไม่งั้น revert `insufficient creation cost`), `buy` และ `sell` ผ่านด้วย `staticCall` (state override) ผลตรงกับสูตร (11 ธ.ค. 2026) ยังไม่ได้ส่ง tx จริง

### D. tougue. Launch (เหรียญ + pool KUBLERX ใน tx เดียว)

ตรวจ on-chain: `CREATE_COST()` = 1 wei, `quoteToken()` = KKUB, มีการ launch จริงบน mainnet (พ.ย. 2026) Contract **ไม่ verified** บน KubScan
- Create function (selector `0x32fc2298`) รับ struct เดียว: name, symbol, imageUrl, totalSupply, openingMcap, curve, tickLower, feeRecipient, userSalt, buyAmount, minTokensOut, deadline และ `value` = `CREATE_COST + buyAmount` ลำดับ field ตรงกับ ABI ใน bundle ของหน้าเว็บ, decode/encode tx สร้างจริง 2 รายการ (รวมเหรียญ Pudding) ได้ตรงทุก byte และ `createToken` ผ่าน `eth_call` (value = 1 wei + buyAmount) เมื่อ 11 ธ.ค. 2026 (contract ยังไม่ verified) ผลลัพธ์คืน `(token, pool, lpTokenId, tokensOut)`
- หน้าเว็บกำหนด: supply 1M–1T, opening mcap 500–50,000 KUB, curve 0/1/2 = เข้า pool 97% / 75% / 50% และรูปโลโก้ต้องอัปโหลดผ่านเว็บของ tougue.
- **ทางที่ง่ายที่สุด: สร้างเหรียญในหน้าเว็บ https://launch.tougue.xyz** แล้วให้เกมอ่าน/เทรดเหรียญนั้นผ่าน KUBLERX (หัวข้อ 6–7) อ่านข้อมูลด้วย `tokenInfo(token)` ดู `defi-kap20-launchpad.md` B4

### Pudding: ตัวอย่างเหรียญจริงที่เปิดผ่านทาง D

เหรียญ **Pudding (PUDDING)** `0x4805EdB26a5358F8fDE3801bEDd76286759171E8` (18 decimals, supply 1B) เปิดผ่าน tougue. Launch (`imageUrl()` ชี้ไปที่ launch.tougue.xyz) และเทรดบน pool KUBLERX PUDDING/KKUB 0.3% `0xe5dcfd2f5265b367381a4f2000e4f936489dfe34` (ตรวจ `getPool` และ quote ผ่าน `eth_call` 11 ธ.ค. 2026) ใช้เป็นเหรียญตัวอย่างสำหรับทดสอบ swap / multi-hop บน KUBLERX ได้ (หัวข้อ 7D)

แอป Pudding (wallet / swap / earn) ยังไม่มี contract หรือ API สาธารณะสำหรับเปิดเหรียญที่ตรวจได้ `[UNVERIFIED]` ถ้าทีม Pudding ประกาศอะไรเพิ่มในวันงาน ให้ใช้ตามประกาศนั้น และตรวจ `eth_getCode` ก่อนใช้

## 11. Aggregator: swap ข้ามหลาย DEX

| | Address | หมายเหตุ |
| --- | --- | --- |
| Durian Aggregator Router (ค่าธรรมเนียม 0.20% หักจาก amountIn, หน้าเว็บอาจลดเป็น 0% ให้ผู้ถือบางกลุ่ม) | `0xB2B3d1cf3249E4762F32d65441B546f9088A69F7` | route ผ่าน KUBLERX, Junoswap V3, Udonswap ฯลฯ และ unwrap ผ่าน Unwrapper ให้ |
| PurrFlow Router (contract แบบเดียวกัน ค่าธรรมเนียม 0.60%) | `0x6cbBBef3783CA0EfF752A1855206Fa4A69453b8c` | ใช้ใน https://purrflow.xyz |

ABI (ทั้งสองตัว): `swapExactIn(uint256 amountIn, uint256 minOut, (uint8 kind, uint16 feeBps, address venue, address tokenIn, address tokenOut)[] route, uint256 deadline, address recipient, address referrer) payable` (selector `0x9296968e`) kind: 0 = V2, 1 = V3, 2 = WRAP, 3 = UNWRAP; `feeBps` = fee ของ pool / 100; route ≤ 4 hop; `minOut` ต้อง > 0 ใช้ KUB native ให้เริ่ม route ด้วย `{kind: 2, feeBps: 0, venue: ZeroAddress, tokenIn: ZeroAddress, tokenOut: KKUB}` อ่านจาก bundle durianfun.xyz และ tx จริง จำลองผ่าน `eth_call` แล้ว (ค่าธรรมเนียมวัดจากผลต่างกับ QuoterV2) แต่ contract ไม่ verified สำหรับเกมใน 1 วัน **ใช้ KUBLERX Router ตรง ๆ (หัวข้อ 7) ง่ายและแน่นอนกว่า** ถ้าอยากให้ผู้เล่นได้ราคาดีสุด ให้ลิงก์ไปหน้าเว็บ aggregator แทน

DEX อื่นบน KUB (มี code จริง): Udonswap V2 factory `0x18c7a4ca020a0c648976208df2e3ae1baa32e8d1` (มีคู่ KKUB/kUSDT `0xA7906787409c60e165Bf2E5Bd819F7A15c8ae265`), Diamond Finance V2 router `0xAb30a29168D792c5e6a54E4bcF1Aec926a3b20FA`

## 12. ใช้ USDT ในเกม (สรุป)

- address `0x21CdC3706B8C7B1836Df0E533Dd884069521350B`, **6 decimals** (`parseUnits(x, 6)`)
- ลำดับ: เช็คยอด → approve (reset เป็น 0 ก่อนถ้า allowance ค้าง) → จ่าย → รอยืนยัน → ค่อยปลดล็อกของในเกม
- contract เกมรับ USDT: ใช้ `SafeERC20.safeTransferFrom` เพราะ USDT ไม่คืนค่า bool
- ผู้เล่นมีแต่ KUB: swap KUB → USDT ได้ใน tx เดียว (หัวข้อ 7A)

## 13. ข้อผิดพลาดที่เจอบ่อย

| อาการ | สาเหตุ / วิธีแก้ |
| --- | --- |
| `only kyc address registered with phone number can withdraw` | เรียก `KKUB.withdraw` ตรง ๆ ให้ใช้ Unwrapper (หัวข้อ 4) |
| unwrap ผ่าน Unwrapper revert ("missing revert data") | ยังไม่ได้ `KKUB.approve(UNWRAPPER, amount)` หรือผู้รับเป็น contract ที่ `receive()` ใช้ gas เกิน 2,300 (รวม KUB Wallet) จ่ายเป็น KKUB แทน |
| Token → KUB ผ่าน `unwrapWETH9` revert บน mainnet (ผ่านบน testnet) | Router ไม่ได้ KYC ให้ swap เป็น KKUB เข้า wallet แล้ว unwrap เอง |
| USDT `approve` revert แบบไม่มีเหตุผล ("missing revert data") | allowance เดิมไม่ใช่ 0 ให้ `approve(spender, 0)` ก่อน |
| `staticCall` ของ USDT `approve` decode ไม่ได้ | ABI มี `returns (bool)` แต่ USDT ไม่คืนค่า ตัดออก |
| ส่ง tx ไป KUBLERX Router แล้ว revert ทันที | ใช้ ABI ของ SwapRouter02 (ไม่มี `deadline`) ต้องใช้ ABI ที่มี `deadline` ใน struct |
| ใช้ router ของ Uniswap/Junoswap กับ pool KUBLERX แล้ว revert | KUBLERX ใช้ `kublerxSwapCallback` ต้องใช้ KUBLERX Router |
| `STF` (safeTransferFrom failed) | ยังไม่ได้ approve หรือ approve น้อยกว่า `amountIn` |
| `Too little received` | ราคาขยับเกิน slippage ให้ quote ใหม่ |
| ตัวเลข USDT เพี้ยนล้านเท่า | USDT มี 6 decimals (kUSDT มี 18) |
| Quote revert `Unexpected error` | tier นั้นไม่มีสภาพคล่อง ลอง fee tier อื่น |
| tx error เรื่อง fee / gas | ส่งแบบ legacy `type: 0` + `gasPrice` จาก `getFeeData()` (หัวข้อ 5) |
| Durian.fun market revert `BCM__TradeOnKublerx` / `BCM__MarketGraduated` | เหรียญ graduate แล้ว ให้เทรดบน KUBLERX |
| HTTP 403 body `error code: 1006` | IP โดน RPC แบนเพราะยิงถี่ (ทุกทีมในงานใช้ IP เดียวกัน) poll ไม่ถี่กว่า 10–15 วินาที รวม read ด้วย Multicall3 ถ้าโดน 403/429 ให้หยุดรอ ดู `privy-kub.md` หัวข้อ "RPC limits" |
| KubScan API ตอบ 429 | จำกัดราว 1 request ต่อ 2–3 วินาทีต่อ IP ให้ cache ผล |
| `call revert exception` / ไม่มี code บน testnet | ใช้ address ของ mainnet บน testnet ใช้ชุด testnet ในหัวข้อ 1 |

> **ทดสอบก่อนส่งจริงเสมอ** ทุก write call ใน ethers v6 มี `.staticCall(...)` ให้จำลองฟรี ถ้า staticCall ผ่าน tx จริงก็จะผ่าน (ถ้าราคาไม่ขยับ)

## ลิงก์

- KUBLERX: https://www.kublerx.com
- Junoswap: https://junoswap.trade
- Durian.fun: https://durianfun.xyz
- tougue. Launch: https://launch.tougue.xyz
- KUB Scan: https://www.kubscan.com (API Blockscout v2: `https://www.kubscan.com/api/v2/...`)
- KUB Docs: https://docs.kubchain.com
- Bitkub contracts (KKUB, KAP): https://github.com/bitkub-blockchain/bkc-official-contracts



---

# File: https://builder-hub-three.vercel.app/kits/durian-entropy.md

# Durian Entropy: provably-fair randomness on KUB Chain

> **For AI coding agents.** Follow this guide to add on-chain randomness (loot drops, gacha pulls, dice, crits, coin flips) to a game on **KUB Chain mainnet (chain ID 96)** with **Durian Entropy** (https://entropy.durianfun.xyz). Ask the human for anything marked `YOUR_...`.

Durian Entropy is randomness-as-a-service on KUB. Your contract asks for a random number. A Durian keeper (or anyone, including the next player or the current player) settles the request a few seconds later, and your contract gets a callback with a 256-bit random number. The player signs **once**. Your contract pays a small fee that scales with gas.

**How it works:** it is **blockhash commit-reveal**, not a VRF. The result is `keccak256(future blockhash, id, requester, seed)`, where the blockhash comes from a block that did not exist when the request was made. Anyone can recompute it from chain data, so it is provably fair. A block producer can still bias a single block, so it is **not cryptographically unbiasable**. That is fine for game loot. For anything that pays out real money, read Rule 2 under Gotchas.

---

## 1. Addresses and config (KUB mainnet)

| | Value |
|---|---|
| Chain | KUB Mainnet, chain ID `96` (`0x60`), RPC `https://rpc.bitkubchain.io` (or `https://rpc.kubchain.io`) |
| `DurianEntropyV21` | `0xa32236611eC11980B1F15760eB3432f7e25EFdC8` ([KubScan, verified source](https://www.kubscan.com/address/0xa32236611eC11980B1F15760eB3432f7e25EFdC8?tab=contract)) |
| Keeper API | `POST https://keeper-v21.durianfun.xyz/reveal` (public, CORS open) |
| Live version | V2.1 (all files are `*V21`). "V2" in the guide's file name is the product line |
| Testnet deployment | **None.** No code at this address on KUB Testnet (25925), checked 2026-12-09, and the license forbids redeploying it |

> **Testing plan:** the rest of your game can run on testnet, but the entropy part cannot. Make the randomness
> call swappable: on testnet (and in Hardhat tests) use a local stand-in that calls your `_onRandomness` logic with a
> test value (section 7), and run the real Durian flow on **mainnet** with tiny amounts before the demo (a roll costs
> about 0.016 KUB).

**License:** the SDK is **proprietary** ("Proprietary - (c) 2026 Durian (durianfun). All rights reserved. Not open source"). You may use it only to integrate with the canonical deployment above. **Download** the files from the site. Do not copy them into a public repo you publish, and do not fork or redeploy the entropy contract. Ask the human whether their repo is public. `[UNVERIFIED]`: the exact license terms for hackathon repos (see https://entropy.durianfun.xyz/LICENSE).

## 2. Setup

Download these files from the site into `contracts/entropy/` (keep the names):

```bash
mkdir -p contracts/entropy/examples && cd contracts/entropy
for f in EntropyConsumerV21.sol IEntropyConsumer.sol DurianEntropyV21.sol EntropyLib.sol durian-entropy.js; do
  curl -fsSLO "https://entropy.durianfun.xyz/sdk/$f"
done
for f in CoinFlipHouseV21.sol RandomTierNFTV21.sol RouletteConsumerV21.sol; do
  curl -fsSL -o "examples/$f" "https://entropy.durianfun.xyz/sdk/examples/$f"
done
```

- `EntropyConsumerV21.sol`: the base contract you inherit. You write **one** function.
- `IEntropyConsumer.sol` and `DurianEntropyV21.sol`: needed to compile. **Never edit them.**
- `EntropyLib.sol`: optional helpers (`pick`, `digits`, `expand`).
- `durian-entropy.js`: frontend SDK (ethers v6). **There is no npm package.** Copy the file into your frontend.
- The examples import the base with `../`, so keep them in an `examples/` sub-folder.

Compiler settings (**required**): **solc `0.8.24`, optimizer 200 runs, `evmVersion: "istanbul"`**. KUB mainnet rejects `PUSH0` (checked 2026-12-09). KUB Testnet accepts it, so a testnet deploy does not prove the mainnet one works.

This is a **Hardhat 2** config: `npm install hardhat` now installs Hardhat 3 (ESM only, different config), so pin it:

```bash
npm install --save-dev hardhat@2 @nomicfoundation/hardhat-toolbox@5
```

```js
// hardhat.config.js (excerpt)
require("@nomicfoundation/hardhat-toolbox");
const accounts = process.env.DEPLOYER_KEY ? [process.env.DEPLOYER_KEY] : []; // never commit the key
module.exports = {
  solidity: { version: "0.8.24", settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "istanbul" } },
  networks: {
    hardhat: { hardfork: "istanbul" },                                          // local tests behave like mainnet
    kub: { url: "https://rpc.bitkubchain.io", chainId: 96, accounts },          // gas price read from the chain
  },
};
```

## 3. Minimal contract (Solidity)

Inherit `EntropyConsumerV21`, call `_roll(seed, cbGas)` to request, and implement `_onRandomness(id, rng)`. Adapted from the official guide:

```solidity
// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import "./entropy/EntropyConsumerV21.sol";
import "./entropy/EntropyLib.sol";

contract LootBox is EntropyConsumerV21 {
    using EntropyLib for uint256;

    uint32 constant CB_GAS = 150_000;              // gas forwarded to _onRandomness
    mapping(uint256 => address) public player;     // request id -> player
    mapping(uint256 => uint256) public lootOf;     // request id -> rolled item (0 = pending)
    event Rolled(uint256 indexed id, address indexed player);
    event Looted(uint256 indexed id, address indexed player, uint256 item);

    constructor(address entropy_) EntropyConsumerV21(entropy_) {}

    // The player signs ONCE here. The frontend over-funds with feeAndGas(); refund the surplus.
    function openBox() external payable returns (uint256 id) {
        uint256 f = entropy.fee(CB_GAS);
        require(msg.value >= f, "fee");
        id = _roll(keccak256(abi.encodePacked(msg.sender, block.number)), CB_GAS);
        player[id] = msg.sender;
        emit Rolled(id, msg.sender);
        if (msg.value > f) {
            (bool ok,) = msg.sender.call{value: msg.value - f}("");
            require(ok, "refund");
        }
    }

    // Called exactly once, later, when the request is revealed (keeper / next player / anyone).
    function _onRandomness(uint256 id, uint256 rng) internal override {
        uint256 roll = rng.pick(0, 100);            // 0..99, domain-separated draw #0
        uint256 item = roll < 1 ? 4 : roll < 10 ? 3 : roll < 40 ? 2 : 1; // 1% / 9% / 30% / 60%
        lootOf[id] = item;
        emit Looted(id, player[id], item);
        // keep this cheap: store state, emit events. No external .call payouts here.
    }
}
```

Deploy with the entropy address as the constructor argument:
`0xa32236611eC11980B1F15760eB3432f7e25EFdC8`.

**What the base gives you:** `_roll` pays `entropy.fee(cbGas)` and records `known[id]`. `onRandomness` accepts only `msg.sender == entropy`, and only ids you created, and delivers each id once. `settle(id)` is a public recovery function if the callback failed. `_tryReveal(id)` / `_trySeal(id)` are self-crank helpers. `claimEntropyBounty()` lets you reclaim bounties your contract earned by self-cranking.

**EntropyLib** (one reveal can produce many values):
- `rng.pick(salt, max)` gives a value in `[0, max)`. Use a different `salt` for each independent draw.
- `rng.digits(m)` gives `m` decimal digits (lottery number, m ≤ 77).
- `rng.expand(n)` gives `n` independent `uint256` values (n ≤ 256).

### Picking `cbGas`
| Your callback does | cbGas |
|---|---|
| Record a value (roulette pocket, loot id) | 80k–120k |
| Coin-flip payout via a pull ledger | 120k–180k |
| NFT `_safeMint` + storage | 180k–250k |

If it is too low, the callback fails (the failure is caught) and `settle(id)` recovers it in one extra transaction. If it is too high, you pay more, because the fee scales with cbGas. The maximum is 8,000,000.

## 4. Minimal frontend (ethers v6 + `durian-entropy.js`)

```js
import { BrowserProvider, Contract } from "ethers";
import { DurianEntropy } from "./durian-entropy.js";

const ENTROPY = "0xa32236611eC11980B1F15760eB3432f7e25EFdC8";
const CB_GAS = 150000;

const provider = new BrowserProvider(eip1193Provider); // from KUB Wallet / MetaMask / WalletConnect
const signer = await provider.getSigner();
const entropy = new DurianEntropy({
  address: ENTROPY,
  workerUrl: "https://keeper-v21.durianfun.xyz/reveal",
  provider,
});
const lootBox = new Contract(LOOTBOX_ADDRESS, LOOTBOX_ABI, signer);

// 1) Player signs ONE tx. Fund it with feeAndGas() (2x headroom, gasPrice NOT pinned), never the exact fee().
const receipt = await (await lootBox.openBox({ ...(await entropy.feeAndGas(CB_GAS)) })).wait();
const id = entropy.idFromReceipt(receipt); // parses the entropy `Requested` event

// Show a cosmetic "rolling" animation now. It must NOT decide the result.

// 2) Settle: pings the keeper (~6-9 s). If the keeper is silent, falls back to a player-signed seal+reveal.
await entropy.settle(id, { signer, onState: (s) => console.log("entropy:", s) });
// states: 'settling' -> ('fallback' -> 'sealing' -> 'revealing' ->) 'done'

// 3) Read the OUTCOME from YOUR contract, not from the raw rng that settle() returns.
const item = await lootBox.lootOf(id);
```

Frontend SDK methods: `fee(cb)` (display only), `feeAndGas(cb)` (use this to fund requests), `status(id)`, `results(id)`, `idFromReceipt(r)`, `pingWorker(id)`, `settle(id, {signer, onState, timeoutMs=45000, pollMs=4000})`, `userSettle(id, signer)`, `requestCallback(signer, {seed, consumer, cbGas})`, `withdrawable(addr)`, `reclaim(signer)`, and the `Status` enum.

## 5. Core contract functions (`DurianEntropyV21`)

| Function | Purpose |
|---|---|
| `request(bytes32 seed) → id` | Free request with no callback. You seal and reveal it yourself |
| `requestCallback(bytes32 seed, address consumer, uint32 cbGas) payable → id` | Pay the fee and get a callback (what `_roll` calls) |
| `fee(uint32 cbGas) → uint256` | bounty + protocol at the **current tx gas price** |
| `bounty(cbGas)` / `protocol(cbGas)` | Fee split |
| `seal(id)` / `sealBatch(ids)` | Store the blockhash. Must happen **within 256 blocks** of the request |
| `reveal(id) → rng` / `revealBatch(ids)` | Compute the result and fire the callback (any time after sealing) |
| `status(id)` | `0 NONE · 1 WAITING · 2 READY · 3 EXPIRED · 4 FULFILLED` |
| `results(id)` | Stored randomness (0 until revealed) |
| `withdraw()` | Withdraw credited bounties or surplus |

Lifecycle: `request → (next block mined) → WAITING → READY → seal within 256 blocks → reveal → FULFILLED`. If nobody seals within 256 blocks (about 13 minutes at 3 s blocks), the request becomes **EXPIRED** and the stake is forfeited.

Reverts: `too early`, `expired`, `no request`, `fee` (underpaid), `cbGas too high`.

## 6. Fees

`bounty = (bountyGas + cbGas) × max(tx.gasprice, minGasPrice)`, `protocol = bounty × protocolBps / 10000`, `fee = bounty + protocol`.
Live parameters: `bountyGas = 120000` and `protocolBps = 10000`, so **fee = 2 × bounty**.

| cbGas | Fee at 25 gwei (≈ KUB) | Fee at 30 gwei (≈ KUB, `eth_gasPrice` on 2026-12-09) |
|---|---|---|
| 150,000 | ≈ 0.0135 | ≈ 0.0162 |
| 200,000 | ≈ 0.016 (the figure on the site) | ≈ 0.0192 |

The bounty pays whoever reveals. The protocol share goes to the Durian treasury. The free path (`request` + `seal` + `reveal`, no callback) costs only gas, about 0.003 KUB. Measured gas: `requestCallback` ≈136k, `seal` ≈48k, `reveal` ≈83k (at cbGas 0). The fee numbers are computed from the formula. `minGasPrice` is 25 gwei (read on-chain 2026-12-09), so the fee follows the wallet's gas price above that: use `feeAndGas()`.

## 7. Testing locally (Hardhat)

You cannot request and reveal in the same block. In tests: deploy `DurianEntropyV21` (or a mock) and your consumer, call `openBox`, then mine at least 2 blocks with `await network.provider.send("hardhat_mine", ["0x2"])`, then `reveal(id)`. Assert on **your own** state or events. To test expiry, mine more than 256 blocks before sealing. `[UNVERIFIED]`: whether redeploying `DurianEntropyV21` locally for tests is allowed under the license.

### Testnet stand-in (testnet only, never on mainnet)

Durian Entropy has no testnet deployment. To test the rest of your game on KUB Testnet, use this honest stand-in
with the same rules (stake taken at request, result from a future blockhash, expiry gives the worst outcome, no
re-roll), then switch to `EntropyConsumerV21` for mainnet. Keep your game logic in one `_onRandomness(id, rng)` so the
switch is one line.

```solidity
// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// TESTNET ONLY. Not Durian, not audited. Replace with EntropyConsumerV21 before deploying to mainnet.
abstract contract TestnetRandomness {
    struct Req { address player; uint64 atBlock; bool done; }
    mapping(uint256 => Req) public reqs;
    uint256 public lastId;

    function _request(address player) internal returns (uint256 id) {
        id = ++lastId;
        reqs[id] = Req(player, uint64(block.number), false);
    }

    /// Anyone can settle (the player's next tx, or a "Reveal" button) from 2 blocks after the request.
    function settle(uint256 id) public {
        Req storage r = reqs[id];
        require(r.player != address(0) && !r.done, "bad id");
        require(block.number > r.atBlock + 1, "too early");
        r.done = true;
        bytes32 h = blockhash(r.atBlock + 1);  // zero after 256 blocks
        uint256 rng = h == bytes32(0) ? 0 : uint256(keccak256(abi.encodePacked(h, id, r.player)));
        _onRandomness(id, rng);                 // map rng == 0 to your lowest tier: expiry never helps the player
    }

    function _onRandomness(uint256 id, uint256 rng) internal virtual;
}
```

## 8. Gotchas

1. **Inherit `EntropyConsumerV21`. Never implement `IEntropyConsumer.onRandomness` yourself.** Anyone can call `requestCallback(seed, yourContract, cb)`. A hand-written callback would then run your mint or payout for an id you never created. The base contract blocks this.
2. **Money games: cap the total value per reveal block.** A block producer can bias one blockhash, which skews every bet that settles on that block. Track `committedAtBlock[block.number + 1] += stake` and require it to stay ≤ a small `perBlockCap`. In `CoinFlipHouseV21` this is an immutable constructor parameter. Choose a real value; do not copy a placeholder.
3. **Fund with `feeAndGas()`, never the exact `fee()`.** The fee is computed from `tx.gasprice` at execution. When a wallet raises the gas price, an exact fee reverts with `"fee"`. Over-fund, and refund the surplus in your consumer.
4. **Take the stake in the same transaction as `_roll`.** A losing player who refuses to settle then gains nothing.
5. **On expiry, forfeit. Never refund and re-roll** (that would let players grind for results).
6. **Never pay out with `.call` inside `_onRandomness`.** Credit `winnings[player]` and add a `claim()` (pull pattern).
7. **The animation is cosmetic.** The only source of truth is the callback / `results(id)`. Read the outcome from your contract's state or event.
8. **Always keep the user fallback.** `entropy.settle()` already includes it. Never rely on the keeper alone.
9. **Self-crank for a smoother experience:** in `openBox()`, call `_tryReveal(lastId)` before starting a new roll, so the next player settles the previous one for free. Reclaim bounties with `claimEntropyBounty()`. See `RandomTierNFTV21.sol`.
10. **Server-sponsored rolls:** if your backend calls `openBox()` for the player (so the player needs no KUB), the backend wallet is `msg.sender`. Store the real player address as a function argument.
11. **KUB Wallet players are smart accounts.** `msg.sender` is the account contract, so refunds with `.call` should work, but `[UNVERIFIED]` this was not tested. Use legacy (type-0) transactions on KUB mainnet. `entropy.settle()`'s fallback asks the player to send seal/reveal transactions, which KUB Wallet can do (only `eth_sendTransaction` is needed). See `kub-wallet-connect.md`.
12. **Don't hammer the RPC while waiting.** `settle()` polls every `pollMs` (default 4 s, up to 45 s). Settle one roll at a time and don't run other fast loops alongside; the public RPC bans IPs that poll too fast (HTTP 403, `error code: 1006`). See `privy-kub.md`, "RPC limits".
13. **Blocks are about 3 s.** Expect about 6–9 s from request to result through the keeper.

## 9. Links

- Site: https://entropy.durianfun.xyz
- Full SDK guide (Markdown): https://entropy.durianfun.xyz/DURIAN-ENTROPY-V2-SDK.md
- SDK files: https://entropy.durianfun.xyz/sdk/EntropyConsumerV21.sol · `/sdk/IEntropyConsumer.sol` · `/sdk/DurianEntropyV21.sol` · `/sdk/EntropyLib.sol` · `/sdk/durian-entropy.js`
- Examples: `/sdk/examples/CoinFlipHouseV21.sol` · `/sdk/examples/RandomTierNFTV21.sol` · `/sdk/examples/RouletteConsumerV21.sol`
- Contract on KubScan: https://www.kubscan.com/address/0xa32236611eC11980B1F15760eB3432f7e25EFdC8?tab=contract
- License: https://entropy.durianfun.xyz/LICENSE



---

# File: https://builder-hub-three.vercel.app/kits/kub-wallet-connect.md

# KUB Wallet: connect your dApp (WalletConnect v2 + EIP-6963)

> **For AI coding agents.** Follow this guide to let players connect the **KUB Wallet** mobile app to a web game on **KUB Chain mainnet (chain ID 96)**. Copy the code blocks as they are. Ask the human for anything marked `YOUR_...`.

KUB Wallet is the official wallet for KUB Chain, run by Bitkub Blockchain Technology. Players sign in with a phone number, email or social account, and there is no seed phrase. It runs on iOS and Android only. **Every KUB Wallet account is a smart account (account abstraction).** To your app it still looks like a normal EIP-1193 provider.

Your app can reach KUB Wallet in two ways. After the connection is made, both work the same way:

| Path | When | How |
|---|---|---|
| **EIP-6963 injected provider** | The page is open inside a KUB Wallet in-app browser, or a KUB Wallet provider is injected | Listen for `eip6963:announceProvider` and match `info.rdns === "com.kubwallet"` |
| **WalletConnect v2** | A normal desktop or mobile browser (the usual case at a hackathon) | Show a QR code on desktop or a deep link on mobile. The player approves in the KUB Wallet app |

Recommended logic: **try EIP-6963 first, then fall back to WalletConnect.**

> **Design your game around transactions, not message signatures.** Tested with a real KUB Wallet on 2026-12-09:
> - `eth_sendTransaction` works and is the safest path. Identify the player by the connected address and record
>   actions on-chain.
> - KUB Wallet does return `personal_sign` signatures, but they are **smart-account (ERC-1271) signatures**:
>   `ecrecover` gives a different, meaningless address every time. Only an on-chain `isValidSignature` check on
>   **chain 96** validates them (viem `publicClient.verifyMessage` does this).
> - **Privy's SIWE login rejects KUB Wallet signatures** ("Invalid SIWE message and/or signature"), and so will any
>   backend that only uses `ecrecover`. Do not build "Sign in with KUB Wallet" on Privy.
> - If a sign request is approved in the app but the dApp never gets a reply, another library (for example Privy)
>   is sharing the WalletConnect core. Give your provider its own `customStoragePrefix` (section 3).
> - **KUB Wallet does not offer KUB Testnet over WalletConnect.** The approved session listed `eip155:96`, `1`, `56`,
>   `42161` and `8453`, not `25925`. Test your game on testnet with MetaMask (or another EIP-6963 wallet), then test
>   the KUB Wallet path on mainnet with small amounts.

There is no separate "KUB Wallet SDK" npm package. You use the standard WalletConnect / Reown packages (`@walletconnect/ethereum-provider`, or `wagmi`'s `walletConnect` connector).

---

## 1. Network parameters

| | KUB Mainnet | KUB Testnet |
|---|---|---|
| Chain ID | `96` (`0x60`) | `25925` (`0x6545`) |
| RPC | `https://rpc.bitkubchain.io` (also `https://rpc.kubchain.io`) | `https://rpc-testnet.bitkubchain.io` |
| Currency | KUB (18 decimals) | tKUB (faucet: https://faucet.kubchain.com) |
| Gas | legacy only, `eth_gasPrice` 30 gwei on 2026-12-09 | EIP-1559 live, base fee 30 gwei: a legacy tx needs `gasPrice` ≥ 30 gwei |
| KUB Wallet over WalletConnect | yes | **no** (not in the approved session on 2026-12-09) |
| Explorer | `https://kubscan.com` | `https://testnet.kubscan.com` |
| WalletConnect CAIP-2 | `eip155:96` | `eip155:25925` |

Note: the official docs list the testnet RPC as `https://rpc-testnet.kubchain.io`, but that name did not resolve on 2026-12-02 or 2026-12-09. `rpc-testnet.bitkubchain.io` worked.

Recent `viem` versions include the chains as `bitkub` / `bitkubTestnet` in `viem/chains` (their explorer links point to the old `bkcscan.com` name). `defineChain` (shown below) works with every version.

## 2. Setup

1. Create a free project at **https://cloud.reown.com** (formerly WalletConnect Cloud) and copy its **Project ID**.
2. In the Reown dashboard, add every origin you serve from to the project's **allowed domains**, for example `http://localhost:3000` and `https://your-game.vercel.app`. A domain that is not on the list causes failed or untrusted pairings.
3. Put the ID in an env var. Never hard-code it in a committed file:
   ```bash
   # .env.local
   NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID=YOUR_PROJECT_ID
   ```
4. Install one of the following:
   ```bash
   # Option A: framework-free
   npm install @walletconnect/ethereum-provider ethers
   # Option B: React + wagmi
   npm install wagmi viem @tanstack/react-query
   ```

## 3. Minimal code, Option A: framework-free (vanilla TS / any game engine on the web)

```ts
// kub-wallet.ts
import { EthereumProvider } from "@walletconnect/ethereum-provider";
import { BrowserProvider } from "ethers";

// One network object, used everywhere below. Swap to KUB_TESTNET while you build with MetaMask
// (KUB Wallet itself only connects on mainnet).
const KUB_MAINNET = { id: 96, hex: "0x60", name: "KUB Mainnet", symbol: "KUB",
  rpc: "https://rpc.bitkubchain.io", explorer: "https://www.kubscan.com" };
const KUB_TESTNET = { id: 25925, hex: "0x6545", name: "KUB Testnet", symbol: "tKUB",
  rpc: "https://rpc-testnet.bitkubchain.io", explorer: "https://testnet.kubscan.com" };
export const NET = KUB_MAINNET;
const KUB_WALLET_RDNS = "com.kubwallet";

export interface EIP1193Provider {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
  on(event: string, listener: (...args: any[]) => void): void;
  removeListener(event: string, listener: (...args: any[]) => void): void;
}

// 1) EIP-6963: is KUB Wallet injected in this page?
export function getInjectedKubWallet(timeoutMs = 1000): Promise<EIP1193Provider | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    const handler = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (d?.info?.rdns === KUB_WALLET_RDNS) {
        clearTimeout(timer);
        window.removeEventListener("eip6963:announceProvider", handler);
        resolve(d.provider);
      }
    };
    const timer = setTimeout(() => {
      window.removeEventListener("eip6963:announceProvider", handler);
      resolve(null);
    }, timeoutMs);
    window.addEventListener("eip6963:announceProvider", handler); // add the listener FIRST
    window.dispatchEvent(new Event("eip6963:requestProvider"));     // THEN ask wallets to announce
  });
}

// 2) WalletConnect v2 fallback (QR on desktop, deep link on mobile)
export async function connectWalletConnect(): Promise<EIP1193Provider> {
  const provider = await EthereumProvider.init({
    projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID!, // YOUR_PROJECT_ID
    chains: [NET.id],
    showQrModal: true,                       // built-in Reown QR modal
    rpcMap: { [NET.id]: NET.rpc },           // reads go to the public RPC, not the wallet
    customStoragePrefix: "kubwallet",        // own storage: required if Privy or another WalletConnect lib is on the page
    metadata: {
      name: "My KUB Game",
      description: "AI Arcade game on KUB Chain",
      url: window.location.origin,           // must be an allowed domain in Reown Cloud
      icons: [`${window.location.origin}/icon-512.png`],
    },
  });
  // init() restores a saved session. Only pair again when none exists or it has expired.
  const s = provider.session;
  if (!s || s.expiry * 1000 < Date.now()) await provider.connect();
  return provider as unknown as EIP1193Provider;
}

// 3) One entry point
export async function connectKubWallet() {
  const raw = (await getInjectedKubWallet()) ?? (await connectWalletConnect());
  const [address] = (await raw.request({ method: "eth_requestAccounts" })) as string[];

  // Make sure the wallet is on the right KUB network
  const chainId = (await raw.request({ method: "eth_chainId" })) as string;
  if (parseInt(chainId, 16) !== NET.id) {
    try {
      await raw.request({ method: "wallet_switchEthereumChain", params: [{ chainId: NET.hex }] });
    } catch (err: any) {
      if (err?.code === 4902) {
        await raw.request({
          method: "wallet_addEthereumChain",
          params: [{
            chainId: NET.hex, chainName: NET.name,
            nativeCurrency: { name: NET.symbol, symbol: NET.symbol, decimals: 18 },
            rpcUrls: [NET.rpc], blockExplorerUrls: [NET.explorer],
          }],
        });
      } else throw err;
    }
  }

  raw.on("accountsChanged", (a: string[]) => { if (a.length === 0) location.reload(); });
  raw.on("chainChanged", () => location.reload());
  raw.on("disconnect", () => location.reload());

  const signer = await new BrowserProvider(raw as any).getSigner();
  return { raw, signer, address };
}
```

A contract call made with ethers v6:

```ts
import { Contract } from "ethers";
const { signer } = await connectKubWallet();
const game = new Contract(GAME_ADDRESS, GAME_ABI, signer);
const { gasPrice } = await signer.provider.getFeeData();
const tx = await game.play({ type: 0, gasPrice });   // legacy tx with the current gas price, see Gotchas
await tx.wait();                           // the player confirms in KUB Wallet; code 4001 = player declined
```

## 4. Minimal code, Option B: React + wagmi

```ts
// wagmi.ts
import { http, createConfig } from "wagmi";
import { walletConnect } from "wagmi/connectors";
import { defineChain } from "viem";

export const kubMainnet = defineChain({
  id: 96,
  name: "KUB Mainnet",
  nativeCurrency: { name: "KUB", symbol: "KUB", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.bitkubchain.io"] } },
  blockExplorers: { default: { name: "KubScan", url: "https://kubscan.com" } },
});

export const config = createConfig({
  chains: [kubMainnet],
  // multiInjectedProviderDiscovery is true by default, so an injected KUB Wallet appears as connector id "com.kubwallet"
  connectors: [
    walletConnect({
      projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID!, // YOUR_PROJECT_ID
      metadata: {
        name: "My KUB Game",
        description: "AI Arcade game on KUB Chain",
        url: "https://your-game.example",
        icons: ["https://your-game.example/icon-512.png"],
      },
      showQrModal: true,
    }),
  ],
  transports: { [kubMainnet.id]: http(undefined, { batch: true }) },
  pollingInterval: 12_000, // the public RPC bans IPs that poll too fast
});
```

```tsx
// ConnectButton.tsx (wrap the app in <WagmiProvider config={config}><QueryClientProvider client={qc}>)
import { useConnect } from "wagmi";

export function ConnectKubWallet() {
  const { connectors, connect } = useConnect();
  const injected = connectors.find((c) => c.id === "com.kubwallet");
  const wc = connectors.find((c) => c.id === "walletConnect");
  return (
    <button onClick={() => connect({ connector: injected ?? wc!, chainId: 96 })}>
      Connect KUB Wallet
    </button>
  );
}
```

Write call (legacy tx):

```ts
import { usePublicClient, useWriteContract } from "wagmi";
const publicClient = usePublicClient();
const { writeContractAsync } = useWriteContract();
// inside a click handler:
const gasPrice = await publicClient!.getGasPrice(); // never hard-code it
await writeContractAsync({ address: GAME_ADDRESS, abi: gameAbi, functionName: "play", type: "legacy", gasPrice });
```

For testnet, add a second `defineChain` with id `25925` and RPC `https://rpc-testnet.bitkubchain.io` to `chains` and `transports`.
The KUB Wallet button only works on mainnet; on testnet use an injected wallet such as MetaMask.

## 5. Fewer approvals (every KUB Wallet tx is a trip to the phone)

With an external wallet, each transaction means: switch to the app, approve, switch back. Design for few of them:

- **Batch results.** Let the player play several rounds off-chain and submit them in one call
  (for example `settleRuns(runs, wins)` every 5 runs) instead of one tx per round. Validate the batch in the contract.
- **Skip approve + transferFrom for your own token.** If your game contract mints the reward token, give it a
  game-only `burnFrom` (see `defi-kap20-launchpad.md`, A3b), so spending tokens in the game is one tx, not two.
- **One tx in flight at a time.** Keep a small queue: send the next tx only after the previous one is mined (avoids
  nonce clashes), update the UI optimistically, and roll it back if the tx fails or the player declines (`4001`).
- **Value-moving actions get their own clear button** ("Post score (0.01 KUB)"), so the wallet prompt never surprises the player.
- Players who sign in with Privy (`privy-kub.md`) can use the same queue with no popups at all.

## 6. Gotchas (read these before you debug)

1. **Use legacy (type-0) transactions on KUB mainnet.** Mainnet blocks have **no `baseFeePerGas`** (checked 2026-12-09), but the RPC still answers `eth_maxPriorityFeePerGas`, which can lead a library or wallet to build EIP-1559 (type-2) transactions that get rejected. Pass `type: 0` (ethers) or `type: "legacy"` (viem/wagmi) with `gasPrice` read from the chain. **Do not hard-code 25 gwei:** `eth_gasPrice` was 30 gwei on both chains on 2026-12-09, and testnet (which already has the "Zurich" fork with EIP-1559, base fee 30 gwei) rejects a 25 gwei tx.
2. **Compile contracts with `evmVersion: "istanbul"`.** KUB mainnet rejects `PUSH0`, `MCOPY`, `TSTORE` and `BASEFEE` (checked 2026-12-09), so the default solc ≥0.8.20 output fails with `invalid opcode: opcode 0x5f not defined`. **Testnet accepts all of them**, so a testnet deploy does not prove the mainnet deploy will work.
3. **Smart accounts mean signatures are ERC-1271.** KUB Wallet returns a 65-byte smart-account signature; `ecrecover` gives a random address. Verify with viem's `publicClient.verifyMessage({ address, message, signature })` on a **chain-96** client, which calls the account's `isValidSignature`. Privy SIWE login rejects these signatures. Prefer a design that needs only `eth_sendTransaction` (see the box at the top).
4. **The player's address is a contract (AA account).** `msg.sender` is the smart-account address. Do not add `require(tx.origin == msg.sender)` "no contracts" checks, because they block KUB Wallet users.
5. **Using Privy (or any other WalletConnect library) on the same page? Add `customStoragePrefix`** to `EthereumProvider.init`. Without it the provider silently reuses the other library's WalletConnect core: KUB Wallet shows and approves the request, but the reply never reaches your dApp. Also always set `rpcMap` (vanilla) or `transports` (wagmi): without them, reads before connecting fail or get routed through the wallet or Reown's RPC.
5b. **Public RPC rate limits.** Heavy polling gets your IP banned: HTTP `403` with body `error code: 1006`. At the venue everyone shares one IP. Poll every 10–15 s (`pollingInterval: 12_000` in wagmi/viem), batch reads (Multicall3 or `http(url, { batch: true })`), and back off on 403/429. Mainnet fallback: `https://rpc.kubchain.io`. Full list in `privy-kub.md`, "RPC limits".
6. **Stale pairing ("QR scans but nothing happens" / "QR Code Already Used").** Call `provider.disconnect()`, clear the `wc@2*` keys from storage, re-init, and show a fresh QR. A WalletConnect URI can be used only once.
7. **Mobile return trip.** Phone flow: tap Connect, the KUB Wallet app opens, the player approves, then switches back to the browser manually. iOS suspends the relay socket while the browser is in the background, so wait a few seconds after the page becomes visible before showing a new QR. Every transaction needs another switch to the app. Keep the number of required transactions low (batch actions, or use a server for non-value moves).
8. **Deep links (custom QR UI only, for `showQrModal: false`).** Native `kubwallet://wc?uri=<encodeURIComponent(wcUri)>`, universal `https://applink.kubwallet.com/wc?uri=<...>`. Only put a validated `wc:...@2?...` URI into these links. The KUB Wallet WalletConnect explorer listing ID is `014d1c4aaa277b04791ac27433485d1440a6aabbcb6b8228719ed1574eac4472` and lists `eip155:1`, `eip155:25925` and `eip155:96`. Both come from a working integration (2026-10-09), not from the official docs.
9. **In-app browser `[UNVERIFIED]`.** Use WalletConnect as the primary connection. Per the official docs, KUB Wallet's in-app browser also injects an EIP-6963 provider, so support both paths.
10. **Identify KUB Wallet by `rdns === "com.kubwallet"`.** Never match by name or `window.ethereum`, because some wallets set `isMetaMask` too.
11. **Error code `4001` means the player declined.** Show a friendly message, not a crash screen.
12. **CSP.** If you set a Content-Security-Policy, allow `connect-src wss://relay.walletconnect.org` and `frame-src https://verify.walletconnect.org`. With the built-in modal (`showQrModal: true`) Reown also loads extra assets, so test the deployed build.
13. **Players need KUB for gas.** The KUB Wallet in-app gas fee schedule (https://kubwallet.com/gas-fee) covers in-wallet transfers only. Your dApp's transactions cost normal KUB gas (a plain transfer is about 0.00063 KUB at 30 gwei). On testnet, use free tKUB from https://faucet.kubchain.com.
14. **Unity games:** use **Reown AppKit for Unity** (https://docs.reown.com/appkit/unity, https://github.com/reown-com/reown-dotnet) with the same Project ID and chain `eip155:96`. `[UNVERIFIED]`: not tested against KUB Wallet.

## 7. Checklist

- [ ] `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` set, and the deploy origin plus localhost added to allowed domains in Reown Cloud
- [ ] Chain 96 in `chains` and in `rpcMap` / `transports`
- [ ] EIP-6963 listener for `com.kubwallet`, with WalletConnect as the fallback
- [ ] Switch-chain flow (`4902` → `wallet_addEthereumChain`)
- [ ] `accountsChanged` / `chainChanged` / `disconnect` handled
- [ ] All writes sent as legacy tx, contracts built with `evmVersion: istanbul`
- [ ] Signature checks use ERC-1271-aware verification (or, better, no message signing at all)
- [ ] `customStoragePrefix` set if Privy or another WalletConnect library is on the same page
- [ ] Tested on testnet with MetaMask, then the KUB Wallet path on mainnet (KUB Wallet has no testnet over WalletConnect)

## 8. Links

- KUB Wallet integration docs (official): https://bitkub-blockchain.gitbook.io/kub-wallet/kub-wallet-integration/integrating-kub-wallet
  - WalletConnect v2: `.../integrating-kub-wallet/walletconnect-v2`
  - EIP-6963: `.../integrating-kub-wallet/eip-6963-injected-provider`
  - Using the provider / troubleshooting: `.../integrating-kub-wallet/using-the-provider`
  - Machine-readable index: https://bitkub-blockchain.gitbook.io/kub-wallet/llms.txt
  - Docs MCP server: https://bitkub-blockchain.gitbook.io/kub-wallet/~gitbook/mcp
- KUB Chain docs: https://docs.kubchain.com (MCP: `https://docs.kubchain.com/~gitbook/mcp`)
- Reown Cloud (Project ID): https://cloud.reown.com
- WalletConnect docs: https://docs.walletconnect.network/
- Testnet faucet: https://faucet.kubchain.com
- App: https://kubwallet.com · iOS https://apps.apple.com/th/app/kub-wallet/id6444399387 · Android https://play.google.com/store/apps/details?id=com.bbt.bitkubnext



---

# File: https://builder-hub-three.vercel.app/kits/kublerx-swap.md

# Wrap, Unwrap, Swap และ Liquidity บน KUB Chain ด้วย KUBLERX

> **สำหรับ AI coding agent และผู้เข้าร่วม Hackathon** แปลง KUB เป็น KKUB และกลับ, เช็คราคา, swap และเพิ่มสภาพคล่องผ่าน **KUBLERX** (DEX บน KUB Chain, fork ของ Uniswap V3)
> ตัวอย่างโค้ดใช้ ethers v6 · KUB Mainnet (chainId 96)
> ตรวจกับ mainnet เมื่อ 3 ธ.ค. 2026 และตรวจซ้ำ 11 ธ.ค. 2026: ทุก address มี contract จริง, Router / QuoterV2 / Position Manager ชี้ไปที่ KKUB (`WETH9()`) และ KUBLERX Factory (`factory()`), quote KKUB → USDT ใช้ได้จริง

> **มีฉบับรวมใหม่:** [`defi-master.md`](defi-master.md) รวมทุกอย่างในไฟล์นี้ + Junoswap, Durian.fun V5 และการเปิดเหรียญ (อัปเดต 11 ธ.ค. 2026) ไฟล์นี้ยังใช้ได้และแก้จุดผิดแล้ว

**อยากกดใช้เองก่อนเขียนโค้ด?** เปิด **https://www.kublerx.com** → เชื่อม wallet (KUB Mainnet) → ใช้หน้า Swap หรือ Pool ได้เลย

---

## 1. เครือข่ายและ Contract

| | |
| --- | --- |
| Chain ID | `96` |
| RPC | `https://rpc.bitkubchain.io` |
| Explorer | https://www.kubscan.com |
| Native coin | KUB (18 decimals) ใช้จ่ายค่า gas |

### Contract ที่ต้องใช้

| Contract | Address | ใช้ทำอะไร |
| --- | --- | --- |
| KKUB (Wrapped KUB) | `0x67eBD850304c70d983B2d1b93ea79c7CD6c3F6b5` | Wrap ด้วย `deposit()` |
| KKUB Unwrapper | `0xff76DD8086428EBC4Ed1b14B0e56E95eDc46a315` | Unwrap KKUB เป็น KUB (ไม่ต้อง KYC) |
| KUBLERX V3 Factory | `0xD679d310008A2595B8d3DeB83bb93EB23F9b0942` | หา pool ด้วย `getPool` |
| KUBLERX SwapRouter | `0x6A37687F06780ee8B1b8634b7f7c053cCc58672a` | Swap (`exactInputSingle`, `exactInput`) |
| KUBLERX QuoterV2 | `0x63661462C66f13eD121f394Dc57726c1c33672de` | เช็คราคาก่อน swap |
| KUBLERX Position Manager (NFT) | `0xA8fa5d2774f850Fba2bC572e38b1dB340233e837` | เพิ่ม/ถอนสภาพคล่อง |

### Token ตัวอย่าง

| Token | Address | Decimals |
| --- | --- | --- |
| USDT (bridged) | `0x21CdC3706B8C7B1836Df0E533Dd884069521350B` | **6** |
| KKUB | `0x67eBD850304c70d983B2d1b93ea79c7CD6c3F6b5` | 18 |

> USDT ตัวนี้มี **6 decimals** ส่วน kUSDT (Bitkub peg) เป็นคนละตัวและมี 18 decimals เช็ค address ทุกครั้งบน KUB Scan

### KUB Testnet (chainId 25925) — address คนละชุดกับ mainnet

address ข้างบน **ใช้ได้เฉพาะ mainnet** บน testnet ไม่มี code ที่ address เหล่านั้นเลย (ตรวจ 9 ธ.ค. 2026) KUBLERX มีชุดแยกบน testnet ซึ่ง verify แล้วบน testnet.kubscan.com และ ABI เหมือน mainnet (SwapRouter ตัวแรกที่มี `deadline`, QuoterV2):

| Contract (testnet) | Address |
| --- | --- |
| KublerxV3Factory | `0xBeF5727a0B7e1F4EA92b876A7b053E11105A8e2f` |
| SwapRouter (ตัวที่หน้าเว็บ kublerx.com ใช้) | `0xC40D6c0655bb11187B5791d26D3A2a38428322cb` |
| KKUB testnet (Router นี้ wrap เป็นตัวนี้, `kycsLevel()` = 1 เหมือน mainnet) | `0x1de8A5c87d421f53eE4ae398cc766e62E88e9518` |
| Position Manager (NFT, ใช้ WKUB) | `0x7e29a3a4c23D1E321793DCa643533384ac8a713E` |
| QuoterV2 (ใช้ WKUB) | `0xED05F8a96c7d35f2Ff64761905Fe816d2bCd247d` |
| WKUB (WETH9 ธรรมดา) | `0x1458609c960aeaba1f41e4a34d4240da19a5a36b` |

- Router / KKUB / Position Manager มาจาก config ในหน้าเว็บ kublerx.com (chain 25925) เช็ค `factory()` / `WETH9()` แล้ว 11 ธ.ค. 2026 testnet มี wrapped KUB 2 ตัว ใช้ token ให้ตรงกับ pool (รายละเอียดใน `defi-master.md` หัวข้อ 1)
- Router ตัวเดิมในคู่มือนี้ `0xe75f9Aff7Cd1aB2913cd6EC6B2e9F243fE7423bD` (ใช้ WKUB) ยังมี code และใช้ได้กับ pool ที่เป็น WKUB
- RPC `https://rpc-testnet.bitkubchain.io`, explorer https://testnet.kubscan.com, ขอ tKUB ฟรีที่ https://faucet.kubchain.com
- **ไม่มี pool WKUB/USDT บน testnet** (ตรวจ 9 ธ.ค.) ถ้าจะทดสอบ swap ให้ deploy token ของเกม (ดู `defi-kap20-launchpad.md`) แล้วสร้าง pool WKUB/token ของคุณเองผ่าน Position Manager
- ไม่มี Unwrapper บน testnet: WKUB เป็น WETH9 ธรรมดา (verified, `withdraw()` ไม่ติด KYC) **กับดัก:** `unwrapWETH9` ของ Router และ `withdraw()` ตรง ๆ ใช้ได้บน testnet แต่ **revert บน mainnet** ให้เขียน flow แบบ mainnet (หัวข้อ 4 และ 7C) ตั้งแต่แรก
- โค้ดในคู่มือนี้ใช้ได้กับ testnet เลย แค่เปลี่ยน address, RPC และ chainId

## 2. KUB กับ KKUB ต่างกันยังไง

KUB เป็น native coin (เหมือน ETH บน Ethereum) ส่วน KKUB คือ KUB ที่ห่อเป็น token (เหมือน WETH) อัตรา 1:1 เสมอ Pool บน KUBLERX ทุกตัวเทรดด้วย **KKUB** ไม่ใช่ KUB โดยตรง

```
KUB   --deposit()-->  KKUB  --swap บน KUBLERX-->  Token
Token --swap-->       KKUB  --Unwrapper.withdraw()-->  KUB
```

> **ห้ามเรียก `KKUB.withdraw()` ตรง ๆ** KKUB ยอมให้ withdraw เฉพาะ address ที่มี Bitkub KYC level มากกว่า `KKUB.kycsLevel()` (ตอนนี้ = 1 จึงต้อง ≥ 2) wallet และ contract ทั่วไปจะ revert ด้วย `"only kyc address registered with phone number can withdraw"` ให้ใช้ **Unwrapper** แทน (Unwrapper ผ่าน KYC ไว้แล้ว ใครก็ใช้ได้)

## 3. Wrap KUB → KKUB

เรียก `deposit()` พร้อมส่ง KUB เป็น `value` จะได้ KKUB จำนวนเท่ากันทันที (จาก wallet ปกติ โอน KUB เข้า address ของ KKUB ตรง ๆ ก็ได้ผลเหมือนกัน เพราะ `receive()` เรียก `deposit()` แต่จาก smart contract ให้เรียก `deposit{value: x}()` ตรง ๆ เพราะ `transfer()` ให้ gas ไม่พอ)

```js
const kkub = new Contract(KKUB, ["function deposit() payable"], signer);
await (await kkub.deposit({ value: parseEther("1") })).wait(); // 1 KUB → 1 KKUB
```

## 4. Unwrap KKUB → KUB

1. `KKUB.approve(UNWRAPPER, amount)` อนุญาตให้ Unwrapper ดึง KKUB
2. `UNWRAPPER.withdraw(amount)` Unwrapper แปลงแล้วส่ง KUB กลับเข้า wallet ของผู้เรียก

```js
const kkub = new Contract(KKUB, ["function approve(address,uint256) returns (bool)"], signer);
const unwrapper = new Contract(UNWRAPPER, ["function withdraw(uint256 amount)"], signer);
const amount = parseEther("1");
await (await kkub.approve(UNWRAPPER, amount)).wait();
await (await unwrapper.withdraw(amount)).wait(); // 1 KKUB → 1 KUB
```

> **ถ้าผู้เรียกเป็น smart contract** Unwrapper ส่ง KUB คืนด้วย `transfer()` ซึ่งให้ gas แค่ 2,300 ถ้า contract (หรือ smart wallet) ของคุณมี `receive()` ที่ทำงานมากกว่านั้น tx จะ revert ทดสอบด้วย `staticCall` ก่อนเสมอ ส่วน wallet ปกติ (EOA เช่น MetaMask) ใช้ได้ไม่มีปัญหา
> Unwrapper ส่ง `address(this).balance` ทั้งหมด ให้ contract นับยอดจากส่วนต่าง balance ก่อน/หลัง
> **ผู้เล่นที่ใช้ KUB Wallet เป็น smart account (proxy) ทุกคน** unwrap เข้า KUB Wallet ตรง ๆ **revert** (ยืนยันด้วย `eth_call` 11 ธ.ค. 2026) ให้ `staticCall` ด้วย address ของผู้เล่นก่อน ถ้าไม่ผ่าน ให้เกมจ่ายเป็น KKUB หรือ token แทน KUB

## 5. หา Pool บน KUBLERX

แต่ละคู่ token มีได้หลาย pool ตาม fee tier: `100` (0.01%), `500` (0.05%), `3000` (0.3%), `10000` (1%) ถ้าได้ `0x000…0` แปลว่าไม่มี pool ที่ fee นั้น

```js
const factory = new Contract(FACTORY, ["function getPool(address,address,uint24) view returns (address)"], provider);
for (const fee of [100, 500, 3000, 10000]) {
  console.log(fee, await factory.getPool(KKUB, USDT, fee));
}
// KKUB/USDT มี pool ครบ 4 tier แต่สภาพคล่องต่างกันมาก
```

มี pool ไม่ได้แปลว่ามีสภาพคล่อง ให้ quote ทุก tier แล้วเลือกตัวที่ได้ผลดีที่สุด (ตอนตรวจ มีแค่ tier 500 ที่ quote ได้)

## 6. เช็คราคาด้วย QuoterV2

QuoterV2 จำลองการ swap แล้วบอกว่าจะได้เท่าไหร่ เรียกด้วย `staticCall` (ไม่เสีย gas ไม่ส่ง tx) และใช้ address ของ KKUB แทน KUB เสมอ

```js
const quoter = new Contract(QUOTER, [
  "function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96)) returns (uint256 amountOut,uint160,uint32,uint256)",
  "function quoteExactInput(bytes path,uint256 amountIn) returns (uint256 amountOut,uint160[],uint32[],uint256)",
], provider);

const [out] = await quoter.quoteExactInputSingle.staticCall({
  tokenIn: KKUB, tokenOut: USDT, amountIn: parseEther("1"), fee: 500, sqrtPriceLimitX96: 0,
});
console.log(formatUnits(out, 6), "USDT"); // USDT มี 6 decimals
```

## 7. Swap บน KUBLERX

SwapRouter ของ KUBLERX เป็นรุ่น Uniswap V3 **SwapRouter ตัวแรก** ซึ่ง `deadline` อยู่ใน struct (ต่างจาก SwapRouter02) ตั้ง `amountOutMinimum` จาก quote ลบ slippage เสมอ อย่าใส่ 0 บน mainnet

### A. KUB → Token (ส่ง KUB ไปได้เลย)

ใส่ `tokenIn: KKUB` แล้วส่ง KUB เป็น `value` Router จะ wrap ให้เอง ไม่ต้อง approve

```js
const router = new Contract(ROUTER, [
  "function exactInputSingle((address tokenIn,address tokenOut,uint24 fee,address recipient,uint256 deadline,uint256 amountIn,uint256 amountOutMinimum,uint160 sqrtPriceLimitX96)) payable returns (uint256)",
  "function exactInput((bytes path,address recipient,uint256 deadline,uint256 amountIn,uint256 amountOutMinimum)) payable returns (uint256)",
], signer);

const amountIn = parseEther("1");
const [quotedOut] = await quoter.quoteExactInputSingle.staticCall({ tokenIn: KKUB, tokenOut: USDT, amountIn, fee: 500, sqrtPriceLimitX96: 0 }); // หัวข้อ 6
const minOut = quotedOut * 995n / 1000n;              // slippage 0.5%
const deadline = Math.floor(Date.now() / 1000) + 600; // 10 นาที

await (await router.exactInputSingle({
  tokenIn: KKUB, tokenOut: USDT, fee: 500, recipient: me, deadline,
  amountIn, amountOutMinimum: minOut, sqrtPriceLimitX96: 0,
}, { value: amountIn })).wait();
```

### B. Token → Token

approve ให้ Router ก่อน แล้วเรียกแบบเดียวกันโดยไม่ส่ง `value`

> **กับดัก USDT:** `approve` จะ revert ถ้า allowance เดิมไม่ใช่ 0 (ให้ `approve(ROUTER, 0)` ก่อน) และ USDT ไม่คืนค่า bool จาก `approve`/`transfer` (ใน Solidity ใช้ `SafeERC20`) ดูโค้ดเต็มใน `defi-master.md` หัวข้อ 7B

```js
const usdt = new Contract(USDT, ["function allowance(address,address) view returns (uint256)", "function approve(address,uint256)"], signer);
const usdtIn = parseUnits("1", 6); // USDT มี 6 decimals
if ((await usdt.allowance(me, ROUTER)) > 0n) await (await usdt.approve(ROUTER, 0)).wait();
await (await usdt.approve(ROUTER, usdtIn)).wait();
const [kkubOut] = await quoter.quoteExactInputSingle.staticCall({ tokenIn: USDT, tokenOut: KKUB, amountIn: usdtIn, fee: 500, sqrtPriceLimitX96: 0 });
await (await router.exactInputSingle({
  tokenIn: USDT, tokenOut: KKUB, fee: 500, recipient: me, deadline,
  amountIn: usdtIn, amountOutMinimum: kkubOut * 995n / 1000n, sqrtPriceLimitX96: 0,
})).wait();
```

### C. Token → KUB

swap เป็น KKUB โดยตั้ง `recipient` เป็น wallet ตัวเอง แล้ว unwrap ผ่าน Unwrapper (หัวข้อ 4)

> **อย่าใช้ `unwrapWETH9` ของ Router** Uniswap ปกติใช้ `multicall([exactInputSingle(recipient = router), unwrapWETH9])` แต่บน KUB Chain จะ revert เพราะ Router ไม่ได้ KYC กับ KKUB ต้อง swap เป็น KKUB เข้า wallet แล้ว unwrap ผ่าน Unwrapper เอง (2 tx)

### D. Multi-hop (เช่น USDT → KKUB → token ของเกม)

เข้ารหัส path เป็น `token, fee, token, fee, token` แล้วใช้ `exactInput` (quote ด้วย `quoteExactInput` และ path เดียวกัน) ก่อนใช้ให้เช็คว่ามี pool `KKUB/GAME_TOKEN` ที่ fee นั้นจริง (หัวข้อ 5)

```js
const GAME_TOKEN = "0xYourGameToken";
const path = solidityPacked(
  ["address", "uint24", "address", "uint24", "address"],
  [USDT, 500, KKUB, 3000, GAME_TOKEN],
);
const [quoted] = await quoter.quoteExactInput.staticCall(path, parseUnits("1", 6));
await (await router.exactInput({
  path, recipient: me, deadline, amountIn: parseUnits("1", 6), amountOutMinimum: quoted * 99n / 100n,
})).wait();
```

## 8. เพิ่มสภาพคล่อง (Liquidity)

**ง่ายที่สุด: ใช้แอป** เปิด https://www.kublerx.com → เชื่อม wallet → หน้า Pool → เลือกคู่ token (เช่น KKUB กับ token ของเกม), fee tier และช่วงราคา → approve แล้วยืนยัน จะได้ NFT ของตำแหน่งสภาพคล่อง

**ผ่านโค้ด** ใช้ KUBLERX Position Manager (`0xA8fa5d2774f850Fba2bC572e38b1dB340233e837`) ตาม flow ของ Uniswap V3 `NonfungiblePositionManager`: `createAndInitializePoolIfNecessary` (ถ้ายังไม่มี pool) แล้ว `mint` พร้อมช่วงราคา (`tickLower`, `tickUpper`)
`[UNVERIFIED]` ยืนยันแล้วเฉพาะว่า `WETH9()` และ `factory()` ของ Position Manager ชี้ถูกตัว ยังไม่ได้ทดสอบ `mint` บน mainnet ให้อ่าน contract บน KUB Scan และ `staticCall` ก่อนส่งจริง

- token ต้อง approve ให้ Position Manager ทั้งสองฝั่ง
- tick ต้องหารด้วย tick spacing ของ fee tier ลงตัว (Uniswap V3: 1 / 10 / 60 / 200 สำหรับ 100 / 500 / 3000 / 10000)
- pool ใหม่ที่สภาพคล่องน้อย ราคาจะขยับแรง และ bot ซื้อขายได้ทันทีที่เปิด

## 9. โค้ดตัวอย่างครบชุด (อ่านอย่างเดียว)

สคริปต์ Node.js (ESM) ไม่ส่ง tx: หา pool, quote ทุก tier, และจำลอง swap KUB → USDT ด้วย `staticCall`
ติดตั้ง `npm i ethers@6` แล้วรัน `node quote.mjs` เมื่อพร้อมส่งจริงให้ใช้ signer และตัด `.staticCall` ออก

```js
// quote.mjs
import { JsonRpcProvider, Contract, parseEther, formatUnits } from "ethers";

const provider = new JsonRpcProvider("https://rpc.bitkubchain.io", 96);
const KKUB    = "0x67eBD850304c70d983B2d1b93ea79c7CD6c3F6b5";
const USDT    = "0x21CdC3706B8C7B1836Df0E533Dd884069521350B";
const FACTORY = "0xD679d310008A2595B8d3DeB83bb93EB23F9b0942";
const ROUTER  = "0x6A37687F06780ee8B1b8634b7f7c053cCc58672a";
const QUOTER  = "0x63661462C66f13eD121f394Dc57726c1c33672de";
const me      = "0xYourWalletAddress"; // ต้องมี KUB พอสำหรับ amountIn ไม่งั้น simulate ไม่ผ่าน

const factory = new Contract(FACTORY, ["function getPool(address,address,uint24) view returns (address)"], provider);
const quoter = new Contract(QUOTER, ["function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96)) returns (uint256 amountOut,uint160,uint32,uint256)"], provider);
const router = new Contract(ROUTER, ["function exactInputSingle((address tokenIn,address tokenOut,uint24 fee,address recipient,uint256 deadline,uint256 amountIn,uint256 amountOutMinimum,uint160 sqrtPriceLimitX96)) payable returns (uint256)"], provider);

const amountIn = parseEther("1");
let best = { fee: 0, out: 0n };
for (const fee of [100, 500, 3000, 10000]) {
  const pool = await factory.getPool(KKUB, USDT, fee);
  if (pool === "0x0000000000000000000000000000000000000000") continue;
  try {
    const [out] = await quoter.quoteExactInputSingle.staticCall({ tokenIn: KKUB, tokenOut: USDT, amountIn, fee, sqrtPriceLimitX96: 0 });
    console.log(`fee ${fee}: ${formatUnits(out, 6)} USDT`);
    if (out > best.out) best = { fee, out };
  } catch { console.log(`fee ${fee}: no liquidity`); }
}

const deadline = Math.floor(Date.now() / 1000) + 600;
const got = await router.exactInputSingle.staticCall({
  tokenIn: KKUB, tokenOut: USDT, fee: best.fee, recipient: me, deadline,
  amountIn, amountOutMinimum: best.out * 995n / 1000n, sqrtPriceLimitX96: 0,
}, { value: amountIn, from: me });
console.log("simulated swap:", formatUnits(got, 6), "USDT at fee", best.fee);
```

## 10. ข้อผิดพลาดที่เจอบ่อย

| อาการ | สาเหตุ / วิธีแก้ |
| --- | --- |
| `only kyc address registered with phone number can withdraw` | เรียก `KKUB.withdraw` ตรง ๆ ให้ใช้ Unwrapper |
| Token → KUB ผ่าน `unwrapWETH9` revert | Router ไม่ได้ KYC ให้ swap เป็น KKUB เข้า wallet แล้ว unwrap เอง |
| ส่ง tx ไป Router แล้ว revert ทันที | ใช้ ABI ของ SwapRouter02 (ไม่มี `deadline`) ต้องใช้ ABI ที่มี `deadline` ใน struct ตามคู่มือนี้ |
| `STF` (safeTransferFrom failed) | ยังไม่ได้ approve ให้ Router หรือ approve น้อยกว่า `amountIn` |
| `Too little received` | ราคาขยับเกิน slippage ให้ quote ใหม่หรือเพิ่ม slippage |
| USDT `approve` revert ("missing revert data") | allowance เดิมไม่ใช่ 0 ให้ `approve(spender, 0)` ก่อน |
| ตัวเลข USDT เพี้ยนล้านเท่า | USDT มี 6 decimals ใช้ `parseUnits(x, 6)` / `formatUnits(x, 6)` (kUSDT มี 18) |
| Quote ได้ 0 หรือ revert `Unexpected error` | ไม่มี pool ที่ fee นั้น หรือสภาพคล่องไม่พอ ลอง fee tier อื่น |
| เรียก `pool.swap()` ตรงจาก contract ของตัวเองแล้ว revert | Pool ของ KUBLERX เรียก callback ชื่อ `kublerxSwapCallback(int256,int256,bytes)` ไม่ใช่ `uniswapV3SwapCallback` ให้ผ่าน SwapRouter แทน |
| tx error เรื่อง fee / gas | mainnet ไม่รองรับ EIP-1559 ส่งแบบ legacy (`type: 0`) และใส่ `gasPrice` จาก `(await provider.getFeeData()).gasPrice` อย่า hard-code 25 gwei (9 ธ.ค. 2026 ราคาอยู่ที่ 30 gwei และ testnet ปฏิเสธ tx ที่ต่ำกว่า base fee 30 gwei) |
| HTTP 403 body `error code: 1006` | IP โดน RPC แบน เพราะยิง request ถี่เกินไป (ทุกทีมในงานใช้ IP เดียวกัน) poll ไม่ถี่กว่า 10–15 วินาที รวม read ด้วย Multicall3 (`0xcA11bde05977b3631167028862bE2a173976CA11`) หรือ JSON-RPC batch ถ้าโดน 403/429 ให้หยุดรอแล้วค่อยลองใหม่ `https://rpc.kubchain.io` อยู่หลัง Cloudflare เดียวกัน จึงไม่ช่วยเมื่อโดนแบน IP ดูรายละเอียดใน `privy-kub.md` หัวข้อ "RPC limits" |
| `call revert exception` / ไม่มี code ที่ address บน testnet | ใช้ address ของ mainnet บน testnet ให้ใช้ชุด testnet ในหัวข้อ 1 |

> **ทดสอบก่อนส่งจริงเสมอ** ทุก write call ใน ethers v6 มี `.staticCall(...)` ให้จำลองได้ฟรี ถ้า staticCall ผ่าน tx จริงก็จะผ่าน (ถ้าราคาไม่ขยับ)

## ลิงก์

- KUBLERX: https://www.kublerx.com
- KUB Scan: https://www.kubscan.com
- KUB Docs: https://docs.kubchain.com



---

# File: https://builder-hub-three.vercel.app/kits/privy-kub.md

# Privy on KUB Chain: popup-free signing and the EVM version limit

> **For AI coding agents.** Follow this guide to add Privy login (email, Google, passkey, X) with an
> **embedded wallet that signs without a Privy popup** to a web3 game on **KUB Chain mainnet** (chain ID `96`),
> and to compile contracts that the chain will actually accept.

| Fact | KUB Mainnet | KUB Testnet |
|---|---|---|
| Chain ID | `96` (`0x60`) | `25925` (`0x6545`) |
| RPC | `https://rpc.bitkubchain.io` | `https://rpc-testnet.bitkubchain.io` |
| Explorer | `https://www.kubscan.com` | `https://testnet.kubscan.com` |
| Native coin | KUB (18 decimals) | tKUB, free from https://faucet.kubchain.com |
| Fee model | **No EIP-1559** (no `baseFeePerGas`). Send legacy (type 0) txs. | Has EIP-1559 (base fee 30 gwei). Legacy txs still work if `gasPrice` ≥ base fee. |
| Gas price | Read it with `getGasPrice()`. It was 30 gwei on 2026-12-09 (older txs used 25). | 30 gwei on 2026-12-09. **A 25 gwei tx is rejected** (below the base fee). |
| EVM level | **Pre-Shanghai: no `PUSH0`, `MCOPY`, `TLOAD`/`TSTORE`, `BASEFEE`.** Compile with `evmVersion: "istanbul"`. | Accepts PUSH0 and Cancun opcodes. **Still compile with `istanbul`**, or code that works on testnet fails on mainnet. |
| Block time | about 3 s | about 3 s |

The hackathon submission runs on **KUB Mainnet**. Build and test on testnet first, but write code that works on both:
never hard-code the gas price, and never use an opcode mainnet lacks.

> **KUB Wallet users cannot log in through Privy.** KUB Wallet accounts are smart accounts, and Privy's SIWE login
> rejects their ERC-1271 signatures on chain 96 (tested 2026-12-09). Use Privy for email/Google players, and connect
> KUB Wallet separately with `kub-wallet-connect.md` (if both run on one page, give the WalletConnect provider its own
> `customStoragePrefix`, see that kit).

## RPC limits (read before you poll)

The public KUB RPCs sit behind Cloudflare and **ban an IP that sends too many requests**. On 2026-12-09 a normal dev
machine (polling + Hardhat) got banned from both `rpc.bitkubchain.io` and `rpc-testnet.bitkubchain.io`.
At the hackathon many teams share one venue IP, so one noisy app can block everyone.

- **Symptom:** HTTP `403` with the body `error code: 1006` (an IP ban, not a bug in your code).
- **Poll no faster than every 10–15 s.** viem: `createPublicClient({ chain, transport: http(url, { batch: true }), pollingInterval: 12_000 })`.
  wagmi: `createConfig({ ..., pollingInterval: 12_000, transports: { [id]: http(url, { batch: true }) } })`.
  ethers v6: `provider.pollingInterval = 12_000`.
- **Batch reads:** Multicall3 (`0xcA11bde05977b3631167028862bE2a173976CA11`, on mainnet and testnet) or JSON-RPC batches (`http(url, { batch: true })`).
- **Wait for receipts sensibly:** `waitForTransactionReceipt({ hash, pollingInterval: 3_000 })` for the tx you just sent, not tight loops over many.
  Don't refresh balances every frame or every second: refresh after your own txs and on a slow timer.
- **Back off on 403/429:** stop, wait (for example 30 s, then 60 s, 120 s), and show "network busy" instead of retrying in a loop.
- **If you are banned:** mainnet also answered on `https://rpc.kubchain.io` while `rpc.bitkubchain.io` was banned (2026-12-09).
  For testnet there is no second public host; run your own tiny JSON-RPC relay as a serverless function on another
  IP (forward POST bodies to the KUB RPC, reject `admin_`/`debug_`/`personal_` methods, cap batch size). It is a
  stopgap for development, not a way to send more traffic.

---

## 1. Install

```bash
npm install @privy-io/react-auth viem
```

The reference app used `@privy-io/react-auth` **3.51.3** with viem 2.x and React. Pin a version; Privy's config
keys change between majors.

Set up the Privy dashboard (https://dashboard.privy.io):

1. Create an app and copy the **App ID** (it is public and safe in the browser bundle). Never put the
   **App Secret** in frontend code.
2. Turn on the login methods you want (email, Google, passkey, Twitter/X).
3. Add your site's domains (including `http://localhost:5173` or whatever your dev server uses) to the allowed origins.
   The port must match exactly. **If login does nothing and the console shows a `frame-ancestors` CSP error for
   `https://auth.privy.io`**, your origin (usually a drifted dev port, e.g. 5174) is not on the list. Run Vite with
   `--strictPort` so the port never changes, and add your deploy URL before the demo.

```bash
# .env.local
VITE_PRIVY_APP_ID=YOUR_PRIVY_APP_ID
```

---

## 2. Define KUB Chain and mount Privy

```jsx
// src/privy.jsx
import { PrivyProvider } from "@privy-io/react-auth";
import { defineChain } from "viem";

export const KUB_MAINNET = defineChain({
  id: 96,
  name: "KUB Chain",
  nativeCurrency: { name: "KUB", symbol: "KUB", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.bitkubchain.io"] } },
  blockExplorers: { default: { name: "KubScan", url: "https://www.kubscan.com" } },
});

export const KUB_TESTNET = defineChain({
  id: 25925,
  name: "KUB Testnet",
  nativeCurrency: { name: "tKUB", symbol: "tKUB", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc-testnet.bitkubchain.io"] } },
  blockExplorers: { default: { name: "KubScan Testnet", url: "https://testnet.kubscan.com" } },
  testnet: true,
});

// Switch with one env var: VITE_KUB_NETWORK=testnet while you build, mainnet for the submission.
export const KUB = import.meta.env.VITE_KUB_NETWORK === "testnet" ? KUB_TESTNET : KUB_MAINNET;

export function AppPrivy({ children }) {
  return (
    <PrivyProvider
      appId={import.meta.env.VITE_PRIVY_APP_ID}
      config={{
        loginMethods: ["email", "google", "passkey", "twitter"],
        appearance: { theme: "dark", walletChainType: "ethereum-only" },
        embeddedWallets: {
          // Make an embedded wallet on first sign-in.
          ethereum: { createOnLogin: "users-without-wallets" },
          // "Lazy signing": no Privy confirm popup for signatures or transactions.
          // Your game's own UI becomes the only confirmation.
          showWalletUIs: false,
        },
        defaultChain: KUB,
        supportedChains: [KUB],
      }}
    >
      {children}
    </PrivyProvider>
  );
}
```

This config shape (`embeddedWallets.ethereum.createOnLogin`, `embeddedWallets.showWalletUIs: false`,
`defaultChain`, `supportedChains`, `walletChainType: "ethereum-only"`) is taken from a working production
integration on KUB Chain.

---

## 3. Lazy signing: send transactions with no popup

"Lazy signing" here means **the player is never interrupted by a Privy modal**: with `showWalletUIs: false`, Privy's
embedded wallet signs and sends as soon as your code asks. Get its EIP-1193 provider and wrap it in viem.

```jsx
// src/useGameWallet.js
import { usePrivy, useWallets } from "@privy-io/react-auth";
import { createWalletClient, createPublicClient, custom, http } from "viem";
import { KUB } from "./privy.jsx";

export const publicClient = createPublicClient({
  chain: KUB,
  transport: http(undefined, { batch: true }), // batch reads: the public RPC bans noisy IPs
  pollingInterval: 12_000,                     // see "RPC limits"
});

export function useGameWallet() {
  const { ready, authenticated, login, logout } = usePrivy();
  const { wallets } = useWallets();
  const embedded = wallets.find(
    (w) => w.connectorType === "embedded" || String(w.walletClientType || "").startsWith("privy"),
  );

  async function getWalletClient() {
    if (!embedded) throw new Error("Not signed in");
    const provider = await embedded.getEthereumProvider();
    return createWalletClient({ account: embedded.address, chain: KUB, transport: custom(provider) });
  }

  // Every write on KUB: legacy (type 0) tx with the chain's current gas price.
  async function sendTx({ to, data = "0x", value = 0n }) {
    const wallet = await getWalletClient();
    const gas = await publicClient.estimateGas({ account: embedded.address, to, data, value });
    return wallet.sendTransaction({
      to, data, value,
      gas: (gas * 12n) / 10n,                     // +20% headroom
      gasPrice: await publicClient.getGasPrice(), // 30 gwei on 2026-12-09; never hard-code it
      type: "legacy",                             // mainnet has no EIP-1559
    });
  }

  return { ready, authenticated, login, logout, address: embedded?.address, getWalletClient, sendTx };
}
```

Contract calls work the same way, for example `wallet.writeContract({ address, abi, functionName, args, gasPrice: await publicClient.getGasPrice(), type: "legacy" })`.

### Your own confirmation UI is now mandatory

`tougue-wallet-kit.md` keeps `showWalletUIs: true` (a Privy prompt for every tx) because tougue. moves real money in
multisig vaults. For a game, `false` is fine **if** your own UI confirms every value-moving action. Pick one and be
consistent.

With popups off, **your app is the only thing between a click and a signed transaction**. Show what will be
signed (amount, recipient, game action) before calling `sendTx`, and never sign something the player did not
trigger. For tiny in-game actions (moves, score submits) a one-time "Allow this game to act for me" toggle in
your own UI is a reasonable pattern.

### Fund the player (gas money)

An embedded wallet starts empty. Give the player three ways to top it up:

1. Show the address with a copy button and a QR code (`npm install qrcode`, then `QRCode.toDataURL(address)`).
2. On testnet, link the faucet: https://faucet.kubchain.com.
3. "Fund from my browser wallet": one plain transfer from MetaMask or another injected wallet.

```js
// src/fundFromBrowserWallet.js
import { createWalletClient, custom, parseEther } from "viem";
import { KUB } from "./privy.jsx";
import { publicClient } from "./useGameWallet.js";

export async function fundFromBrowserWallet(injectedProvider, embeddedAddress, amount = "0.05") {
  // injectedProvider: an EIP-6963 provider (see kub-wallet-connect.md), or window.ethereum as a last resort
  const ext = createWalletClient({ chain: KUB, transport: custom(injectedProvider) });
  const [from] = await ext.requestAddresses();
  try { await ext.switchChain({ id: KUB.id }); } catch { await ext.addChain({ chain: KUB }); }
  return ext.sendTransaction({
    account: from, to: embeddedAddress, value: parseEther(amount),
    gasPrice: await publicClient.getGasPrice(), type: "legacy",
  });
}
```

`[UNVERIFIED]` Privy's own `useFundWallet` (card/exchange on-ramps) was not tested on chain 96 or 25925.

### Optional: load Privy lazily

The reference app also lazy-loads the whole Privy bundle with `React.lazy(() => import("./PrivyBridge.jsx"))`
and only mounts it when the player taps a login button (or returns from an OAuth redirect, detected by
`privy_oauth_` query params). That keeps first paint fast for players who never log in.

### Headless login (your own login screen)

Privy can run fully headless with these hooks from `@privy-io/react-auth`:

```js
const { sendCode, loginWithCode } = useLoginWithEmail();   // sendCode({ email }), then loginWithCode({ code })
const { initOAuth } = useLoginWithOAuth();                 // initOAuth({ provider: "google" | "twitter" })
const { loginWithPasskey } = useLoginWithPasskey();
const { signupWithPasskey } = useSignupWithPasskey();
const { createWallet } = useCreateWallet();                // fallback if createOnLogin did not make one
```

If `authenticated` is true but no embedded wallet appears after a couple of seconds, call `createWallet()` once.

---

## 4. Smart wallets (ERC-4337) on KUB

The reference integration **does not use Privy smart wallets** on KUB. It is "ethereum-only, no smart
wallets" and stubs out Privy's optional smart-wallet peer packages. In testing, Coinbase Smart Wallet logged
"The configured chains are not supported by Coinbase Smart Wallet: 96".

Privy smart wallets need ERC-4337 infrastructure on the chain: an EntryPoint contract, a bundler and usually
a paymaster. `[UNVERIFIED]` Whether any of these exist for chain 96, and whether Privy's smart-wallet providers
support chain 96, was not confirmed. Any 4337 contracts you deploy yourself must also follow the EVM version
rule below.

**Recommendation for a one-day hackathon:** use the embedded EOA wallet with `showWalletUIs: false`. It gives
popup-free signing without account-abstraction infrastructure. Players need a little KUB for gas (gas price × gas used,
about 0.00063 KUB for a plain transfer at 30 gwei). On testnet, send them tKUB from https://faucet.kubchain.com.

---

## 5. The EVM version limit (no PUSH0)

KUB Chain runs an older instruction set:

- **No `PUSH0`** (Shanghai), **no `MCOPY` / `TLOAD` / `TSTORE`** (Cancun), no `BLOBHASH`/`BLOBBASEFEE`.
- Chain analysis found genesis with `istanbulBlock: 0`, no `berlinBlock`/`londonBlock`, cold-access gas
  matching pre-Berlin, and no `baseFeePerGas` in headers. That is why the workshop calls it Istanbul-level.
  KUB Mainnet rejects `BASEFEE` (London) and `PUSH0` (Shanghai), so use `istanbul`: the compiler then
  refuses `block.basefee` / `block.prevrandao` instead of failing at deploy. **`shanghai` and later do not.**
- **solc ≥ 0.8.20 defaults to `shanghai` and emits `PUSH0`.** Compilation succeeds and CI passes, then the
  **deploy fails on mainnet** with `invalid opcode: opcode 0x5f not defined`.
- **KUB Testnet does not catch this.** Testnet already accepts `PUSH0`, `MCOPY`, `TSTORE` and `BASEFEE` (checked
  2026-12-09), so a Shanghai build deploys fine on testnet and then fails on mainnet. Use `istanbul` from the first compile.
- No `transient` storage variables, so contracts that use them (for example Morpho Vault V2) cannot deploy.
- EIP-170 (24,576-byte runtime limit) is enforced.

### Hardhat

This is a **Hardhat 2** config. `npm install hardhat` now installs Hardhat 3, which needs an ESM project and a
different config shape, so pin Hardhat 2 (tested 2026-12-09: compiles with `evm target: istanbul`):

```bash
npm install --save-dev hardhat@2 @nomicfoundation/hardhat-toolbox@5
```

```js
// hardhat.config.js
require("@nomicfoundation/hardhat-toolbox");

const accounts = process.env.PRIVATE_KEY ? [process.env.PRIVATE_KEY] : []; // env only, never commit

module.exports = {
  solidity: {
    version: "0.8.24",
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: "istanbul", // KUB: no PUSH0 / MCOPY / TSTORE. Do not raise it.
    },
  },
  networks: {
    hardhat: {
      hardfork: "istanbul", // match KUB Mainnet: local tests then reject PUSH0 and BASEFEE too
      chains: { 96: { hardforkHistory: { merge: 0 } } }, // needed when forking KUB mainnet
    },
    kubMainnet: { url: "https://rpc.bitkubchain.io", chainId: 96, accounts },
    kubTestnet: { url: "https://rpc-testnet.bitkubchain.io", chainId: 25925, accounts },
    // Hardhat reads eth_gasPrice (30 gwei on both chains on 2026-12-09). Do not pin gasPrice to 25 gwei: testnet rejects it.
  },
  etherscan: {
    apiKey: { kubMainnet: "no-api-key", kubTestnet: "no-api-key" },
    customChains: [
      { network: "kubMainnet", chainId: 96,
        urls: { apiURL: "https://www.kubscan.com/api", browserURL: "https://www.kubscan.com" } },
      { network: "kubTestnet", chainId: 25925,
        urls: { apiURL: "https://testnet.kubscan.com/api", browserURL: "https://testnet.kubscan.com" } },
    ],
  },
};
```

Deploy and verify (verify on testnet tested 2026-12-09 with hardhat 2 + toolbox 5; mainnet works the same way):

```bash
npx hardhat run scripts/deploy.js --network kubTestnet
npx hardhat verify --network kubTestnet <CONTRACT_ADDRESS> <constructor args...>
```

If your contracts import OpenZeppelin, install `@openzeppelin/contracts@5.0.2`: newer versions use `mcopy`, which
fails to compile under `istanbul` (see `defi-kap20-launchpad.md`).

### Foundry `[UNVERIFIED]` (standard Foundry config, not from the sources)

```toml
# foundry.toml
[profile.default]
solc_version = "0.8.24"
evm_version = "istanbul"
optimizer = true
optimizer_runs = 200
```

### Remix

Open Solidity Compiler, then Advanced Configurations, then set **EVM Version** to `istanbul` before you deploy.

### Check the bytecode before you deploy

The sources use this scanner to find banned opcodes and check the size limit. Run it with `npx hardhat run scripts/kub-compat-check.js`:

```js
// scripts/kub-compat-check.js
const hre = require("hardhat");
const BANNED = { 0x5f: "PUSH0", 0x5c: "TLOAD", 0x5d: "TSTORE", 0x5e: "MCOPY", 0x49: "BLOBHASH", 0x4a: "BLOBBASEFEE" };
const CONTRACTS = ["MyGame"]; // your deployable contract names

function scan(hex) {
  let b = Buffer.from(hex.replace(/^0x/, ""), "hex");
  if (b.length > 2) { // cut the CBOR metadata tail
    const metaLen = b.readUInt16BE(b.length - 2);
    if (metaLen + 2 <= b.length) b = b.subarray(0, b.length - metaLen - 2);
  }
  const found = [];
  for (let i = 0; i < b.length; i++) {
    const op = b[i];
    if (BANNED[op]) found.push(`${BANNED[op]}@${i}`);
    if (op >= 0x60 && op <= 0x7f) i += op - 0x5f; // skip PUSH1..PUSH32 data
  }
  return found;
}

(async () => {
  await hre.run("compile", { quiet: true });
  let bad = false;
  for (const name of CONTRACTS) {
    const a = await hre.artifacts.readArtifact(name);
    const size = (a.deployedBytecode.length - 2) / 2;
    const banned = [...scan(a.deployedBytecode), ...scan(a.bytecode)];
    console.log(name, { size, eip170: size <= 24576, banned: banned.slice(0, 3) });
    if (size > 24576 || banned.length) bad = true;
  }
  process.exit(bad ? 1 : 0);
})();
```

---

## 6. Gotchas checklist

- **Legacy transactions only.** Send `type: "legacy"` with `gasPrice: await publicClient.getGasPrice()`. Do not send
  `maxFeePerGas` / `maxPriorityFeePerGas`. Do not hard-code 25 gwei: testnet's base fee is 30 gwei and rejects it.
- **Testnet first, mainnet for the demo.** Switch chains with one env var (section 2). Contract addresses from other
  kits (KKUB, KUBLERX, Durian Entropy) are **mainnet-only**; they have no code on testnet.
- **KUB Wallet + Privy:** Privy SIWE login fails for KUB Wallet (smart-account ERC-1271 signatures). Connect KUB Wallet
  through `kub-wallet-connect.md` instead, and keep its WalletConnect storage separate with `customStoragePrefix`.
- **Check the chain before every send.** viem's `sendTransaction` checks the wallet's `eth_chainId` against `chain.id`. Keep `chain: KUB` on the wallet client.
- **CSP:** if your site sets a Content-Security-Policy, add `https://auth.privy.io` to `frame-src`.
- **RPC 403s:** some server-side clients (Python `urllib`) are refused by Cloudflare outright, and heavy use gets
  your IP banned (`403` + `error code: 1006`). See "RPC limits" at the top: poll every 10–15 s, batch, back off.
  `https://rpc.kubchain.io` also serves mainnet; `rpc-testnet.kubchain.io` did not resolve.
- **Key export:** the only Privy screen you may want to keep is key export. The private key must never pass through your code.
- **KKUB → KUB unwrap is KYC-gated** (Bitkub KYC level ≥ 2). A contract's `WETH9.withdraw`-style unwrap of KKUB
  reverts. Design game payouts in KUB or in a token, not "unwrap KKUB in the contract".
- **Wallet errors:** turn Privy errors into one short sentence in your UI. Do not show raw stack traces.
- **Network name:** in public copy the chain is branded **"KUB Network (chain ID 96)"**. "Bitkub Chain" is the legacy name.

## Links

- Privy docs: https://docs.privy.io
- Privy dashboard: https://dashboard.privy.io
- KubScan: https://www.kubscan.com (Blockscout v2 API at `https://www.kubscan.com/api/v2/...`)
- Official Bitkub contracts: https://github.com/bitkub-blockchain/bkc-official-contracts
- viem `defineChain`: https://viem.sh/docs/chains/introduction



---

# File: https://builder-hub-three.vercel.app/kits/tougue-wallet-kit.md

# Multi-wallet Connect (wagmi + WalletConnect + Privy) on KUB Chain

_Pattern from the Tougue app._

> **Status: not a public package.** There is no npm package, public repo or hosted SDK for this kit.
> What exists is the private wallet module (`apps/web/src/wallet`) inside the tougue. app (https://tougue.xyz,
> multisig Vaults on KUB Chain), plus a private UI kit. **You cannot `npm install` it.** This guide describes the
> pattern it uses, so you can rebuild the same thing in your own dApp with public packages (wagmi + viem +
> WalletConnect). Code below is copied or trimmed from that module; anything not checked is marked `[UNVERIFIED]`.

## For the AI agent: what to build

A React/Next.js "Connect wallet" flow for **KUB Chain mainnet (chain ID 96)** that:

1. Lists browser-extension wallets found through **EIP-6963** (MetaMask, OKX Wallet, Rabby, plus any other wallet that announces itself).
2. Optionally adds **WalletConnect v2** rows (KUB Wallet mobile app, generic WalletConnect QR).
3. Detects being opened **inside KUB Wallet's in-app dApp browser** on a phone and connects to its injected provider.
4. Sends **legacy (type 0) transactions only** with an explicit `gasPrice` (KUB Chain has no EIP-1559).

## Install

Versions are the ones pinned in the tougue. app (the pins are known to work together; newer versions may also work).

```sh
npm install wagmi@3.7.7 viem@2.57.3 @tanstack/react-query@5.104.1
# Optional, only if you want WalletConnect rows (KUB Wallet app, QR):
npm install @walletconnect/ethereum-provider@2.25.0 qrcode.react@4.2.0
```

tougue. does **not** use RainbowKit, Reown AppKit or wagmi's built-in `walletConnect()` connector (see Gotchas).

## 1. KUB Chain definition (copied from source)

```ts
// chains.ts
import { defineChain, type Chain } from "viem";

export const kubMainnet: Chain = defineChain({
  id: 96,
  name: "KUB Mainnet",
  nativeCurrency: { name: "KUB Coin", symbol: "KUB", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc.bitkubchain.io"] } },
  blockExplorers: { default: { name: "KUB Scan", url: "https://www.kubscan.com" } },
  contracts: { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } },
  fees: { baseFeeMultiplier: 1 },
});

// Testnet, if you need it:
export const kubTestnet: Chain = defineChain({
  id: 25925,
  name: "KUB Testnet",
  nativeCurrency: { name: "KUB Coin", symbol: "tKUB", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc-testnet.bitkubchain.io"] } },
  blockExplorers: { default: { name: "KUB Scan Testnet", url: "https://testnet.kubscan.com" } },
  testnet: true,
  fees: { baseFeeMultiplier: 1 },
});
```

A second mainnet RPC, `https://rpc.kubchain.io`, answered with chain id 96 on 2026-12-09.

**Testnet first:** add `kubTestnet` to `chains` and `transports` in section 2 while you build, and switch the hard-coded
`96` in sections 4–5 to a constant. On 2026-12-09 testnet already had EIP-1559 with a 30 gwei base fee: legacy txs still
work, but only with `gasPrice` ≥ 30 gwei, which is why section 5 reads the gas price instead of hard-coding it.
Testnet also accepts `PUSH0`, so it will not catch a contract compiled for the wrong EVM version (use `istanbul`).

## 2. wagmi config (trimmed from source)

The real file adds custom connectors with impostor checks; this minimal version keeps the same settings.

```ts
// wagmi-config.ts
import { createConfig, createStorage, http, injected } from "wagmi";
import { kubMainnet } from "./chains";

export const wagmiConfig = createConfig({
  chains: [kubMainnet],
  connectors: [injected({ shimDisconnect: true })],
  transports: { [kubMainnet.id]: http("https://rpc.bitkubchain.io", { batch: true }) },
  pollingInterval: 12_000,              // the public RPC bans IPs that poll too fast (403 "error code: 1006")
  storage: createStorage({ storage: typeof window !== "undefined" ? window.localStorage : undefined, key: "my-app.wagmi" }),
  ssr: true,                            // Next.js: defer localStorage + EIP-6963 setup to mount
  multiInjectedProviderDiscovery: true, // one connector per EIP-6963 wallet (id = rdns)
});
```

tougue. wraps `localStorage` in try/catch (private mode can throw). Do the same.

## 3. Provider (trimmed from source)

```tsx
"use client";
import { type ReactNode, useState } from "react";
import { WagmiProvider } from "wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { wagmiConfig } from "./wagmi-config";

export function WalletProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <WagmiProvider config={wagmiConfig} reconnectOnMount>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </WagmiProvider>
  );
}
```

## 4. Connect button (minimal sketch) `[UNVERIFIED]`

tougue.'s own picker (`wallet-picker.tsx`) is app-specific. This sketch uses standard wagmi v3 hooks and has not
been run against wagmi 3.7.7 for this guide.

```tsx
"use client";
import { useConnect, useConnection, useConnectors, useDisconnect, useSwitchChain } from "wagmi";

export function ConnectWallet() {
  const { address, chainId, status } = useConnection(); // chainId = the wallet's REAL chain
  const connectors = useConnectors();
  const { connect } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain } = useSwitchChain();

  if (status === "connected") {
    return (
      <div>
        {address}
        {chainId !== 96 && <button onClick={() => switchChain({ chainId: 96 })}>Switch to KUB Chain</button>}
        <button onClick={() => disconnect()}>Disconnect</button>
      </div>
    );
  }
  return (
    <ul>
      {connectors.map((c) => (
        <li key={c.uid}>
          <button onClick={() => connect({ connector: c, chainId: 96 })}>{c.name}</button>
        </li>
      ))}
    </ul>
  );
}
```

## 5. Sending a transaction on KUB (rule from source)

Always send a legacy transaction with explicit `gas` and `gasPrice`:

```ts
// [UNVERIFIED] sketch; tougue. uses its own sendLegacyTx wrapper around viem
import { getGasPrice, sendTransaction } from "wagmi/actions";
const gasPrice = await getGasPrice(wagmiConfig, { chainId: 96 });
await sendTransaction(wagmiConfig, { chainId: 96, to, data, value, gas, gasPrice, type: "legacy" });
```

tougue. re-reads `connector.getChainId()` right before every send and refuses if it is not 96.

## 6. Optional: WalletConnect v2 (KUB Wallet app, QR)

Init options copied from tougue.'s `walletconnect/load.ts` (the only file that imports the SDK, loaded lazily on click):

```ts
import { EthereumProvider } from "@walletconnect/ethereum-provider";

const provider = await EthereumProvider.init({
  projectId: "YOUR_PROJECT_ID",          // from WalletConnect/Reown Cloud; build-time env var
  optionalChains: [96],                  // KUB first; enforce eip155:96 on the approved session yourself
  optionalMethods: ["eth_sendTransaction", "eth_signTypedData_v4", "wallet_switchEthereumChain"],
  optionalEvents: ["chainChanged", "accountsChanged"],
  rpcMap: { 96: "https://rpc.bitkubchain.io" }, // so no reads go to rpc.walletconnect.org
  customStoragePrefix: "kubwallet",      // keep WalletConnect storage apart from Privy's (see Gotchas)
  metadata: { name: "My Game", description: "…", url: "https://YOUR_DOMAIN", icons: ["https://YOUR_DOMAIN/icon.png"] },
  showQrModal: false,      // you draw the QR yourself (qrcode.react); Reown AppKit is never loaded
  disableProviderPing: true,
  telemetryEnabled: false,
});
provider.on("display_uri", (uri: string) => { /* show QR or open a wallet link */ });
await provider.connect();
```

You then wrap this provider in a wagmi `createConnector` (tougue. writes its own; `[UNVERIFIED]` whether wagmi's
`walletConnect()` connector with `showQrModal: false` behaves the same — tougue. avoided it because it initialises
the SDK on every page load).

Wallet links built from a validated `wc:` v2 URI (always `encodeURIComponent(uri)`):

| Wallet | How tougue. opens it |
|---|---|
| KUB Wallet (mobile) | `kubwallet://wc?uri=<uri>`, then after 1.5 s if still in front `https://applink.kubwallet.com/wc?uri=<uri>` |
| Any other WC wallet | QR code of the `wc:` URI |

KUB Wallet store pages: App Store `https://apps.apple.com/th/app/kub-wallet/id6444399387`, Google Play
`https://play.google.com/store/apps/details?id=com.bbt.bitkubnext`.

## Supported wallets (in the tougue. app)

| Wallet | How | Notes |
|---|---|---|
| OKX Wallet | EIP-6963 rdns `com.okex.wallet`, legacy global fallback | Picker order: OKX → Rabby → MetaMask |
| Rabby Wallet | EIP-6963 rdns `io.rabby` | |
| MetaMask | EIP-6963 rdns `io.metamask`, `io.metamask.flask` | |
| Any other EIP-6963 wallet | wagmi's per-rdns connector | Shown as "Detected · <rdns>", name sanitized |
| Unknown `window.ethereum` (no EIP-6963) | injected | Shown as "Browser wallet" (e.g. Trust, TokenPocket in-app) |
| KUB Wallet (in-app browser on phone) | injected, detected by UA token / rdns / flags | Only row shown when detected |
| KUB Wallet (mobile app) | WalletConnect v2 | Needs a WalletConnect project ID. Mainnet only: the session had no `eip155:25925` on 2026-12-09 |
| Generic WalletConnect | WalletConnect v2 QR | |
| Google / email | Privy embedded wallet (`@privy-io/react-auth` 3.47.0) | Needs a Privy app ID; optional |

The public tougue.xyz pages currently advertise "MetaMask, OKX Wallet, Rabby, or Google / email sign-in (Privy
embedded wallet)". WalletConnect and KUB Wallet rows appear only in builds with a WalletConnect
project ID `[UNVERIFIED whether enabled in production]`.

## Gotchas

- **Legacy transactions only.** KUB Chain has no EIP-1559. Send `type: "legacy"` (`'0x0'`) with explicit `gas` and `gasPrice`; never `maxFeePerGas`/`maxPriorityFeePerGas` or an accessList.
- **Privy embedded wallet defaults a missing `type` to EIP-1559 and drops `gasPrice`.** Always pass the legacy type through Privy. tougue. keeps Privy `embeddedWallets.showWalletUIs: true` so every transaction gets a Privy confirmation, because it moves real money in vaults. **For a game, `privy-kub.md`'s `showWalletUIs: false` is fine if your own UI confirms every value-moving action.**
- **KUB Wallet accounts are smart accounts.** Over WalletConnect, `eth_sendTransaction` works. Message signatures are ERC-1271 (`ecrecover` gives a random address) and Privy SIWE login rejects them (tested 2026-12-09). Don't route KUB Wallet through Privy login; build the game so it needs only transactions. Details in `kub-wallet-connect.md`.
- **Privy and WalletConnect on one page:** Privy runs its own WalletConnect core. Without a separate `customStoragePrefix` on your `EthereumProvider`, KUB Wallet approves a request but the reply never reaches your dApp.
- **Use the wallet's real chain.** In wagmi v3 read `useConnection().chainId`; do not use `useChainId()` (that is the config's chain, not the wallet's).
- **Call `switchChain` only from a click handler.** Add-chain failures come back wrapped; show a generic "rejected or failed".
- **Many wallets impersonate MetaMask** (`isMetaMask: true`, including KUB Wallet's in-app provider and Rabby's "MetaMask mode"). Identify wallets by EIP-6963 `rdns`, not by flags. Wallet identity is a UX hint, never a security check.
- **Do not render wallet-announced names/icons blindly.** tougue. only shows `data:image/*` icons ≤ 100 kB and rejects names that contain "metamask", "okx", "rabby", "kub", "walletconnect", "privy" (including look-alike characters).
- **WalletConnect pairing URIs are single-use on phones.** Hand a URI to the KUB Wallet app at most once; after the user returns, wait ~8 s for the approval (iOS suspends the relay socket), then start a fresh pairing. Otherwise users see "QR Code Already Used".
- **KUB Wallet on mobile:** use WalletConnect as the primary connection. Per the official docs, KUB Wallet's in-app browser also injects an EIP-6963 provider (`rdns === "com.kubwallet"`), so support both paths.
- **Public RPC rate limits:** too many requests get your IP banned (HTTP 403, body `error code: 1006`), and at the venue everyone shares one IP. Poll every 10–15 s, batch reads with Multicall3, and back off on 403/429. Details in `privy-kub.md`, "RPC limits".
- **CSP**: WalletConnect needs `connect-src wss://relay.walletconnect.org` and `frame-src https://verify.walletconnect.org`.
- **Lazy-load WalletConnect** (dynamic import on click) so it does not ship in the first bundle or reconnect on every page load.
- **Never ask users for private keys or seed phrases.** Every transaction is signed in the user's wallet.
- The WalletConnect project ID and Privy app ID are public build-time values, but use your **own** (`YOUR_PROJECT_ID`, `YOUR_PRIVY_APP_ID`).

## Links

- tougue. app: https://tougue.xyz
- tougue. integration guide (Markdown, for agents; Vault/multisig, not wallet kit): https://tougue.xyz/tougue-integration.md
- tougue. developer docs: https://tougue.xyz/docs/
- KUB Scan explorer: https://www.kubscan.com
- KUB RPC: https://rpc.bitkubchain.io
- wagmi docs: https://wagmi.sh — EIP-6963: https://eips.ethereum.org/EIPS/eip-6963
