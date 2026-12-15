"use client";

// Solana wallets through the Wallet Standard: Phantom, Solflare, Backpack and MetaMask all register here,
// so one code path covers every wallet (MetaMask can hold KUB and Solana in one app).
import {
  Connection,
  LAMPORTS_PER_SOL,
  PublicKey,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  SolanaSignAndSendTransaction,
  type SolanaSignAndSendTransactionFeature,
} from "@solana/wallet-standard-features";
import { getWallets } from "@wallet-standard/app";
import type { Wallet, WalletAccount } from "@wallet-standard/base";
import { StandardConnect, type StandardConnectFeature } from "@wallet-standard/features";
import bs58 from "bs58";
import {
  PASS_PRICE_LAMPORTS,
  SOLANA_CHAIN,
  SOLANA_RPC,
  SOLANA_TREASURY,
  passMemo,
  solscanTxUrl,
} from "./pass";

const MEMO_PROGRAM_ID = new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr");

type SolanaWallet = Wallet & { features: StandardConnectFeature & SolanaSignAndSendTransactionFeature };

function isSolanaWallet(w: Wallet): w is SolanaWallet {
  return (
    StandardConnect in w.features &&
    SolanaSignAndSendTransaction in w.features &&
    w.chains.some((c) => c.startsWith("solana:"))
  );
}

/** Names of the installed Solana wallets, MetaMask first (one wallet for KUB and Solana). */
export function listSolanaWallets(): string[] {
  const names = getWallets().get().filter(isSolanaWallet).map((w) => w.name);
  return names.sort((a, b) => Number(b === "MetaMask") - Number(a === "MetaMask"));
}

/** Calls `onChange` whenever a wallet registers or unregisters; returns the unsubscribe function. */
export function watchSolanaWallets(onChange: () => void): () => void {
  const wallets = getWallets();
  const offRegister = wallets.on("register", onChange);
  const offUnregister = wallets.on("unregister", onChange);
  return () => {
    offRegister();
    offUnregister();
  };
}

let connected: { wallet: SolanaWallet; account: WalletAccount } | null = null;

export async function connectSolanaWallet(walletName?: string): Promise<{
  address: string;
  balanceSol: string;
  walletName: string;
}> {
  const wallets = getWallets().get().filter(isSolanaWallet);
  const wallet = (walletName && wallets.find((w) => w.name === walletName)) || wallets.find((w) => w.name === "MetaMask") || wallets[0];
  if (!wallet) throw new Error("No Solana wallet found. Install MetaMask, Phantom or Solflare.");
  if (!wallet.chains.includes(SOLANA_CHAIN)) {
    throw new Error(`${wallet.name} does not offer ${SOLANA_CHAIN}. Switch it to that network or use another wallet.`);
  }

  const { accounts } = await wallet.features[StandardConnect].connect();
  const account = accounts.find((a) => a.chains.includes(SOLANA_CHAIN)) ?? accounts[0];
  if (!account) throw new Error(`${wallet.name} did not share a Solana account.`);
  connected = { wallet, account };

  const lamports = await new Connection(SOLANA_RPC, "confirmed").getBalance(new PublicKey(account.address));
  return {
    address: account.address,
    balanceSol: (lamports / LAMPORTS_PER_SOL).toFixed(4),
    walletName: wallet.name,
  };
}

/**
 * Pays the Greenhouse Pass on Solana: a SOL transfer to the treasury plus a memo naming the KUB address.
 * Returns the base58 signature once the cluster confirms it.
 */
export async function txSolanaPayForPass(kubAddress: string): Promise<{ signature: string; explorerUrl: string }> {
  if (!connected) throw new Error("Connect a Solana wallet first.");
  if (!SOLANA_TREASURY) throw new Error("NEXT_PUBLIC_SOLANA_TREASURY is not set.");
  const { wallet, account } = connected;
  const payer = new PublicKey(account.address);
  const conn = new Connection(SOLANA_RPC, "confirmed");

  const tx = new Transaction()
    .add(SystemProgram.transfer({ fromPubkey: payer, toPubkey: new PublicKey(SOLANA_TREASURY), lamports: PASS_PRICE_LAMPORTS }))
    .add(
      new TransactionInstruction({
        keys: [{ pubkey: payer, isSigner: true, isWritable: false }],
        programId: MEMO_PROGRAM_ID,
        data: Buffer.from(passMemo(kubAddress), "utf-8"),
      })
    );
  const { blockhash, lastValidBlockHeight } = await conn.getLatestBlockhash("confirmed");
  tx.recentBlockhash = blockhash;
  tx.feePayer = payer;

  const [out] = await wallet.features[SolanaSignAndSendTransaction].signAndSendTransaction({
    account,
    chain: SOLANA_CHAIN,
    transaction: tx.serialize({ requireAllSignatures: false, verifySignatures: false }),
  });
  const signature = bs58.encode(out.signature);
  await conn.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, "confirmed");
  return { signature, explorerUrl: solscanTxUrl(signature) };
}
