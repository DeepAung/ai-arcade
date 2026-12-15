// Turns a model picture into a game sprite: cut the flat background, snap every pixel to the line's own colours,
// shrink to GRID x GRID by majority vote, and refuse pictures that do not show the plant (the gates).

import { distance, type ArtPalette, type Rgb } from "./look.ts";

export const GRID = 64;
/** How far (redmean) a pixel may be from the background and still be background: reached from the edge / anywhere. */
const FLOOD = 110 ** 2;
const HOLE = 60 ** 2;
/** Leaf and fruit closer than this cannot be told apart, so the fruit gate is skipped. */
const SAME = 90 ** 2;

export type Sprite = { ok: true; rgba: Uint8Array } | { ok: false; reason: string };

/** How much two sprites cover the same cells: 0 = nothing in common, 1 = the same silhouette. */
export function overlap(a: Uint8Array, b: Uint8Array): number {
  let both = 0;
  let either = 0;
  for (let i = 3; i < a.length; i += 4) {
    if (a[i] && b[i]) both++;
    if (a[i] || b[i]) either++;
  }
  return either === 0 ? 0 : both / either;
}

/** `px` = RGB bytes of a size x size picture. */
export function pixelize(px: Uint8Array, size: number, palette: ArtPalette): Sprite {
  const at = (i: number): Rgb => [px[i * 3], px[i * 3 + 1], px[i * 3 + 2]];

  // 1. Background: what the edge of the picture mostly is, flooded inward, plus gaps between the leaves.
  const edge: number[] = [];
  for (let i = 0; i < size; i++) edge.push(i, (size - 1) * size + i, i * size, i * size + size - 1);
  const median = (c: number) => edge.map((i) => px[i * 3 + c]).sort((a, b) => a - b)[edge.length >> 1];
  const back: Rgb = [median(0), median(1), median(2)];
  const isBack = new Uint8Array(size * size);
  const queue = edge.filter((i) => distance(at(i), back) < FLOOD);
  if (queue.length < edge.length * 0.9) return { ok: false, reason: "no plain background" };
  for (const i of queue) isBack[i] = 1;
  while (queue.length > 0) {
    const i = queue.pop()!;
    const x = i % size;
    for (const n of [x > 0 ? i - 1 : -1, x < size - 1 ? i + 1 : -1, i - size, i + size]) {
      if (n < 0 || n >= size * size || isBack[n] || distance(at(n), back) >= FLOOD) continue;
      isBack[n] = 1;
      queue.push(n);
    }
  }
  for (let i = 0; i < isBack.length; i++) if (!isBack[i] && distance(at(i), back) < HOLE) isBack[i] = 1;

  // 2. Every pixel to the nearest allowed colour, then each cell takes its most common one (-1 = see-through).
  const colors = [...palette.leaf, ...palette.fruit, ...palette.other];
  const nearest = new Map<number, number>();
  const snap = (i: number): number => {
    const c = at(i);
    const id = (c[0] << 16) | (c[1] << 8) | c[2];
    let best = nearest.get(id);
    if (best === undefined) {
      best = 0;
      for (let k = 1; k < colors.length; k++) if (distance(c, colors[k]) < distance(c, colors[best])) best = k;
      nearest.set(id, best);
    }
    return best;
  };
  let cells = new Int16Array(GRID * GRID).fill(-1);
  for (let cell = 0; cell < cells.length; cell++) {
    const [cx, cy] = [cell % GRID, Math.floor(cell / GRID)];
    const votes = new Uint16Array(colors.length);
    let solid = 0;
    let total = 0;
    for (let y = Math.floor((cy * size) / GRID); y < Math.floor(((cy + 1) * size) / GRID); y++) {
      for (let x = Math.floor((cx * size) / GRID); x < Math.floor(((cx + 1) * size) / GRID); x++) {
        total++;
        if (isBack[y * size + x]) continue;
        solid++;
        votes[snap(y * size + x)]++;
      }
    }
    if (solid * 2 >= total) cells[cell] = votes.indexOf(Math.max(...votes));
  }

  // 3. Drop loose specks, then check what is left.
  const seen = new Uint8Array(cells.length);
  for (let start = 0; start < cells.length; start++) {
    if (seen[start] || cells[start] < 0) continue;
    const blob = [start];
    seen[start] = 1;
    for (let k = 0; k < blob.length; k++) {
      const x = blob[k] % GRID;
      for (const n of [x > 0 ? blob[k] - 1 : -1, x < GRID - 1 ? blob[k] + 1 : -1, blob[k] - GRID, blob[k] + GRID]) {
        if (n < 0 || n >= cells.length || seen[n] || cells[n] < 0) continue;
        seen[n] = 1;
        blob.push(n);
      }
    }
    if (blob.length < 6) for (const i of blob) cells[i] = -1;
  }
  const filled = [...cells.keys()].filter((i) => cells[i] >= 0);
  const share = filled.length / cells.length;
  if (share < 0.12 || share > 0.75) return { ok: false, reason: `plant covers ${Math.round(share * 100)}% of the picture` };
  const leafEnd = palette.leaf.length;
  const fruitEnd = leafEnd + palette.fruit.length;
  // A lime leaf may land on the lime of the fruit: a fruit colour that looks like a leaf colour counts as leaf.
  const leafy = colors.map((c, k) => k < leafEnd || (k < fruitEnd && palette.leaf.some((l) => distance(l, c) < SAME)));
  const leaves = filled.filter((i) => leafy[cells[i]]).length / filled.length;
  if (leaves < 0.25) return { ok: false, reason: `only ${Math.round(leaves * 100)}% leaf colour` };
  const distinct = palette.fruit.some((_, k) => k % 5 === 2 && [...palette.leaf, ...palette.other].every((c) => distance(c, palette.fruit[k]) > SAME));
  const fruits = filled.filter((i) => cells[i] >= leafEnd && cells[i] < fruitEnd).length / filled.length;
  if (distinct && fruits < 0.015) return { ok: false, reason: "no fruit in the fruit colour" };

  // 4. Stand the trunk on the bottom centre: the game puts that point in the soil.
  const xs = filled.map((i) => i % GRID);
  const bottom = Math.floor(filled[filled.length - 1] / GRID);
  const foot = filled.filter((i) => Math.floor(i / GRID) > bottom - 3).map((i) => i % GRID);
  const wanted = Math.round(GRID / 2 - 0.5 - foot.reduce((a, b) => a + b, 0) / foot.length);
  const dx = Math.max(-Math.min(...xs), Math.min(GRID - 1 - Math.max(...xs), wanted));
  const dy = GRID - 1 - bottom;
  const rgba = new Uint8Array(GRID * GRID * 4);
  for (const i of filled) rgba.set([...colors[cells[i]], 255], (i + dy * GRID + dx) * 4);
  return { ok: true, rgba };
}
