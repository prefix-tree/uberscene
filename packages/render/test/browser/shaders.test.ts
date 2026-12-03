// Effects and transitions a file declares (effect, transition), drawn by the browser export with WebGL.
// Needs Chrome 157: the cached Chrome for Testing, or UBERSCENE_CHROMIUM.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { manifest as mediaManifest } from "../../../player/e2e/app/composition";
import generateMedia, { mediaDir } from "../../../player/e2e/gen-media";
import { directoryResolver, loadVideo, renderStill } from "../../src";
import { blankPicture, encodePng } from "../../src/png";
import { pixel, readImage } from "../helpers/output";

const scratch = join(import.meta.dirname, "..", ".tmp", "shaders");
let dir = "";

beforeAll(() => {
  generateMedia();
  mkdirSync(scratch, { recursive: true });
  dir = mkdtempSync(join(scratch, "s-"));
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/** The colour at (x, y) of a still of `body` at `time`, with the test media and these declarations. */
async function colourAt(
  name: string,
  body: string,
  declarations: string,
  time: number,
  points: [number, number][],
  /** More assets, each with the file it is read from. */
  extra: Readonly<Record<string, { kind: "lut" | "image"; file: string }>> = {},
) {
  const file = join(dir, `${name}.tsx`);
  const manifest = {
    assets: {
      ...mediaManifest.assets,
      ...Object.fromEntries(Object.entries(extra).map(([id, a]) => [id, { id, kind: a.kind, duration: 0 }])),
    },
  };
  writeFileSync(
    file,
    `import { z } from "zod";
import { Adjustment, Clip, Composition, effect, transition, Layer, Motion, Title, Track, Transition } from "@uberscene/kit";
export const manifest = ${JSON.stringify(manifest)};
${declarations}
export default function Video() {
  return (
    <Composition fps={30} width={320} height={180}>
      ${body}
    </Composition>
  );
}
`,
  );
  const loaded = await loadVideo(file);
  expect(loaded.state.errors).toEqual([]);
  const out = join(dir, `${name}.png`);
  await renderStill({
    state: loaded.state,
    media: directoryResolver(
      mediaDir,
      loaded.manifest,
      Object.fromEntries(Object.entries(extra).map(([id, a]) => [id, a.file])),
    ),
    out,
    time,
    source: loaded.source,
  });
  const image = readImage(out);
  return points.map(([x, y]) => pixel(image, x, y));
}

const INVERT = `effect({
  name: "invert-it",
  params: z.object({ amount: z.number().min(0).max(1).default(1) }),
  shader: "vec4 effect(vec2 uv) { vec4 c = texture(image, uv); return vec4(mix(c.rgb, 1.0 - c.rgb, params.amount), c.a); }",
})`;

const near = (a: number[] | undefined, b: number[]) => a?.every((v, i) => Math.abs(v - (b[i] as number)) < 40) === true;

it("runs a declared effect over a clip, with its params", async () => {
  // solid.webm is blue: inverted, it is yellow; at amount 0 it stays blue.
  const [full] = await colourAt(
    "invert",
    `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" effects={[{ type: inv }]} /></Track>`,
    `const inv = ${INVERT};`,
    0.5,
    [[160, 90]],
  );
  expect(near(full, [255, 255, 0])).toBe(true);
  const [none] = await colourAt(
    "invert-0",
    `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" effects={[{ type: inv, amount: 0 }]} /></Track>`,
    `const inv = ${INVERT};`,
    0.5,
    [[160, 90]],
  );
  expect(near(none, [0, 0, 255])).toBe(true);
});

it("runs an effect's passes in order, each the right way up, with the element's picture as original", async () => {
  // Pass 1 paints red over green, ignoring the clip; pass 2 copies it through a texture; pass 3 keeps it on the left
  // and shows the blue clip (original) on the right.
  const [top, bottom, right] = await colourAt(
    "passes",
    `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" effects={[{ type: split }]} /></Track>`,
    `const split = effect({
      name: "split",
      passes: [
        "vec4 effect(vec2 uv) { return uv.y < 0.5 ? vec4(1.0, 0.0, 0.0, 1.0) : vec4(0.0, 1.0, 0.0, 1.0); }",
        "vec4 effect(vec2 uv) { return texture(image, uv); }",
        "vec4 effect(vec2 uv) { return uv.x < 0.5 ? texture(image, uv) : texture(original, uv); }",
      ],
    });`,
    0.5,
    [
      [40, 40],
      [40, 140],
      [280, 90],
    ],
  );
  expect(near(top, [255, 0, 0])).toBe(true);
  expect(near(bottom, [0, 255, 0])).toBe(true);
  expect(near(right, [0, 0, 255])).toBe(true);
});

it("draws levels with its gamma, after an effect of the file's own", async () => {
  // The file's effect paints mid grey (0.5); levels with gamma 2 lifts it to 0.5^(1/2), with gamma 0.5 lowers it to 0.25.
  const grey = `const grey = effect({ name: "grey", shader: "vec4 effect(vec2 uv) { return vec4(0.5, 0.5, 0.5, 1.0); }" });`;
  const at = (gamma: number) =>
    colourAt(
      `levels-${gamma}`,
      `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" effects={[{ type: grey }, { type: "levels", gamma: ${gamma} }]} /></Track>`,
      grey,
      0.5,
      [[160, 90]],
    );
  const [lifted] = await at(2);
  const [lowered] = await at(0.5);
  const close = (c: number[] | undefined, v: number) => c?.slice(0, 3).every((x) => Math.abs(x - v) <= 6) === true;
  expect(close(lifted, Math.round(255 * Math.SQRT1_2))).toBe(true);
  expect(close(lowered, Math.round(255 * 0.25))).toBe(true);
});

it("draws levels with its gamma on an overlay, through HTML-in-Canvas", async () => {
  const [c] = await colourAt(
    "levels-layer",
    `<Track id="fx" layout="free">
      <Layer id="l" start={0} duration={2} effects={[{ type: "levels", gamma: 2 }]}>
        <div style={{ position: "absolute", inset: 0, background: "#808080" }} />
      </Layer>
    </Track>`,
    "",
    0.5,
    [[160, 90]],
  );
  const v = Math.round(255 * Math.sqrt(128 / 255));
  expect(c?.slice(0, 3).every((x) => Math.abs(x - v) <= 6)).toBe(true);
});

it("grades through a LUT asset, mixed by its amount", async () => {
  // A size-2 table whose output is (b, g, r): the blue clip turns red; at amount 0.5, half of each.
  const cube = join(dir, "swap.cube");
  writeFileSync(
    cube,
    ["LUT_3D_SIZE 2", ...[0, 1].flatMap((b) => [0, 1].flatMap((g) => [0, 1].map((r) => `${b} ${g} ${r}`)))].join("\n"),
  );
  const at = (amount: number) =>
    colourAt(
      `lut-${amount}`,
      `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" effects={[{ type: "lut", src: "asset:swap", amount: ${amount} }]} /></Track>`,
      "",
      0.5,
      [[160, 90]],
      { swap: { kind: "lut", file: cube } },
    );
  const [full] = await at(1);
  const [half] = await at(0.5);
  expect(near(full, [255, 0, 0])).toBe(true);
  expect(near(half, [128, 0, 128])).toBe(true);
});

it("lets a file's own effect read an image asset as a texture", async () => {
  // The effect shows the logo (red) where the clip (blue) is: the image param is a sampler2D.
  const [c] = await colourAt(
    "texture",
    `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" effects={[{ type: over, picture: "asset:logo" }]} /></Track>`,
    `const over = effect({ name: "over", params: z.object({ picture: z.string() }), shader: "vec4 effect(vec2 uv) { return texture(params.picture, uv); }" });`,
    0.5,
    [[160, 90]],
  );
  expect(near(c, [255, 0, 0])).toBe(true);
});

describe("colour effects", () => {
  // A picture of known colours, painted by an effect of the file's own, then the colour effect under test.
  const PAINT = `const paint = effect({
    name: "paint",
    params: z.object({ left: z.array(z.number()).default([0.5, 0.5, 0.5]), right: z.array(z.number()).default([0.5, 0.5, 0.5]) }),
    shader: "vec4 effect(vec2 uv) { return vec4(uv.x < 0.5 ? params.left : params.right, 1.0); }",
  });`;
  const graded = (name: string, effect: string, left: number[], right = left) =>
    colourAt(
      name,
      `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" effects={[{ type: paint, left: ${JSON.stringify(left)}, right: ${JSON.stringify(right)} }, ${effect}]} /></Track>`,
      PAINT,
      0.5,
      [
        [30, 90],
        [290, 90],
      ],
    );
  const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const toSrgb = (l: number) => (l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055);
  /** Each channel within `by` of the expected 0..1 value. */
  const about = (c: number[] | undefined, want: readonly number[], by = 4) =>
    want.every((v, i) => Math.abs((c?.[i] ?? -999) - v * 255) <= by);

  it("exposure doubles linear light at +1 stop", async () => {
    const [c] = await graded("exposure", `{ type: "exposure", stops: 1 }`, [0.2, 0.2, 0.2]);
    const v = toSrgb(toLinear(51 / 255) * 2);
    expect(about(c, [v, v, v])).toBe(true);
  });

  it("vibrance moves a muted colour and leaves a saturated one", async () => {
    const [muted, blue] = await graded("vibrance", `{ type: "vibrance", amount: 0.8 }`, [0.4, 0.45, 0.6], [0, 0, 1]);
    expect(about(blue, [0, 0, 1])).toBe(true);
    // The muted colour spreads from its luminance: blue up, red down.
    expect((muted?.[2] ?? 0) - (muted?.[0] ?? 0)).toBeGreaterThan((0.6 - 0.4) * 255 + 20);
  });

  it("white balance warms grey at a positive temperature, and cools it at a negative one", async () => {
    const [warm, cool] = await Promise.all([
      graded("wb-warm", `{ type: "whiteBalance", temperature: 0.5 }`, [0.5, 0.5, 0.5]),
      graded("wb-cool", `{ type: "whiteBalance", temperature: -0.5 }`, [0.5, 0.5, 0.5]),
    ]);
    expect((warm[0]?.[0] ?? 0) - (warm[0]?.[2] ?? 0)).toBeGreaterThan(10);
    expect((cool[0]?.[2] ?? 0) - (cool[0]?.[0] ?? 0)).toBeGreaterThan(10);
  });

  it("duotone maps black and white to its two colours", async () => {
    const [black, white] = await graded(
      "duotone",
      `{ type: "duotone", dark: "#102040", light: "#ffcc00" }`,
      [0, 0, 0],
      [1, 1, 1],
    );
    expect(about(black, [0x10 / 255, 0x20 / 255, 0x40 / 255])).toBe(true);
    expect(about(white, [1, 0xcc / 255, 0])).toBe(true);
  });

  it("curves lift the midtones through a point and keep black and white", async () => {
    const effect = `{ type: "curves", rgb: [[0, 0], [0.5, 0.75], [1, 1]] }`;
    const [mid, white] = await graded("curves", effect, [0.5, 0.5, 0.5], [1, 1, 1]);
    const [black] = await graded("curves-black", effect, [0, 0, 0]);
    expect(about(mid, [0.75, 0.75, 0.75], 5)).toBe(true);
    expect(about(white, [1, 1, 1])).toBe(true);
    expect(about(black, [0, 0, 0])).toBe(true);
  });

  it("shadows lift a dark area and leave a bright one", async () => {
    const [dark, bright] = await graded(
      "shadows",
      `{ type: "shadowsHighlights", shadows: 1, radius: 7 }`,
      [0.1, 0.1, 0.1],
      [0.9, 0.9, 0.9],
    );
    // The dark side's surroundings are all 0.1, so its shadow weight is 1 − smoothstep(0, 0.5, 0.1): 2 stops times that.
    const t = 0.1 / 0.5;
    const v = toSrgb(toLinear(26 / 255) * 2 ** (2 * (1 - t * t * (3 - 2 * t))));
    expect(about(dark, [v, v, v])).toBe(true);
    expect(about(bright, [0.9, 0.9, 0.9])).toBe(true);
  });
});

describe("footage tools", () => {
  // Two colours either side of x = split (a fraction of the width), then the effect under test. Background black.
  const PAINT = `const paint = effect({
    name: "paint",
    params: z.object({ left: z.array(z.number()), right: z.array(z.number()), split: z.number().default(0.5) }),
    shader: "vec4 effect(vec2 uv) { return vec4(uv.x < params.split ? params.left : params.right, 1.0); }",
  });`;
  const at = (
    name: string,
    effect: string,
    paint: { left: number[]; right: number[]; split?: number },
    points: [number, number][],
    time = 0.5,
  ) =>
    colourAt(
      name,
      `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" effects={[{ type: paint, ...${JSON.stringify(paint)} }, ${effect}]} /></Track>`,
      PAINT,
      time,
      points,
    );
  const near = (c: number[] | undefined, want: readonly number[], by = 6) =>
    want.every((v, i) => Math.abs((c?.[i] ?? -999) - v) <= by);
  const chroma = ([r, g, b]: readonly number[]) => [
    -0.1146 * (r as number) - 0.3854 * (g as number) + 0.5 * (b as number),
    0.5 * (r as number) - 0.4542 * (g as number) - 0.0458 * (b as number),
  ];

  it("colorKey takes out the key colour, keeps the rest, and fades what is close", async () => {
    const [green, red] = await at("key", `{ type: "colorKey" }`, { left: [0, 1, 0], right: [1, 0, 0] }, [
      [40, 90],
      [280, 90],
    ]);
    expect(near(green, [0, 0, 0])).toBe(true);
    expect(near(red, [255, 0, 0])).toBe(true);
    // A pale green, with no spill change: alpha from the chroma distance, over the black background.
    const pale = [0.5, 1, 0.5];
    const [a, b] = [chroma(pale), chroma([0, 1, 0])];
    const d = 2 * Math.hypot((a[0] as number) - (b[0] as number), (a[1] as number) - (b[1] as number));
    const t = Math.min(1, Math.max(0, (d - 0.4) / 0.4));
    const keep = t * t * (3 - 2 * t);
    const [faded] = await at(
      "key-soft",
      `{ type: "colorKey", tolerance: 0.4, softness: 0.4, spill: 0 }`,
      { left: pale, right: pale },
      [[160, 90]],
    );
    expect(
      near(
        faded,
        pale.map((v) => v * keep * 255),
      ),
    ).toBe(true);
  });

  it("recolor turns the one colour, and leaves greys and other hues", async () => {
    // The default from (#c4202b) on the left, a grey on the right: the red becomes exactly the default to (#2f9e4f),
    // and the grey stays.
    const red = [0xc4 / 255, 0x20 / 255, 0x2b / 255];
    const [turned, grey] = await at(`recolor`, `{ type: "recolor" }`, { left: red, right: [0.5, 0.5, 0.5] }, [
      [40, 90],
      [280, 90],
    ]);
    expect(near(turned, [0x2f, 0x9e, 0x4f], 6)).toBe(true);
    expect(near(grey, [128, 128, 128])).toBe(true);
    // A blue, far from the red's hue, and a red at half the effect.
    const [blue, half] = await at(
      `recolor-other`,
      `{ type: "recolor", amount: 0.5 }`,
      { left: [0.1, 0.2, 0.9], right: red },
      [
        [40, 90],
        [280, 90],
      ],
    );
    expect(near(blue, [26, 51, 230])).toBe(true);
    expect(
      near(half, [Math.round((0xc4 + 0x2f) / 2), Math.round((0x20 + 0x9e) / 2), Math.round((0x2b + 0x4f) / 2)]),
    ).toBe(true);
  });

  it("regionBlur softens an edge inside the box and leaves it sharp outside", async () => {
    const [inside, outside] = await at(
      "region",
      `{ type: "regionBlur", box: [0.4, 0, 0.2, 0.5], radius: 7, feather: 0 }`,
      { left: [0, 0, 0], right: [1, 1, 1] },
      [
        [156, 40],
        [156, 140],
      ],
    );
    expect(inside?.[0] ?? 0).toBeGreaterThan(40);
    expect(inside?.[0] ?? 255).toBeLessThan(215);
    expect(near(outside, [0, 0, 0])).toBe(true);
  });

  it("regionBlur's box follows its keyframes", async () => {
    // The box moves from x 0..0.2 to 0.6..0.8; half way it is at 0.3..0.5, over the edge at 0.4.
    const [edge] = await at(
      "region-keys",
      `{
        type: "regionBlur",
        radius: 7,
        feather: 0,
        box: [
          { at: 0, value: [0, 0, 0.2, 1] },
          { at: 2, value: [0.6, 0, 0.2, 1] },
        ],
      }`,
      { left: [0, 0, 0], right: [1, 1, 1], split: 0.4 },
      [[124, 90]],
      1,
    );
    expect(edge?.[0] ?? 0).toBeGreaterThan(40);
  });

  it("cornerPin draws the picture into its quad and nothing outside it", async () => {
    const [left, right, outside] = await at(
      "pin",
      `{ type: "cornerPin", topRight: [0.5, 0], bottomRight: [0.5, 1] }`,
      { left: [1, 0, 0], right: [0, 1, 0] },
      [
        [40, 90],
        [120, 90],
        [280, 90],
      ],
    );
    expect(near(left, [255, 0, 0])).toBe(true);
    expect(near(right, [0, 255, 0])).toBe(true);
    expect(near(outside, [0, 0, 0])).toBe(true);
  });

  it("zoomBlur keeps its centre and smears an edge far from it", async () => {
    const [centre, edge] = await at(
      "zoom",
      `{ type: "zoomBlur", length: 120, center: [0.25, 0.5] }`,
      { left: [0, 0, 0], right: [1, 1, 1], split: 0.75 },
      [
        [80, 90],
        [244, 90],
      ],
    );
    expect(near(centre, [0, 0, 0])).toBe(true);
    expect(edge?.[0] ?? 255).toBeLessThan(215);
  });

  it("chromaticAberration splits red and blue across an edge", async () => {
    const [before, after, far] = await at(
      "aberration",
      `{ type: "chromaticAberration", distance: 8 }`,
      { left: [0, 0, 0], right: [1, 1, 1] },
      [
        [156, 90],
        [164, 90],
        [30, 90],
      ],
    );
    // Left of the edge, blue is read from the white side; right of it, red from the black side.
    expect(near(before, [0, 0, 255], 30)).toBe(true);
    expect(near(after, [0, 255, 255], 30)).toBe(true);
    expect(near(far, [0, 0, 0])).toBe(true);
  });

  it("radial aberration fringes the edges and leaves the centre", async () => {
    const [centre, edge] = await at(
      "aberration-radial",
      `{ type: "chromaticAberration", distance: 12, radial: true }`,
      { left: [1, 1, 1], right: [0, 0, 0], split: 0.95 },
      [
        [160, 90],
        [302, 90],
      ],
    );
    expect(near(centre, [255, 255, 255])).toBe(true);
    // Just left of the edge near the right side: blue is read further out, on the black.
    expect(edge?.[2] ?? 255).toBeLessThan(100);
    expect(edge?.[0] ?? 0).toBeGreaterThan(200);
  });
});

describe("title effects", () => {
  // A red box at x 120..200, y 60..120 in a Layer, over black, through HTML-in-Canvas.
  const boxed = (name: string, effect: string, points: [number, number][]) =>
    colourAt(
      name,
      `<Track id="fx" layout="free">
        <Layer id="l" start={0} duration={2} effects={[${effect}]}>
          <div style={{ position: "absolute", left: 120, top: 60, width: 80, height: 60, background: "#ff0000" }} />
        </Layer>
      </Track>`,
      "",
      0.5,
      points,
    );
  const near = (c: number[] | undefined, want: readonly number[], by = 12) =>
    want.every((v, i) => Math.abs((c?.[i] ?? -999) - v) <= by);

  it("glow lights the area around the box in its colour", async () => {
    const [around, far] = await boxed("glow", `{ type: "glow", radius: 7, color: "#00ffff" }`, [
      [205, 90],
      [20, 20],
    ]);
    // 5 px out from a hard edge, a Gaussian of sigma 20 / 3 holds about a fifth of the alpha.
    expect(around?.[1] ?? 0).toBeGreaterThan(35);
    expect(around?.[2] ?? 0).toBeGreaterThan(35);
    expect(around?.[0] ?? 255).toBeLessThan(15);
    expect(near(far, [0, 0, 0])).toBe(true);
  });

  it("glow is a halo: the box keeps its own colour inside", async () => {
    const [inside, around] = await boxed("glow-halo", `{ type: "glow", radius: 7, color: "#00ffff", intensity: 2 }`, [
      [160, 90],
      [205, 90],
    ]);
    expect(near(inside, [255, 0, 0])).toBe(true);
    expect(around?.[1] ?? 0).toBeGreaterThan(35);
  });

  it("outline draws a band around the box, and outlineOnly fills its silhouette", async () => {
    const [band, beyond, inside] = await boxed("outline", `{ type: "outline", thickness: 8 }`, [
      [204, 90],
      [216, 90],
      [160, 90],
    ]);
    expect(near(band, [255, 255, 255])).toBe(true);
    expect(near(beyond, [0, 0, 0])).toBe(true);
    expect(near(inside, [255, 0, 0])).toBe(true);
    const [filled] = await boxed(
      "outline-only",
      `{ type: "outline", thickness: 8, outlineOnly: true, color: "#0000ff" }`,
      [[160, 90]],
    );
    expect(near(filled, [0, 0, 255])).toBe(true);
  });

  it("longShadow falls down and right of the box, not up and left", async () => {
    const [cast, behind, inside] = await boxed("long-shadow", `{ type: "longShadow", length: 40, color: "#00ff00" }`, [
      [205, 125],
      [115, 55],
      [160, 90],
    ]);
    expect(near(cast, [0, 255, 0])).toBe(true);
    expect(near(behind, [0, 0, 0])).toBe(true);
    expect(near(inside, [255, 0, 0])).toBe(true);
  });

  it("bevel lights the edge facing the light and shades the other, and leaves the middle", async () => {
    const [top, bottom, middle] = await boxed("bevel", `{ type: "bevel", size: 2, angle: 0, amount: 1 }`, [
      [160, 61],
      [160, 118],
      [160, 90],
    ]);
    expect(top?.[1] ?? 0).toBeGreaterThan(50);
    expect(bottom?.[0] ?? 255).toBeLessThan(200);
    expect(near(middle, [255, 0, 0])).toBe(true);
  });

  it("glow works on footage too", async () => {
    const [edge] = await colourAt(
      "glow-clip",
      `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" effects={[{ type: paint }, { type: "glow", radius: 7, color: "#ff0000" }]} /></Track>`,
      `const paint = effect({ name: "paint", shader: "vec4 effect(vec2 uv) { return uv.x < 0.5 ? vec4(0.0, 0.0, 0.0, 0.0) : vec4(1.0); }" });`,
      0.5,
      [[155, 90]],
    );
    expect(edge?.[0] ?? 0).toBeGreaterThan(35);
  });

  it("glow with a threshold blooms over the bright parts of footage; without one it leaves them", async () => {
    const PAINT = `const paint = effect({ name: "paint", shader: "vec4 effect(vec2 uv) { return uv.x < 0.5 ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(vec3(0.6), 1.0); }" });`;
    const grey = (threshold: number) =>
      colourAt(
        `glow-bloom-${threshold}`,
        `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" effects={[{ type: paint }, { type: "glow", radius: 7, threshold: ${threshold} }]} /></Track>`,
        PAINT,
        0.5,
        [[240, 90]],
      );
    const [bloomed] = await grey(0.5);
    const [kept] = await grey(0);
    // 0.6 grey is 153; the bloom adds its own light on top, the halo none.
    expect(bloomed?.[0] ?? 0).toBeGreaterThan(200);
    expect(Math.abs((kept?.[0] ?? 0) - 153)).toBeLessThan(6);
  });
});

describe("stylizers and generators", () => {
  // A known picture painted by an effect of the file's own: grey, white, or a gradient (red across, green down).
  const PAINT = `const paint = effect({
    name: "paint",
    params: z.object({ grey: z.number().default(0.5), gradient: z.boolean().default(false), split: z.number().default(2) }),
    shader: "vec4 effect(vec2 uv) { if (params.gradient) return vec4(uv.x, uv.y, 0.5, 1.0); return vec4(vec3(uv.x < params.split ? params.grey : 1.0), 1.0); }",
  });`;
  const at = (
    name: string,
    effect: string,
    paint: { grey?: number; gradient?: boolean; split?: number },
    points: [number, number][],
    time = 0.5,
  ) =>
    colourAt(
      name,
      `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" effects={[{ type: paint, ...${JSON.stringify(paint)} }, ${effect}]} /></Track>`,
      PAINT,
      time,
      points,
    );
  /** Points of a `w` by `h` rectangle at (x, y), `step` apart. */
  const grid = (x: number, y: number, w: number, h = w, step = 1): [number, number][] => {
    const cols = Math.ceil(w / step);
    return Array.from({ length: cols * Math.ceil(h / step) }, (_, i) => [
      x + (i % cols) * step,
      y + Math.floor(i / cols) * step,
    ]);
  };
  const mean = (cs: (number[] | undefined)[]) => cs.reduce((sum, c) => sum + (c?.[0] ?? 0), 0) / cs.length;

  it("halftone covers about half of a mid-grey cell with ink, and prints no dots on white", async () => {
    // sRGB 0.5 has luminance 0.5, so its dots cover half the screen's area.
    const effect = `{ type: "halftone", size: 8, angle: 0, ink: "#000000" }`;
    const grey = await at("halftone-grey", effect, { grey: 0.5 }, grid(40, 40, 32));
    expect(mean(grey)).toBeGreaterThan(100);
    expect(mean(grey)).toBeLessThan(155);
    expect(grey.some((c) => (c?.[0] ?? 255) < 40)).toBe(true);
    expect(grey.some((c) => (c?.[0] ?? 0) > 215)).toBe(true);
    const white = await at("halftone-white", effect, { split: -1 }, grid(40, 40, 32, 32, 4));
    expect(white.every((c) => (c?.[0] ?? 0) > 250)).toBe(true);
  });

  it("halftone in cmyk prints a grey with all four inks, so it stays neutral on average", async () => {
    const cs = await at(
      "halftone-cmyk",
      `{ type: "halftone", size: 10, inks: "cmyk" }`,
      { grey: 0.4 },
      grid(40, 40, 40),
    );
    const avg = [0, 1, 2].map((i) => cs.reduce((sum, c) => sum + (c?.[i] ?? 0), 0) / cs.length);
    expect(Math.max(...avg) - Math.min(...avg)).toBeLessThan(25);
  });

  it("pixelate gives a cell one colour inside its box, and leaves the picture outside it", async () => {
    const [a, b, c, d] = await at(
      "pixelate",
      `{ type: "pixelate", size: 20, box: [0.5, 0, 0.5, 1] }`,
      { gradient: true },
      [
        [201, 41],
        [218, 58],
        [41, 41],
        [58, 58],
      ],
    );
    expect(a).toEqual(b);
    expect(Math.abs((c?.[0] ?? 0) - (d?.[0] ?? 0))).toBeGreaterThan(8);
    expect(Math.abs((c?.[0] ?? 0) - (41.5 / 320) * 255)).toBeLessThan(6);
  });

  it("scanlines darken a band every spacing pixels, and roll by speed times time", async () => {
    const effect = (speed: number) =>
      `{ type: "scanlines", spacing: 10, coverage: 0.5, intensity: 1, speed: ${speed} }`;
    const [onLine, between] = await at("scan", effect(0), { split: -1 }, [
      [160, 90],
      [160, 95],
    ]);
    expect(onLine?.[0] ?? 255).toBeLessThan(30);
    expect(between?.[0] ?? 0).toBeGreaterThan(225);
    // At 10 px/s, half a second in, the lines have moved 5 px: the band and the gap swap.
    const [moved, gap] = await at("scan-roll", effect(10), { split: -1 }, [
      [160, 90],
      [160, 95],
    ]);
    expect(moved?.[0] ?? 0).toBeGreaterThan(225);
    expect(gap?.[0] ?? 255).toBeLessThan(30);
  });

  it("lightLeak only lightens, and wanders over time", async () => {
    const points = grid(0, 0, 320, 180, 16);
    const effect = `{ type: "lightLeak", intensity: 1, evolution: 1 }`;
    const early = await at("leak-early", effect, { grey: 0.3 }, points, 0.2);
    const late = await at("leak-late", effect, { grey: 0.3 }, points, 1.6);
    const base = 0.3 * 255;
    expect(early.every((c) => (c?.[0] ?? 0) >= base - 2 && (c?.[1] ?? 0) >= base - 2)).toBe(true);
    expect(early.some((c) => (c?.[0] ?? 0) > base + 40)).toBe(true);
    expect(early.filter((c, i) => Math.abs((c?.[0] ?? 0) - (late[i]?.[0] ?? 0)) > 10).length).toBeGreaterThan(10);
  });

  it("fractalNoise draws a mid-grey pattern, the same for a seed and different for another", async () => {
    const points = grid(0, 0, 320, 180, 16);
    const effect = (seed: number) => `{ type: "fractalNoise", size: 60, blend: "normal", opacity: 1, seed: ${seed} }`;
    const a = await at("noise-a", effect(0), { grey: 0.5 }, points);
    const again = await at("noise-a2", effect(0), { grey: 0.5 }, points);
    const b = await at("noise-b", effect(1), { grey: 0.5 }, points);
    expect(mean(a)).toBeGreaterThan(90);
    expect(mean(a)).toBeLessThan(165);
    expect(Math.max(...a.map((c) => c?.[0] ?? 0)) - Math.min(...a.map((c) => c?.[0] ?? 0))).toBeGreaterThan(60);
    expect(again).toEqual(a);
    expect(b.filter((c, i) => Math.abs((c?.[0] ?? 0) - (a[i]?.[0] ?? 0)) > 10).length).toBeGreaterThan(20);
  });
});

describe("distortions", () => {
  // Red and blue halves, left and right (`across`) or top and bottom (`down`); a red disc of 12 pixels in the middle on
  // blue (`disc`); or a grey ramp from black at the left to white at the right (`ramp`).
  const PAINT = `const paint = effect({
    name: "paint",
    params: z.object({ mode: z.enum(["across", "down", "disc", "ramp"]) }),
    shader: \`vec4 effect(vec2 uv) {
  vec2 p = uv * resolution;
  vec4 red = vec4(1.0, 0.0, 0.0, 1.0), blue = vec4(0.0, 0.0, 1.0, 1.0);
  if (params.mode == params.mode.across) return uv.x < 0.5 ? red : blue;
  if (params.mode == params.mode.down) return uv.y < 0.5 ? red : blue;
  if (params.mode == params.mode.disc) return length(p - resolution / 2.0) < 12.0 ? red : blue;
  return vec4(vec3(uv.x), 1.0);
}\`,
  });`;
  type Mode = "across" | "down" | "disc" | "ramp";
  const RED = [255, 0, 0];
  const BLUE = [0, 0, 255];
  const at = (
    name: string,
    mode: Mode,
    effect: string,
    points: [number, number][],
    extra: Readonly<Record<string, { kind: "lut" | "image"; file: string }>> = {},
  ) =>
    colourAt(
      name,
      `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" effects={[{ type: paint, mode: "${mode}" }, ${effect}]} /></Track>`,
      PAINT,
      0.5,
      points,
      extra,
    );

  it("twirl turns the picture clockwise for a positive angle, and the other way for a negative one", async () => {
    // Clockwise, the red top half comes round to the right of the centre and the blue bottom to its left.
    const [right, left] = await at("twirl-cw", "down", `{ type: "twirl", angle: 90, radius: 150 }`, [
      [190, 90],
      [130, 90],
    ]);
    expect(near(right, RED)).toBe(true);
    expect(near(left, BLUE)).toBe(true);
    const [back] = await at("twirl-ccw", "down", `{ type: "twirl", angle: -90, radius: 150 }`, [[190, 92]]);
    expect(near(back, BLUE)).toBe(true);
  });

  it("bulge grows the centre, and a negative amount shrinks it", async () => {
    // The red disc is 12 pixels across the middle: bulged, it reaches 20 pixels out; pinched, it is gone at 6.
    const [plain] = await at("bulge-0", "disc", `{ type: "bulge", amount: 0, radius: 80 }`, [[180, 90]]);
    expect(near(plain, BLUE)).toBe(true);
    const [grown] = await at("bulge-grow", "disc", `{ type: "bulge", amount: 0.8, radius: 80 }`, [[180, 90]]);
    expect(near(grown, RED)).toBe(true);
    const [pinched] = await at("bulge-pinch", "disc", `{ type: "bulge", amount: -0.8, radius: 80 }`, [[166, 90]]);
    expect(near(pinched, BLUE)).toBe(true);
  });

  it("mirror reflects the side and the axis it is given", async () => {
    const [right] = await at("mirror-v", "across", `{ type: "mirror" }`, [[240, 90]]);
    expect(near(right, RED)).toBe(true);
    const [left] = await at("mirror-flip", "across", `{ type: "mirror", flip: true }`, [[80, 90]]);
    expect(near(left, BLUE)).toBe(true);
    const [bottom, side] = await at("mirror-h", "down", `{ type: "mirror", axis: "horizontal" }`, [
      [160, 150],
      [300, 170],
    ]);
    expect(near(bottom, RED)).toBe(true);
    expect(near(side, RED)).toBe(true);
  });

  it("displacementMap moves pixels by the map's red: full red moves the picture x pixels right", async () => {
    const map = join(dir, "push-right.png");
    writeFileSync(map, encodePng(blankPicture(16, 16, [255, 128, 128])));
    const extra = { push: { kind: "image" as const, file: map } };
    // The red left half ends at 160: moved 40 pixels right, it covers 180 and not 210.
    const [moved, past] = await at(
      "displace",
      "across",
      `{ type: "displacementMap", src: "asset:push", x: 40, y: 0 }`,
      [
        [180, 90],
        [210, 90],
      ],
      extra,
    );
    expect(near(moved, RED)).toBe(true);
    expect(near(past, BLUE)).toBe(true);
    const [still] = await at(
      "displace-0",
      "across",
      `{ type: "displacementMap", src: "asset:push", x: 0, y: 0 }`,
      [[180, 90]],
      extra,
    );
    expect(near(still, BLUE)).toBe(true);
  });

  it("refuses a map that is not an image", async () => {
    const file = join(dir, "lut-map.tsx");
    writeFileSync(
      file,
      `import { Clip, Composition, Track } from "@uberscene/kit";
export const manifest = ${JSON.stringify({ assets: { ...mediaManifest.assets, grade: { id: "grade", kind: "lut", duration: 0 } } })};
export default function Video() {
  return <Composition fps={30} width={320} height={180}><Track id="t"><Clip id="c" src="asset:solid" effects={[{ type: "displacementMap", src: "asset:grade" }]} /></Track></Composition>;
}`,
    );
    const loaded = await loadVideo(file);
    expect(loaded.state.errors.map((e) => e.message)).toEqual([
      "asset asset:grade is a lut; displacementMap reads an image",
    ]);
  });

  it("posterize keeps as many levels as it is asked for", async () => {
    const row = Array.from({ length: 320 }, (_, x): [number, number] => [x, 90]);
    const greys = (await at("posterize", "ramp", `{ type: "posterize", levels: 4 }`, row)).map((c) => c?.[0] ?? 0);
    // Levels are 0, 85, 170 and 255; the export's encode blurs a pixel or two at each step, so count the plateaus.
    const plateaus = [0, 85, 170, 255].map((v) => greys.filter((g) => Math.abs(g - v) <= 6).length);
    expect(plateaus.every((n) => n > 60)).toBe(true);
    expect(greys.filter((g) => [0, 85, 170, 255].every((v) => Math.abs(g - v) > 6)).length).toBeLessThan(12);
  });

  it("works on an adjustment as on a clip: mirror over everything beneath it", async () => {
    const [right] = await colourAt(
      "mirror-adjust",
      `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" effects={[{ type: paint, mode: "across" }]} /></Track>
     <Track id="fx" layout="free"><Adjustment id="a" start={0} duration={2} effects={[{ type: "mirror" }]} /></Track>`,
      PAINT,
      0.5,
      [[240, 90]],
    );
    expect(near(right, RED)).toBe(true);
  });
});

describe("lens, retro and light effects", () => {
  // Pictures painted by an effect of the file's own: red and blue halves, left and right (`across`); a red disc of 12
  // pixels in the middle on blue (`disc`); a grey ramp, black at the left to white at the right (`ramp`); grey 0.4 on
  // the left and 0.6 on the right (`edge`); a white square of 40 pixels in the middle on grey 0.2 (`spot`); and black
  // and white stripes down the frame, 2 pixels each (`stripes`).
  const PAINT = `const paint = effect({
    name: "paint",
    params: z.object({ mode: z.enum(["across", "disc", "ramp", "edge", "spot", "stripes"]) }),
    shader: \`vec4 effect(vec2 uv) {
  vec2 p = uv * resolution;
  vec4 red = vec4(1.0, 0.0, 0.0, 1.0), blue = vec4(0.0, 0.0, 1.0, 1.0);
  if (params.mode == params.mode.across) return uv.x < 0.5 ? red : blue;
  if (params.mode == params.mode.disc) return length(p - resolution / 2.0) < 12.0 ? red : blue;
  if (params.mode == params.mode.ramp) return vec4(vec3(uv.x), 1.0);
  if (params.mode == params.mode.edge) return vec4(vec3(uv.x < 0.5 ? 0.4 : 0.6), 1.0);
  if (params.mode == params.mode.spot) {
    vec2 d = abs(p - resolution / 2.0);
    return vec4(vec3(max(d.x, d.y) < 20.0 ? 1.0 : 0.2), 1.0);
  }
  return vec4(vec3(mod(floor(p.x / 2.0), 2.0)), 1.0);
}\`,
  });`;
  type Mode = "across" | "disc" | "ramp" | "edge" | "spot" | "stripes";
  const RED = [255, 0, 0];
  const BLUE = [0, 0, 255];
  const at = (name: string, mode: Mode, effects: string, points: [number, number][], time = 0.5) =>
    colourAt(
      name,
      `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" effects={[{ type: paint, mode: "${mode}" }, ${effects}]} /></Track>`,
      PAINT,
      time,
      points,
    );
  const red = (c: number[] | undefined) => c?.[0] ?? 0;
  const row = (y: number, from = 0, to = 320): [number, number][] =>
    Array.from({ length: to - from }, (_, i): [number, number] => [from + i, y]);

  it("lensDistortion swells the middle as a barrel and shrinks it as a pincushion", async () => {
    // The red disc is 12 pixels across the middle. A barrel of 0.8 magnifies the centre 1.8 times, so it reaches 20
    // pixels out; a pincushion of the same shrinks it to under 7, so it is gone at 10.
    const [barrel] = await at("lens-barrel", "disc", `{ type: "lensDistortion", amount: 0.8 }`, [[180, 90]]);
    expect(near(barrel, RED)).toBe(true);
    const [pincushion] = await at("lens-pincushion", "disc", `{ type: "lensDistortion", amount: -0.8 }`, [[170, 90]]);
    expect(near(pincushion, BLUE)).toBe(true);
    // Zoom magnifies about the centre with no bend: at 2, the disc reaches 20 pixels out.
    const [zoomed, past] = await at("lens-zoom", "disc", `{ type: "lensDistortion", amount: 0, zoom: 2 }`, [
      [180, 90],
      [190, 90],
    ]);
    expect(near(zoomed, RED)).toBe(true);
    expect(near(past, BLUE)).toBe(true);
  });

  it("offset moves the picture right, and wraps what leaves one edge in at the other", async () => {
    // Red is the left half. Moved 100 pixels right with wrap, the blue that left the right edge fills the first 100.
    const [wrapped, moved, right] = await at("offset-wrap", "across", `{ type: "offset", x: 100 }`, [
      [50, 90],
      [200, 90],
      [300, 90],
    ]);
    expect(near(wrapped, BLUE)).toBe(true);
    expect(near(moved, RED)).toBe(true);
    expect(near(right, BLUE)).toBe(true);
    // Without wrap, the left edge's red is held there.
    const [held, same] = await at("offset-hold", "across", `{ type: "offset", x: 100, wrap: false }`, [
      [50, 90],
      [200, 90],
    ]);
    expect(near(held, RED)).toBe(true);
    expect(near(same, RED)).toBe(true);
  });

  it("polarCoordinates wraps the picture round the centre, and toRect brings it back", async () => {
    // To polar, the picture's left half (red) is the half turn clockwise from up: the right of the centre.
    const [right, left] = await at("polar", "across", `{ type: "polarCoordinates" }`, [
      [200, 90],
      [120, 90],
    ]);
    expect(near(right, RED)).toBe(true);
    expect(near(left, BLUE)).toBe(true);
    const there = `{ type: "polarCoordinates" }, { type: "polarCoordinates", direction: "toRect" }`;
    const back = await at("polar-round", "across", there, [
      [60, 40],
      [120, 150],
      [200, 30],
      [280, 120],
    ]);
    expect(back.map((c) => near(c, RED))).toEqual([true, true, false, false]);
    expect(back.slice(2).every((c) => near(c, BLUE))).toBe(true);
    // A ramp comes back as the ramp it was, within a few levels.
    const ramp = await at("polar-ramp", "ramp", there, [
      [40, 60],
      [100, 120],
      [220, 45],
      [290, 140],
    ]);
    expect(ramp.map((c) => Math.abs(red(c) - [32, 80, 176, 232][ramp.indexOf(c)]!) < 10)).toEqual([
      true,
      true,
      true,
      true,
    ]);
  });

  it("threshold gives exactly two colours, cut at its level", async () => {
    const greys = (await at("threshold", "ramp", `{ type: "threshold", level: 0.25 }`, row(90))).map(red);
    expect(greys.filter((g) => g > 6 && g < 249).length).toBeLessThan(4);
    // The ramp reaches a luminance of 0.25 a quarter of the way across.
    expect(greys.filter((g) => g <= 6).length).toBeGreaterThan(70);
    expect(greys.filter((g) => g <= 6).length).toBeLessThan(90);
    const [dark, light] = await at(
      "threshold-colours",
      "ramp",
      `{ type: "threshold", dark: "#ff0000", light: "#0000ff" }`,
      [
        [40, 90],
        [280, 90],
      ],
    );
    expect(near(dark, RED)).toBe(true);
    expect(near(light, BLUE)).toBe(true);
  });

  it("dither keeps as many levels as it is asked for, and mixes them to the tone between", async () => {
    const block = (x: number): [number, number][] =>
      Array.from({ length: 256 }, (_, i): [number, number] => [x + (i % 16), 80 + Math.floor(i / 16)]);
    // Two levels: every pixel is black or white, and a quarter of them are white where the ramp is a quarter grey.
    const two = (await at("dither-2", "ramp", `{ type: "dither", levels: 2, size: 1 }`, block(72))).map(red);
    expect(two.filter((g) => g > 6 && g < 249).length).toBe(0);
    const white = two.filter((g) => g >= 249).length / two.length;
    expect(white).toBeGreaterThan(0.15);
    expect(white).toBeLessThan(0.35);
    // Four levels: only 0, 85, 170 and 255 across the whole ramp, and all four of them.
    const four = (
      await at("dither-4", "ramp", `{ type: "dither", levels: 4, size: 1, pattern: "noise" }`, row(90))
    ).map(red);
    const levels = [0, 85, 170, 255];
    expect(four.filter((g) => levels.every((v) => Math.abs(g - v) > 6)).length).toBe(0);
    expect(levels.map((v) => four.some((g) => Math.abs(g - v) <= 6))).toEqual([true, true, true, true]);
  });

  it("sharpen raises the contrast across an edge, and leaves flat areas", async () => {
    // Grey 102 meets grey 153 at x = 160: sharpened, the dark side dips and the light side rises beside the edge.
    const [flatDark, dark, light, flatLight] = (
      await at("sharpen", "edge", `{ type: "sharpen", strength: 2, radius: 4 }`, [
        [60, 90],
        [157, 90],
        [162, 90],
        [260, 90],
      ])
    ).map(red);
    expect(Math.abs((flatDark as number) - 102)).toBeLessThan(4);
    expect(Math.abs((flatLight as number) - 153)).toBeLessThan(4);
    expect(dark).toBeLessThan(90);
    expect(light).toBeGreaterThan(165);
  });

  it("bloom brightens around what is above its threshold, and nothing where nothing is", async () => {
    // A white square of 40 pixels on grey 51: its light spreads over the grey beside it, and not across the frame.
    const [beside, far, inside] = (
      await at("bloom", "spot", `{ type: "bloom", threshold: 0.5, radius: 10, intensity: 2 }`, [
        [130, 90],
        [20, 20],
        [160, 90],
      ])
    ).map(red);
    expect(beside).toBeGreaterThan(80);
    expect(Math.abs((far as number) - 51)).toBeLessThan(4);
    expect(inside).toBeGreaterThan(250);
    // Greys of 102 and 153 are both under a threshold of 0.7: the picture stays as it was, edge included.
    const under = (
      await at("bloom-under", "edge", `{ type: "bloom", threshold: 0.7, radius: 10, intensity: 4 }`, [
        [60, 90],
        [158, 90],
        [162, 90],
        [260, 90],
      ])
    ).map(red);
    expect(under.map((g, i) => Math.abs(g - [102, 102, 153, 153][i]!) < 4)).toEqual([true, true, true, true]);
  });

  it("lightRays throws the highlights away from the centre, not toward it", async () => {
    // The light comes from the left edge: the white square throws a shaft to its right and none to its left.
    const [toward, away, off] = (
      await at("rays", "spot", `{ type: "lightRays", center: [0, 0.5], length: 200, threshold: 0.5, intensity: 3 }`, [
        [110, 90],
        [215, 90],
        [215, 20],
      ])
    ).map(red);
    expect(Math.abs((toward as number) - 51)).toBeLessThan(4);
    expect(away).toBeGreaterThan(90);
    expect(Math.abs((off as number) - 51)).toBeLessThan(4);
  });

  it("tiltShift is sharp inside its band and blurred outside it", async () => {
    // Stripes of 2 pixels: black and white in the band across the middle, an even grey well above and below it.
    const points: [number, number][] = [
      [160, 90],
      [162, 90],
      [160, 15],
      [162, 15],
      [160, 165],
      [162, 165],
    ];
    const [inA, inB, upA, upB, downA, downB] = (
      await at("tilt", "stripes", `{ type: "tiltShift", width: 40, feather: 20, radius: 6 }`, points)
    ).map(red) as [number, number, number, number, number, number];
    expect(Math.abs(inA - inB)).toBeGreaterThan(240);
    expect(Math.abs(upA - upB)).toBeLessThan(12);
    expect(Math.abs(downA - downB)).toBeLessThan(12);
    expect(Math.abs(upA - 128)).toBeLessThan(40);
    // Turned a quarter, the band runs down the frame: the same points above and below are sharp.
    const [, , turnedA, turnedB] = (
      await at("tilt-turned", "stripes", `{ type: "tiltShift", width: 40, feather: 20, radius: 6, angle: 90 }`, points)
    ).map(red) as [number, number, number, number, number, number];
    expect(Math.abs(turnedA - turnedB)).toBeGreaterThan(240);
  });

  it("glitch, vhs and turbulentDisplace draw a frame the same every time, and another frame differently", async () => {
    const looks = [
      `{ type: "glitch", amount: 1, blockSize: 8, seed: 2 }`,
      `{ type: "vhs", amount: 1, tracking: 1, noise: 1, seed: 2 }`,
      `{ type: "turbulentDisplace", amplitude: 60, size: 40, evolution: 4, seed: 2 }`,
    ];
    const points: [number, number][] = Array.from({ length: 150 }, (_, i): [number, number] => [
      10 + (i % 15) * 20,
      9 + Math.floor(i / 15) * 18,
    ]);
    for (const [i, look] of looks.entries()) {
      const first = await at(`moving-${i}-a`, "ramp", look, points, 0.5);
      const again = await at(`moving-${i}-b`, "ramp", look, points, 0.5);
      const later = await at(`moving-${i}-c`, "ramp", look, points, 1.2);
      const plain = points.map(([x]) => Math.round(((x + 0.5) / 320) * 255));
      expect([i, again]).toEqual([i, first]);
      expect([i, later.some((c, k) => Math.abs(red(c) - red(first[k])) > 12)]).toEqual([i, true]);
      expect([i, first.some((c, k) => Math.abs(red(c) - (plain[k] as number)) > 12)]).toEqual([i, true]);
    }
  });

  it("oilPaint flattens fine texture into strokes and keeps a hard edge hard", async () => {
    // Stripes of 2 pixels are texture finer than the strokes: they smooth toward one grey.
    const [a, b] = (
      await at("paint-flat", "stripes", `{ type: "oilPaint", radius: 6, sharpness: 0 }`, [
        [160, 90],
        [162, 90],
      ])
    ).map(red) as [number, number];
    expect(Math.abs(a - b)).toBeLessThan(40);
    // The edge between the halves stays a step: each side reads the square that does not cross it.
    const [left, right] = await at("paint-edge", "across", `{ type: "oilPaint", radius: 6, sharpness: 1 }`, [
      [157, 90],
      [162, 90],
    ]);
    expect(near(left, RED)).toBe(true);
    expect(near(right, BLUE)).toBe(true);
  });

  it("works on an adjustment as on a clip: offset moves everything beneath it", async () => {
    const [wrapped] = await colourAt(
      "offset-adjust",
      `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" effects={[{ type: paint, mode: "across" }]} /></Track>
     <Track id="fx" layout="free"><Adjustment id="a" start={0} duration={2} effects={[{ type: "offset", x: 100 }]} /></Track>`,
      PAINT,
      0.5,
      [[50, 90]],
    );
    expect(near(wrapped, BLUE)).toBe(true);
  });
});

describe("shader transitions", () => {
  // Blue (solid.webm) to red (logo.png) through the transition, sampled at a share of the way through it.
  const BLUE = [0, 0, 255],
    RED = [255, 0, 0];
  const near = (c: number[] | undefined, want: readonly number[], by = 40) =>
    want.every((v, i) => Math.abs((c?.[i] ?? -999) - v) <= by);
  const through = async (name: string, transition: string, share: number, points: [number, number][]) => {
    const body = `<Track id="t">
      <Clip id="a" src="asset:solid" in={0} out={2} fit="cover" />
      ${transition}
      <Clip id="b" src="asset:logo" duration={2} fit="cover" />
    </Track>`;
    const probe = join(dir, `${name}-probe.tsx`);
    writeFileSync(
      probe,
      `import { Clip, Composition, Track, Transition } from "@uberscene/kit";
export const manifest = ${JSON.stringify(mediaManifest)};
export default function Video() { return <Composition fps={30} width={320} height={180}>${body}</Composition>; }`,
    );
    const x = (await loadVideo(probe)).state.items.get("x")!;
    return colourAt(
      name,
      body,
      "",
      x.range.start.toSeconds() + share * (x.range.end.toSeconds() - x.range.start.toSeconds()),
      points,
    );
  };
  const grid = (cols: number, rows: number): [number, number][] =>
    Array.from({ length: cols * rows }, (_, i) => [
      Math.round(((i % cols) + 0.5) * (320 / cols)),
      Math.round((Math.floor(i / cols) + 0.5) * (180 / rows)),
    ]);

  it("iris opens the next clip from the centre", async () => {
    const [centre, corner] = await through("iris", `<Transition id="x" type="iris" duration={1} />`, 0.5, [
      [160, 90],
      [4, 4],
    ]);
    expect(near(centre, RED)).toBe(true);
    expect(near(corner, BLUE)).toBe(true);
  });

  it("clockWipe sweeps clockwise from up: half way, the right half is through", async () => {
    const [right, left] = await through("clock", `<Transition id="x" type="clockWipe" duration={1} />`, 0.5, [
      [280, 90],
      [40, 90],
    ]);
    expect(near(right, RED)).toBe(true);
    expect(near(left, BLUE)).toBe(true);
  });

  it("blinds open each slat across its width", async () => {
    const [opened, shut] = await through(
      "blinds",
      `<Transition id="x" type="blinds" duration={1} params={{ softness: 0 }} />`,
      0.5,
      [
        [5, 90],
        [20, 90],
      ],
    );
    expect(near(opened, RED)).toBe(true);
    expect(near(shut, BLUE)).toBe(true);
  });

  it("pixelDissolve switches whole blocks, some each way half way through", async () => {
    const colours = await through(
      "dissolve",
      `<Transition id="x" type="pixelDissolve" duration={1} params={{ softness: 0, seed: 7 }} />`,
      0.5,
      grid(16, 9),
    );
    const red = colours.filter((c) => near(c, RED)).length;
    const blue = colours.filter((c) => near(c, BLUE)).length;
    expect(red + blue).toBe(colours.length);
    expect(red).toBeGreaterThan(20);
    expect(blue).toBeGreaterThan(20);
  });

  it("filmBurn burns from blue to red, with a coloured edge on the way", async () => {
    const points = grid(16, 9);
    const share = async (at: number) => {
      const colours = await through(`burn-${at}`, `<Transition id="x" type="filmBurn" duration={1} />`, at, points);
      return {
        red: colours.filter((c) => near(c, RED)).length / colours.length,
        blue: colours.filter((c) => near(c, BLUE)).length / colours.length,
        burning: colours.filter((c) => (c[0] ?? 0) > 150 && (c[1] ?? 0) > 50 && (c[2] ?? 255) < 120).length,
      };
    };
    const [start, middle, end] = await Promise.all([share(0.05), share(0.5), share(0.95)]);
    expect(start.blue).toBeGreaterThan(0.9);
    expect(end.red).toBeGreaterThan(0.9);
    expect(middle.burning).toBeGreaterThan(0);
  });

  it("zoom crossfades through the middle and lands on the next clip", async () => {
    const [middle] = await through("zoom-mid", `<Transition id="x" type="zoom" duration={1} />`, 0.5, [[160, 90]]);
    const [end] = await through("zoom-end", `<Transition id="x" type="zoom" duration={1} />`, 0.98, [[160, 90]]);
    expect(near(middle, [128, 0, 128])).toBe(true);
    expect(near(end, RED)).toBe(true);
  });

  it("iris at a clip's edge opens it from the background", async () => {
    const [centre, corner] = await colourAt(
      "iris-edge",
      `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" /><Transition id="x" type="iris" duration={1} on="c" edge="in" /></Track>`,
      "",
      0.5,
      [
        [160, 90],
        [4, 4],
      ],
    );
    expect(near(centre, BLUE)).toBe(true);
    expect(near(corner, [0, 0, 0])).toBe(true);
  });
});

describe("effects run in the order the file writes them", () => {
  // Mid grey, then brightness 1.5 and a squaring shader in either order: 0.75² = 0.5625, or 0.25 · 1.5 = 0.375.
  const SQUARE = `const grey = effect({ name: "grey", shader: "vec4 effect(vec2 uv) { return vec4(vec3(0.5), 1.0); }" });
const square = effect({ name: "square", shader: "vec4 effect(vec2 uv) { vec4 c = texture(image, uv); return vec4(c.rgb * c.rgb, c.a); }" });`;
  const BRIGHT = `{ type: "brightness", amount: 0.5 }`;
  const SQ = `{ type: square }`;
  const close = (c: number[] | undefined, v: number) =>
    c?.slice(0, 3).every((x) => Math.abs(x - v * 255) <= 4) === true;

  it("on a clip, a CSS effect before a shader effect runs first, and after it runs after", async () => {
    const at = (name: string, effects: string) =>
      colourAt(
        name,
        `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" effects={[{ type: grey }, ${effects}]} /></Track>`,
        SQUARE,
        0.5,
        [[160, 90]],
      );
    const [cssFirst] = await at("order-css-first", `${BRIGHT}, ${SQ}`);
    const [shaderFirst] = await at("order-shader-first", `${SQ}, ${BRIGHT}`);
    // The grey is 128/255, not exactly 0.5.
    const g = 128 / 255;
    expect(close(cssFirst, (g * 1.5) ** 2)).toBe(true);
    expect(close(shaderFirst, g * g * 1.5)).toBe(true);
  });

  it("on a Layer, the same order as on a clip", async () => {
    const at = (name: string, effects: string) =>
      colourAt(
        name,
        `<Track id="fx" layout="free"><Layer id="l" start={0} duration={2} effects={[${effects}]}><div style={{ position: "absolute", inset: 0, background: "#808080" }} /></Layer></Track>`,
        SQUARE,
        0.5,
        [[160, 90]],
      );
    const [cssFirst] = await at("layer-css-first", `${BRIGHT}, ${SQ}`);
    const [shaderFirst] = await at("layer-shader-first", `${SQ}, ${BRIGHT}`);
    const g = 128 / 255;
    expect(close(cssFirst, (g * 1.5) ** 2)).toBe(true);
    expect(close(shaderFirst, g * g * 1.5)).toBe(true);
  });

  it("a CSS effect on the incoming clip of a shader transition leaves the outgoing clip alone", async () => {
    // Blue to red through a clock wipe, with a full sepia on the red clip: half way, the left (still blue) half stays blue.
    const body = `<Track id="t">
      <Clip id="a" src="asset:solid" in={0} out={2} fit="cover" />
      <Transition id="x" type="clockWipe" duration={1} />
      <Clip id="b" src="asset:logo" duration={2} fit="cover" effects={[{ type: "sepia" }]} />
    </Track>`;
    const probe = join(dir, "order-probe.tsx");
    writeFileSync(
      probe,
      `import { Clip, Composition, Track, Transition } from "@uberscene/kit";
export const manifest = ${JSON.stringify(mediaManifest)};
export default function Video() { return <Composition fps={30} width={320} height={180}>${body}</Composition>; }`,
    );
    const x = (await loadVideo(probe)).state.items.get("x")!;
    const [left, right] = await colourAt(
      "order-transition",
      body,
      "",
      (x.range.start.toSeconds() + x.range.end.toSeconds()) / 2,
      [
        [40, 90],
        [280, 90],
      ],
    );
    expect(left?.[0] ?? 255).toBeLessThan(20);
    expect(left?.[2] ?? 0).toBeGreaterThan(235);
    // Sepia on red: 0.393·1, 0.349·1, 0.272·1.
    expect(Math.abs((right?.[0] ?? 0) - 100)).toBeLessThanOrEqual(8);
    expect(Math.abs((right?.[1] ?? 0) - 89)).toBeLessThanOrEqual(8);
  });
});

it("runs a declared effect on an adjustment, over everything beneath it", async () => {
  const [c] = await colourAt(
    "adjust",
    `<Track id="t"><Clip id="c" src="asset:solid" fit="cover" /></Track>
     <Track id="fx" layout="free"><Adjustment id="a" start={0} duration={2} effects={[{ type: inv }]} /></Track>`,
    `const inv = ${INVERT};`,
    0.5,
    [[160, 90]],
  );
  expect(near(c, [255, 255, 0])).toBe(true);
});

it("blends two clips with a declared transition", async () => {
  // Blue (solid.webm) to red (logo.png): half way, the sweep shows red on the left and blue on the right.
  const body = `<Track id="t">
      <Clip id="a" src="asset:solid" in={0} out={2} fit="cover" />
      <Transition id="x" type={sweep} duration={1} />
      <Clip id="b" src="asset:logo" duration={2} fit="cover" />
    </Track>`;
  const declarations = `const sweep = transition({
    name: "sweep",
    shader: "vec4 transition(vec2 uv) { return uv.x < progress ? texture(to, uv) : texture(from, uv); }",
  });`;
  const file = join(dir, "probe.tsx");
  writeFileSync(
    file,
    `import { Clip, Composition, transition, Track, Transition } from "@uberscene/kit";
export const manifest = ${JSON.stringify(mediaManifest)};
${declarations}
export default function Video() { return <Composition fps={30} width={320} height={180}>${body}</Composition>; }`,
  );
  const x = (await loadVideo(file)).state.items.get("x")!;
  const [left, right] = await colourAt(
    "sweep",
    body,
    declarations,
    (x.range.start.toSeconds() + x.range.end.toSeconds()) / 2,
    [
      [40, 90],
      [280, 90],
    ],
  );
  expect(near(left, [255, 0, 0])).toBe(true);
  expect(near(right, [0, 0, 255])).toBe(true);
});

const SWAP = `effect({
  name: "swap",
  shader: "vec4 effect(vec2 uv) { vec4 c = texture(image, uv); return vec4(c.b, c.g, c.r, c.a); }",
})`;

it("runs a declared effect over overlays: a Layer, a Motion layer and a title, through HTML-in-Canvas", async () => {
  // Red boxes and red text over black: the swap turns each one blue, and leaves the black around them black.
  const [layer, motion, title, around] = await colourAt(
    "overlays",
    `<Track id="fx" layout="free">
      <Layer id="l" start={0} duration={2} effects={[{ type: swap }]}>
        <div style={{ position: "absolute", left: 10, top: 10, width: 80, height: 60, background: "#ff0000" }} />
      </Layer>
      <Motion id="m" start={0} duration={2} sequence={[[".box", { opacity: [1, 1] }, { duration: 1 }]]} effects={[{ type: swap }]}>
        <div className="box" style={{ position: "absolute", left: 120, top: 10, width: 80, height: 60, background: "#ff0000" }} />
      </Motion>
      <Title id="t" start={0} duration={2} style={{ color: "#ff0000", size: 90 }} box={{ x: 160, y: 130, origin: "center" }} effects={[{ type: swap }]}>
        ███
      </Title>
    </Track>`,
    `const swap = ${SWAP};`,
    0.5,
    [
      [50, 40],
      [160, 40],
      [160, 130],
      [300, 20],
    ],
  );
  expect(near(layer, [0, 0, 255])).toBe(true);
  expect(near(motion, [0, 0, 255])).toBe(true);
  expect(near(title, [0, 0, 255])).toBe(true);
  expect(near(around, [0, 0, 0])).toBe(true);
});
