// An overlay with a blend, a mask, a vignette or grain is drawn into its track's canvas, so it gets what footage gets:
// a title or a shape blends with the footage beneath as a clip does, a mask cuts it, a vignette darkens its edge.
// Needs Chrome 157 (HTML-in-Canvas): the cached Chrome for Testing, UBERSCENE_CHROMIUM, or UBERSCENE_ANY_CHROME=1.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { BLEND_MODES } from "@uberscene/kit/schema";

import { manifest as mediaManifest } from "../../../player/e2e/app/composition";
import generateMedia, { mediaDir } from "../../../player/e2e/gen-media";
import { directoryResolver, loadVideo, renderStill } from "../../src";
import { readImage } from "../helpers/output";

const scratch = join(import.meta.dirname, "..", ".tmp", "overlay-compositing");
let dir = "";

beforeAll(() => {
  generateMedia();
  mkdirSync(scratch, { recursive: true });
  dir = mkdtempSync(join(scratch, "t-"));
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

type Rgb = [number, number, number];

/** A still at 0.5 s of a file with the moving test picture on the main track and `body` in a track above it. */
async function still(name: string, body: string): Promise<{ at: (x: number, y: number) => Rgb; png: Buffer }> {
  const file = join(dir, `${name}.tsx`);
  writeFileSync(
    file,
    `import { Clip, Composition, Mask, Shape, Title, Track } from "@uberscene/kit";
export const manifest = ${JSON.stringify({ assets: mediaManifest.assets })};
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360} background={{ type: "color", color: "#000000" }}>
      <Track id="main">
        <Clip id="bars" src="asset:bars" in={0} out={1} />
      </Track>
      <Track id="above" layout="free">
        ${body}
      </Track>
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
    media: directoryResolver(mediaDir, loaded.manifest),
    out,
    time: 0.5,
    source: loaded.source,
  });
  const img = readImage(out);
  return {
    at: (x, y) => [...img.rgba.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 3)] as Rgb,
    png: Buffer.from(img.rgba),
  };
}

const near = (a: Rgb, b: Rgb, slack = 4): boolean => a.every((v, i) => Math.abs(v - (b[i] as number)) <= slack);

/** Every blend but normal, each at its own place: a 28 px square, in rows of 9. */
const MODES = BLEND_MODES.filter((m) => m !== "normal");
const place = (i: number) => ({ x: 40 + (i % 9) * 64, y: 120 + Math.floor(i / 9) * 120 });
const box = (i: number) => `box={{ x: ${place(i).x}, y: ${place(i).y}, width: 28, height: 28, origin: "center" }}`;

describe("blends", () => {
  it("blends a shape and a title with the footage beneath as a clip of the same colour does, in every mode", async () => {
    const clips = await still(
      "clips",
      MODES.map(
        (m, i) => `<Clip id="c${i}" src="asset:logo" start={0} duration={1} fit="stretch" blend="${m}" ${box(i)} />`,
      ).join("\n"),
    );
    const shapes = await still(
      "shapes",
      MODES.map(
        (m, i) =>
          `<Shape id="s${i}" start={0} duration={1} type="rectangle" width={28} height={28} fill="#ff0000" blend="${m}" ${box(i)} />`,
      ).join("\n"),
    );
    const titles = await still(
      "titles",
      MODES.map(
        (m, i) =>
          `<Title id="t${i}" start={0} duration={1} blend="${m}" style={{ color: "#ff0000", background: "#ff0000" }} ${box(i)}>{" "}</Title>`,
      ).join("\n"),
    );
    const plain = await still("plain-bars", "");
    const off: string[] = [];
    MODES.forEach((m, i) => {
      const { x, y } = place(i);
      const want = clips.at(x, y);
      if (!near(shapes.at(x, y), want)) off.push(`shape ${m}: ${shapes.at(x, y)} vs clip ${want}`);
      if (!near(titles.at(x, y), want)) off.push(`title ${m}: ${titles.at(x, y)} vs clip ${want}`);
    });
    expect(off).toEqual([]);
    // Not merely red on top: a multiply over the footage is darker than red where the footage is not white.
    const multiply = MODES.indexOf("multiply");
    const { x, y } = place(multiply);
    const beneath = plain.at(x, y);
    expect(shapes.at(x, y)[0]).toBeLessThanOrEqual(beneath[0] + 4);
  });
});

describe("masks, vignette and grain on a title", () => {
  const CARD = `box={{ x: 320, y: 180, width: 200, height: 100, origin: "center" }} style={{ color: "#ff0000", background: "#ff0000" }}`;
  const isRed = ([r, g, b]: Rgb) => r > 200 && g < 50 && b < 50;

  it("draws a masked title inside its mask and not outside it", async () => {
    const plain = await still("plain", "");
    const masked = await still(
      "masked",
      `<Title id="h" start={0} duration={1} ${CARD}>{" "}<Mask id="m" shape={{ rect: { x: 0, y: 0, width: 0.5, height: 1 } }} /></Title>`,
    );
    // The card spans x 220..420: its left half is drawn, its right half shows the footage.
    expect(isRed(masked.at(260, 180))).toBe(true);
    expect(near(masked.at(380, 180), plain.at(380, 180), 6)).toBe(true);
  });

  it("darkens a title's edge with a vignette, and speckles it with grain", async () => {
    const plain = await still("card", `<Title id="h" start={0} duration={1} ${CARD}>{" "}</Title>`);
    const vignette = await still(
      "vignette",
      `<Title id="h" start={0} duration={1} ${CARD} effects={[{ type: "vignette", amount: 1 }]}>{" "}</Title>`,
    );
    const grain = await still(
      "grain",
      `<Title id="h" start={0} duration={1} ${CARD} effects={[{ type: "grain", amount: 1 }]}>{" "}</Title>`,
    );
    // The middle stays red; the corner of the card is darker than it was.
    expect(isRed(vignette.at(320, 180))).toBe(true);
    expect(vignette.at(224, 184)[0]).toBeLessThan(plain.at(224, 184)[0] - 40);
    // Grain changes pixels of the card, and nothing outside it.
    let changed = 0;
    for (let x = 230; x < 410; x += 3) if (!near(grain.at(x, 180), plain.at(x, 180), 10)) changed++;
    expect(changed).toBeGreaterThan(5);
    expect(near(grain.at(100, 40), plain.at(100, 40), 2)).toBe(true);
  });

  it("draws a plain title as it was, as DOM, the same as one that writes the normal blend", async () => {
    const plain = await still("plain-title", `<Title id="h" start={0} duration={1} ${CARD}>Hi</Title>`);
    const normal = await still(
      "normal-title",
      `<Title id="h" start={0} duration={1} blend="normal" ${CARD}>Hi</Title>`,
    );
    expect(plain.png.equals(normal.png)).toBe(true);
  });
});

describe("with a shader effect", () => {
  it("runs a distortion on a blended shape first, then blends the result", async () => {
    // A striped shape, so a twirl moves visible edges; multiply over the moving bars.
    const shape = (blend: string, effects: string) =>
      `<Shape id="s" type="rectangle" start={0} duration={1} width={200} height={200} box={{ x: 320, y: 180, origin: "center" }}
        fill={{ type: "gradient", gradient: { type: "linear", stops: [{ offset: 0, color: "#ff0000" }, { offset: 0.5, color: "#ffffff" }, { offset: 1, color: "#0000ff" }] } }}
        blend="${blend}" ${effects} />`;
    const twirl = `effects={[{ type: "twirl", angle: 180, radius: 140 }]}`;
    const both = await still("twirl-multiply", shape("multiply", twirl));
    const blendOnly = await still("plain-multiply", shape("multiply", ""));
    const twirlOnly = await still("twirl-normal", shape("normal", twirl));
    // The twirl ran: the blended picture differs from the same blend without it.
    expect(both.png.equals(blendOnly.png)).toBe(false);
    // The blend ran: the twirled picture differs from the same twirl drawn normally.
    expect(both.png.equals(twirlOnly.png)).toBe(false);
  });
});
