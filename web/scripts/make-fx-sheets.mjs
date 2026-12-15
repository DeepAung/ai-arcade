// Draws the Legendary and Mythic aura sprite sheets: node scripts/make-fx-sheets.mjs
// One PNG per tier, 24 frames of 64x64 from left to right, in 3 rows:
//   row 1 aura behind the fruit (loop) · row 2 sparks in front of it (loop) · row 3 burst of the reveal (plays once)
// globals.css (.fx-aura, .fx-reveal-burst) plays them; change FRAMES there too if it changes here.
import sharp from "sharp";

const S = 64;
const FRAMES = 24;
const ROWS = 3;
const TAU = Math.PI * 2;
const C = (S - 1) / 2;
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const frac = (v) => v - Math.floor(v);
const dither = (x, y) => [0, 2, 3, 1][(x & 1) + (y & 1) * 2] / 4 - 0.375; // 2x2 Bayer, about -0.4..0.4

function sheet() {
  const data = Buffer.alloc(S * FRAMES * S * ROWS * 4);
  const put = (f, row, x, y, hex, alpha = 1) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || y < 0 || x >= S || y >= S) return;
    data.set([...rgb(hex), Math.round(alpha * 255)], ((row * S + y) * S * FRAMES + f * S + x) * 4);
  };
  return { data, put };
}

/** Four-point star that grows and shrinks: level 0..1. */
function star(put, f, row, x, y, level, core, edge) {
  const n = Math.round(level * 5);
  if (n === 0) return;
  for (let i = 1; i < n; i++) for (const [dx, dy] of [[i, 0], [-i, 0], [0, i], [0, -i]]) put(f, row, x + dx, y + dy, i === n - 1 ? edge : core);
  if (n > 3) for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) put(f, row, x + dx, y + dy, edge);
  put(f, row, x, y, core);
}

const eachPixel = (draw) => {
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const dx = x - C;
      const dy = y - C;
      draw(x, y, Math.hypot(dx, dy), Math.atan2(dy, dx), dy);
    }
};

/** Ring, shards and stars flying out; the last frame is empty. */
function burst(put, colors) {
  for (let f = 0; f < FRAMES - 1; f++) {
    const t = f / (FRAMES - 1);
    const out = 1 - (1 - t) ** 3;
    eachPixel((x, y, r) => {
      const width = 5 * (1 - t);
      const d = Math.abs(r - (4 + 27 * out)) + dither(x, y) * 2.5 * (1 + t);
      if (d < width) put(f, 2, x, y, d < width * 0.4 ? colors[0] : colors[1], d < width * 0.4 ? 1 : 0.8);
      if (t < 0.22 && r < 13 * (1 - t * 3)) put(f, 2, x, y, colors[0]);
    });
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * TAU + 0.2;
      const reach = (i % 2 ? 22 : 30) * out;
      const size = t < 0.35 ? 3 : t < 0.7 ? 2 : 1;
      for (let k = 0; k < size * 2; k++) put(f, 2, C + Math.cos(a) * (reach - k), C + Math.sin(a) * (reach - k) + t * t * 6, colors[1 + (i % (colors.length - 1))]);
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.6;
      star(put, f, 2, C + Math.cos(a) * 24 * out, C + Math.sin(a) * 24 * out, Math.sin(Math.PI * t), colors[0], colors[1 + (i % (colors.length - 1))]);
    }
  }
}

