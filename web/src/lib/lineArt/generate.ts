import sharp from "sharp";
import { artPalette, artPrompt, type LineLook } from "./look.ts";
import { GRID, overlap, pixelize } from "./pixelize.ts";
import { referenceSvg } from "./reference.ts";

const MODEL = "@cf/black-forest-labs/flux-2-klein-4b";
/** Square output in px: 1 tile of 512 plus the reference is about 31 of the 10,000 free neurons a day. */
const SIZE = 512;
const MAX_TRIES = 5; // requirements 2.9: a picture that fails the gates is tried again with seed + 1

/**
 * The tree shape is a gene: a picture must share this much of the reference silhouette, which also refuses frames, pots
 * and scenery. Set on drawings, not yet on real answers of the model: lower it if good pictures are refused.
 */
const MIN_OVERLAP = 0.6;

const pixels = (picture: Buffer) => sharp(picture).flatten({ background: "#ffffff" }).resize(SIZE, SIZE, { fit: "fill" }).toColourspace("srgb").raw().toBuffer();

/** The same look always starts from the same seed, so a lost cache paints (nearly) the same plant again. */
const seedOf = (code: string): number => [...code].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261) >>> 1;

/**
 * Paints a line: reference drawing -> Cloudflare Workers AI -> 64x64 sprite. Returns a base64 PNG, or null when every
 * try failed the gates. Throws when the service does not answer (no quota, bad token, network).
 */
export async function paintLine(code: string, look: LineLook, account: string, token: string): Promise<string | null> {
  const reference = await sharp(Buffer.from(referenceSvg(look))).png().toBuffer();
  const palette = artPalette(look);
  const rough = pixelize(await pixels(reference), SIZE, palette);
  const started = Date.now();
  for (let attempt = 0; attempt < MAX_TRIES && Date.now() - started < 35_000; attempt++) {
    const form = new FormData();
    form.append("prompt", artPrompt(look));
    form.append("input_image_0", new Blob([new Uint8Array(reference)], { type: "image/png" }), "reference.png");
    form.append("width", String(SIZE));
    form.append("height", String(SIZE));
    form.append("seed", String(seedOf(code) + attempt));
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${MODEL}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: form,
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`Workers AI ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const image: unknown = (await res.json())?.result?.image;
    if (typeof image !== "string") throw new Error("Workers AI sent no image");
    const sprite = pixelize(await pixels(Buffer.from(image, "base64")), SIZE, palette);
    const match = sprite.ok && rough.ok ? overlap(rough.rgba, sprite.rgba) : 0;
    if (sprite.ok && match >= MIN_OVERLAP) {
      const png = await sharp(sprite.rgba, { raw: { width: GRID, height: GRID, channels: 4 } }).png({ palette: true }).toBuffer();
      return png.toString("base64");
    }
    console.warn(`line-art ${code}: try ${attempt + 1} refused, ${sprite.ok ? `only ${Math.round(match * 100)}% of the tree shape` : sprite.reason}`);
  }
  return null;
}
