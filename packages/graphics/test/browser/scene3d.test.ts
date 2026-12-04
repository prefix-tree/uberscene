// The crossing edit (examples/3d) in the real Player in Chromium: a clip that plays a 3D scene is drawn like footage.
// Playing forward, scrubbing back and jumping to a moment draw the same pixels, and the export draws that frame with
// the walker where the preview has it. Needs Chrome 157 for the export: the cached Chrome for Testing, or
// UBERSCENE_CHROMIUM. A second edit (page/lit.tsx) plays a sphere under a sun keyed in the scene's stage: the later
// frame is brighter, and the export draws both moments as the preview does.
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { type Browser, chromium, type Page } from "@playwright/test";
import { createServer, type ViteDevServer } from "vite";

let server: ViteDevServer, browser: Browser, page: Page, litPage: Page;
const W = 1920;
const H = 1080;

/** A page of the Player with an edit loaded: the crossing, or `?edit=lit`. */
async function open(query: string): Promise<Page> {
  const address = server.httpServer!.address() as { port: number };
  const p = await browser.newPage({ viewport: { width: W, height: H } });
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(`http://localhost:${address.port}/scene.html${query}`);
  await p
    .waitForFunction(() => window.__ready === true, null, { timeout: 60_000 })
    .catch((e: unknown) => {
      throw new Error(`page not ready: ${errors.join("; ") || String(e)}`);
    });
  return p;
}

beforeAll(async () => {
  server = await createServer({ configFile: new URL("./vite.config.ts", import.meta.url).pathname });
  await server.listen();
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  page = await open("");
  litPage = await open("?edit=lit");
});

afterAll(async () => {
  await browser?.close();
  await server?.close();
});

const pixels = async (p = page): Promise<Buffer> => Buffer.from(await p.evaluate(() => window.__pixels()), "base64");
const seek = (t: number, p = page) => p.evaluate((s) => window.__seek(s), t);

/** A still of an edit from the export, at `t`, as RGBA bytes. */
async function exportStill(file: string, t: number): Promise<Buffer> {
  const dir = mkdtempSync(join(tmpdir(), "scene-"));
  try {
    const render = join(import.meta.dirname, "..", "..", "..", "render");
    const out = join(dir, "still.png");
    const r = spawnSync(
      join(render, "node_modules", ".bin", "tsx"),
      [join(render, "src", "cli.ts"), file, "--still", String(t), "--out", out, "--no-cache", "--quiet"],
      { encoding: "utf8" },
    );
    expect(r.status, r.stderr).toBe(0);
    const url = `data:image/png;base64,${readFileSync(out).toString("base64")}`;
    return Buffer.from(await page.evaluate((u) => window.__decode(u), url), "base64");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Where the walker's orange is: its centroid and pixel count. */
function walker(rgba: Buffer, width: number): { x: number; y: number; n: number } {
  let x = 0;
  let y = 0;
  let n = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i]!;
    const g = rgba[i + 1]!;
    const b = rgba[i + 2]!;
    if (r > 140 && r - g > 50 && g - b > 15) {
      const p = i / 4;
      x += p % width;
      y += Math.floor(p / width);
      n++;
    }
  }
  return { x: x / n, y: y / n, n };
}

/** Seeks to `t` and reads the frame once the scene has drawn it (the walker is in it). */
async function drawnAt(t: number): Promise<Buffer> {
  let last: Buffer = Buffer.alloc(0);
  for (let i = 0; i < 20; i++) {
    await seek(t);
    last = await pixels();
    if (walker(last, W).n > 2000) return last;
  }
  return last;
}

describe("a clip that plays a 3D scene, in the Player", () => {
  it("draws 5.2 s the same after playing forward, scrubbing back and jumping there", async () => {
    for (let t = 2; t < 5.2; t += 0.2) await seek(t);
    const forward = await drawnAt(5.2);
    for (let t = 6.9; t > 5.2; t -= 0.2) await seek(t);
    const back = await drawnAt(5.2);
    await seek(0.5);
    const jump = await drawnAt(5.2);
    expect(forward.length).toBe(W * H * 4);
    expect(walker(jump, W).n).toBeGreaterThan(2000);
    expect(back.equals(forward)).toBe(true);
    expect(jump.equals(forward)).toBe(true);
  });

  it("exports that frame with the walker where the preview has it", async () => {
    const exported = await exportStill(
      join(import.meta.dirname, "..", "..", "..", "..", "examples", "3d", "crossing.tsx"),
      5.2,
    );
    const preview = await drawnAt(5.2);
    const a = walker(preview, W);
    const b = walker(exported, W);
    expect(Math.abs(a.x - b.x)).toBeLessThan(1);
    expect(Math.abs(a.y - b.y)).toBeLessThan(1);
    expect(Math.abs(a.n - b.n) / a.n).toBeLessThan(0.01);
    expect(meanDiff(preview, exported)).toBeLessThan(1);
  });
});

/** The mean difference of two frames, per channel, out of 255. */
function meanDiff(a: Buffer, b: Buffer): number {
  let total = 0;
  for (let i = 0; i < a.length; i++) total += Math.abs(a[i]! - b[i]!);
  return total / a.length;
}

/** How bright a frame is: its mean luminance, out of 255. */
function brightness(rgba: Buffer): number {
  let total = 0;
  for (let i = 0; i < rgba.length; i += 4) total += 0.2126 * rgba[i]! + 0.7152 * rgba[i + 1]! + 0.0722 * rgba[i + 2]!;
  return total / (rgba.length / 4);
}

/** Seeks the lit edit to `t` and reads the frame once the sphere is drawn over the background. */
async function litAt(t: number): Promise<Buffer> {
  let last: Buffer = Buffer.alloc(0);
  for (let i = 0; i < 20; i++) {
    await seek(t, litPage);
    last = await pixels(litPage);
    if (brightness(last) > 20) return last;
  }
  return last;
}

describe("a light keyed in a scene's stage, in the Player and the export", () => {
  const file = join(import.meta.dirname, "page", "lit.tsx");

  it("is brighter later in the shot, in the preview", async () => {
    const early = await litAt(0.5);
    const late = await litAt(3.5);
    expect(brightness(late)).toBeGreaterThan(brightness(early) * 1.5);
    // The keyed colour turns from cool to warm: blue leads red early, red leads blue late, at the sphere's centre.
    const at = (W * (H / 2) + W / 2) * 4;
    expect(early[at + 2]!).toBeGreaterThan(early[at]!);
    expect(late[at]!).toBeGreaterThan(late[at + 2]!);
  });

  it("exports both moments as the preview draws them", async () => {
    for (const t of [0.5, 3.5]) {
      const exported = await exportStill(file, t);
      const preview = await litAt(t);
      expect(meanDiff(preview, exported), `at ${t} s`).toBeLessThan(1);
    }
  });
});