/** Golden fire with turning rays; embers rise behind and in front of the fruit. */
function legendary() {
  const { data, put } = sheet();
  for (let f = 0; f < FRAMES; f++) {
    const t = f / FRAMES;
    eachPixel((x, y, r, a, dy) => {
      // 8 rays, an eighth of a turn per loop, so the last frame meets the first
      const near = Math.min(...Array.from({ length: 8 }, (_, k) => Math.abs(wrap(a - (k / 8 + t / 8) * TAU))));
      const reach = 27 + 3 * Math.sin(TAU * t * 2);
      if (r < reach && near * r < 3.4 * (1 - r / (reach + 3)) + 0.6) put(f, 0, x, y, r > 24 ? "#f4c542" : "#ffe27a", r > 24 ? 0.75 : 0.95);
      // the fire: a wobbling outline, taller at the top
      const up = Math.max(0, -dy / (r || 1));
      const edge =
        16.5 + 0.6 * Math.sin(3 * a + TAU * t) + 0.6 * Math.sin(7 * a - TAU * 2 * t) +
        up * (4 + 2.6 * Math.sin(9 * a + TAU * 2 * t) + 2.4 * Math.sin(14 * a - TAU * 3 * t));
      const depth = edge - r + dither(x, y) * 1.6;
      if (depth > 0) put(f, 0, x, y, depth < 2 ? "#e8791f" : depth < 4.5 ? "#f7a928" : depth < 7.5 ? "#ffd34d" : "#fff3b0");
    });
    for (let i = 0; i < 14; i++) {
      const p = frac(t + i * 0.381);
      const x = C + Math.sin(i * 2.4) * 21 + Math.sin(TAU * (p + i / 5)) * 2.5;
      const y = C + 18 - p * 46;
      const row = i % 2;
      const color = p < 0.4 ? "#fff3b0" : p < 0.75 ? "#ffc53d" : "#e8791f";
      put(f, row, x, y, color);
      if (p < 0.6) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1]]) put(f, row, x + dx, y + dy, "#f7a928");
    }
    [[12, 17], [51, 22], [15, 46], [50, 47], [33, 7]].forEach(([x, y], i) => star(put, f, 1, x, y, Math.max(0, Math.sin(TAU * (t + i / 5))), "#ffffff", "#ffc53d"));
  }
  burst(put, ["#fffbe0", "#ffd34d", "#f7a928", "#e8791f"]);
  return data;
}

/** A turning pink, violet and blue galaxy; six orbs circle the fruit, passing behind and in front of it. */
function mythic() {
  const { data, put } = sheet();
  const main = ["#f35fb0", "#a855f7", "#38bdf8"];
  const light = ["#ffc2e4", "#e0c3ff", "#bdeaff"];
  for (let f = 0; f < FRAMES; f++) {
    const t = f / FRAMES;
    eachPixel((x, y, r, a) => {
      // 6 spiral arms in 3 colours, half a turn per loop
      const turn = frac((a + r * 0.055) / TAU - t / 2) * 6;
      const arm = Math.floor(turn) % 3;
      const inArm = Math.abs(frac(turn) - 0.5) * 2; // 0 in the middle of an arm, 1 between two
      const fade = (r - 13) / 17;
      const v = 1 - inArm - fade * 0.75 + dither(x, y) * 0.35;
      if (r < 30 && v > 0.12) put(f, 0, x, y, v > 0.62 ? light[arm] : main[arm], r > 25 ? 0.75 : 0.95);
      const glow = 13 + 1.2 * Math.sin(4 * a + TAU * t) - r + dither(x, y) * 2;
      if (glow > 0) put(f, 0, x, y, glow > 4 ? "#ffffff" : light[arm]);
      const ring = Math.abs(r - (13 + 18 * t)) + dither(x, y) * 2 * t;
      if (ring < 1.1 * (1 - t) + 0.2) put(f, 0, x, y, "#ffffff", 0.9);
    });
    for (let i = 0; i < 6; i++)
      for (let trail = 5; trail >= 0; trail--) {
        const a = (i / 6 + t / 2) * TAU - trail * 0.1; // 3 colours twice over: half a turn is a full loop
        const ex = Math.cos(a) * 27;
        const ey = Math.sin(a) * 10;
        const x = C + ex * 0.94 + ey * 0.34;
        const y = C - ex * 0.34 + ey * 0.94;
        const row = Math.sin(a) > 0 ? 1 : 0;
        if (trail > 0) {
          put(f, row, x, y, trail > 3 ? main[i % 3] : light[i % 3], 0.9);
          continue;
        }
        for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1]]) put(f, row, x + dx, y + dy, main[i % 3]);
        put(f, row, x, y - 1, "#ffffff");
        put(f, row, x, y, light[i % 3]);
      }
    [[11, 15], [52, 18], [13, 49], [53, 46], [32, 6], [33, 58], [7, 31]].forEach(([x, y], i) =>
      star(put, f, 1, x, y, Math.max(0, Math.sin(TAU * (t + i / 7))), "#ffffff", main[i % 3]),
    );
  }
  burst(put, ["#ffffff", ...main]);
  return data;
}

for (const [tier, data] of Object.entries({ legendary: legendary(), mythic: mythic() })) {
  const file = new URL(`../src/assets/fx/${tier}.png`, import.meta.url);
  const { size } = await sharp(data, { raw: { width: S * FRAMES, height: S * ROWS, channels: 4 } }).png({ palette: true, compressionLevel: 9 }).toFile(process.platform === "win32" ? file.pathname.slice(1) : file.pathname);
  console.log(tier, `${S * FRAMES}x${S * ROWS}`, size, "bytes");
}
