import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Self-hosted (no build-time fetch from Google Fonts).
const inter = localFont({
  src: "./fonts/inter-latin-wght.woff2",
  weight: "100 900",
  variable: "--font-inter",
  display: "swap",
});
const notoThai = localFont({
  src: "./fonts/noto-sans-thai-wght.woff2",
  weight: "100 900",
  variable: "--font-noto-thai",
  display: "swap",
});
const silkscreen = localFont({
  src: [
    { path: "./fonts/silkscreen-latin-400.woff2", weight: "400" },
    { path: "./fonts/silkscreen-latin-700.woff2", weight: "700" },
  ],
  variable: "--font-silkscreen",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Pixel Grove — On-Chain Seed Splicing on KUB Chain",
  description:
    "Splice pixel seeds, breed rare cultivars with AI naming & Durian Entropy randomness, trade bred seeds for USDT on KUB Chain, and unlock the Solana Greenhouse Pass.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#9b6744",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${notoThai.variable} ${silkscreen.variable}`}
    >
      <body className="min-h-dvh antialiased selection:bg-leaf/40">{children}</body>
    </html>
  );
}
