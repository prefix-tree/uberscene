// The moment a slide's still is taken, and the slide a moment or a track belongs to: what an export of a carousel and
// free code on a slide ask.
import { frameStart, type Rate, ticksPerFrame, ticksToSeconds } from "@uberscene/kit/schema";

import type { ResolvedState } from "../../resolve/resolve";
import type { ResolvedSlide } from "../slides/layout";

/**
 * When a slide's still is taken, in seconds: the start of the frame in the middle of the slide. A slide of 30 frames
 * (frames 0 to 29 of it) gives frame 15; one of 29 gives frame 14, its middle frame. Frames are counted in ticks, so
 * the answer is a frame's exact start at any rate. A slide shorter than a frame gives the frame its start falls in.
 */
export function slideStillTime(slide: Pick<ResolvedSlide, "range">, rate: Rate): number {
  const per = ticksPerFrame(rate);
  // The first frame that starts in the slide, and the first that starts at its end or after.
  const first = Math.ceil(slide.range.start.ticks / per);
  const after = Math.ceil(slide.range.end.ticks / per);
  const frame = after > first ? first + Math.floor((after - first) / 2) : Math.floor(slide.range.start.ticks / per);
  return ticksToSeconds(frameStart(frame, rate));
}

/** What code on a slide can read of it: its id, its number from 1, and how many slides there are. */
export interface SlidePlace {
  readonly id: string;
  readonly number: number;
  readonly count: number;
}

/** The slide a track is written in, with its number and the count of slides; undefined for a track outside the slides. */
export function slideOfTrack(state: ResolvedState, trackId: string | null): SlidePlace | undefined {
  const slides = state.slides;
  if (!slides || trackId === null) return undefined;
  const id = state.tracks.find((track) => track.id === trackId)?.slide;
  const slide = id === undefined ? undefined : slides.find((s) => s.id === id);
  return slide ? { id: slide.id, number: slide.number, count: slides.length } : undefined;
}
