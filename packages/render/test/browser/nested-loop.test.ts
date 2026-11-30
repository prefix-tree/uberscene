// A <Nested> with `loop` plays its scene again for as long as it lasts, the same in the export as in the preview: a
// square crossing a 1 s scene is where it was a pass earlier. Needs Chrome 157: the cached Chrome for Testing, or
// UBERSCENE_CHROMIUM.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { directoryResolver, loadVideo, renderStill } from "../../src";
import { blankPicture, encodePng } from "../../src/png";

const scratch = join(import.meta.dirname, "..", ".tmp", "nested-loop");
let dir = "";

beforeAll(() => {
  mkdirSync(scratch, { recursive: true });
  dir = mkdtempSync(join(scratch, "t-"));
  writeFileSync(join(dir, "dot.png"), encodePng(blankPicture(40, 40, [255, 255, 255])));
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

// The scene's square is an image clip: a nested scene is drawn on the canvas, which shows its footage.
const file = (loop: string) => `import { Clip, Composition, Nested, Track } from "@uberscene/kit";
export const manifest = { assets: { dot: { id: "dot", kind: "image", duration: 0, width: 40, height: 40 } } };
function Cross() {
  return (
    <Track id="t" layout="free">
      <Clip id="dot" src="asset:dot" start={0} duration={1}
        box={{ x: [{ at: 0, value: 20 }, { at: 1, value: 280 }], y: 90, width: 40, height: 40, origin: "center" }} />
    </Track>
  );
}
export default function Video() {
  return (
    <Composition fps={30} width={320} height={180} background={{ type: "color", color: "#000000" }}>
      <Track id="main">
        <Nested id="walk" of={Cross} ${loop} />
      </Track>
    </Composition>
  );
}
`;

async function still(name: string, loop: string, time: number): Promise<Buffer> {
  const path = join(dir, `${name}.tsx`);
  writeFileSync(path, file(loop));
  const loaded = await loadVideo(path);
  expect(loaded.state.errors).toEqual([]);
  const out = join(dir, `${name}-${time}.png`);
  await renderStill({
    state: loaded.state,
    media: directoryResolver(dir, loaded.manifest, { dot: join(dir, "dot.png") }),
    out,
    time,
    source: loaded.source,
  });
  return readFileSync(out);
}

it("draws the scene where it was a pass earlier, and not elsewhere", async () => {
  const first = await still("loop", "duration={6} loop", 0.3);
  expect((await still("loop", "duration={6} loop", 3.3)).equals(first)).toBe(true);
  expect((await still("loop", "duration={6} loop", 0.6)).equals(first)).toBe(false);
  // Without loop the element lasts as long as its scene, and its one pass is the looped one's first.
  expect((await still("once", "", 0.3)).equals(first)).toBe(true);
});

it("draws an alternate pass backward", async () => {
  const forward = await still("ping", 'duration={6} loop={{ direction: "alternate" }}', 0.3);
  // 1.7 s is 0.7 s into the backward pass: 0.3 s of the scene again.
  expect((await still("ping", 'duration={6} loop={{ direction: "alternate" }}', 1.7)).equals(forward)).toBe(true);
});
