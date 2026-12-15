import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pixel Grove — On-Chain Seed Splicing on KUB Chain",
  description:
    "Splice pixel seeds, breed rare cultivars with AI naming & Durian Entropy randomness, trade with USDT on KUB Chain, and unlock cross-chain Solana Sunberries.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#071310",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-dvh antialiased selection:bg-emerald-500/30">
        {children}
      </body>
    </html>
  );
}
