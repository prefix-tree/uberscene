// A source played again and again: a `<Nested>` with `loop` repeats its scene, or plays it forward then backward, for
// as long as the element lasts. One pass is the source's `in` to `out`. Times fold by whole ticks, never by a float
// remainder, so a pass starts on the same frame every time.
import { secondsToTicks, ticksToSeconds } from "@uberscene/kit/schema";

/** How a source repeats: from its start each time, or forward then backward. */
export type LoopMode = "repeat" | "pingpong";

/** The mode a `loop` prop names, or undefined for none. */
export function loopModeOf(loop: unknown): LoopMode | undefined {
  if (loop === true) return "repeat";
  if (typeof loop === "object" && loop !== null) {
    const mode = (loop as { mode?: unknown }).mode;
    if (mode === "repeat" || mode === "pingpong") return mode;
  }
  return undefined;
}

/** What `loopedSeconds` reads of a source. */
export interface LoopedSource {
  readonly in: number;
  readonly out: number;
  readonly loop?: LoopMode | undefined;
}

/**
 * The source second shown `advance` source seconds after `in`. With no loop it is `in + advance`; looped, it folds
 * into one pass, mirrored on every other pass for `pingpong` (the backward pass starts on the pass's last moment).
 */
export function loopedSeconds(src: LoopedSource, advance: number): number {
  const cycle = secondsToTicks(src.out) - secondsToTicks(src.in);
  if (!src.loop || cycle <= 0) return src.in + advance;
  const a = Math.max(0, secondsToTicks(advance));
  const pass = Math.floor(a / cycle);
  const within = a - pass * cycle;
  const at = src.loop === "pingpong" && pass % 2 === 1 ? Math.max(0, cycle - 1 - within) : within;
  return ticksToSeconds(secondsToTicks(src.in) + at);
}
