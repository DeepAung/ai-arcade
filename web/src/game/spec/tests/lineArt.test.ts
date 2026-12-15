import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { BASE_LINES, LOCI, expressLine, type LineDef } from "../index.ts";
import { artPalette, artPrompt, codeToLook, keyColor, lineArtUrl, lookToCode, rgb, type LineLook } from "../../../lib/lineArt/look.ts";
import { GRID, overlap, pixelize } from "../../../lib/lineArt/pixelize.ts";
import { referenceSvg } from "../../../lib/lineArt/reference.ts";
import { paintLine } from "../../../lib/lineArt/generate.ts";

const look = (over: Partial<LineLook> = {}): LineLook => ({ tree: "round", leaf: "teal", shape: "star", fruit: "gold", pattern: "plain", part: null, ...over });
const ids = (locus: number) => LOCI[locus].alleles.map((x) => x.id);
const raw = (svg: string) => sharp(Buffer.from(svg)).resize(512, 512).removeAlpha().raw().toBuffer();

test("a look survives the round trip through its URL code, also two-tone and with a signature part", () => {
  const two: LineDef = { ...BASE_LINES[0], alleles: [[0, 0], [0, 1], [2, 2], [0, 1], [4, 4]], signaturePart: 7 };
  assert.equal(expressLine(two)[1].second !== undefined, true, "two dominant leaf colours show both");
  for (const line of [...BASE_LINES, two]) {
    const got = codeToLook(lookToCode(line))!;
    const [tree, leaf, shape, fruit, pattern] = expressLine(line).map((l, i) => LOCI[i].alleles[l.allele].id);
    assert.deepEqual([got.tree, got.leaf, got.shape, got.fruit, got.pattern, got.part], [tree, leaf, shape, fruit, pattern, line.signaturePart]);
  }
  assert.ok(codeToLook(lookToCode(two))!.leaf2 && codeToLook(lookToCode(two))!.fruit2);
  assert.match(lineArtUrl(two), /^\/api\/line-art\?v=\d+&look=[\d_x-]+$/);
});

test("only known looks pass: nobody can send their own text or an unknown allele", () => {
  for (const bad of [null, "", "hello", "8-0-0-0-0-x", "0-12-0-0-0-x", "0-0-6-0-0-x", "0-0-0-12-0-x", "0-0-0-0-8-x", "0-0-0-0-0-8", "0-0_99-0-0-0-x", "0-0-0-0-0-x&p=1", "0-0-0-0-0-x\n"]) {
    assert.equal(codeToLook(bad), null, String(bad));
  }
});

test("the background never has a colour of the plant, for every leaf and fruit colour", () => {
  for (const leaf of ids(1)) {
    for (const fruit of ids(3)) {
      const p = artPalette(look({ leaf, fruit }));
      const [r, g, b] = rgb(keyColor(p).hex);
      const near = [...p.leaf, ...p.fruit, ...p.other].some((c) => Math.hypot(c[0] - r, c[1] - g, c[2] - b) < 60);
      assert.equal(near, false, `${leaf} + ${fruit} on ${keyColor(p).name}`);
    }
  }
});

test("every tree and fruit shape comes out as a sprite in the line's own colours, standing on the bottom centre", async () => {
  for (const tree of ids(0)) {
    for (const shape of ids(2)) {
      const l = look({ tree, shape });
      const sprite = pixelize(await raw(referenceSvg(l)), 512, artPalette(l));
      assert.ok(sprite.ok, `${tree} ${shape}: ${sprite.ok ? "" : sprite.reason}`);
      const allowed = new Set([...artPalette(l).leaf, ...artPalette(l).fruit, ...artPalette(l).other].map(String));
      const foot: number[] = [];
      for (let i = 0; i < GRID * GRID; i++) {
        if (sprite.rgba[i * 4 + 3] === 0) continue;
        assert.ok(allowed.has(String(sprite.rgba.slice(i * 4, i * 4 + 3))));
        if (i >= GRID * (GRID - 1)) foot.push(i % GRID);
      }
      assert.ok(foot.length > 0 && Math.abs(foot.reduce((a, b) => a + b, 0) / foot.length - 31.5) <= 1.5, `${tree} stands in the pot`);
    }
  }
});

