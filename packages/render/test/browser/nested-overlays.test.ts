// The overlays inside a nested scene are drawn in the export, where the Nested places the scene's picture, and under
// footage on a higher track. Needs Chrome 157: the cached Chrome for Testing, or UBERSCENE_CHROMIUM.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { manifest as mediaManifest } from "../../../player/e2e/app/composition";
import generateMedia, { mediaDir } from "../../../player/e2e/gen-media";
import { directoryResolver, loadVideo, renderStill } from "../../src";
import { readImage } from "../helpers/output";

const scratch = join(import.meta.dirname, "..", ".tmp", "nested-overlays");
let dir = "";

beforeAll(() => {
  generateMedia();
  mkdirSync(scratch, { recursive: true });
  dir = mkdtempSync(join(scratch, "t-"));
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

// The logo (a red square) over a corner of the place the scene's white square ends up.
const LOGO = `<Track id="cutout" layout="free">
        <Clip id="logo" src="asset:logo" start={0} duration={1}
          box={{ x: 150, y: 97, width: 16, height: 16, origin: "center" }} />
      </Track>`;

/** A still at 0.5 s: the bars, a scene with a white square on black placed at half its size, and `above`. */
async function still(name: string, above = "") {
  const file = join(dir, `${name}.tsx`);
  writeFileSync(
    file,
    `import { Clip, Composition, Nested, Shape, Track } from "@uberscene/kit";
export const manifest = ${JSON.stringify({ assets: mediaManifest.assets })};
export default function Video() {
  return (
    <Composition fps={30} width={320} height={180} background={{ type: "color", color: "#000000" }}>
      <Track id="main">
        <Clip id="bars" src="asset:solid" in={0} out={1} />
      </Track>
      <Track id="nest" layout="free">
        <Nested id="inset" of={Inset} start={0} duration={1} transform={{ scale: 0.5 }} />
      </Track>
      ${above}
    </Composition>
  );
}

function Inset() {
  return (
    <Track id="inner" layout="free">
      <Shape id="square" type="rectangle" start={0} duration={1} fill="#ffffff" width={80} height={80}
        box={{ x: 80, y: 45 }} />
    </Track>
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
  return (x: number, y: number) =>
    [...img.rgba.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 3)] as [number, number, number];
}

type Rgb = [number, number, number];
const isWhite = ([r, g, b]: Rgb) => r > 220 && g > 220 && b > 220;
const isBlack = ([r, g, b]: Rgb) => r < 30 && g < 30 && b < 30;
/** The main footage: solid blue. */
const isFootage = ([r, g, b]: Rgb) => b > 150 && r < 80 && g < 80;
const isRed = ([r, g, b]: Rgb) => r > 150 && g + b < 120;

it("draws a shape inside a nested scene where the Nested's scale puts the scene", async () => {
  const at = await still("scaled");
  // The scene (320 by 180, black) at half size about the frame's centre: 80..240 by 45..135. Its square, 80..160 by
  // 45..125 in the scene, is 120..160 by 67.5..107.5 in the frame.
  expect(isWhite(at(140, 87))).toBe(true);
  expect(isWhite(at(124, 72))).toBe(true);
  expect(isBlack(at(180, 87))).toBe(true);
  expect(isBlack(at(140, 120))).toBe(true);
  expect(isFootage(at(40, 87))).toBe(true);
});

it("draws footage on a higher track over the nested scene's overlays", async () => {
  const at = await still("covered", LOGO);
  expect(isRed(at(150, 97))).toBe(true);
  // Beyond the logo, the square still shows.
  expect(isWhite(at(124, 72))).toBe(true);
});
