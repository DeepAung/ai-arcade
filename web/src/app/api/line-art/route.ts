import { unstable_cache } from "next/cache";
import { paintLine } from "@/lib/lineArt/generate";
import { ART_VERSION, codeToLook } from "@/lib/lineArt/look";

export const maxDuration = 60;

/**
 * GET /api/line-art?v=1&look=0-5_7-1-3-0-4 : the 64x64 PNG of a line. Painted once, then served from the cache to
 * every player. Without a token, quota or answer it sends 204 and the game keeps its own drawing.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const code = params.get("look");
  const look = codeToLook(code);
  // Only the current version: any other number would get past the cache and spend quota.
  if (!look || !code || params.get("v") !== String(ART_VERSION)) return new Response("bad look", { status: 400 });

  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = process.env;
  const none = new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  if (!account || !token) return none;
  try {
    // A line that failed every try is kept as null too, so it does not spend quota again. Raise ART_VERSION to retry.
    const png = await unstable_cache(() => paintLine(code, look, account, token), ["line-art", String(ART_VERSION), code])();
    if (!png) return new Response(null, { status: 204, headers: { "Cache-Control": "public, max-age=3600" } });
    return new Response(new Uint8Array(Buffer.from(png, "base64")), {
      headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable" },
    });
  } catch (e) {
    console.error("line-art:", e instanceof Error ? e.message : e);
    return none;
  }
}
