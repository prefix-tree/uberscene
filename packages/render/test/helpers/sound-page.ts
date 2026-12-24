// A page that hears what the player and the export hear, faster than it plays (`preview-page/sound.ts`), with its
// media served from a folder.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { type Browser, chromium } from "playwright-core";
import { build } from "vite";

import type { AssetManifest } from "@uberscene/sdk";

import { findChrome } from "../../src";
import { FLAGS } from "../../src/web/engine";

export interface SoundPage {
  /** The left channel of the preview played from `from` for `seconds`, at 48 kHz. */
  preview(args: { source: string; manifest: AssetManifest; from: number; seconds: number }): Promise<Float32Array>;
  /** Seconds [from, to) of a file's first channel, as the preview decodes it and as the export does, at its own rate. */
  decoded(file: string, from: number, to: number): Promise<{ preview: Float32Array; exported: Float32Array }>;
  close(): Promise<void>;
}

/** `files` are the names the page may ask for, each a file of `dir`. */
export async function openSoundPage(dir: string, files: Readonly<Record<string, string>>): Promise<SoundPage> {
  const bundled = await build({
    configFile: false,
    logLevel: "error",
    define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" },
    build: {
      write: false,
      minify: false,
      lib: {
        entry: fileURLToPath(new URL("../browser/preview-page/sound.ts", import.meta.url)),
        formats: ["iife"],
        name: "Sound",
      },
    },
  });
  const { output } = (Array.isArray(bundled) ? bundled[0] : bundled) as { output: { code?: string }[] };
  const browser: Browser = await chromium.launch({
    headless: true,
    args: FLAGS,
    executablePath: await findChrome(),
  });
  const page = await browser.newPage();
  // Localhost, as WebCodecs needs a secure page; nothing listens there.
  await page.route("http://localhost/**", async (route) => {
    const file = files[new URL(route.request().url()).pathname.slice(1)];
    await route.fulfill(
      file ? { body: readFileSync(join(dir, file)) } : { contentType: "text/html", body: "<!doctype html>" },
    );
  });
  await page.goto("http://localhost/");
  await page.addScriptTag({ content: output.map((o) => o.code ?? "").join("\n") });
  return {
    preview: async (args) => floats(await page.evaluate((a) => window.__sound.preview(a), args)),
    decoded: async (file, from, to) => {
      const [preview, exported] = await page.evaluate(([f, a, b]) => window.__sound.decoded(f, a, b), [
        file,
        from,
        to,
      ] as const);
      return { preview: floats(preview), exported: floats(exported) };
    },
    close: () => browser.close(),
  };
}

function floats(base64: string): Float32Array {
  const bytes = Buffer.from(base64, "base64");
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
}
