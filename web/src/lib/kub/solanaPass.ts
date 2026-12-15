"use client";

import { BrowserProvider, Contract } from "ethers";
import type { PassAttestation } from "@/lib/solana/pass";
import { SOLANA_PASS_ABI } from "./abi";
import { CONTRACTS } from "./config";
import { type OnTx, sendTx } from "./grove";
import { getReadProvider } from "./rpc";

export interface PassInfo {
  solanaTx: string;
  claimedAt: number;
}

/** The player's Greenhouse Pass on KUB, or null when they have none. */
export async function readPass(kubAddress: string): Promise<PassInfo | null> {
  if (!CONTRACTS.solanaPass) return null;
  const pass = new Contract(CONTRACTS.solanaPass, SOLANA_PASS_ABI, getReadProvider());
  const p = await pass.passOf(kubAddress);
  return p.claimedAt === 0n ? null : { solanaTx: p.solanaTx as string, claimedAt: Number(p.claimedAt) };
}

/** Asks the server to check the Solana payment and sign the attestation; waits while the RPC indexes the tx. */
export async function requestPassAttestation(signature: string, kubAddress: string): Promise<PassAttestation> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch("/api/solana/pass", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ signature, kubAddress }),
    });
    if (res.status === 202) {
      const { promise, resolve } = Promise.withResolvers<void>();
      setTimeout(resolve, 3000);
      await promise;
      continue;
    }
    const body = await res.json();
    if (!res.ok) throw new Error(body.error ?? `Attestation failed (${res.status})`);
    return body as PassAttestation;
  }
  throw new Error("The Solana transaction is not indexed yet. Try the KUB claim again in a minute.");
}

export async function txClaimPass(provider: BrowserProvider, a: PassAttestation, onTx?: OnTx): Promise<{ hash: string }> {
  const pass = new Contract(CONTRACTS.solanaPass, SOLANA_PASS_ABI, await provider.getSigner());
  await pass.claim.staticCall(a.solanaTx, a.solanaPayer, a.deadline, a.attestation);
  const rc = await sendTx("Claim Greenhouse Pass", (gas) => pass.claim(a.solanaTx, a.solanaPayer, a.deadline, a.attestation, gas), onTx);
  return { hash: rc.hash };
}
