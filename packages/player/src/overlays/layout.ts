import type { CSSProperties } from "react";

import type { FitMode } from "@uberscene/kit/schema";
import { hasProp, lengthSeconds, type Placement, type ResolvedState, secondsSinceStart } from "@uberscene/sdk/resolver";

import { trackCamera } from "../model/camera";
import { blendOf } from "../model/frame-plan";
import { type ClipRect, combine, type GraphicAnimation, type Motion, motionAt, STILL } from "../model/motion";
import { effectPipeline } from "../model/shaders";
import {
  animatedBox,
  animatedTransform,
  type Box,
  layoutRect,
  type Matrix2D,
  matrixToCss,
  multiply,
  translate,
} from "../model/transform";
import { transitionLook } from "../model/transition";
import type { TransitionRole } from "../model/visible";
import { htmlInCanvas } from "../react/html-in-canvas";
import { type Space, spaceOf } from "./space";

export interface ElementProps {
  readonly placement: Placement;
  readonly children: readonly Placement[];
  readonly state: ResolvedState;
  /** Composition time. */
  readonly time: number;
  /** The transition the element is in, if any. */
  readonly transition?: TransitionRole | undefined;
  /**
   * The space its `box` is read in (overlays/space.ts), worked out once per frame by the player for every element it
   * draws; left out, it is worked out here.
   */
  readonly space?: Space | undefined;
  /**
   * The ids of the elements that place it, for an element inside a nested scene (`outer/inner`): its DOM ids are
   * written under them, so two instances of a scene, or an outer and an inner element of one id, never collide.
   */
  readonly scope?: string | undefined;
}

/** Where and how an overlay of `size` composition pixels is drawn: its box, matrix, opacity, filter, blend and corner radius. */
export interface OverlayLayout {
  readonly rect: { readonly w: number; readonly h: number };
  readonly matrix: Matrix2D;
  readonly opacity: number;
  /** A CSS filter list, or null. */
  readonly filter: string | null;
  /** A canvas compositing operation, or null for normal. */
  readonly blend: GlobalCompositeOperation | null;
  readonly borderRadius: number;
  /** The part shown while an entrance or exit wipes or reveals it, in the element's own pixels; null for all. */
  readonly clip: readonly ClipRect[] | null;
  /** How much of its strokes are drawn (0..1) during a `draw` entrance or exit; null when not drawing. */
  readonly draw: number | null;
}

/**
 * `drawable` elements (shapes, SVG) draw their strokes progressively for a `draw` entrance;
 * others fade instead.
 */
export function overlayLayout(p: ElementProps, size: Box, fit: FitMode = "none", drawable = false): OverlayLayout {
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
  // With HTML-in-Canvas and a shader effect, every effect runs through the shader box in file order and the DOM
  // carries none; without it, the effects draw as CSS here (react/DomLayer.tsx).
  const { filter } = effectPipeline(p.state, p.children, p.placement.id, rel, { shaders: htmlInCanvas() });
  const blend = hasProp(p.placement, "blend") ? p.placement.props.blend : undefined;
  const props = p.placement.props as { enter?: GraphicAnimation; exit?: GraphicAnimation };
  const motion = combine(
    motionAt(props.enter, props.exit, rel, lengthSeconds(p.placement), layout.rect.w, layout.rect.h),
    transitionMotion(p.transition, layout.rect.w, layout.rect.h),
  );
  const fadeForDraw = !drawable && motion.draw !== null ? motion.draw : 1;
  const view = trackCamera(p.state, p.placement.track, p.time);
  const own = multiply(layout.matrix, motion.matrix);
  const placed = space.isRoot ? own : multiply(space.matrix, own);
  return {
    rect: { w: layout.rect.w, h: layout.rect.h },
    // Under a camera, the view goes on last: the element's own place and its entrance both follow it.
    matrix: view ? multiply(view, placed) : placed,
    opacity: (transform.opacity ?? 1) * motion.opacity * fadeForDraw,
    filter: filter || null,
    blend: blend && blend !== "normal" ? blendOf(blend) : null,
    borderRadius: transform.borderRadius ?? 0,
    clip: motion.clip,
    draw: drawable ? motion.draw : null,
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

/** A clip as a CSS `path()`: rectangles in the element's own pixels, an empty one when nothing shows. */
function clipPathCss(clip: readonly ClipRect[]): string {
  const n = (v: number): string => String(Math.round(v * 100) / 100);
  const d = clip.map((r) => `M${n(r.x)} ${n(r.y)}h${n(r.w)}v${n(r.h)}h${n(-r.w)}Z`).join("");
  return `path("${d || "M0 0Z"}")`;
}

/** Position an overlay of `size` composition pixels with its transform, filter and blend as CSS. */
export function overlayStyle(p: ElementProps, size: Box, fit: FitMode = "none", drawable = false): CSSProperties {
  return layoutStyle(overlayLayout(p, size, fit, drawable));
}

/**
 * The CSS that puts an element where its layout says.
 *
 * Chrome paints a box's edges on whole pixels of the space its transform is applied to. A box 290.333 high moved by
 * a transform of 589.667 is painted 290 high and then moved, so its edges land at 589.667 and 879.667: the row it
 * should end on (879, the frame's last) is a third see-through. So the fraction of the move is laid out instead
 * (`left`, `top`, which sit outside the transform with an origin of `0 0`), where Chrome snaps both edges in the
 * frame's pixels, and the transform moves by whole pixels only. The element ends up at the same place.
 */
export function layoutStyle(l: OverlayLayout): CSSProperties {
  const { e, f } = l.matrix;
  // Whole pixels by the same rounding the CSS matrix is written with, so 914.9999999 counts as 915.
  const wholeX = Math.floor(Math.round(e * 1e6) / 1e6);
  const wholeY = Math.floor(Math.round(f * 1e6) / 1e6);
  return {
    position: "absolute",
    left: subpixel(e - wholeX),
    top: subpixel(f - wholeY),
    width: l.rect.w,
    height: l.rect.h,
    transformOrigin: "0 0",
    transform: matrixToCss({ ...l.matrix, e: wholeX, f: wholeY }),
    opacity: l.opacity,
    ...(l.filter ? { filter: l.filter } : {}),
    ...(l.blend ? { mixBlendMode: cssBlend(l.blend) } : {}),
    ...(l.borderRadius ? { borderRadius: l.borderRadius, overflow: "hidden" } : {}),
    ...(l.clip ? { clipPath: clipPathCss(l.clip) } : {}),
    boxSizing: "border-box",
  };
}

/** A fraction of a pixel, with float noise (and the tiny negatives it can leave) taken off. */
function subpixel(v: number): number {
  return Math.max(0, Math.round(v * 1e6) / 1e6);
}

function cssBlend(op: GlobalCompositeOperation): CSSProperties["mixBlendMode"] {
  return (op === "source-over" ? "normal" : op === "lighter" ? "plus-lighter" : op) as CSSProperties["mixBlendMode"];
}

/** An element's id as its DOM writes it: under the ids of the nested elements that place it (`ElementProps.scope`). */
export function scopedId(id: string, scope: string | undefined): string {
  return scope ? `${scope}/${id}` : id;
}

export function dataAttrs(p: Placement, scope?: string): Record<string, string> {
  return { "data-el": scopedId(p.id, scope), "data-kind": p.kind };
}
