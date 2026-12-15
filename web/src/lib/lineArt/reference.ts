// The rough drawing the image model starts from: the line's silhouette, leaf colour, fruit shape and fruit colour.
// It is what keeps a picture true to the genes; words alone do not.

import { FRUIT_ART, LEAF_ART } from "../../game/linePalettes.ts";
import { OUTLINE, artPalette, keyColor, type LineLook } from "./look.ts";

/** The model takes references smaller than 512 px. */
export const REFERENCE_SIZE = 480;

type Point = readonly [number, number];

const burst = (cx: number, cy: number, outer: number, inner: number, tips: number): string =>
  Array.from({ length: tips * 2 }, (_, i) => {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i * Math.PI) / tips - Math.PI / 2;
    return `${Math.round(cx + r * Math.cos(a))},${Math.round(cy + r * Math.sin(a))}`;
  }).join(" ");

const FRONDS = [-165, -130, -100, -80, -50, -15, 15, 165];
/** Canopy outline, where its fruit hang, and how high the trunk goes, per tree allele. */
const TREES: Record<string, { canopy: string; fruit: readonly Point[]; trunkTop: number }> = {
  round: { canopy: `<circle cx="240" cy="190" r="155"/>`, fruit: [[160, 160], [250, 120], [325, 185], [195, 255], [285, 265]], trunkTop: 300 },
  bush: { canopy: `<ellipse cx="240" cy="270" rx="195" ry="130"/>`, fruit: [[130, 260], [215, 210], [310, 215], [355, 290], [235, 315]], trunkTop: 380 },
  tall: { canopy: `<ellipse cx="240" cy="195" rx="100" ry="175"/>`, fruit: [[215, 90], [275, 150], [195, 205], [280, 250], [220, 305]], trunkTop: 340 },
  cone: { canopy: `<polygon points="240,20 400,360 80,360"/>`, fruit: [[240, 130], [200, 215], [290, 235], [160, 310], [320, 315], [240, 300]], trunkTop: 350 },
  spreading: { canopy: `<ellipse cx="240" cy="150" rx="210" ry="90"/>`, fruit: [[110, 165], [185, 120], [270, 175], [345, 130], [375, 180]], trunkTop: 220 },
  droop: {
    canopy: `<path d="M50 190 Q60 40 240 40 Q420 40 430 190 L430 350 Q405 385 385 350 L375 250 L340 250 L335 330 Q310 365 290 330 L285 250 L195 250 L190 330 Q170 365 145 330 L140 250 L105 250 L95 350 Q75 385 50 350 Z"/>`,
    fruit: [[160, 130], [250, 90], [330, 150], [75, 270], [405, 275], [240, 190]],
    trunkTop: 240,
  },
  spiky: { canopy: `<polygon points="${burst(240, 200, 180, 110, 11)}"/>`, fruit: [[175, 175], [250, 135], [310, 195], [205, 255], [280, 265]], trunkTop: 290 },
  palm: {
    canopy: FRONDS.map((a) => `<ellipse cx="310" cy="175" rx="85" ry="27" transform="rotate(${a} 240 175)"/>`).join(""),
    fruit: [[200, 210], [242, 228], [284, 210]],
    trunkTop: 175,
  },
};

const FRUITS: Record<string, string> = {
  round: `<circle r="27"/>`,
  pear: `<path d="M0 -36 Q16 -30 14 -8 Q34 6 24 26 Q0 42 -24 26 Q-34 6 -14 -8 Q-16 -30 0 -36Z"/>`,
  oval: `<ellipse rx="21" ry="33"/>`,
  cluster: `<circle cx="-15" cy="-12" r="15"/><circle cx="15" cy="-12" r="15"/><circle cy="14" r="15"/>`,
  pod: `<ellipse rx="13" ry="42" transform="rotate(20)"/>`,
  star: `<polygon points="${burst(0, 0, 38, 17, 5)}"/>`,
};

/** SVG of a line, REFERENCE_SIZE square, on its key colour. */
export function referenceSvg(look: LineLook): string {
  const { canopy, fruit, trunkTop } = TREES[look.tree];
  const leaf = LEAF_ART[look.leaf];
  const leaf2 = LEAF_ART[look.leaf2 ?? look.leaf];
  const stroke = `stroke="${OUTLINE}" stroke-width="10" stroke-linejoin="round"`;
  const fruits = fruit.map(([x, y], i) => {
    const color = FRUIT_ART[i % 2 === 1 && look.fruit2 ? look.fruit2 : look.fruit];
    return `<g transform="translate(${x} ${y})" fill="${color.main}" stroke="${OUTLINE}" stroke-width="6">${FRUITS[look.shape]}<circle cx="-8" cy="-8" r="6" fill="${color.light}" stroke="none"/></g>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${REFERENCE_SIZE}" height="${REFERENCE_SIZE}" viewBox="0 0 480 480">
<defs><clipPath id="c">${canopy}</clipPath></defs>
<rect width="480" height="480" fill="${keyColor(artPalette(look)).hex}"/>
<path d="M218 ${trunkTop} L210 440 L190 462 L290 462 L270 440 L262 ${trunkTop} Z" fill="#7c4a2d" ${stroke}/>
<g fill="${leaf.main}" ${stroke}>${canopy}</g>
<g clip-path="url(#c)"><ellipse cx="270" cy="400" rx="230" ry="120" fill="${leaf.dark}" opacity="0.6"/><ellipse cx="185" cy="95" rx="120" ry="60" fill="${leaf.light}" opacity="0.7"/>${
    look.leaf2 ? [[130, 220], [300, 90], [350, 240], [230, 290]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="48" fill="${leaf2.main}"/>`).join("") : ""
  }</g>
${fruits.join("\n")}
</svg>`;
}
