// Every built-in effect and transition, once: its name, the strict schema of its params, and how it draws. The type
// lists, the shader lists, the transition params and the CSS fallbacks are all read from here, so a new effect is one
// entry. The order is the order the reference and the editor list them in.
import { z } from "zod";

import type { ShaderDefinition } from "../jsx/shader-definition";
import { bokehBlur, directionalBlur, sharpen, tiltShift } from "./blurs";
import { curves, duotone, exposure, levels, lut, recolor, shadowsHighlights, vibrance, whiteBalance } from "./colour";
import * as cssEffects from "./css";
import { FALLBACKS } from "./css";
import {
  bulge,
  displacementMap,
  kaleidoscope,
  lensDistortion,
  mirror,
  offset,
  polarCoordinates,
  ripple,
  turbulentDisplace,
  twirl,
  waveWarp,
} from "./distort";
import { chromaticAberration, colorKey, cornerPin, regionBlur, zoomBlur } from "./footage";
import { bloom, lightRays } from "./light";
import { fractalNoise, halftone, lightLeak, pixelate, scanlines } from "./looks";
import { grain, vignette } from "./post";
import { blinds, clockWipe, filmBurn, iris, pixelDissolve, zoom } from "./shader-transitions";
import type { Neutral } from "./shapes";
import { dither, emboss, findEdges, glitch, oilPaint, posterize, threshold, tiles, vhs } from "./stylize";
import { bevel, glow, longShadow, outline } from "./titles";

type Params = Readonly<Record<string, unknown>>;

/** How a built-in effect draws. */
export type EffectDraw =
  /** As a CSS filter. */
  | { readonly kind: "css"; readonly css: (p: Params) => string }
  /** As shader passes, with a CSS filter to fall back on where the shader cannot run, if it has one. */
  | { readonly kind: "shader"; readonly shader: ShaderDefinition; readonly css?: (p: Params) => string }
  /** By the painter, over the element's own pixels after it (vignette, grain). */
  | { readonly kind: "post" };

export interface EffectEntry<P extends z.ZodObject = z.ZodObject> {
  readonly name: string;
  readonly params: P;
  readonly draw: EffectDraw;
  /** The params at which the effect changes nothing: the player draws nothing for it there. */
  readonly neutral?: Neutral;
}

export interface TransitionEntry<P extends z.ZodObject = z.ZodObject> {
  readonly name: string;
  readonly params: P;
  /** `look`: drawn by the player's own transition looks (fades, wipes, slides); `shader`: by a shader. */
  readonly draw: { readonly kind: "look" } | { readonly kind: "shader"; readonly shader: ShaderDefinition };
}

const cssEntry = <P extends z.ZodObject>(
  name: string,
  e: cssEffects.CssEffect<P>,
  neutral?: Neutral,
): EffectEntry<P> => ({
  name,
  params: e.params,
  draw: { kind: "css", css: e.css },
  ...(neutral ? { neutral } : {}),
});

/** A shader effect with strict params (an unknown param is an error, not dropped), and its CSS fallback if it has one. */
function shaderEntry<P extends z.ZodObject>(
  def: ShaderDefinition<P>,
  css?: (p: Params) => string,
  neutral: Neutral | undefined = def.neutral,
): EffectEntry<P> {
  const strict = { ...def, params: def.params.strict() as z.ZodObject as P };
  return {
    name: def.name,
    params: strict.params,
    draw: { kind: "shader", shader: strict, ...(css ? { css } : {}) },
    ...(neutral ? { neutral } : {}),
  };
}

