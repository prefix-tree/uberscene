import { mkdirSync } from "node:fs";
import { join } from "node:path";

import { frameStartSeconds, framesUntil, nearestFrame, round3 } from "@uberscene/kit/schema";
import type { MediaResolver } from "@uberscene/player/engine";
import { type ResolvedState, slideStillTime } from "@uberscene/sdk";

import { writeAtomically } from "./atomic";
import type { FontFile } from "./fonts";
import { FrameKeys, readCached, writeCached } from "./frame-cache";
import { type ExportSource, openEngine } from "./renderer";

export interface StillOptions {
  readonly state: ResolvedState;
  /** The file the state came from (`loadVideo` returns it). */
  readonly source: ExportSource;
  readonly media: MediaResolver;
  /** The image to write: .jpg or .jpeg writes a JPEG, anything else a PNG. */
  readonly out: string;
  /** Composition seconds; the frame showing at that time is drawn. */
  readonly time: number;
  /**
   * A folder to keep the frame in, keyed by what draws it: a frame an edit did not touch is read from there without
   * starting a browser. Without it, nothing is kept.
   */
  readonly cacheDir?: string;
  readonly fonts?: readonly FontFile[];
  readonly onAssetError?: "throw" | "continue";
  /** Seconds one frame may take before the export fails with the frame and the step it was in; default 60. */
  readonly frameTimeout?: number;
  /** Progress while Chrome is being downloaded, on the first export. */
  readonly onLog?: (message: string) => void;
}

export interface StillResult {
  readonly frame: number;
  readonly width: number;
  readonly height: number;
  readonly warnings: readonly string[];
  /** The frame was read from the cache, not drawn. */
  readonly cached: boolean;
}

/** Draws one frame of the composition, as the export draws it, to a PNG or JPEG. */
export async function renderStill(options: StillOptions): Promise<StillResult> {
  const [still] = await renderStills(options, [{ time: options.time, out: options.out }]);
  if (!still) throw new Error("no still was drawn");
  return still;
}

export interface SlidesOptions extends Omit<StillOptions, "out" | "time"> {
  /** The folder the images are written to; made when it is missing. */
  readonly dir: string;
  /** Each image is `<name>-<n>.<format>`, `n` the slide's number from 1. */
  readonly name: string;
  /** Default `png`. */
  readonly format?: "png" | "jpg";
}

export interface SlideStill extends StillResult {
  /** The slide's id and its number from 1. */
  readonly id: string;
  readonly number: number;
  /** The image written. */
  readonly out: string;
}

/**
 * Writes one image per `<Slide>` of the composition, each drawn at the slide's still moment (`slideStillTime`), with
 * one browser for all of them.
 */
export async function renderSlides(options: SlidesOptions): Promise<readonly SlideStill[]> {
  const { state, dir, name, format = "png", ...rest } = options;
  const slides = state.slides ?? [];
  if (slides.length === 0) throw new Error("the composition has no slides: write its pages in <Slides>");
  mkdirSync(dir, { recursive: true });
  const shots = slides.map((slide) => ({
    time: slideStillTime(slide, state.composition.rate),
    out: join(dir, `${name}-${slide.number}.${format}`),
  }));
  const stills = await renderStills({ ...rest, state }, shots);
  return slides.flatMap((slide, i) => {
    const still = stills[i];
    const shot = shots[i];
    return still && shot ? [{ ...still, id: slide.id, number: slide.number, out: shot.out }] : [];
  });
}

/** Draws each shot in turn; the browser starts at the first one the cache does not hold, and serves the rest. */
async function renderStills(
  options: Omit<StillOptions, "out" | "time">,
  shots: readonly { readonly time: number; readonly out: string }[],
): Promise<StillResult[]> {
  const { state } = options;
  const { rate, width, height, duration } = state.composition;
  const keys = options.cacheDir
    ? new FrameKeys({ state, source: options.source, media: options.media, fonts: options.fonts })
    : null;
  let engine: Awaited<ReturnType<typeof openEngine>> | null = null;
  const engineWarnings: string[] = [];
  const results: StillResult[] = [];
  try {
    for (const shot of shots) {
      if (!(shot.time >= 0 && shot.time < duration))
        throw new Error(`time ${shot.time} is outside the composition (0 to ${round3(duration)} s)`);
      // The frame nearest the time asked, as `look` and `inspect --at` pick it, and never past the last frame the
      // export draws: a composition of 0.30000000000000004 s at 30 fps has frames 0 to 8, and 0.3 s is frame 8.
      const frame = Math.min(nearestFrame(shot.time, rate), framesUntil(duration, rate) - 1);
      const jpeg = /\.jpe?g$/i.test(shot.out);
      const name =
        options.cacheDir && keys
          ? `still-${await keys.key(frame, { still: jpeg ? "jpeg" : "png" })}.${jpeg ? "jpg" : "png"}`
          : null;
      const kept = options.cacheDir && name ? readCached(options.cacheDir, name) : null;
      if (kept) {
        await writeAtomically(shot.out, kept);
        results.push({ frame, width, height, warnings: [], cached: true });
        continue;
      }
      const first = engine === null;
      engine ??= await openEngine({ ...options, warnings: engineWarnings });
      const warnings: string[] = first ? engineWarnings : [];
      const bytes = await engine.still(frameStartSeconds(frame, rate), jpeg ? "image/jpeg" : "image/png", 0.92);
      // Checked before the image is written, so a frame drawn with failed media does not replace the last good one.
      const failed = await engine.errors();
      if (failed.length > 0) {
        if (options.onAssetError !== "continue") throw new Error(`cannot render: ${failed.join("; ")}`);
        for (const f of failed) warnings.push(`asset error: ${f}`);
      }
      await writeAtomically(shot.out, bytes);
      // A frame drawn with a placeholder for media that could not be read is not kept.
      if (options.cacheDir && name && failed.length === 0) writeCached(options.cacheDir, name, bytes);
      results.push({ frame, width, height, warnings, cached: false });
    }
    return results;
  } finally {
    await engine?.close();
  }
}
