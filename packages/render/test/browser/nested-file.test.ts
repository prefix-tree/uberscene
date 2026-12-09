// A <Nested> whose scene is another file's default export, a whole composition, draws that composition at its own
// size and frame rate, scaled into the nested element's box: its footage and its overlays land where the scale says,
// the same in the preview as in the export. Needs Chrome 157: the cached Chrome for Testing, or UBERSCENE_CHROMIUM.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer as createHttp, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { type Browser, chromium } from "playwright-core";
import type { ViteDevServer } from "vite";

import { directoryResolver, findChrome, loadVideo, renderStill } from "../../src";
import { blankPicture, encodePng } from "../../src/png";
import { FLAGS } from "../../src/web/engine";
import { readImage } from "../helpers/output";

const scratch = join(import.meta.dirname, "..", ".tmp", "nested-file");
let dir = "";

beforeAll(() => {
  mkdirSync(scratch, { recursive: true });
  dir = mkdtempSync(join(scratch, "t-"));
  writeFileSync(join(dir, "dot.png"), encodePng(blankPicture(40, 40, [255, 255, 255])));
  // The other file: 100 by 200 at 10 frames a second, black. A green square (an overlay) near its top, a title under
  // it, and a white square (footage, on its canvas) that steps down its lower half, 40 px a second.
  writeFileSync(
    join(dir, "band.tsx"),
    `import { Clip, Composition, Shape, Title, Track } from "@uberscene/kit";
export default function Band({ tint = "#00ff00" }: { tint?: string }) {
  return (
    <Composition fps={10} width={100} height={200} background={{ type: "color", color: "#000000" }}>
      <Track id="picture" layout="free">
        <Clip id="dot" src="asset:dot" start={0} duration={2}
          box={{ x: 50, y: [{ at: 0, value: 100 }, { at: 2, value: 180 }], width: 40, height: 40 }} />
      </Track>
      <Track id="marks" layout="free">
        <Shape id="square" type="rectangle" start={0} duration={2} fill={tint} width={40} height={40}
          box={{ x: 10, y: 20 }} />
        <Title id="name" start={0} duration={2} box={{ x: 5, y: 70, width: 90, height: 24 }}
          style={{ size: 20, color: "#ffffff" }}>band</Title>
      </Track>
    </Composition>
  );
}
`,
  );
});
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

const MANIFEST = `{ assets: { dot: { id: "dot", kind: "image", duration: 0, width: 40, height: 40 } } }`;

/** A 320 by 180 file at 30 frames a second, blue, with the band placed by `nested`. */
function outer(name: string, nested: string): string {
  const path = join(dir, `${name}.tsx`);
  writeFileSync(
    path,
    `import { Composition, Nested, Track } from "@uberscene/kit";
import Band from "./band";
export const manifest = ${MANIFEST};
export default function Video() {
  return (
    <Composition fps={30} width={320} height={180} background={{ type: "color", color: "#0000ff" }}>
      <Track id="over" layout="free">
        ${nested}
      </Track>
    </Composition>
  );
}
`,
  );
  return path;
}

interface Pixels {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}
type Rgb = [number, number, number];

const at =
  (img: Pixels) =>
  (x: number, y: number): Rgb =>
    [...img.rgba.slice((y * img.width + x) * 4, (y * img.width + x) * 4 + 3)] as Rgb;

async function exported(path: string, time: number, name: string): Promise<Pixels> {
  const loaded = await loadVideo(path);
  expect(loaded.state.errors).toEqual([]);
  const out = join(dir, `${name}.png`);
  await renderStill({
    state: loaded.state,
    media: directoryResolver(dir, loaded.manifest, { dot: join(dir, "dot.png") }),
    out,
    time,
    source: loaded.source,
  });
  return readImage(out);
}

const isWhite = ([r, g, b]: Rgb) => r > 220 && g > 220 && b > 220;
const isBlack = ([r, g, b]: Rgb) => r < 30 && g < 30 && b < 30;
const isBlue = ([r, g, b]: Rgb) => b > 220 && r < 30 && g < 30;
const isGreen = ([r, g, b]: Rgb) => g > 220 && r < 30 && b < 30;
const isRed = ([r, g, b]: Rgb) => r > 220 && g < 30 && b < 30;

// The band, 100x200, contained in a box 80x160 at 200,10: at 0.8 of its size, from 200,10 to 280,170.
const BOXED = `<Nested id="band" of={Band} start={0} duration={2} box={{ x: 200, y: 10, width: 80, height: 160 }} />`;

