import type { LayerClock } from "@uberscene/kit";
import {
  frameAtSeconds,
  frameStartSeconds,
  isDropFrame,
  type Rate,
  secondAndFrame,
  timecode as smpteTimecode,
} from "@uberscene/kit/schema";
import {
  freezeHoldsOf,
  freezeShift,
  hasProp,
  lengthSeconds,
  loopedSeconds,
  loopModeOf,
  type Placement,
  rampAdvance,
  secondsSinceStart,
  speedKeysOf,
} from "@uberscene/sdk/resolver";

/** The frame a composition time falls in, counted in exact ticks. */
export function frameIndex(t: number, rate: Rate): number {
  return frameAtSeconds(t, rate);
}

/** When a frame starts, in seconds. */
export function frameTime(frame: number, rate: Rate): number {
  return frameStartSeconds(frame, rate);
}

/**
 * What the controls show and the contact sheet labels: `mm:ss.ff`, the frame within its second; at 29.97 and 59.94 the
 * drop-frame timecode editors show, `HH:MM:SS;FF`.
 */
export function timecode(t: number, rate: Rate): string {
  const frame = frameIndex(Math.max(0, t), rate);
  if (isDropFrame(rate)) return smpteTimecode(frame, rate);
  // At a fractional rate such as 12.5, the second shown is the one the frame is in, not frames over a rounded rate.
  const [s, f] = secondAndFrame(frame, rate);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}.${String(f).padStart(2, "0")}`;
}

/** 0..1 progress through a placement, what `useT()` returns inside a Layer. */
export function localT(p: Placement, t: number): number {
  if (lengthSeconds(p) <= 0) return 0;
  const u = secondsSinceStart(p, t) / lengthSeconds(p);
  return u < 0 ? 0 : u > 1 ? 1 : u;
}

/** What `useLayer()` returns inside a Layer: progress plus real seconds. */
export function layerClock(p: Placement, t: number, fps: number): LayerClock {
  const duration = Math.max(0, lengthSeconds(p));
  const elapsed = Math.min(duration, Math.max(0, secondsSinceStart(p, t)));
  return { t: localT(p, t), elapsed, remaining: duration - elapsed, duration, time: t, fps };
}

/**
 * Source seconds a media placement shows at composition time `t`: in/out
 * trim, constant speed or a speed-key ramp, reverse, and freeze holds.
 * A freeze is an insert hold: it shows `at` over its window, then the clip
 * resumes from where it stopped; the result is clamped to the trimmed range.
 */
export function placementSourceTime(p: Placement, children: readonly Placement[], t: number): number {
  const src = p.source;
  if (!src) return Math.max(0, secondsSinceStart(p, t));
  const shifted = freezeShift(freezeHoldsOf(children), Math.max(0, secondsSinceStart(p, t)));
  if ("held" in shifted) return clampSource(shifted.held, src);
  const keys = speedKeysOf(children);
  const advance = keys.length > 0 ? rampAdvance(keys, shifted.rel) : shifted.rel * src.speed;
  const reverse = playsBackwards(p);
  return clampSource(reverse ? src.out - advance : src.in + advance, src);
}

// shortcut: a nested placement plays at its constant speed, its own speed keys and freezes are ignored; use placementSourceTime's mapping if nested ramps are wanted.
/**
 * The scene second a `<Nested>` shows at composition time `t`. With `loop`, it folds into the scene's length
 * (`sceneLength`, the scene's own duration), starting over each pass or, for `pingpong`, going back on every other.
 */
export function nestedSourceTime(p: Placement, t: number, sceneLength?: number): number {
  const src = p.source;
  const elapsed = Math.max(0, secondsSinceStart(p, t));
  const loop = hasProp(p, "loop") ? loopModeOf(p.props.loop) : undefined;
  if (!src) return loop && sceneLength ? loopedSeconds({ in: 0, out: sceneLength, loop }, elapsed) : elapsed;
  return clampSource(loopedSeconds(loop ? { ...src, loop } : src, elapsed * src.speed), src);
}

function clampSource(v: number, src: { in: number; out: number }): number {
  const end = src.out > src.in ? src.out : src.in;
  return v < src.in ? src.in : v > end ? end : v;
}

/** Whether an element plays its source backwards: a clip or a sound written with `reverse`. */
export function playsBackwards(p: Placement): boolean {
  return hasProp(p, "reverse") && p.props.reverse === true;
}
