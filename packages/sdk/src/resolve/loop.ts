// A source played again and again: a `<Nested>` with `loop` plays its scene pass after pass, each pass forward or
// backward as CSS's `animation-direction` says, for a number of passes (`iterationCount`) or for as long as the element
// lasts. One pass is the source's `in` to `out`. Times fold by whole ticks, never by a float remainder, so a pass
// starts on the same frame every time.
import { secondsToTicks, ticksToSeconds } from "@uberscene/kit/schema";

/** Which way each pass plays, as CSS's `animation-direction`, in camelCase. */
export type LoopDirection = "normal" | "reverse" | "alternate" | "alternateReverse";

/** How a source repeats: the way each pass plays, and how many passes when the count is written. */
export interface Loop {
  readonly direction: LoopDirection;
  /** Passes, as CSS's `animation-iteration-count`; left out, it repeats for as long as the element lasts. */
  readonly iterationCount?: number;
}

const DIRECTIONS: ReadonlySet<string> = new Set(["normal", "reverse", "alternate", "alternateReverse"]);

/** The loop a `loop` prop writes (`true`, or `{ iterationCount, direction }`), or undefined for none. */
export function loopOf(loop: unknown): Loop | undefined {
  if (loop === true) return { direction: "normal" };
  if (typeof loop !== "object" || loop === null) return undefined;
  const { direction, iterationCount } = loop as { direction?: unknown; iterationCount?: unknown };
  const way = typeof direction === "string" && DIRECTIONS.has(direction) ? (direction as LoopDirection) : "normal";
  return typeof iterationCount === "number" ? { direction: way, iterationCount } : { direction: way };
}

/** Whether two loops are the same: both none, or the same direction and count. */
export function sameLoop(a: Loop | undefined, b: Loop | undefined): boolean {
  if (!a || !b) return a === b;
  return a.direction === b.direction && a.iterationCount === b.iterationCount;
}

/** Whether pass `index` (from 0) plays backward. */
export function backwardPass(loop: Loop, index: number): boolean {
  switch (loop.direction) {
    case "reverse":
      return true;
    case "alternate":
      return index % 2 === 1;
    case "alternateReverse":
      return index % 2 === 0;
    default:
      return false;
  }
}

/** What `loopedSeconds` and `loopPasses` read of a source. */
export interface LoopedSource {
  readonly in: number;
  readonly out: number;
  readonly loop?: Loop | undefined;
}

/**
 * The source second shown `advance` source seconds after `in`. With no loop it is `in + advance`; looped, it folds
 * into one pass, mirrored on a pass that plays backward (which starts on the pass's last moment, not past its end).
 */
export function loopedSeconds(src: LoopedSource, advance: number): number {
  const cycle = secondsToTicks(src.out) - secondsToTicks(src.in);
  if (!src.loop || cycle <= 0) return src.in + advance;
  const a = Math.max(0, secondsToTicks(advance));
  const pass = Math.floor(a / cycle);
  const within = a - pass * cycle;
  const at = backwardPass(src.loop, pass) ? Math.max(0, cycle - 1 - within) : within;
  return ticksToSeconds(secondsToTicks(src.in) + at);
}

/** One pass of a looped source over a stretch of it, in source seconds after `in`. */
export interface LoopPass {
  /** Which pass, from 0. */
  readonly index: number;
  /** Where the stretch is inside this pass, in source seconds after `in`. */
  readonly from: number;
  readonly to: number;
  /** Where the pass began, in source seconds after `in`. */
  readonly start: number;
  /** A pass that plays backward. */
  readonly backward: boolean;
}

/** The passes a stretch `from` to `to` (source seconds after `in`) crosses; one pass from 0 for a source with no loop. */
export function loopPasses(src: LoopedSource, from: number, to: number): LoopPass[] {
  const cycle = secondsToTicks(src.out) - secondsToTicks(src.in);
  const a = Math.max(0, secondsToTicks(from));
  const b = secondsToTicks(to);
  if (b <= a) return [];
  if (!src.loop || cycle <= 0) return [{ index: 0, from, to, start: 0, backward: false }];
  const out: LoopPass[] = [];
  for (let index = Math.floor(a / cycle); index * cycle < b; index++) {
    const start = index * cycle;
    out.push({
      index,
      from: ticksToSeconds(Math.max(a, start)),
      to: ticksToSeconds(Math.min(b, start + cycle)),
      start: ticksToSeconds(start),
      backward: backwardPass(src.loop, index),
    });
  }
  return out;
}