describe("the export of a nested composition of another size", () => {
  it("draws its footage and its overlays where the scale puts them", async () => {
    const px = at(await exported(outer("boxed", BOXED), 0, "boxed"));
    // Its green square, 10..50 by 20..60 of its own frame, is 208..240 by 26..58 of this one.
    for (const [x, y] of [
      [211, 29],
      [237, 55],
      [224, 42],
    ] as const)
      expect(isGreen(px(x, y)), `${x},${y}`).toBe(true);
    for (const [x, y] of [
      [204, 42],
      [244, 42],
      [224, 22],
      [224, 62],
    ] as const)
      expect(isBlack(px(x, y)), `${x},${y}`).toBe(true);
    // Its white square, footage at 50..90 by 100..140 at its second 0, is 240..272 by 90..122.
    for (const [x, y] of [
      [243, 93],
      [269, 119],
    ] as const)
      expect(isWhite(px(x, y)), `${x},${y}`).toBe(true);
    for (const [x, y] of [
      [236, 106],
      [276, 106],
      [256, 86],
      [256, 126],
    ] as const)
      expect(isBlack(px(x, y)), `${x},${y}`).toBe(true);
    // Its title, white on its black, is somewhere in 204..276 by 66..85.
    let lit = 0;
    for (let y = 66; y < 86; y++) for (let x = 204; x < 276; x++) if (isWhite(px(x, y))) lit++;
    expect(lit).toBeGreaterThan(20);
    // Its own black ground fills its box and nothing beyond: the outer frame is blue round it.
    for (const [x, y] of [
      [202, 12],
      [278, 168],
    ] as const)
      expect(isBlack(px(x, y)), `${x},${y}`).toBe(true);
    for (const [x, y] of [
      [197, 90],
      [283, 90],
      [240, 6],
      [240, 174],
      [100, 90],
    ] as const)
      expect(isBlue(px(x, y)), `${x},${y}`).toBe(true);
  });

  it("shows a part of it with a crop, its overlays cropped with its footage", async () => {
    // The lower half of the band, 100x100, in a box 100x100 at 20,40: at its own size. The green square is cut off.
    const cropped = `<Nested id="band" of={Band} start={0} duration={2} transform={{ crop: { y: 0.5, height: 0.5 } }}
          box={{ x: 20, y: 40, width: 100, height: 100 }} />`;
    const px = at(await exported(outer("cropped", cropped), 0, "cropped"));
    // The white square, 50..90 by 100..140, is at 70..110 by 40..80.
    for (const [x, y] of [
      [73, 43],
      [107, 77],
    ] as const)
      expect(isWhite(px(x, y)), `${x},${y}`).toBe(true);
    for (const [x, y] of [
      [66, 60],
      [114, 60],
      [90, 84],
      [24, 136],
    ] as const)
      expect(isBlack(px(x, y)), `${x},${y}`).toBe(true);
    for (const [x, y] of [
      [16, 90],
      [124, 90],
      [70, 36],
      [70, 144],
      [40, 20],
    ] as const)
      expect(isBlue(px(x, y)), `${x},${y}`).toBe(true);
    let green = 0;
    for (let y = 0; y < 180; y++) for (let x = 0; x < 320; x++) if (isGreen(px(x, y))) green++;
    expect(green).toBe(0);
  });

  it("calls the scene with the nested element's `props`", async () => {
    const tinted = BOXED.replace("of={Band}", `of={Band} props={{ tint: "#ff0000" }}`);
    const px = at(await exported(outer("tinted", tinted), 0, "tinted"));
    expect(isRed(px(224, 42))).toBe(true);
  });

  it("plays the scene's own frames: three of this file's to one of its", async () => {
    // From its 0.5 s. The white square steps 4 px down each of its frames (a tenth of a second), 3.2 px here.
    const path = outer("timed", BOXED.replace("duration={2}", "in={0.5} duration={1}"));
    const frame = (n: number) => exported(path, n / 30, `timed-${n}`);
    const top = (img: Pixels): number => {
      const px = at(img);
      for (let y = 80; y < 170; y++) if (isWhite(px(256, y))) return y;
      return -1;
    };
    const [f0, f1, f2, f3, f6] = [await frame(0), await frame(1), await frame(2), await frame(3), await frame(6)];
    // Frame 5 of the scene (0.5 s): the square's top at 120 of its frame, 106 of this one.
    expect(top(f0)).toBe(106);
    // The next two of this file's frames are still the scene's frame 5: the same picture.
    expect(Buffer.from(f1.rgba).equals(Buffer.from(f0.rgba))).toBe(true);
    expect(Buffer.from(f2.rgba).equals(Buffer.from(f0.rgba))).toBe(true);
    // Then its frame 6, and at this file's frame 6 its frame 7.
    expect(top(f3)).toBeGreaterThan(top(f0));
    expect(top(f3) - top(f0)).toBeLessThanOrEqual(4);
    expect(top(f6)).toBeGreaterThan(top(f3));
  });
});

