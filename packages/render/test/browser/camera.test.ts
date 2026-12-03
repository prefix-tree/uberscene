// A camera moves the tracks written inside it, footage and overlays alike, and leaves the rest of the picture where
// it is. Needs Chrome 157: the cached Chrome for Testing, or UBERSCENE_CHROMIUM.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { manifest as mediaManifest } from "../../../player/e2e/app/composition";
import generateMedia, { mediaDir } from "../../../player/e2e/gen-media";
import { checkLayout, directoryResolver, loadVideo, renderStill } from "../../src";
import { readImage } from "../helpers/output";

const scratch = join(import.meta.dirname, "..", ".tmp", "camera");
let dir = "";

beforeAll(() => {
  generateMedia();
  mkdirSync(scratch, { recursive: true });
  dir = mkdtempSync(join(scratch, "t-"));
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/** A green card and a small red logo (footage) at the frame's centre, and a white mark in the top left corner. */
const body = (camera: string, markInside = false) => {
  const mark = `<Track id="marks" layout="free">
        <Shape id="mark" start={0} duration={1} type="rectangle" fill="#ffffff" width={20} height={20}
          box={{ x: 20, y: 20, origin: "center" }} />
      </Track>`;
  return `<Camera id="cam" ${camera}>
        <Track id="cards" layout="free">
          <Shape id="card" start={0} duration={1} type="rectangle" fill="#00ff00" width={80} height={60}
            box={{ x: 160, y: 90, origin: "center" }} />
        </Track>
        <Track id="cutout" layout="free">
          <Clip id="logo" src="asset:logo" start={0} duration={1}
            box={{ x: 160, y: 90, width: 20, height: 20, origin: "center" }} />
        </Track>
        ${markInside ? mark : ""}
      </Camera>
      ${markInside ? "" : mark}`;
};

async function load(name: string, inner: string) {
  const file = join(dir, `${name}.tsx`);
  writeFileSync(
    file,
    `import { Camera, Clip, Composition, Shape, Title, Track } from "@uberscene/kit";
export const manifest = ${JSON.stringify({ assets: mediaManifest.assets })};
export default function Video() {
  return (
    <Composition fps={30} width={320} height={180} background={{ type: "color", color: "#000000" }}>
      ${inner}
    </Composition>
  );
}
`,
  );
  const loaded = await loadVideo(file);
  expect(loaded.state.errors).toEqual([]);
  return { loaded, file };
}

async function still(name: string, inner: string, time = 0.5) {
  const { loaded } = await load(name, inner);
  const out = join(dir, `${name}.png`);
  await renderStill({
    state: loaded.state,
    media: directoryResolver(mediaDir, loaded.manifest),
    out,
    time,
    source: loaded.source,
  });
  const img = readImage(out);
  return (x: number, y: number) =>
    [...img.rgba.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 3)] as [number, number, number];
}

type Rgb = [number, number, number];
const isCard = ([r, g, b]: Rgb) => g > 200 && r < 60 && b < 60;
const isRed = ([r, g, b]: Rgb) => r > 150 && g + b < 120;
const isWhite = ([r, g, b]: Rgb) => r > 200 && g > 200 && b > 200;
const isGround = ([r, g, b]: Rgb) => r + g + b < 60;

it("draws a file as written while the camera sits still", async () => {
  const at = await still("still", body("zoom={1}"));
  expect(isRed(at(160, 90))).toBe(true);
  expect(isCard(at(130, 90))).toBe(true);
  expect(isGround(at(110, 90))).toBe(true);
  expect(isWhite(at(20, 20))).toBe(true);
});

it("pans footage and overlays together, and leaves a track outside the camera where it is", async () => {
  // The view moves 60 px right, so the card and the logo sit 60 px to the left.
  const at = await still("pan", body("x={60}"));
  expect(isRed(at(100, 90))).toBe(true);
  expect(isCard(at(70, 90))).toBe(true);
  expect(isCard(at(130, 90))).toBe(true);
  expect(isGround(at(160, 90))).toBe(true);
  expect(isWhite(at(20, 20))).toBe(true);
});

it("zooms about the frame's centre", async () => {
  // Twice the size: the 80 px card is 160 px wide, the 20 px logo 40 px.
  const at = await still("zoom", body("zoom={2}"));
  expect(isRed(at(160 + 15, 90))).toBe(true);
  expect(isCard(at(160 + 30, 90))).toBe(true);
  expect(isCard(at(160 - 70, 90))).toBe(true);
  expect(isGround(at(160 - 90, 90))).toBe(true);
  expect(isWhite(at(20, 20))).toBe(true);
});

it("moves a track written inside it that it would leave alone outside", async () => {
  const at = await still("inside", body("x={-100}", true));
  // The mark was at 20; the view moved 100 px left, so it sits at 120.
  expect(isWhite(at(120, 20))).toBe(true);
  expect(isGround(at(20, 20))).toBe(true);
});

it("turns what it shows", async () => {
  // A quarter turn of the view: the card, 80 wide and 60 high, is now 60 wide and 80 high.
  const at = await still("turn", body("rotation={90}"));
  expect(isCard(at(160, 90 - 35))).toBe(true);
  expect(isGround(at(160 - 35, 90))).toBe(true);
});

it("follows its keys on the video's clock", async () => {
  const keyed = body("x={[{ at: 0, value: 0 }, { at: 1, value: 120 }]}");
  const early = await still("keys-early", keyed, 0);
  expect(isRed(early(160, 90))).toBe(true);
  const half = await still("keys-half", keyed, 0.5);
  expect(isRed(half(100, 90))).toBe(true);
  expect(isGround(half(160, 90))).toBe(true);
});

it("has the layout check measure after the camera, and give the fix in the element's own numbers", async () => {
  const { loaded, file } = await load(
    "check",
    `<Camera id="cam" zoom={2}>
        <Track id="titles" layout="free">
          <Shape id="edge" start={0} duration={1} type="rectangle" fill="#ff0000" width={20} height={20}
            box={{ x: 230, y: 90, origin: "center" }} />
        </Track>
      </Camera>`,
  );
  const { issues } = await checkLayout({
    state: loaded.state,
    media: directoryResolver(mediaDir, loaded.manifest),
    source: { ...loaded.source, file },
    safeZone: { top: 0, right: 0, bottom: 0, left: 0 },
  });
  // At twice the size the shape, written from 220 to 240, is drawn from 280 to 320: just inside.
  expect(issues.find((i) => i.id === "edge")).toBeUndefined();

  const { loaded: over, file: overFile } = await load(
    "check-over",
    `<Camera id="cam" zoom={2}>
        <Track id="titles" layout="free">
          <Shape id="edge" start={0} duration={1} type="rectangle" fill="#ff0000" width={20} height={20}
            box={{ x: 240, y: 90, origin: "center" }} />
        </Track>
      </Camera>`,
  );
  const { issues: found } = await checkLayout({
    state: over.state,
    media: directoryResolver(mediaDir, over.manifest),
    source: { ...over.source, file: overFile },
    safeZone: { top: 0, right: 0, bottom: 0, left: 0 },
  });
  const issue = found.find((i) => i.id === "edge");
  // Drawn from 300 to 340: 20 px past the right edge on screen, which is 10 px of its own box.
  expect(issue?.rule).toBe("frame-edge");
  expect(issue?.fix).toContain("left 20 px");
  expect(issue?.fix).toContain("box.x 230");
});

describe("tracks at a depth", () => {
  // Three markers, one per track, far to near, each with a logo (footage) on the middle track. The view pans 400 px.
  const layers = (camera: string) => `<Camera id="cam" ${camera}>
        <Track id="far" layout="free" depth={3}>
          <Shape id="far-mark" start={0} duration={1} type="rectangle" fill="#00ff00" width={20} height={20}
            box={{ x: 380, y: 40, origin: "center" }} />
        </Track>
        <Track id="mid" layout="free" depth={1}>
          <Shape id="mid-mark" start={0} duration={1} type="rectangle" fill="#00ff00" width={20} height={20}
            box={{ x: 400, y: 90, origin: "center" }} />
          <Clip id="logo" src="asset:logo" start={0} duration={1}
            box={{ x: 300, y: 90, width: 20, height: 20, origin: "center" }} />
        </Track>
        <Track id="focal" layout="free">
          <Shape id="focal-mark" start={0} duration={1} type="rectangle" fill="#00ff00" width={20} height={20}
            box={{ x: 500, y: 140, origin: "center" }} />
        </Track>
      </Camera>`;

  it("move by the pan over one plus their depth: 100, 200 and 400 px under a 400 px pan", async () => {
    const at = await still("depth-pan", layers("x={400}"));
    // Depth 3 takes a quarter: 380 to 280. Depth 1 takes half: 400 to 200. Depth 0 takes it all: 500 to 100.
    expect(isCard(at(280, 40))).toBe(true);
    expect(isCard(at(200, 90))).toBe(true);
    expect(isCard(at(100, 140))).toBe(true);
    // Each is 20 px wide and nowhere else on its row.
    for (const [x, y] of [
      [265, 40],
      [295, 40],
      [185, 90],
      [215, 90],
      [85, 140],
      [115, 140],
      [180, 40],
      [100, 40],
      [280, 140],
    ] as const)
      expect(isGround(at(x, y))).toBe(true);
    // Footage on the middle track goes with its track: 300 to 100.
    expect(isRed(at(100, 90))).toBe(true);
    expect(isGround(at(150, 90))).toBe(true);
  });

  it("move part of the way through a keyed pan, each by its share", async () => {
    const at = await still("depth-keys", layers("x={[{ at: 0, value: 0 }, { at: 1, value: 800 }]}"), 0.5);
    expect(isCard(at(280, 40))).toBe(true);
    expect(isCard(at(200, 90))).toBe(true);
    expect(isCard(at(100, 140))).toBe(true);
  });

  it("take the zoom pulled toward 1: a far track grows less than a near one", async () => {
    // Markers at the centre row's left: 100 px left of centre. Zoom 2 puts depth 0 at 200 px left (off the frame's
    // edge at -40), depth 1 at 150 px left, depth 3 at 125 px left.
    const scene = `<Camera id="cam" zoom={2}>
        <Track id="far" layout="free" depth={3}>
          <Shape id="far-mark" start={0} duration={1} type="rectangle" fill="#00ff00" width={8} height={8}
            box={{ x: 60, y: 90, origin: "center" }} />
        </Track>
        <Track id="mid" layout="free" depth={1}>
          <Shape id="mid-mark" start={0} duration={1} type="rectangle" fill="#00ff00" width={8} height={8}
            box={{ x: 60, y: 90, origin: "center" }} />
        </Track>
      </Camera>`;
    const at = await still("depth-zoom", scene);
    // Depth 3: zoom 1.25, centre at 160 - 125 = 35, 10 px wide. Depth 1: zoom 1.5, centre at 10, 12 px wide.
    expect(isCard(at(35, 90))).toBe(true);
    expect(isGround(at(43, 90))).toBe(true);
    expect(isGround(at(27, 90))).toBe(true);
    expect(isCard(at(10, 90))).toBe(true);
    expect(isCard(at(14, 90))).toBe(true);
    expect(isGround(at(19, 90))).toBe(true);
  });

  it("has the layout check give the fix in the element's own numbers", async () => {
    // On a track at depth 1 a zoom of 3 is a zoom of 2: the shape, written from 230 to 250, is drawn from 300 to 340.
    const { loaded, file } = await load(
      "depth-check",
      `<Camera id="cam" zoom={3}>
        <Track id="titles" layout="free" depth={1}>
          <Shape id="edge" start={0} duration={1} type="rectangle" fill="#ff0000" width={20} height={20}
            box={{ x: 240, y: 90, origin: "center" }} />
        </Track>
      </Camera>`,
    );
    const { issues } = await checkLayout({
      state: loaded.state,
      media: directoryResolver(mediaDir, loaded.manifest),
      source: { ...loaded.source, file },
      safeZone: { top: 0, right: 0, bottom: 0, left: 0 },
    });
    const issue = issues.find((i) => i.id === "edge");
    // 20 px past the right edge on screen, which is 10 px of its own box at this track's zoom of 2.
    expect(issue?.rule).toBe("frame-edge");
    expect(issue?.fix).toContain("left 20 px");
    expect(issue?.fix).toContain("box.x 230");
  });
});

it("draws a pushed camera as it draws the keys the push makes", async () => {
  // The card starts at 0 off the right edge, so the camera has panned to it by 0.5 s.
  const scene = (camera: string) => `<Camera id="cam" ${camera}>
        <Track id="cards" layout="free">
          <Shape id="card" start={0} duration={1} type="rectangle" fill="#00ff00" width={80} height={60}
            box={{ x: 360, y: 90, origin: "center" }} />
        </Track>
      </Camera>`;
  const pushed = await still("pushed", scene(`push={{ on: ["card"], margin: 0, duration: 0.2 }}`));
  // The card spans 320 to 400; with no margin the view's right edge goes to 400: 80 px.
  const keyed = await still("keyed", scene('x={[{ at: 0, value: 0, easing: "snappy" }, { at: 0.2, value: 80 }]}'));
  for (const [x, y] of [
    [300, 90],
    [250, 90],
    [230, 90],
    [160, 90],
    [300, 50],
  ] as const)
    expect(pushed(x, y)).toEqual(keyed(x, y));
  expect(isCard(pushed(280, 90))).toBe(true);
  expect(isGround(pushed(230, 90))).toBe(true);
});

it("draws a generated value the same each time, and differently from moment to moment", async () => {
  // A bar that a wiggle moves up and down, by up to 40 px about the middle.
  const scene = `<Track id="cards" layout="free">
        <Shape id="bar" start={0} duration={1} type="rectangle" fill="#00ff00" width={200} height={20}
          box={{ x: 160, y: { type: "wiggle", base: 90, amount: 40, frequency: 3, seed: 4 }, origin: "center" }} />
      </Track>`;
  /** The rows of the frame's middle column the bar covers. */
  const rows = (at: (x: number, y: number) => Rgb) =>
    Array.from({ length: 180 }, (_, y) => y).filter((y) => isCard(at(160, y)));
  const once = rows(await still("wiggle-a", scene, 0.5));
  const again = rows(await still("wiggle-b", scene, 0.5));
  const later = rows(await still("wiggle-c", scene, 0.8));
  expect(once.length).toBeGreaterThan(15);
  expect(again).toEqual(once);
  expect(later).not.toEqual(once);
  // Never further than its amount from where it is written.
  for (const set of [once, later]) expect(Math.abs((set[0]! + set[set.length - 1]!) / 2 - 90)).toBeLessThanOrEqual(41);
});
