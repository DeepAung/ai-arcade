import bs58 from "bs58";
import { Wallet, getAddress, getBytes, hexlify, isAddress } from "ethers";
import { NextResponse } from "next/server";
import { CONTRACTS, KUB_NET } from "@/lib/kub/config";
import {
  ATTESTATION_TTL_SECONDS,
  PASS_PRICE_LAMPORTS,
  SOLANA_RPC,
  SOLANA_TREASURY,
  attestationDigest,
  passMemo,
  type PassAttestation,
} from "@/lib/solana/pass";

// Reads a Solana pass payment, checks it, and signs the attestation SolanaGreenhousePass.claim needs on KUB.
// Checks: the tx succeeded; it moved >= the pass price from the fee payer to the treasury; its memo names the
// KUB address asking. The contract then binds the attestation to that KUB address and uses each Solana tx once.

// Shape of getTransaction(jsonParsed): spl-memo parses to the memo string, system transfers to { type, info }.
interface ParsedIx {
  program?: string;
  parsed?: string | { type?: string; info?: { source?: string; destination?: string; lamports?: number } };
}

interface ParsedTx {
  meta: { err: unknown } | null;
  transaction: { message: { accountKeys: { pubkey: string; signer: boolean }[]; instructions: ParsedIx[] } };
}

function bad(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function POST(request: Request) {
  const { signature, kubAddress } = (await request.json()) as { signature?: string; kubAddress?: string };
  if (!signature || !/^[1-9A-HJ-NP-Za-km-z]{64,90}$/.test(signature)) return bad("Invalid Solana signature");
  if (!kubAddress || !isAddress(kubAddress)) return bad("Invalid KUB address");
  const attesterKey = process.env.SOLANA_ATTESTER_PRIVATE_KEY;
  if (!attesterKey || !CONTRACTS.solanaPass || !SOLANA_TREASURY) {
    return bad("Solana pass is not configured on this server", 503);
  }

  const rpcRes = await fetch(SOLANA_RPC, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "getTransaction",
      params: [signature, { encoding: "jsonParsed", commitment: "confirmed", maxSupportedTransactionVersion: 0 }],
    }),
  });
  if (!rpcRes.ok) return bad(`Solana RPC error (${rpcRes.status})`, 502);
  const tx = ((await rpcRes.json()) as { result: ParsedTx | null }).result;
  if (!tx) return NextResponse.json({ pending: true, error: "Not indexed yet, retry in a few seconds" }, { status: 202 });
  if (tx.meta?.err) return bad("The Solana transaction failed");

  const payer = tx.transaction.message.accountKeys.find((k) => k.signer)?.pubkey;
  const ixs = tx.transaction.message.instructions;
  const memo = ixs.find((ix) => ix.program === "spl-memo")?.parsed;
  const paid = ixs.some((ix) => {
    if (ix.program !== "system" || typeof ix.parsed !== "object") return false;
    const { type, info } = ix.parsed;
    return (
      type === "transfer" &&
      info?.source === payer &&
      info?.destination === SOLANA_TREASURY &&
      (info?.lamports ?? 0) >= PASS_PRICE_LAMPORTS
    );
  });
  if (!payer || !paid) return bad("No pass payment to the treasury in this transaction");
  if (memo !== passMemo(kubAddress)) return bad("The memo names a different KUB address");

  const player = getAddress(kubAddress);
  const solanaPayer = hexlify(bs58.decode(payer));
  const deadline = Math.floor(Date.now() / 1000) + ATTESTATION_TTL_SECONDS;
  const digest = attestationDigest({
    chainId: KUB_NET.id,
    passAddress: CONTRACTS.solanaPass,
    player,
    solanaTx: signature,
    solanaPayer,
    deadline,
  });
  const attestation = await new Wallet(attesterKey).signMessage(getBytes(digest));
  const body: PassAttestation = { solanaTx: signature, solanaPayer, deadline, attestation };
  return NextResponse.json(body);
}
