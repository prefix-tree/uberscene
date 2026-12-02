// Several masks on one element, joined by their `mode` in file order, and a drawn mask whose outline moves by keys
// (#235). A mask on a title needs Chrome 157 (HTML-in-Canvas): the cached Chrome for Testing, UBERSCENE_CHROMIUM, or
// UBERSCENE_ANY_CHROME=1.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { manifest as mediaManifest } from "../../../player/e2e/app/composition";
import generateMedia, { mediaDir } from "../../../player/e2e/gen-media";
import { directoryResolver, loadVideo, renderStill, renderVideo } from "../../src";
import { readImage } from "../helpers/output";

const scratch = join(import.meta.dirname, "..", ".tmp", "masks");
let dir = "";

beforeAll(() => {
  generateMedia();
  mkdirSync(scratch, { recursive: true });
  dir = mkdtempSync(join(scratch, "t-"));
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

type Rgb = [number, number, number];
interface Picture {
  readonly at: (x: number, y: number) => Rgb;
}

const pictureOf = (png: string): Picture => {
  const img = readImage(png);
  return { at: (x, y) => [...img.rgba.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 3)] as Rgb };
};

/** A file with the moving test picture on the main track (unless `bare`) and `body` in a track above it. */
function write(name: string, body: string, bare = false): string {
  const file = join(dir, `${name}.tsx`);
  writeFileSync(
    file,
    `import { Clip, Composition, Mask, Title, Track } from "@uberscene/kit";
export const manifest = ${JSON.stringify({ assets: mediaManifest.assets })};
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360} background={{ type: "color", color: "#000000" }}>
      <Track id="main">
        ${bare ? "" : `<Clip id="bars" src="asset:bars" in={0} out={1} />`}
      </Track>
      <Track id="above" layout="free">
        ${body}
      </Track>
    </Composition>
  );
}
`,
  );
  return file;
}

async function still(name: string, body: string, time = 0.5, bare = false): Promise<Picture> {
  const loaded = await loadVideo(write(name, body, bare));
  expect(loaded.state.errors).toEqual([]);
  const out = join(dir, `${name}-${time}.png`);
  await renderStill({
    state: loaded.state,
    media: directoryResolver(mediaDir, loaded.manifest),
    out,
    time,
    source: loaded.source,
  });
  return pictureOf(out);
}

const near = (a: Rgb, b: Rgb, slack = 6): boolean => a.every((v, i) => Math.abs(v - (b[i] as number)) <= slack);
const BLACK: Rgb = [0, 0, 0];
const isRed = ([r, g, b]: Rgb) => r > 200 && g < 50 && b < 50;

describe("several masks on one element", () => {
  it("cuts a clip by an ellipse less a bar down its middle", async () => {
    const plain = await still("plain", "");
    const file = `<Clip id="c" src="asset:bars" start={0} duration={1}>
          <Mask id="m1" shape={{ ellipse: { cx: 0.5, cy: 0.5, rx: 0.4, ry: 0.4 } }} />
          <Mask id="m2" mode="subtract" shape={{ rect: { x: 0.45, y: 0, width: 0.1, height: 1 } }} />
        </Clip>`;
    const two = await still("clip-two", file, 0.5, true);
    // Inside the ellipse and left of the bar: the clip. In the bar, and outside the ellipse: the black beneath.
    for (const [x, y] of [
      [200, 180],
      [420, 180],
    ] as const) {
      expect(near(plain.at(x, y), BLACK, 20), `the picture at ${x},${y} is not black`).toBe(false);
      expect(near(two.at(x, y), plain.at(x, y)), `${x},${y}`).toBe(true);
    }
    expect(near(two.at(320, 180), BLACK)).toBe(true);
    expect(near(two.at(20, 20), BLACK)).toBe(true);
  });

  it("keeps only the overlap of an added and an intersected mask on a title", async () => {
    const plain = await still("plain-title", "");
    const card = `box={{ x: 320, y: 180, width: 200, height: 100, origin: "center" }} style={{ color: "#ff0000", background: "#ff0000" }}`;
    const masked = await still(
      "title-two",
      `<Title id="h" start={0} duration={1} ${card}>{" "}
        <Mask id="m1" shape={{ rect: { x: 0, y: 0, width: 0.6, height: 1 } }} />
        <Mask id="m2" mode="intersect" shape={{ rect: { x: 0.4, y: 0, width: 0.6, height: 1 } }} />
      </Title>`,
    );
    // The card spans x 220..420; 0.4..0.6 of it is 300..340.
    expect(isRed(masked.at(320, 180))).toBe(true);
    expect(near(masked.at(250, 180), plain.at(250, 180))).toBe(true);
    expect(near(masked.at(390, 180), plain.at(390, 180))).toBe(true);
  });

  it("shows a lone intersect mask's region, as After Effects does: the area starts whole", async () => {
    const card = `box={{ x: 320, y: 180, width: 640, height: 360, origin: "center" }} style={{ color: "#ff0000", background: "#ff0000" }}`;
    const lone = await still(
      "title-intersect",
      `<Title id="h" start={0} duration={1} ${card}>{" "}<Mask id="m" mode="intersect" shape={{ rect: { x: 0, y: 0, width: 0.5, height: 1 } }} /></Title>`,
      0.5,
      true,
    );
    expect(isRed(lone.at(100, 180))).toBe(true);
    expect(near(lone.at(500, 180), BLACK)).toBe(true);
  });

  it("lets half through for a mask at opacity 0.5", async () => {
    const card = `box={{ x: 320, y: 180, width: 640, height: 360, origin: "center" }} style={{ color: "#ff0000", background: "#ff0000" }}`;
    const half = await still(
      "title-half",
      `<Title id="h" start={0} duration={1} ${card}>{" "}<Mask id="m" opacity={0.5} shape={{ rect: { x: 0, y: 0, width: 0.5, height: 1 } }} /></Title>`,
      0.5,
      true,
    );
    const [r] = half.at(100, 180);
    expect(r).toBeGreaterThan(110);
    expect(r).toBeLessThan(145);
    expect(near(half.at(500, 180), BLACK)).toBe(true);
  });
});

describe("a drawn mask with keys", () => {
  const square = (x: number) =>
    `[{ x: ${x}, y: 130 }, { x: ${x + 100}, y: 130 }, { x: ${x + 100}, y: 230 }, { x: ${x}, y: 230 }]`;
  const BODY = `<Title id="h" start={0} duration={3} box={{ x: 320, y: 180, width: 640, height: 360, origin: "center" }} style={{ color: "#ff0000", background: "#ff0000" }}>{" "}
        <Mask id="m" type="drawn" path={{ points: [{ at: 0, value: ${square(0)} }, { at: 2, value: ${square(400)} }] }} />
      </Title>`;

  it("draws its outline where its keys put it, and between them at the midpoint", async () => {
    const at0 = await still("keyed", BODY, 0, true);
    const at1 = await still("keyed", BODY, 1, true);
    const at2 = await still("keyed", BODY, 2, true);
    expect([isRed(at0.at(50, 180)), isRed(at0.at(250, 180)), isRed(at0.at(450, 180))]).toEqual([true, false, false]);
    expect([isRed(at1.at(50, 180)), isRed(at1.at(250, 180)), isRed(at1.at(450, 180))]).toEqual([false, true, false]);
    expect([isRed(at2.at(50, 180)), isRed(at2.at(250, 180)), isRed(at2.at(450, 180))]).toEqual([false, false, true]);
  });

  it("draws the same in an export as in a still at the same time", async () => {
    const loaded = await loadVideo(write("keyed-export", BODY, true));
    const out = join(dir, "keyed.webm");
    await renderVideo({
      state: loaded.state,
      media: directoryResolver(mediaDir, loaded.manifest),
      out,
      source: loaded.source,
      silent: true,
      to: 1.5,
      quality: "high",
    });
    const frame = join(dir, "keyed-frame.png");
    execFileSync("ffmpeg", ["-v", "error", "-y", "-ss", "1", "-i", out, "-frames:v", "1", frame]);
    const exported = pictureOf(frame);
    const still1 = await still("keyed", BODY, 1, true);
    for (const x of [50, 150, 199, 210, 250, 290, 310, 350, 450])
      expect(near(exported.at(x, 180), still1.at(x, 180), 40), `x ${x}`).toBe(true);
  });
});
