// What a `<Nested>` paints on the canvas: its own composition, resolved and drawn at its source time.
import { frameAtSeconds, frameStartSeconds } from "@uberscene/kit/schema";
import { isOwnComposition, type ResolvedState } from "@uberscene/sdk/resolver";

import { nestedSourceTime } from "../../model/time";
import { layoutRect } from "../../model/transform";
import { footageOps } from "../footage/canvas";

/**
 * The scene second drawn for source second `t`. A scene that is a whole composition has frames of its own: the
 * start of the one `t` falls in, so a scene at 24 a second in a file at 60 holds each of its frames. A scene of
 * tracks is in this composition's frames already, and is drawn at `t`.
 */
function sceneTime(scene: ResolvedState, t: number): number {
  if (!isOwnComposition(scene)) return t;
  const { rate } = scene.composition;
  return frameStartSeconds(frameAtSeconds(t, rate), rate);
}

export const nestedOps = footageOps<"nested">(({ ctx, item, common, transform, box, shift }) => {
  const { state, resolveNested, warnings } = ctx;
  const comp = state.composition;
  const p = item.placement;
  const nested = resolveNested?.(p) ?? null;
  if (!nested) {
    warnings.push(`nested ${p.id}: no resolver`);
    const layout = layoutRect(comp, comp, common.fit, transform, box);
    return { ...common, kind: "error", rect: layout.rect, matrix: shift(layout.matrix) };
  }
  const layout = layoutRect(comp, nested.composition, common.fit, transform, box);
  return {
    ...common,
    kind: "nested",
    nested: { state: nested, time: sceneTime(nested, nestedSourceTime(p, ctx.t)) },
    rect: layout.rect,
    matrix: shift(layout.matrix),
    ...(layout.crop ? { crop: layout.crop } : {}),
  };
});
