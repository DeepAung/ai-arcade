import { NextResponse } from "next/server";

const RPC_BY_CLUSTER: Record<string, string> = {
  devnet: "https://api.devnet.solana.com",
  "mainnet-beta": "https://api.mainnet-beta.solana.com",
};

export async function POST(request: Request) {
  try {
    const { signature, cluster } = (await request.json()) as {
      signature?: string;
      cluster?: string;
    };

    if (!signature || signature.length < 32) {
      return NextResponse.json(
        { verified: false, error: "Invalid Solana signature" },
        { status: 400 }
      );
    }

    const activeCluster =
      cluster === "mainnet-beta" ||
      process.env.NEXT_PUBLIC_SOLANA_CLUSTER === "mainnet-beta"
        ? "mainnet-beta"
        : "devnet";

    const rpcUrl = RPC_BY_CLUSTER[activeCluster];

    // Check transaction status on Solana RPC
    const rpcRes = await fetch(rpcUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "getSignatureStatuses",
        params: [[signature], { searchTransactionHistory: true }],
      }),
    });

    if (!rpcRes.ok) {
      return NextResponse.json(
        { verified: false, error: `Solana RPC error (${rpcRes.status})` },
        { status: 502 }
      );
    }

    const data = await rpcRes.json();
    const status = data?.result?.value?.[0];

    if (!status) {
      return NextResponse.json(
        { verified: false, pending: true, error: "Transaction not yet indexed on Solana RPC — try again in 3s." },
        { status: 202 }
      );
    }

    if (status.err) {
      return NextResponse.json(
        { verified: false, error: "Solana transaction failed on-chain." },
        { status: 400 }
      );
    }

    const explorerSuffix = activeCluster === "devnet" ? "?cluster=devnet" : "";
    return NextResponse.json({
      verified: true,
      cluster: activeCluster,
      signature,
      slot: status.slot,
      confirmationStatus: status.confirmationStatus,
      explorerUrl: `https://solscan.io/tx/${signature}${explorerSuffix}`,
    });
  } catch (err) {
    return NextResponse.json(
      { verified: false, error: err instanceof Error ? err.message : "Verify error" },
      { status: 500 }
    );
  }
}