test("leaves and fruit of the same colour are not refused", async () => {
  const l = look({ tree: "tall", leaf: "lime", leaf2: "olive", fruit: "lime", shape: "round" });
  assert.ok(pixelize(await raw(referenceSvg(l).replaceAll("#8cc63f", "#a0d030")), 512, artPalette(l)).ok);
});

test("the gates refuse a busy background, an empty picture, the wrong leaf colour and missing fruit", async () => {
  const l = look();
  const reason = async (svg: string) => {
    const s = pixelize(await raw(svg), 512, artPalette(l));
    return s.ok ? "ok" : s.reason;
  };
  const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480"><rect width="480" height="480" fill="#ff00ff"/>${body}</svg>`;
  assert.match(await reason(svg(`<rect width="240" height="480" fill="#333"/>`)), /background/);
  assert.match(await reason(svg("")), /covers 0%/);
  assert.match(await reason(svg(`<circle cx="240" cy="240" r="160" fill="#7c4a2d"/>`)), /leaf colour/);
  assert.match(await reason(svg(`<circle cx="240" cy="240" r="160" fill="#2a9d8f"/>`)), /no fruit/);
});

test("a clearly different silhouette is told apart", async () => {
  const mask = async (tree: string) => {
    const l = look({ tree });
    const s = pixelize(await raw(referenceSvg(l)), 512, artPalette(l));
    assert.ok(s.ok);
    return s.rgba;
  };
  const round = await mask("round");
  assert.equal(overlap(round, round), 1);
  for (const tree of ["bush", "cone"]) assert.ok(overlap(round, await mask(tree)) < 0.6, tree);
});

test("painting: the reference goes along, a refused picture is tried with the next seed, an API error stops at once", async (t) => {
  const l = look({ part: 1 });
  const good = (await sharp(Buffer.from(referenceSvg(l))).jpeg().toBuffer()).toString("base64");
  const bad = (await sharp({ create: { width: 512, height: 512, channels: 3, background: "#808080" } }).png().toBuffer()).toString("base64");
  t.mock.method(console, "warn", () => {});
  const seeds: number[] = [];
  let answers: (string | number)[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: { body: FormData; headers: Record<string, string> }) => {
    assert.match(url, /accounts\/acc\/ai\/run\/@cf\//);
    assert.equal(init.headers.Authorization, "Bearer tok");
    assert.ok((init.body.get("input_image_0") as Blob).size > 1000);
    assert.equal(init.body.get("prompt"), artPrompt(l));
    seeds.push(Number(init.body.get("seed")));
    const a = answers.shift()!;
    return typeof a === "number" ? new Response("{}", { status: a }) : Response.json({ result: { image: a } });
  });
  const bush = (await sharp(Buffer.from(referenceSvg({ ...l, tree: "bush" }))).png().toBuffer()).toString("base64");
  answers = [bush, good];
  const png = await paintLine("0-4-5-10-0-1", l, "acc", "tok");
  const meta = await sharp(Buffer.from(png!, "base64")).metadata();
  assert.deepEqual([meta.width, meta.height, meta.hasAlpha], [GRID, GRID, true]);
  assert.equal(seeds[1], seeds[0] + 1);

  answers = Array(9).fill(bad);
  assert.equal(await paintLine("0-4-5-10-0-1", l, "acc", "tok"), null);
  assert.equal(answers.length, 4, "5 tries at most");
  answers = [429, good];
  await assert.rejects(paintLine("0-4-5-10-0-1", l, "acc", "tok"), /429/);
  assert.equal(answers.length, 1, "no retry when the quota is gone");
});
