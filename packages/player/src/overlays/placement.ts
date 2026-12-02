import type { Box } from "@uberscene/kit/schema";
import { type ResolvedState, secondsSinceStart } from "@uberscene/sdk/resolver";

import { IDENTITY, type Matrix2D, multiply } from "../model/transform";
import { overlayGeometry } from "./geometry";
import { childrenOf, overlaySize } from "./size";
import { spaceOf } from "./space";

/** Where an overlay is drawn on screen at one moment, for a tool that draws over the picture (an editor's handles). */
export interface OverlayPlacement {
  /** Its own box: the pixels its content is laid out in, before its transform. */
  readonly rect: { readonly w: number; readonly h: number };
  /** Takes its own pixels (0..w, 0..h) to the composition's: camera, what it follows, its box, transform and motion. */
  readonly matrix: Matrix2D;
  /**
   * The linear part (no move) of what is over its box: the camera and the elements it follows. A move of the box by
   * one of its own pixels is a move by this on screen.
   */
  readonly view: Matrix2D;
  /** The frame its `box` is read in: the composition, or the box of the element it follows. */
  readonly frame: Box;
}

/**
 * Where the overlay `id` is drawn at composition time `t`, as the player's DOM layer draws it: undefined when there is
 * no such element. An SVG read from a file is measured without its markup, which is not loaded here.
 */
export function overlayPlacement(state: ResolvedState, id: string, t: number): OverlayPlacement | undefined {
  const placement = state.items.get(id);
  if (!placement) return undefined;
  const children = childrenOf(state, placement);
  const { size, fit } = overlaySize(state, placement, children, secondsSinceStart(placement, t));
  const space = spaceOf(state, placement, t);
  const { rect, matrix, camera } = overlayGeometry({ placement, children, state, time: t, space }, size, fit);
  const over = space.isRoot ? (camera ?? IDENTITY) : camera ? multiply(camera, space.matrix) : space.matrix;
  return {
    rect,
    matrix,
    view: { a: over.a, b: over.b, c: over.c, d: over.d, e: 0, f: 0 },
    frame: { width: space.frame.width, height: space.frame.height },
  };
}
