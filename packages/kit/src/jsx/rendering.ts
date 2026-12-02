/**
 * Where the renderers draw less than a file can say. Every type and enum value the schemas accept is drawn (a type the
 * player and the export do not draw is not offered); these are the remaining limits, which the `not-rendered` lint
 * reports, so a file that checks clean renders as written.
 */
import type { Kind } from "../elements";
import { kindsWhere } from "./capabilities";

/** Masks render on these kinds, one per element. */
export const MASKED_KINDS = kindsWhere((kind) => kind.masked);

/**
 * How an overlay with a blend, a mask, a vignette or grain is drawn, and where it is not: said once in the rendering
 * reference.
 */
export const OVERLAY_ON_CANVAS =
  "An overlay with a `blend` other than `normal`, a `<Mask>`, a `vignette` or `grain` is drawn into the canvas of its track, as footage is; a browser without HTML-in-Canvas (Chrome before 157, or without its CanvasDrawElement feature) draws it as a plain overlay, unblended, unmasked and without them, and says so once in the console.";

/** An enum prop where only some values render: a written value outside `values` gets `reason`. */
export interface RenderedValues {
  readonly kind: Kind;
  /** A prop, or `prop.field` inside an object prop. */
  readonly prop: string;
  readonly values: readonly string[];
  readonly reason: string;
}

export const RENDERED_VALUES: readonly RenderedValues[] = [];

/**
 * Accepted but not rendered, on elements of `kind`. No `prop` is the
 * element itself; no `value` reports any written value except one that asks
 * for nothing (false, 0, "none", "all").
 */
export interface NotRendered {
  readonly kind: Kind;
  readonly prop?: string;
  readonly value?: string;
  readonly reason: string;
}

export const NOT_RENDERED: readonly NotRendered[] = [
  // shortcut: the lint cannot see which tracks sit beneath the footage, so it reports every blur; drop this when the blur also paints under backdrop overlays (frame-plan.ts).
  {
    kind: "composition",
    prop: "background.type",
    value: "blur",
    reason: "draws as the plain colour when an overlay sits beneath the footage",
  },
  {
    kind: "captions",
    prop: "animation",
    value: "typewriter",
    reason: "types out only cues without word timings; cues with words show as karaoke",
  },
];

/** An effect type an element of `kind` takes in its `effects` but does not draw. */
export interface EffectNotRendered {
  readonly kind: Kind;
  readonly type: string;
  readonly reason: string;
}

export const EFFECTS_NOT_RENDERED: readonly EffectNotRendered[] = [];

export const MASK_NOT_RENDERED = {
  /** On a kind outside MASKED_KINDS. */
  kind: "is ignored: masks render on footage and overlays only, the element shows unmasked",
  second: "is ignored: only the first <Mask> on an element renders",
} as const;

export interface MotionBlur {
  readonly shutterAngle: number;
  readonly samples: number;
}

/** The composition's motion blur (`<Composition motionBlur>`), or null when it has none. */
export function motionBlurOf(state: {
  readonly composition: { readonly id: string };
  readonly items: ReadonlyMap<string, { readonly props: Readonly<Record<string, unknown>> }>;
}): MotionBlur | null {
  const blur = state.items.get(state.composition.id)?.props.motionBlur as Partial<MotionBlur> | undefined;
  if (!blur) return null;
  return { shutterAngle: blur.shutterAngle ?? 180, samples: blur.samples ?? 8 };
}

/**
 * The composition seconds a frame at `t` averages: `samples` moments spread evenly across the open shutter, which
 * opens at `t` and stays open `shutterAngle / 360` of a frame. Never past the composition's end.
 */
export function shutterTimes(t: number, fps: number, blur: MotionBlur, duration: number): number[] {
  const open = blur.shutterAngle / 360 / fps;
  const last = Math.max(0, duration - 1e-6);
  return Array.from({ length: blur.samples }, (_, k) => Math.min(last, t + (open * k) / blur.samples));
}
