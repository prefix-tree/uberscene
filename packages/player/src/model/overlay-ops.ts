// An overlay drawn into the canvas. The DOM overlay plane is its own stacking context, so what needs the pixels beneath
// (a blend other than normal, a mask, a vignette or grain) cannot be done there. Such an overlay is drawn as DOM into a
// picture of the frame's size (HTML-in-Canvas, react/ShaderBox.tsx), and that picture is painted on its track's canvas
// as an op of its own, so the painter gives it what footage gets: its blend, its mask and its vignette or grain.
import { capabilitiesOf, effectEntry, isDomOverlay } from "@uberscene/kit/schema";
import { hasProp, type Placement, secondsSinceStart } from "@uberscene/sdk/resolver";

import { masksOf } from "../elements/footage/canvas";
import { overlayGeometry } from "../overlays/geometry";
import { overlaySize } from "../overlays/size";
import { blendOf } from "./blend";
import type { PlanContext } from "./canvas-ops";
import { postEffects } from "./effects";
import type { DrawOp } from "./frame-plan";
import { frameIndex } from "./time";
import type { VisibleItem } from "./visible";

/** Whether an overlay has masks asks only which it has, not their values at a time: no keys are read. */
const NO_ITEMS: ReadonlyMap<string, Placement> = new Map();

/**
 * Whether an overlay is drawn into the canvas: a kind on the DOM plane that takes a mask (`masked`), with a blend
 * other than normal, a `<Mask>`, or a vignette or grain. The same for the whole of its stretch, so its track's band
 * does not change while it plays.
 */
export function drawnOnCanvas(p: Placement, children: readonly Placement[]): boolean {
  if (!isDomOverlay(p.kind) || !capabilitiesOf(p.kind).masked) return false;
  if (blendOf(hasProp(p, "blend") ? p.props.blend : undefined) !== "source-over") return true;
  if (masksOf(children, NO_ITEMS, 0).length > 0) return true;
  return children.some(
    (c) => c.kind === "effect" && c.props.enabled !== false && effectEntry(c.props.type)?.draw.kind === "post",
  );
}

/**
 * The op an overlay drawn into the canvas paints: its picture (`PaintInputs.overlays`, the whole frame as the DOM
 * draws it, with its own opacity, filters and shader effects in), composited with its blend, cut by its mask and
 * darkened by its vignette or grain. `rect` and `matrix` are the overlay's own box and where it is placed, which the
 * mask and the vignette are read in; the picture itself is already in place. None for an overlay drawn as DOM.
 */
export function overlayOps(ctx: PlanContext, item: VisibleItem): readonly DrawOp[] {
  const { state, t, warnings } = ctx;
  const p = item.placement;
  if (!drawnOnCanvas(p, item.children)) return [];
  const rel = secondsSinceStart(p, t);
  const { size, fit } = overlaySize(state, p, item.children, rel);
  const placed = { placement: p, children: item.children, state, time: t, transition: item.transition };
  const { rect, matrix } = overlayGeometry(placed, size, fit);
  const blend = blendOf(hasProp(p, "blend") ? p.props.blend : undefined);
  if (blend !== "source-over" && ctx.band > 0)
    warnings.push(
      `"${p.id}" blends with the footage on its own run of tracks only: an overlay track sits between it and the footage beneath`,
    );
  const masks = masksOf(item.children, state.items, rel);
  const post = postEffects(state.items, item.children, frameIndex(t, state.composition.rate), rel);
  return [
    {
      id: p.id,
      kind: "overlay",
      rect: { x: 0, y: 0, w: rect.w, h: rect.h },
      matrix,
      fit: "stretch",
      opacity: 1,
      blend,
      filter: "",
      borderRadius: 0,
      ...(masks.length > 0 ? { masks } : {}),
      ...(post ? { post } : {}),
    },
  ];
}
