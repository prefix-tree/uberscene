// The vocabulary as data, for tools: every element's schema and capabilities, the enums, the effect and transition
// registries, themes and fonts as the resolver reads them, the easing curves, and the hooks a host installs to draw
// free code. A video file imports `@uberscene/kit`; this entry is for the resolver, the player and editors.

export * from "./color";
export { COMPONENT_NAMES, COMPONENTS, type ComponentEntry } from "./components/index";
export * from "./easing";
export { type GaussOutside, type GaussWhat, gaussScale, gaussSources, gaussSteps } from "./effects/gauss";
export {
  BUILT_IN_SHADERS,
  BUILT_IN_TRANSITIONS,
  builtInShader,
  builtInTransition,
  cssOf,
  EFFECT_FAMILIES,
  EFFECTS,
  type EffectDraw,
  type EffectEntry,
  type EffectParams,
  effectEntry,
  isNeutral,
  POST_EFFECTS,
  RENAMED_EFFECT_PARAMS,
  RENAMED_TRANSITION_PARAMS,
  SHADER_ONLY_EFFECTS,
  TRANSITION_FAMILIES,
  TRANSITIONS,
  type TransitionEntry,
  type TransitionParams,
} from "./effects/registry";
export { type ColourFunction, fusedColourSource } from "./effects/shapes";
export * from "./elements";
export { SHAPE_SIZE, shapeSize } from "./elements/shape/size";
export { isTextMark, type MarkProps, markSchema, moveRuns, type TextRun, themedRuns } from "./elements/title/mark";
export * from "./elements/title/read-time";
export { TITLE_LOOK_KEYS } from "./elements/title/schema";
export * from "./elements/title/scramble";
export { depthFactor, depthView } from "./elements/track/depth";
export { BLOCK_ASPECTS } from "./jsx/block-meta";
export { type Box, type DrawRect, fitRect, type Placed, placeAxis, placeBox } from "./jsx/box";
export * from "./jsx/capabilities";
export * from "./jsx/curves";
export * from "./jsx/define";
export * from "./jsx/effect-params";
export * from "./jsx/elements";
export * from "./jsx/engines";
export * from "./jsx/enums";
export * from "./jsx/generators";
export * from "./jsx/key-paths";
export { knobsOf } from "./jsx/knobs";
export * from "./jsx/ref";
export * from "./jsx/ref-sites";
export * from "./jsx/rendering";
export { zKeyframeProperty } from "./jsx/schemas/children";
export {
  BOX_ORIGIN_POINT,
  BOX_ORIGINS,
  type BoxOrigin,
  type ElementBox,
  type GeneratorOf,
  isLink,
  type KeyOf,
  type Link,
  type Transform,
} from "./jsx/schemas/common";
export { defaultTransitionParams, isBuiltInTransition, TRANSITION_PARAMS } from "./jsx/schemas/transition";
export * from "./jsx/shaders";
export { installAssetResolver } from "./jsx/use-asset";
export { installLayerClock } from "./jsx/use-t";
export { clamp01, round3 } from "./math";
export * from "./theme";
export * from "./ticks";
export * from "./time";
export { Time, TimeRange } from "./time-value";