export const EFFECTS = {
  brightness: cssEntry("brightness", cssEffects.brightness, { amount: 0 }),
  contrast: cssEntry("contrast", cssEffects.contrast, { amount: 0 }),
  saturation: cssEntry("saturation", cssEffects.saturation, { amount: 0 }),
  hue: cssEntry("hue", cssEffects.hue, { angle: 0 }),
  blur: cssEntry("blur", cssEffects.blur, { radius: 0 }),
  vignette: { name: "vignette", params: vignette.params, draw: { kind: "post" } },
  grain: { name: "grain", params: grain.params, draw: { kind: "post" } },
  shadow: cssEntry("shadow", cssEffects.shadow),
  grayscale: cssEntry("grayscale", cssEffects.grayscale, { amount: 0 }),
  sepia: cssEntry("sepia", cssEffects.sepia, { amount: 0 }),
  invert: cssEntry("invert", cssEffects.invert, { amount: 0 }),
  levels: shaderEntry(levels, FALLBACKS.levels),
  lut: shaderEntry(lut),
  exposure: shaderEntry(exposure, FALLBACKS.exposure),
  vibrance: shaderEntry(vibrance, FALLBACKS.vibrance),
  whiteBalance: shaderEntry(whiteBalance, FALLBACKS.whiteBalance),
  shadowsHighlights: shaderEntry(shadowsHighlights),
  duotone: shaderEntry(duotone),
  recolor: shaderEntry(recolor),
  curves: shaderEntry(curves),
  colorKey: shaderEntry(colorKey),
  regionBlur: shaderEntry(regionBlur, undefined, { radius: 0 }),
  cornerPin: shaderEntry(cornerPin),
  zoomBlur: shaderEntry(zoomBlur, undefined, { length: 0 }),
  chromaticAberration: shaderEntry(chromaticAberration, undefined, { distance: 0 }),
  glow: shaderEntry(glow, FALLBACKS.glow, { intensity: 0 }),
  outline: shaderEntry(outline),
  longShadow: shaderEntry(longShadow, undefined, { opacity: 0 }),
  bevel: shaderEntry(bevel, undefined, { amount: 0 }),
  halftone: shaderEntry(halftone, undefined, { amount: 0 }),
  pixelate: shaderEntry(pixelate, undefined, { size: 1 }),
  scanlines: shaderEntry(scanlines, undefined, { intensity: 0 }),
  lightLeak: shaderEntry(lightLeak, undefined, { intensity: 0 }),
  fractalNoise: shaderEntry(fractalNoise, undefined, { opacity: 0 }),
  directionalBlur: shaderEntry(directionalBlur, undefined, { length: 0 }),
  bokehBlur: shaderEntry(bokehBlur, undefined, { radius: 0 }),
  ripple: shaderEntry(ripple, undefined, { amplitude: 0 }),
  twirl: shaderEntry(twirl, undefined, { angle: 0 }),
  bulge: shaderEntry(bulge, undefined, { amount: 0 }),
  waveWarp: shaderEntry(waveWarp, undefined, { amplitude: 0 }),
  displacementMap: shaderEntry(displacementMap, undefined, { x: 0, y: 0 }),
  mirror: shaderEntry(mirror, undefined, { position: 1, flip: false }),
  kaleidoscope: shaderEntry(kaleidoscope, undefined, { segments: 1 }),
  posterize: shaderEntry(posterize),
  emboss: shaderEntry(emboss, undefined, { strength: 0, grey: false }),
  findEdges: shaderEntry(findEdges, undefined, { amount: 0 }),
  tiles: shaderEntry(tiles, undefined, { size: 1, gap: 0 }),
  tiltShift: shaderEntry(tiltShift, undefined, { radius: 0 }),
  sharpen: shaderEntry(sharpen, undefined, { strength: 0 }),
  lensDistortion: shaderEntry(lensDistortion, undefined, { amount: 0, zoom: 1 }),
  turbulentDisplace: shaderEntry(turbulentDisplace, undefined, { amplitude: 0 }),
  polarCoordinates: shaderEntry(polarCoordinates, undefined, { amount: 0 }),
  offset: shaderEntry(offset, undefined, { x: 0, y: 0 }),
  glitch: shaderEntry(glitch, undefined, { amount: 0 }),
  vhs: shaderEntry(vhs, undefined, { amount: 0, tracking: 0, noise: 0 }),
  threshold: shaderEntry(threshold),
  dither: shaderEntry(dither, undefined, { levels: 256, size: 1 }),
  oilPaint: shaderEntry(oilPaint, undefined, { radius: 0 }),
  bloom: shaderEntry(bloom, undefined, { intensity: 0 }),
  lightRays: shaderEntry(lightRays, undefined, { intensity: 0 }),
} as const satisfies Record<string, EffectEntry>;

/** Built-in effects' params that had another name before 0.6, by effect: the old name to the new. */
export const RENAMED_EFFECT_PARAMS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  shadow: { radius: "blur" },
  outline: { width: "thickness" },
  halftone: { mode: "inks", type: "inks" },
  scanlines: { thickness: "coverage" },
};