describe("the preview of a nested composition of another size", () => {
  let vite: ViteDevServer;
  let http: Server;
  let browser: Browser;
  let base = "";
  let serving: { source: string; manifest: object; files?: object } = { source: "", manifest: {} };

  beforeAll(async () => {
    const { createServer } = await import("vite");
    const { default: react } = await import("@vitejs/plugin-react");
    const repo = fileURLToPath(new URL("../../../../", import.meta.url));
    vite = await createServer({
      root: fileURLToPath(new URL("./preview-page/", import.meta.url)),
      // Its own cache, as the motion blur test's page has: two optimizers in one folder reload each other's pages.
      cacheDir: fileURLToPath(new URL("../../node_modules/.vite-preview-page-nested/", import.meta.url)),
      configFile: false,
      logLevel: "error",
      appType: "spa",
      plugins: [react()],
      resolve: { dedupe: ["react", "react-dom"] },
      define: { "process.env": "{}" },
      server: { middlewareMode: true, hmr: false, ws: false, watch: null, fs: { allow: [repo] } },
      optimizeDeps: { include: ["react", "react-dom/client", "mediabunny", "zod", "three", "motion"] },
    });
    http = createHttp((req, res) => {
      const path = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
      if (path === "/job.json") {
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify(serving));
        return;
      }
      if (path === "/media/dot") {
        res.end(readFileSync(join(dir, "dot.png")));
        return;
      }
      vite.middlewares(req, res, () => {
        res.statusCode = 404;
        res.end();
      });
    });
    await new Promise<void>((ok) => http.listen(0, "127.0.0.1", ok));
    base = `http://127.0.0.1:${(http.address() as AddressInfo).port}/`;
    browser = await chromium.launch({ headless: true, args: FLAGS, executablePath: await findChrome() });
  });

  afterAll(async () => {
    await browser?.close();
    await new Promise<void>((ok) => (http ? http.close(() => ok()) : ok()));
    await vite?.close();
  });

  it("shows what the export draws", async () => {
    const path = outer("preview", BOXED);
    const loaded = await loadVideo(path);
    expect(loaded.state.errors).toEqual([]);
    serving = {
      source: loaded.source.text,
      manifest: loaded.manifest,
      ...(loaded.source.files ? { files: loaded.source.files } : {}),
    };
    const page = await browser.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 1 });
    await page.goto(base);
    await page.waitForFunction("window.__preview || window.__previewError", undefined, { timeout: 60_000 });
    const error = await page.evaluate("window.__previewError");
    if (error) throw new Error(String(error));
    // The scene's 0.5 s, its frame 5, in both.
    const clip = await page.evaluate((t) => window.__preview!.still(t), 0.5);
    expect([clip.width, clip.height]).toEqual([320, 180]);
    const shot = join(dir, "preview.png");
    writeFileSync(shot, await page.screenshot({ clip, type: "png" }));
    await page.close();
    const shown = readImage(shot);
    const still = await exported(path, 0.5, "preview-export");
    expect([shown.width, shown.height]).toEqual([still.width, still.height]);

    // The marks are where the export has them.
    const px = at(shown);
    expect(isGreen(px(224, 42))).toBe(true);
    expect(isBlack(px(204, 42))).toBe(true);
    expect(isWhite(px(256, 110))).toBe(true);
    expect(isBlue(px(100, 90))).toBe(true);
    // And the two pictures are one, but for the edges the page and the export round differently.
    let apart = 0;
    for (let i = 0; i < still.rgba.length; i += 4) {
      const d = Math.max(
        Math.abs((still.rgba[i] as number) - (shown.rgba[i] as number)),
        Math.abs((still.rgba[i + 1] as number) - (shown.rgba[i + 1] as number)),
        Math.abs((still.rgba[i + 2] as number) - (shown.rgba[i + 2] as number)),
      );
      if (d > 24) apart++;
    }
    console.log(`preview vs export: ${apart} of ${still.width * still.height} pixels more than 24 levels apart`);
    expect(apart).toBeLessThan(still.width * still.height * 0.005);
  });
});
