// What a picture of a line depends on: its 5 locked looks and its signature part, nothing else. The code goes in
// the URL, so every player asks for the same picture and the server never draws from text a visitor wrote.

import { FRUIT_ART, LEAF_ART, type Palette } from "../../game/linePalettes.ts";
import { LOCI, SIGNATURE_PARTS, expressLine, type LineDef, type Look } from "../../game/spec/index.ts";

/** Raise it when the prompt, the reference drawing or pixelize.ts change: every line is painted again. */
export const ART_VERSION = 1;

export interface LineLook {
  /** Allele ids. */
  tree: string;
  shape: string;
  pattern: string;
  leaf: string;
  leaf2?: string;
  fruit: string;
  fruit2?: string;
  part: number | null;
}

const two = (look: Look) => (look.second === undefined ? `${look.allele}` : `${look.allele}_${look.second}`);

/** "0-5_7-1-3-0-4": tree, leaf (two-tone: both), fruit shape, fruit colour, pattern, signature part ("x" = none). */
export function lookToCode(line: LineDef): string {
  return [...expressLine(line).map(two), line.signaturePart ?? "x"].join("-");
}

export function lineArtUrl(line: LineDef): string {
  return `/api/line-art?v=${ART_VERSION}&look=${lookToCode(line)}`;
}

/** The look of a code, or null when it is not one. Only known alleles pass. */
export function codeToLook(code: string | null): LineLook | null {
  const m = /^(\d)-(\d\d?)(?:_(\d\d?))?-(\d)-(\d\d?)(?:_(\d\d?))?-(\d)-(\d|x)$/.exec(code ?? "");
  if (!m) return null;
  const id = (locus: number, i: string | undefined) => (i === undefined ? undefined : LOCI[locus].alleles[Number(i)]?.id);
  const [tree, leaf, leaf2, shape, fruit, fruit2, pattern] = [id(0, m[1]), id(1, m[2]), id(1, m[3]), id(2, m[4]), id(3, m[5]), id(3, m[6]), id(4, m[7])];
  const part = m[8] === "x" ? null : Number(m[8]);
  if (!tree || !leaf || !shape || !fruit || !pattern || (m[3] && !leaf2) || (m[6] && !fruit2) || (part !== null && !SIGNATURE_PARTS[part])) return null;
  return { tree, leaf, leaf2, shape, fruit, fruit2, pattern, part };
}

export type Rgb = readonly [number, number, number];
export const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;
/** Squared "redmean" distance: close enough to what the eye sees for picking colours. */
export function distance(a: Rgb, b: Rgb): number {
  const red = (a[0] + b[0]) / 2;
  const [r, g, bl] = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  return (2 + red / 256) * r * r + 4 * g * g + (2 + (255 - red) / 256) * bl * bl;
}

export const OUTLINE = "#2b1a12";
const TRUNK = ["#a8693f", "#7c4a2d", "#54301a"];
const PART_COLORS: readonly (readonly string[])[] = [
  ["#6b5a3a", "#a59a6a"], // Thorn crown
  ["#f4c542", "#b45309"], // Lantern
  ["#e66d65", "#9f1239"], // Ribbon
  ["#8ccbe8", "#3f7fa3"], // Bird
  ["#e66d65", "#fff8e9"], // Mushroom
  ["#fde68a", "#d8b030"], // Crescent
  ["#f4c542", "#fff3b0"], // Star topper
  ["#4b9a34", "#86c96a"], // Vines
];

const mix = (a: Rgb, b: Rgb): Rgb => a.map((x, i) => Math.round((x + b[i]) / 2)) as unknown as Rgb;
/** Five tones from light to dark. */
function ramp({ light, main, dark }: Palette): Rgb[] {
  const [l, m, d] = [rgb(light), rgb(main), rgb(dark)];
  return [l, mix(l, m), m, mix(m, d), d];
}

export interface ArtPalette {
  leaf: Rgb[];
  fruit: Rgb[];
  other: Rgb[];
}

