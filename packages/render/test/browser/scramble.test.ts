// A scramble title: a still mid-scramble is the same on every render (its glyphs come from time alone), and once its
// last letter settles it is drawn exactly as a plain title. Needs Chrome: the cached Chrome for Testing, or
// UBERSCENE_CHROMIUM.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { directoryResolver, loadVideo, renderStill } from "../../src";
import { readImage } from "../helpers/output";

const scratch = join(import.meta.dirname, "..", ".tmp", "scramble");
let dir = "";

beforeAll(() => {
  mkdirSync(scratch, { recursive: true });
  dir = mkdtempSync(join(scratch, "t-"));
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

/** A black frame with `text` (THE WILD) in red; `animation` written on the title when given. */
function write(name: string, animation?: string, text = "THE WILD"): string {
  const file = join(dir, `${name}.tsx`);
  writeFileSync(
    file,
    `import { Composition, Title, Track } from "@uberscene/kit";
export const manifest = { assets: {} };
export default function Video() {
  return (
    <Composition fps={30} width={480} height={180} background={{ type: "color", color: "#000000" }}>
      <Track id="t" layout="free">
        <Title id="wild" start={0} duration={2} style={{ size: 80, weight: 800, color: "#ff2b1c", letterSpacing: 4 }}
          box={{ x: 240, y: 90, width: 460, height: 120, origin: "center" }}${animation ? ` animation={${animation}}` : ""}>${text}</Title>
      </Track>
    </Composition>
  );
}
`,
  );
  return file;
}

const SCRAMBLE = '{ type: "scramble", in: 0.3, stagger: 0.1, seed: 7 }';

async function still(file: string, time: number, out: string): Promise<string> {
  const loaded = await loadVideo(file);
  expect(loaded.state.errors).toEqual([]);
  const png = join(dir, out);
  await renderStill({
    state: loaded.state,
    media: directoryResolver(dir, loaded.manifest),
    out: png,
    time,
    source: loaded.source,
  });
  return png;
}

/** The columns with red ink in them. */
function inkColumns(png: string): number {
  const img = readImage(png);
  let n = 0;
  for (let x = 0; x < img.width; x++)
    for (let y = 0; y < img.height; y++) {
      const i = (y * img.width + x) * 4;
      if ((img.rgba[i] ?? 0) > 150) {
        n++;
        break;
      }
    }
  return n;
}

it("draws the same glyphs mid-scramble on every render", async () => {
  const file = write("scramble", SCRAMBLE);
  const a = await still(file, 0.5, "mid-a.png");
  const b = await still(file, 0.5, "mid-b.png");
  expect(readFileSync(a).equals(readFileSync(b))).toBe(true);
  // Something is drawn, and it is not the settled word.
  expect(inkColumns(a)).toBeGreaterThan(50);
  const settled = await still(file, 1.5, "settled.png");
  expect(readFileSync(a).equals(readFileSync(settled))).toBe(false);
});

it("draws the settled title exactly as a plain one", async () => {
  // The last of 7 letters settles 0.3 + 6 × 0.1 = 0.9 s in.
  const scrambled = await still(write("scramble", SCRAMBLE), 0.9, "scrambled-settled.png");
  const plain = await still(write("plain"), 0.9, "plain.png");
  const x = readImage(scrambled);
  const y = readImage(plain);
  expect([x.width, x.height]).toEqual([y.width, y.height]);
  expect(Buffer.from(x.rgba).equals(Buffer.from(y.rgba))).toBe(true);
});

/** The runs of columns with red ink in them, left to right, as [first, last]. */
function inkRuns(png: string): [number, number][] {
  const img = readImage(png);
  const runs: [number, number][] = [];
  for (let x = 0; x < img.width; x++) {
    let ink = false;
    for (let y = 0; y < img.height && !ink; y++) ink = (img.rgba[(y * img.width + x) * 4] ?? 0) > 100;
    const last = runs.at(-1);
    if (ink && last && last[1] === x - 1) last[1] = x;
    else if (ink) runs.push([x, x]);
  }
  return runs;
}

it("squeezes a glyph wider than its letter into the letter's place, clear of its neighbours", async () => {
  // Three narrow letters scrambling through only wide glyphs.
  const file = write("narrow", '{ type: "scramble", in: 1, stagger: 0.1, glyphs: "W@M" }', "III");
  const settled = inkRuns(await still(file, 1.5, "narrow-settled.png"));
  expect(settled).toHaveLength(3);
  // A letter's place: from one I's ink to the next, its advance and the letter spacing.
  const place = settled[1]![0] - settled[0]![0];
  const centre = ([a, b]: [number, number]) => (a + b) / 2;
  for (const t of [0.1, 0.3, 0.5]) {
    const mid = inkRuns(await still(file, t, `narrow-${t}.png`));
    // Each glyph's ink is no wider than its letter's place, centred on its letter, so the three never touch.
    expect(mid).toHaveLength(3);
    mid.forEach((run, i) => {
      expect(run[1] - run[0] + 1).toBeLessThanOrEqual(place);
      expect(Math.abs(centre(run) - centre(settled[i]!))).toBeLessThanOrEqual(1.5);
    });
  }
});
