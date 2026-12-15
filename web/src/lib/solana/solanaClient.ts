"use client";

import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";

const MEMO_PROGRAM_ID = new PublicKey(
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"
);

export const SOLANA_CLUSTER: "devnet" | "mainnet-beta" =
  process.env.NEXT_PUBLIC_SOLANA_CLUSTER === "mainnet-beta"
    ? "mainnet-beta"
    : "devnet";

export const SOLANA_RPC =
  SOLANA_CLUSTER === "mainnet-beta"
    ? "https://api.mainnet-beta.solana.com"
    : "https://api.devnet.solana.com";

export function solscanTxUrl(sig: string): string {
  return `https://solscan.io/tx/${sig}${
    SOLANA_CLUSTER === "devnet" ? "?cluster=devnet" : ""
  }`;
}

interface SolanaWalletProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  publicKey?: PublicKey;
  connect(): Promise<{ publicKey: PublicKey }>;
  disconnect(): Promise<void>;
  signAndSendTransaction(
    tx: Transaction
  ): Promise<{ signature: string } | string>;
}

function getInjectedSolanaProvider(): SolanaWalletProvider | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    phantom?: { solana?: SolanaWalletProvider };
    solflare?: SolanaWalletProvider;
    solana?: SolanaWalletProvider;
  };
  return w.phantom?.solana ?? w.solflare ?? w.solana ?? null;
}

export async function connectSolanaWallet(): Promise<{
  address: string;
  balanceSol: string;
  walletName: string;
}> {
  const wallet = getInjectedSolanaProvider();
  if (!wallet) {
    throw new Error(
      "No Solana wallet found. Install Phantom or Solflare browser extension!"
    );
  }
  const resp = await wallet.connect();
  const pubkey = resp?.publicKey ?? wallet.publicKey;
  if (!pubkey) throw new Error("Solana wallet did not return a public key.");

  const conn = new Connection(SOLANA_RPC, "confirmed");
  const lamports = await conn.getBalance(pubkey);
  return {
    address: pubkey.toBase58(),
    balanceSol: (lamports / LAMPORTS_PER_SOL).toFixed(4),
    walletName: wallet.isPhantom
      ? "Phantom"
      : wallet.isSolflare
      ? "Solflare"
      : "Solana Wallet",
  };
}

async function sendSolanaMemoTx(
  memoText: string,
  transferLamports = 0
): Promise<{ signature: string; explorerUrl: string }> {
  const wallet = getInjectedSolanaProvider();
  if (!wallet || !wallet.publicKey) {
    throw new Error("Connect Phantom / Solflare first.");
  }
  const conn = new Connection(SOLANA_RPC, "confirmed");
  const payer = wallet.publicKey;

  const tx = new Transaction();
  if (transferLamports > 0) {
    const dest = process.env.NEXT_PUBLIC_SOLANA_TREASURY
      ? new PublicKey(process.env.NEXT_PUBLIC_SOLANA_TREASURY)
      : payer; // self micro-transfer if no treasury set (costs only ~0.000005 SOL fee!)
    tx.add(
      SystemProgram.transfer({
        fromPubkey: payer,
        toPubkey: dest,
        lamports: transferLamports,
      })
    );
  }

  tx.add(
    new TransactionInstruction({
      keys: [{ pubkey: payer, isSigner: true, isWritable: false }],
      programId: MEMO_PROGRAM_ID,
      data: Buffer.from(memoText, "utf-8"),
    })
  );

  const { blockhash, lastValidBlockHeight } =
    await conn.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  tx.feePayer = payer;

  const result = await wallet.signAndSendTransaction(tx);
  const signature = typeof result === "string" ? result : result.signature;

  await conn.confirmTransaction(
    { signature, blockhash, lastValidBlockHeight },
    "confirmed"
  );

  // Verify through our Next.js backend API route
  await fetch("/api/solana/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ signature, cluster: SOLANA_CLUSTER }),
  }).catch(() => {});

  return { signature, explorerUrl: solscanTxUrl(signature) };
}

export async function txSolanaSummonSunberry(
  kubAddress?: string
): Promise<{ signature: string; explorerUrl: string }> {
  const memo = `PIXELGROVE:SUMMON_SUNBERRY:KUB=${kubAddress || "GUEST"}:T=${Date.now()}`;
  return sendSolanaMemoTx(memo, Math.round(0.0005 * LAMPORTS_PER_SOL));
}

export async function txSolanaStampPassport(params: {
  kubNftAddress: string;
  tokenId: number;
  speciesId: string;
  cultivarName: string;
  v: number;
  b: number;
  l: number;
}): Promise<{ signature: string; explorerUrl: string }> {
  const memo = `PIXELGROVE:PASSPORT:NFT=${params.kubNftAddress.slice(0, 10)}:#${params.tokenId}:${params.speciesId}:${params.cultivarName}:V${params.v}B${params.b}L${params.l}`;
  return sendSolanaMemoTx(memo, 0);
}