/** Every colour the finished picture may use. Snapping to it keeps the locked leaf and fruit colours true. */
export function artPalette(look: LineLook): ArtPalette {
  return {
    leaf: [...ramp(LEAF_ART[look.leaf]), ...(look.leaf2 ? ramp(LEAF_ART[look.leaf2]) : [])],
    fruit: [...ramp(FRUIT_ART[look.fruit]), ...(look.fruit2 ? ramp(FRUIT_ART[look.fruit2]) : [])],
    other: [OUTLINE, ...TRUNK, ...(look.part === null ? [] : PART_COLORS[look.part])].map(rgb),
  };
}

const KEYS = [
  { hex: "#ffffff", name: "white" },
  { hex: "#ff00ff", name: "magenta" },
  { hex: "#00ffff", name: "cyan" },
  { hex: "#0000ff", name: "blue" },
] as const;

/** The flat background to ask for: the candidate farthest from every colour of the plant, so cutting it out is safe. */
export function keyColor(palette: ArtPalette): (typeof KEYS)[number] {
  const used = [...palette.leaf, ...palette.fruit, ...palette.other];
  const room = (hex: string) => Math.min(...used.map((c) => distance(c, rgb(hex))));
  return KEYS.reduce((best, k) => (room(k.hex) > room(best.hex) ? k : best));
}

const TREE_WORDS: Record<string, string> = {
  round: "round ball-shaped canopy",
  bush: "low wide bush, short trunk",
  tall: "tall narrow canopy",
  cone: "cone-shaped canopy like a fir",
  spreading: "flat wide umbrella canopy",
  droop: "weeping canopy with hanging branches",
  spiky: "spiky canopy with pointed leaves sticking out",
  palm: "palm tree with long curved fronds",
};
const SHAPE_WORDS: Record<string, string> = {
  round: "round", pear: "pear-shaped", oval: "oval", cluster: "grape-like clusters of", pod: "long pod-shaped", star: "star-shaped",
};
const PATTERN_WORDS: Record<string, string> = {
  plain: "even leaves",
  ripple: "leaves in soft wavy ripples",
  bands: "leaves in horizontal bands",
  rings: "leaves in concentric rings",
  mosaic: "leaves in mosaic patches",
  lace: "lacy, airy leaves",
  starburst: "leaves bursting out from the centre",
  golden_spiral: "leaves arranged in a spiral",
};
const PART_WORDS = [
  "a small crown of thorns on top",
  "one small glowing lantern hanging from a branch",
  "a ribbon tied around the trunk",
  "one tiny bird sitting on the canopy",
  "a small mushroom growing at the trunk",
  "a small crescent moon ornament on top",
  "a small star on the very top",
  "thin vines wrapped around the trunk",
];
const colorWords = (ids: (string | undefined)[], locus: number) =>
  ids.filter((x) => x !== undefined).map((x) => LOCI[locus].alleles.find((al) => al.id === x)!.name.toLowerCase()).join(" and ");

/** The description of a line, built from tables only (requirements 2.9). Image 0 is the reference drawing. */
export function artPrompt(look: LineLook): string {
  return [
    "Redraw image 0 as a polished 16-bit pixel art sprite for a cozy farming game.",
    `One small fruit tree: ${TREE_WORDS[look.tree]}, ${colorWords([look.leaf, look.leaf2], 1)} leaves, ${PATTERN_WORDS[look.pattern]},`,
    `with several big ${colorWords([look.fruit, look.fruit2], 3)} ${SHAPE_WORDS[look.shape]} fruits${look.part === null ? "" : `, and ${PART_WORDS[look.part]}`}.`,
    "Keep the silhouette, the leaf colour and the fruit colour of image 0. Leafy texture, soft three-tone shading, thick dark outline, chunky pixels, front view.",
    "The whole tree is visible and centered, its trunk ends at the bottom.",
    `Plain flat solid ${keyColor(artPalette(look)).name} background. No pot, no ground, no grass, no shadow, no frame, no text.`,
  ].join(" ");
}
