// Solana Greenhouse Pass rules shared by the browser (pays on Solana) and the server (verifies and attests).
// The attestation encoding must match SolanaGreenhousePass.attestationDigest in contracts/.
import { AbiCoder, keccak256, toUtf8Bytes } from "ethers";

export type SolanaCluster = "devnet" | "mainnet-beta";

export const SOLANA_CLUSTER: SolanaCluster =
  process.env.NEXT_PUBLIC_SOLANA_CLUSTER === "mainnet-beta" ? "mainnet-beta" : "devnet";

export const SOLANA_RPC =
  SOLANA_CLUSTER === "mainnet-beta" ? "https://api.mainnet-beta.solana.com" : "https://api.devnet.solana.com";

/** Wallet Standard chain id of the cluster. */
export const SOLANA_CHAIN = SOLANA_CLUSTER === "mainnet-beta" ? "solana:mainnet" : "solana:devnet";

/** Where the pass payment goes (a Solana address). */
export const SOLANA_TREASURY = process.env.NEXT_PUBLIC_SOLANA_TREASURY ?? "";

/** Price of the pass in lamports (0.01 SOL). */
export const PASS_PRICE_LAMPORTS = 10_000_000;

/** How long an attestation stays valid for the KUB claim. */
export const ATTESTATION_TTL_SECONDS = 15 * 60;

/** The memo the Solana payment must carry: it names the KUB address that gets the pass. */
export function passMemo(kubAddress: string): string {
  return `PIXELGROVE:PASS:KUB=${kubAddress.toLowerCase()}`;
}

export function solscanTxUrl(sig: string): string {
  return `https://solscan.io/tx/${sig}${SOLANA_CLUSTER === "devnet" ? "?cluster=devnet" : ""}`;
}

export function attestationDigest(p: {
  chainId: number;
  passAddress: string;
  player: string;
  solanaTx: string;
  solanaPayer: string; // 0x-prefixed 32-byte public key
  deadline: number;
}): string {
  return keccak256(
    AbiCoder.defaultAbiCoder().encode(
      ["uint256", "address", "address", "bytes32", "bytes32", "uint256"],
      [p.chainId, p.passAddress, p.player, keccak256(toUtf8Bytes(p.solanaTx)), p.solanaPayer, p.deadline]
    )
  );
}

/** What /api/solana/pass returns: the arguments of SolanaGreenhousePass.claim. */
export interface PassAttestation {
  solanaTx: string;
  solanaPayer: string;
  deadline: number;
  attestation: string;
}