/** Built-in transitions' params that had another name before 0.6, by transition: the old name to the new. */
export const RENAMED_TRANSITION_PARAMS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  zoom: { blur: "smear" },
};

const dir4 = z.enum(["left", "right", "up", "down"]);
const look = <P extends z.ZodObject>(name: string, params: P): TransitionEntry<P> => ({
  name,
  params,
  draw: { kind: "look" },
});
const shaderTransition = <P extends z.ZodObject>(def: ShaderDefinition<P>): TransitionEntry<P> => {
  const strict = { ...def, params: def.params.strict() as z.ZodObject as P };
  return { name: def.name, params: strict.params, draw: { kind: "shader", shader: strict } };
};

export const TRANSITIONS = {
  crossfade: look(
    "crossfade",
    z.strictObject({
      /** How the fade eases over its duration. */
      curve: z.enum(["linear", "ease", "easeIn", "easeOut", "easeInOut"]).default("ease"),
    }),
  ),
  dipToBlack: look(
    "dipToBlack",
    z.strictObject({
      /** How long the picture holds at full black around the middle, in seconds. */
      holdDuration: z.number().min(0).max(30).default(0.1),
    }),
  ),
  dipToWhite: look(
    "dipToWhite",
    z.strictObject({
      /** How long the picture holds at full white around the middle, in seconds. */
      holdDuration: z.number().min(0).max(30).default(0.1),
    }),
  ),
  wipe: look(
    "wipe",
    z.strictObject({
      /** The way the wipe's edge travels: `left` reveals the next clip from the right edge. */
      direction: dir4.default("left"),
    }),
  ),
  slide: look(
    "slide",
    z.strictObject({
      /** The way the next clip moves in: `left` brings it in from the right. */
      direction: dir4.default("left"),
      /** Push the outgoing clip out the same way, instead of leaving it in place under the next one. */
      pushOut: z.boolean().default(false),
    }),
  ),
  push: look(
    "push",
    z.strictObject({
      /** The way both clips move: `left` brings the next one in from the right and pushes the outgoing one out to the left. */
      direction: dir4.default("left"),
    }),
  ),
  iris: shaderTransition(iris),
  clockWipe: shaderTransition(clockWipe),
  blinds: shaderTransition(blinds),
  filmBurn: shaderTransition(filmBurn),
  pixelDissolve: shaderTransition(pixelDissolve),
  zoom: shaderTransition(zoom),
} as const satisfies Record<string, TransitionEntry>;

export type VideoEffectType = keyof typeof EFFECTS;
/** The params a built-in effect takes, as written in an `effects` entry. */
export type EffectParams<K extends VideoEffectType> = z.input<(typeof EFFECTS)[K]["params"]>;

/** The effects by family, for the reference and the editor's menus. Every effect is in exactly one. */
export const EFFECT_FAMILIES: Readonly<Record<string, readonly VideoEffectType[]>> = {
  "Basic adjustments": [
    "brightness",
    "contrast",
    "saturation",
    "hue",
    "grayscale",
    "sepia",
    "invert",
    "blur",
    "shadow",
  ],
  "Vignette and grain": ["vignette", "grain"],
  Colour: [
    "levels",
    "lut",
    "exposure",
    "vibrance",
    "whiteBalance",
    "shadowsHighlights",
    "duotone",
    "recolor",
    "curves",
  ],
  Footage: ["colorKey", "regionBlur", "cornerPin", "zoomBlur", "chromaticAberration"],
  "Titles and shapes": ["glow", "outline", "longShadow", "bevel"],
  Blur: ["directionalBlur", "bokehBlur", "tiltShift", "sharpen"],
  Distort: [
    "ripple",
    "twirl",
    "bulge",
    "waveWarp",
    "displacementMap",
    "mirror",
    "kaleidoscope",
    "lensDistortion",
    "turbulentDisplace",
    "polarCoordinates",
    "offset",
  ],
  Stylize: [
    "halftone",
    "pixelate",
    "scanlines",
    "posterize",
    "emboss",
    "findEdges",
    "tiles",
    "glitch",
    "vhs",
    "threshold",
    "dither",
    "oilPaint",
  ],
  "Light and texture": ["lightLeak", "fractalNoise", "bloom", "lightRays"],
};
export type TransitionType = keyof typeof TRANSITIONS;
/** The params a built-in transition takes, as written in `<Transition params>`. */
export type TransitionParams<K extends TransitionType> = z.input<(typeof TRANSITIONS)[K]["params"]>;

