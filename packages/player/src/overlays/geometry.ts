import type { FitMode, Transform } from "@uberscene/kit/schema";
import { hasProp, lengthSeconds, type Placement, type ResolvedState, secondsSinceStart } from "@uberscene/sdk/resolver";

import { trackCamera } from "../model/camera";
import { combine, type GraphicAnimation, type Motion, motionAt, STILL } from "../model/motion";
import {
  animatedBox,
  animatedTransform,
  type Box,
  layoutRect,
  type Matrix2D,
  multiply,
  translate,
} from "../model/transform";
import { transitionLook } from "../model/transition";
import type { TransitionRole } from "../model/visible";
import { type Space, spaceOf } from "./space";

/** What places an overlay: the element, its children (keys), the state, the composition time and what it follows. */
export interface PlacedProps {
  readonly placement: Placement;
  readonly children: readonly Placement[];
  readonly state: ResolvedState;
  /** Composition time. */
  readonly time: number;
  /** The transition the element is in, if any. */
  readonly transition?: TransitionRole | undefined;
  /** The space its `box` is read in; left out, it is worked out here. */
  readonly space?: Space | undefined;
}

/**
 * Where an overlay of `size` composition pixels is placed, without how it looks: its box, its matrix (camera, what it
 * follows, its box, transform and motion), the transform and motion read at that moment, and the space and camera it
 * was placed under. DOM-free, so the engine can export what is built on it.
 */
export interface OverlayGeometry {
  readonly rect: { readonly w: number; readonly h: number };
  readonly matrix: Matrix2D;
  readonly transform: Transform;
  readonly motion: Motion;
  readonly space: Space;
  readonly camera: Matrix2D | null;
}

export function overlayGeometry(p: PlacedProps, size: Box, fit: FitMode = "none"): OverlayGeometry {
  const rel = secondsSinceStart(p.placement, p.time);
  const transform = animatedTransform(
    hasProp(p.placement, "transform") ? p.placement.props.transform : undefined,
    p.children,
    rel,
  );
  const box = animatedBox(hasProp(p.placement, "box") ? p.placement.props.box : undefined, p.children, rel);
  // With a `follow`, the box is read in the followed element's box and its place carries it (overlays/space.ts).
  const space = p.space ?? spaceOf(p.state, p.placement, p.time);
  const layout = layoutRect(space.frame, size, fit, transform, box);
  const props = p.placement.props as { enter?: GraphicAnimation; exit?: GraphicAnimation };
  const motion = combine(
    motionAt(props.enter, props.exit, rel, lengthSeconds(p.placement), layout.rect.w, layout.rect.h),
    transitionMotion(p.transition, layout.rect.w, layout.rect.h),
  );
  const camera = trackCamera(p.state, p.placement.track, p.time);
  const own = multiply(layout.matrix, motion.matrix);
  const placed = space.isRoot ? own : multiply(space.matrix, own);
  return {
    rect: { w: layout.rect.w, h: layout.rect.h },
    // Under a camera, the view goes on last: the element's own place and its entrance both follow it.
    matrix: camera ? multiply(camera, placed) : placed,
    transform,
    motion,
    space,
    camera,
  };
}

/**
 * A transition as an entrance or exit: the footage's look, played across the element's box.
 * shortcut: an overlay slides and wipes across its own box, not the frame, and a dip shows as a fade; fine for full-frame titles, measure against the frame if small overlays need it.
 */
function transitionMotion(t: TransitionRole | undefined, w: number, h: number): Motion {
  if (!t) return STILL;
  const look = transitionLook(t, w, h);
  return {
    opacity: look.opacity * (1 - (look.dip ?? 0)),
    matrix: translate(look.offset?.x ?? 0, look.offset?.y ?? 0),
    clip: look.clip ?? null,
    draw: null,
  };
}
