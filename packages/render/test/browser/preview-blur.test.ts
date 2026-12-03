// Motion blur in the preview (#226): the real <Player> in Chrome with HTML-in-Canvas, paused and playing, against the
// export. Paused, the player makes the frame with the export's own code, so it is the exported still; playing, the
// canvas averages a few moments of the footage itself. Needs Chrome 157 (or UBERSCENE_CHROMIUM with
// UBERSCENE_ANY_CHROME=1), as the export does.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer as createHttp, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { type Browser, chromium, type Page } from "playwright-core";
import type { ViteDevServer } from "vite";

import { manifest as mediaManifest } from "../../../player/e2e/app/composition";
import generateMedia, { mediaDir } from "../../../player/e2e/gen-media";
import { directoryResolver, findChrome, loadVideo, renderStill } from "../../src";
import { FLAGS } from "../../src/web/engine";
import { readImage } from "../helpers/output";

const scratch = join(import.meta.dirname, "..", ".tmp", "preview-blur");
let dir = "";
let vite: ViteDevServer;
let http: Server;
let browser: Browser;
let base = "";
/** What the page is serving: the file's source, its manifest, and where its media is. */
let serving: { source: string; manifest: object; media: string } = { source: "", manifest: {}, media: "" };

beforeAll(async () => {
  generateMedia();
  mkdirSync(scratch, { recursive: true });
  dir = mkdtempSync(join(scratch, "p-"));
  const { createServer } = await import("vite");
  const { default: react } = await import("@vitejs/plugin-react");
  const repo = fileURLToPath(new URL("../../../../", import.meta.url));
  vite = await createServer({
    root: fileURLToPath(new URL("./preview-page/", import.meta.url)),
    // Its own cache: the export's page, served from source by a test running beside this one, optimizes into the
    // default one, and two optimizers in one folder reload each other's pages.
    cacheDir: fileURLToPath(new URL("../../node_modules/.vite-preview-page/", import.meta.url)),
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
      res.end(JSON.stringify({ source: serving.source, manifest: serving.manifest }));
      return;
    }
    if (path.startsWith("/media/")) {
      const id = path.slice("/media/".length);
      void directoryResolver(serving.media, serving.manifest as never)
        .resolve(id)
        .then((handle) => {
          if (handle.kind !== "path") throw new Error(`no file for ${id}`);
          res.end(readFileSync(handle.path));
        })
        .catch((error: unknown) => {
          res.statusCode = 404;
          res.end(String(error));
        });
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
  rmSync(scratch, { recursive: true, force: true });
});

interface Pixels {
  readonly width: number;
  readonly height: number;
  readonly rgba: Uint8Array;
}

/** A PNG data URL from the page, read as pixels. */
function pixelsOf(dataUrl: string, name: string): Pixels {
  const file = join(dir, `${name}.png`);
  writeFileSync(file, Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64"));
  return readImage(file);
}

/** Opens the preview page on a file. */
async function preview(file: string, media: string): Promise<Page> {
  const loaded = await loadVideo(file);
  expect(loaded.state.errors).toEqual([]);
  serving = { source: loaded.source.text, manifest: loaded.manifest, media };
  const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
  await page.goto(base);
  await page.waitForFunction("window.__preview || window.__previewError", undefined, { timeout: 60_000 });
  const error = await page.evaluate("window.__previewError");
  if (error) throw new Error(String(error));
  return page;
}

async function exported(file: string, media: string, time: number, name: string): Promise<Pixels> {
  const loaded = await loadVideo(file);
  const out = join(dir, `${name}.png`);
  await renderStill({
    state: loaded.state,
    media: directoryResolver(media, loaded.manifest),
    out,
    time,
    source: loaded.source,
  });
  return readImage(out);
}

/** The bar of the export's own motion blur test: white, 20 px wide, crossing a black frame at 600 px a second. */
function barFile(blur: string): string {
  const file = join(dir, `bar-${blur ? "blur" : "sharp"}.tsx`);
  writeFileSync(
    file,
    `import { Composition, Motion, Track } from "@uberscene/kit";
export const manifest = { assets: {} };
export default function Video() {
  return (
    <Composition fps={30} width={320} height={120} ${blur}>
      <Track id="t" layout="free">
        <Motion id="bar" start={0} duration={1} sequence={[[".bar", { x: [0, 600] }, { duration: 1, ease: "linear" }]]}>
          <div className="bar" style={{ position: "absolute", left: -280, top: 20, width: 20, height: 80, background: "#ffffff" }} />
        </Motion>
      </Track>
    </Composition>
  );
}
`,
  );
  return file;
}

/** Pixels that are neither the ground nor the moving thing at full strength, on channel `c`. */
function greys(p: Pixels, c = 0): number {
  let n = 0;
  for (let i = c; i < p.rgba.length; i += 4) {
    const v = p.rgba[i] as number;
    if (v > 20 && v < 235) n++;
  }
  return n;
}

const BLUR = "motionBlur={{ shutterAngle: 180, samples: 8 }}";

it("draws the paused frame as the export draws it", async () => {
  const file = barFile(BLUR);
  const page = await preview(file, dir);
  const shown = pixelsOf(await page.evaluate((t) => window.__preview!.paused(t), 0.5), "bar-preview");
  const still = await exported(file, dir, 0.5, "bar-export");
  // Both side by side, for a person to look at: the preview on the left, the export on the right.
  const side = process.env.UBERSCENE_PREVIEW_BLUR_SIDE;
  if (side)
    execFileSync("ffmpeg", [
      "-v",
      "error",
      "-y",
      "-i",
      join(dir, "bar-preview.png"),
      "-i",
      join(dir, "bar-export.png"),
      "-filter_complex",
      "[0][1]hstack=inputs=2",
      side,
    ]);
  expect([shown.width, shown.height]).toEqual([still.width, still.height]);
  let worst = 0;
  for (let i = 0; i < still.rgba.length; i++)
    worst = Math.max(worst, Math.abs((still.rgba[i] as number) - (shown.rgba[i] as number)));
  console.log(`paused preview vs export: at most ${worst} levels apart`);
  expect(worst, `the preview differs from the export by ${worst} levels`).toBeLessThanOrEqual(2);
  expect(greys(shown)).toBeGreaterThan(600);
  await page.close();
});

it("drops the blurred frame the moment the play head moves, and leaves a file without blur sharp", async () => {
  const page = await preview(barFile(BLUR), dir);
  await page.evaluate((t) => window.__preview!.paused(t), 0.5);
  expect(await page.evaluate(() => window.__preview!.blurShown())).toBe(true);
  // Taken away as the seek starts, before its frame is drawn: no stale blurred frame shows over the new time.
  expect(await page.evaluate((t) => window.__preview!.seekShown(t), 0.3)).toBe(false);
  await page.close();

  const sharp = await preview(barFile(""), dir);
  await sharp.evaluate(() => new Promise((r) => setTimeout(r, 500)));
  expect(await sharp.evaluate(() => document.querySelector("canvas[data-blur-surface]") === null)).toBe(true);
  expect(await sharp.evaluate(() => window.__preview!.blurShown())).toBe(false);
  await sharp.close();
});

it("blurs a title moving fast, paused", async () => {
  const file = join(dir, "title.tsx");
  writeFileSync(
    file,
    `import { Composition, Title, Track } from "@uberscene/kit";
export const manifest = { assets: {} };
export default function Video() {
  return (
    <Composition fps={30} width={640} height={200} background={{ type: "color", color: "#000000" }} ${BLUR}>
      <Track id="words" layout="free">
        <Title id="t" start={0} duration={1} box={{ x: [{ at: 0, value: 0 }, { at: 1, value: 900 }], y: 40, width: 260, height: 120 }} style={{ size: 90, color: "#ffffff" }}>IIII</Title>
      </Track>
    </Composition>
  );
}
`,
  );
  const page = await preview(file, dir);
  const blurred = pixelsOf(await page.evaluate((t) => window.__preview!.paused(t), 0.5), "title-preview");
  await page.close();
  const sharpFile = file.replace("title.tsx", "title-sharp.tsx");
  writeFileSync(sharpFile, readFileSync(file, "utf8").replace(BLUR, ""));
  const sharp = await exported(sharpFile, dir, 0.5, "title-sharp");
  // 30 px of travel across the open shutter: the letters' edges smear into greys a sharp frame has few of.
  expect(greys(blurred)).toBeGreaterThan(greys(sharp) + 1000);
});

it("averages a few moments of the footage while playing", async () => {
  const file = join(dir, "clip.tsx");
  writeFileSync(
    file,
    `import { Clip, Composition, Track } from "@uberscene/kit";
export const manifest = ${JSON.stringify({ assets: { solid: mediaManifest.assets.solid } })};
export default function Video() {
  return (
    <Composition fps={30} width={640} height={360} background={{ type: "color", color: "#000000" }} ${BLUR}>
      <Track id="main">
        <Clip id="c" src="asset:solid" in={0} out={2} box={{ x: [{ at: 0, value: -100 }, { at: 2, value: 700 }], y: 130, width: 100, height: 100 }} />
      </Track>
    </Composition>
  );
}
`,
  );
  const play = async (which: string) => {
    const page = await preview(which, mediaDir);
    const result = await page.evaluate(() => window.__preview!.playing(0.2, 1200));
    await page.close();
    return result;
  };
  const { png, frameMs, paintMs } = await play(file);
  const playing = pixelsOf(png, "clip-playing");
  // 13 px a frame, three moments across half of it: the clip's left and right edges in thirds of blue.
  expect(greys(playing, 2)).toBeGreaterThan(300);
  const sharpFile = file.replace("clip.tsx", "clip-sharp.tsx");
  writeFileSync(sharpFile, readFileSync(file, "utf8").replace(BLUR, ""));
  const sharp = await play(sharpFile);
  expect(greys(pixelsOf(sharp.png, "clip-sharp"), 2)).toBeLessThan(100);
  // What playing costs, logged and not asserted: frames published, and the page's animation frames.
  const stats = (ms: readonly number[]) => {
    const sorted = [...ms].sort((a, b) => a - b);
    const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))]?.toFixed(1);
    return `${ms.length}, median ${at(0.5)} ms, p95 ${at(0.95)} ms`;
  };
  console.log(`playing with motion blur: frames ${stats(frameMs)}; each drawn in ${stats(paintMs)}`);
  console.log(`playing sharp: frames ${stats(sharp.frameMs)}; each drawn in ${stats(sharp.paintMs)}`);
});