/** The transitions by family. Every transition is in exactly one. */
export const TRANSITION_FAMILIES: Readonly<Record<string, readonly TransitionType[]>> = {
  "Fades, wipes and slides": ["crossfade", "dipToBlack", "dipToWhite", "wipe", "slide", "push"],
  Shaders: ["iris", "clockWipe", "blinds", "filmBurn", "pixelDissolve", "zoom"],
};

/** The built-in effect types, in the registry's order. */
export const VIDEO_EFFECT_TYPES = Object.keys(EFFECTS) as [VideoEffectType, ...VideoEffectType[]];
/** The built-in transition types, in the registry's order. */
export const TRANSITION_TYPES = Object.keys(TRANSITIONS) as [TransitionType, ...TransitionType[]];

const effectEntries: readonly EffectEntry[] = Object.values(EFFECTS);
const transitionEntries: readonly TransitionEntry[] = Object.values(TRANSITIONS);

/** The built-in effect of a type, if there is one. */
export function effectEntry(type: unknown): EffectEntry | undefined {
  return typeof type === "string" && Object.hasOwn(EFFECTS, type) ? EFFECTS[type as VideoEffectType] : undefined;
}

/** The built-in effects drawn by a shader. */
export const BUILT_IN_SHADERS: readonly ShaderDefinition[] = effectEntries.flatMap((e) =>
  e.draw.kind === "shader" ? [e.draw.shader] : [],
);
/** The built-in transitions drawn by a shader. */
export const BUILT_IN_TRANSITIONS: readonly ShaderDefinition[] = transitionEntries.flatMap((t) =>
  t.draw.kind === "shader" ? [t.draw.shader] : [],
);
/** Built-in shader effects with no CSS filter to fall back on: without WebGL they are not drawn. */
export const SHADER_ONLY_EFFECTS: readonly string[] = effectEntries
  .filter((e) => e.draw.kind === "shader" && !e.draw.css)
  .map((e) => e.name);
/** Effects the painter draws over the element after it. */
export const POST_EFFECTS: readonly string[] = effectEntries.filter((e) => e.draw.kind === "post").map((e) => e.name);

/** The built-in shader of an effect type, if it has one. */
export function builtInShader(type: unknown): ShaderDefinition | undefined {
  const draw = effectEntry(type)?.draw;
  return draw?.kind === "shader" ? draw.shader : undefined;
}

/** The built-in shader transition of a type, if it has one. */
export function builtInTransition(type: unknown): ShaderDefinition | undefined {
  const entry =
    typeof type === "string" && Object.hasOwn(TRANSITIONS, type) ? TRANSITIONS[type as TransitionType] : undefined;
  return entry?.draw.kind === "shader" ? entry.draw.shader : undefined;
}

/** Whether two param values are the same: numbers and strings by value, lists item by item. */
function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  return Object.is(a, b);
}

/**
 * Whether a built-in effect changes nothing with these params: every param its `neutral` names is at that value. A type
 * that declares none, or is not built in, is never neutral.
 */
export function isNeutral(type: unknown, params: Params): boolean {
  const neutral = effectEntry(type)?.neutral;
  return !!neutral && Object.entries(neutral).every(([k, v]) => same(params[k], v));
}

/** The CSS filter a built-in effect draws as: its own, or its shader's fallback; undefined for one that has none. */
export function cssOf(type: unknown): ((p: Params) => string) | undefined {
  const draw = effectEntry(type)?.draw;
  return draw?.kind === "css" ? draw.css : draw?.kind === "shader" ? draw.css : undefined;
}

/** Per-type params schemas of the built-in transitions. */
export const TRANSITION_PARAMS: Readonly<Record<TransitionType, z.ZodObject>> = Object.fromEntries(
  Object.entries(TRANSITIONS).map(([k, t]) => [k, t.params]),
) as unknown as Record<TransitionType, z.ZodObject>;
