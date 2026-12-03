// A track's `depth` under a `<Camera>`: how far behind the camera's focal plane the track sits, in focal lengths.
// The resolver's push and the player's matrices both read a depth through these two functions, so they agree.

/**
 * How much of the camera's move reaches a track at `depth`: `1 / (1 + depth)`. Depth 0 is 1 (the camera as written),
 * depth 1 is a half, depth 3 a quarter, and depth -0.5, in front of the focal plane, is 2. A depth at or under -1 is
 * behind the lens and has no factor; the resolver reports it, and it reads as 1 here.
 */
export function depthFactor(depth: number | undefined): number {
  if (depth === undefined || depth === 0 || !(depth > -1) || !Number.isFinite(depth)) return 1;
  return 1 / (1 + depth);
}

/** A camera's values as a track sees them. */
interface DepthView {
  readonly x: number;
  readonly y: number;
  readonly zoom: number;
}

/** The least a track's own zoom goes: a near track under a camera pulled far back stops here and never turns over. */
const LEAST_ZOOM = 0.01;

/**
 * The camera's view as it reaches a track with parallax `factor`: `x` and `y` are multiplied by it, and `zoom` is
 * pulled toward 1 by it. At factor 1 the view comes back as it was given, untouched.
 */
export function depthView<V extends DepthView>(view: V, factor: number): V {
  if (factor === 1) return view;
  return {
    ...view,
    x: view.x * factor,
    y: view.y * factor,
    zoom: Math.max(LEAST_ZOOM, 1 + (view.zoom - 1) * factor),
  };
}
