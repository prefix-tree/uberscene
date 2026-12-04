// What a video file imports: the elements, the ready-made components and diagram parts, the hooks and helpers free
// code uses on the video's clock, fonts, themes, schema knobs and block descriptions. Tools that read, resolve or edit
// a file use `@uberscene/kit/schema` for the vocabulary as data and `@uberscene/sdk` for the rest.
export * from "./components/index";
export * from "./diagram/index";
export { builtInShader } from "./effects/registry";
export type { ThreeFrameArgs, ThreeSetupArgs, ThreeSetupFunction, ThreeSetupMediaArgs } from "./elements/layer/schema";
export { Mark, type MarkProps } from "./elements/title/mark";
export {
  type Extrapolate,
  type InterpolateOptions,
  interpolate,
  random,
  type SpringOptions,
  spring,
  stepAt,
} from "./jsx/animate";
export { type BlockMeta, blockMetaSchema } from "./jsx/block-meta";
export {
  Adjustment,
  Angle,
  type Animatable,
  type AnyEffectSpec,
  Audio,
  Camera,
  Caption,
  Captions,
  Clip,
  Composition,
  Cut,
  type EffectParamsOf,
  type EffectSpec,
  Gap,
  type Key,
  Layer,
  Marker,
  Mask,
  Motion,
  Multicam,
  Nested,
  Shape,
  Sticker,
  Svg,
  Three,
  Title,
  Track,
  Transition,
  type TransitionComponent,
  type TransitionParamsOf,
} from "./jsx/elements";
export { holdLayerFrame } from "./jsx/engines";
export { type Knob, type KnobKind, knob } from "./jsx/knobs";
export * from "./jsx/narrate";
export {
  isLightEntry,
  isScene,
  LIGHT_SCHEMAS,
  LIGHT_TYPES,
  type LightProblem,
  type LightType,
  lensFov,
  lightProblems,
  type Scene,
  type SceneBuildArgs,
  type SceneSampleArgs,
  type Stage,
  stageAt,
  stageTimeNames,
  stageValueAt,
} from "./jsx/scene3d";
export { type EffectRef, effect, type TransitionRef, transition } from "./jsx/shaders";
export { type AssetResolver, useAssetResolver, useAssetUrl } from "./jsx/use-asset";
export * from "./jsx/use-seekable";
export { type LayerClock, useLayer, useT } from "./jsx/use-t";
export { THEME_NAMES, THEMES, type ThemeName } from "./theme/builtins";
export { themeCss } from "./theme/css";
export { type FontRef, font, fontFamily, googleFont } from "./theme/fonts";
export type { ThemeInput } from "./theme/schema";
