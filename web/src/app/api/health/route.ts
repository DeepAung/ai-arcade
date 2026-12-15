import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    ok: true,
    app: "Pixel Grove",
    kubNetwork: process.env.NEXT_PUBLIC_KUB_NETWORK || "testnet",
    solanaCluster: process.env.NEXT_PUBLIC_SOLANA_CLUSTER || "devnet",
    aiProvider: process.env.GEMINI_API_KEY
      ? "gemini"
      : process.env.OPENAI_API_KEY
      ? "openai"
      : "local-botanical",
  });
}
