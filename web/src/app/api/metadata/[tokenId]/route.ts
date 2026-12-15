import { NextResponse } from "next/server";

export async function GET(
  _req: Request,
  context: { params: Promise<{ tokenId: string }> }
) {
  const { tokenId } = await context.params;
  const idNum = Number(tokenId) || 1;

  // Crisp pixel-art SVG badge embedded as data URI so KubScan renders immediately
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 24 24" shape-rendering="crispEdges">
    <rect width="24" height="24" fill="#071310"/>
    <rect x="2" y="2" width="20" height="20" fill="#0f2922"/>
    <rect x="6" y="17" width="12" height="2" fill="#fbbf24"/>
    <rect x="7" y="19" width="10" height="4" fill="#9a4a2a"/>
    <rect x="11" y="10" width="2" height="7" fill="#7c4a2d"/>
    <rect x="6" y="6" width="12" height="5" fill="#10b981"/>
    <rect x="8" y="4" width="8" height="3" fill="#6ee7b7"/>
    <rect x="8" y="8" width="2" height="2" fill="#facc15"/>
    <rect x="14" y="7" width="2" height="2" fill="#f43f5e"/>
    <rect x="11" y="5" width="2" height="2" fill="#c084fc"/>
  </svg>`;

  const image = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;

  return NextResponse.json({
    name: `Pixel Grove Heritage Seed #${idNum}`,
    description:
      "On-chain seed NFT from Pixel Grove on KUB Chain. Its line, V/B/L genes and traits were rolled on chain; bred seeds trade for USDT on the Pixel Grove market.",
    image,
    external_url: process.env.NEXT_PUBLIC_APP_URL || "https://pixel-grove.vercel.app",
    attributes: [
      { trait_type: "Collection", value: "Pixel Grove Heritage" },
      { trait_type: "Token ID", value: idNum },
      { trait_type: "Network", value: "KUB Chain (96)" },
    ],
  });
}
