---
editLink: false
---

# `<Nested>`

A sequence written once as a component and placed like a clip, or another file's whole composition (its default export), drawn at its own size and frame rate and fitted like a clip of that size. Inside it, overlays draw above its footage, and a mask, feather, vignette, grain, shader effect or shader transition on the Nested applies to its footage, not its overlays.

<Example src="previews/elements/nested" alt="<Nested>">

<<< @/../examples/showcase/docs/nested.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Props

| prop | type | default | required | description |
|---|---|---|---|---|
| `id` | string |  | yes | The element's name: unique in the file, and what anchors, ducking and the editor refer to it by. |
| `start` | number (0..∞) |  |  | Seconds from the start of the video. Free-layout tracks only; on a sequence track the element follows the one before it. |
| `anchor` | "start" \| string |  |  | Overlays: start relative to another element's start, or to its end with `id.end`. |
| `at` | string |  |  | With `anchor`: a word, shot, silence or beat of the anchor's source (`word:14655`, `beat:16`); the start is where the anchor plays it, plus `offset`. |
| `offset` | number |  |  | Seconds added to the start that `anchor` and `at` give; negative starts earlier. |
| `duration` | number (> 0) \| "fill" \| "source" \| { match } \| { until, at } |  |  | How long it plays: seconds; `"source"` for the whole trimmed source; `"fill"` to run to the end of the composition; `{ match: id }` for as long as another element; `{ until: id }` to end when another element ends, or `{ until: id, at: "word:54.end" }` when it plays that word, shot, silence or beat of its source. |
| `transform` | { scale, rotation, opacity, anchor, borderRadius, crop } |  |  | How it is turned and shown: scale, rotation, anchor, opacity, rounded corners and crop. |
| `box` | { x, y, width, height, origin } |  |  | The rectangle it occupies, in pixels from the frame's top left as in CSS: `x` and `y` place the point `origin` names (its top left by default), `width` and `height` size it, and its content fills it as `fit` says. Left out, the whole frame. `transform` applies after. |
| `fit` | "contain" \| "cover" \| "stretch" \| "none" |  |  | How it fills the frame: `contain` shows all of it, `cover` fills the frame and crops, `stretch` distorts to fill, `none` keeps its own size. |
| `blend` | "normal" \| "multiply" \| "screen" \| "overlay" \| "darken" \| … 13 more |  |  | How it mixes with what is under it, as CSS `mix-blend-mode` does. |
| `effects` | { type, enabled }[] |  |  | Effects drawn on it, in order: each `{ type, ...params }`, a param written as keys to animate it. |
| `blendOpacity` | number (0..1) |  |  | How strongly it blends: multiplied into its opacity. |
| `of` | any |  | yes | The scene: a component that returns tracks, drawn in this composition's frame, or one that returns a whole `<Composition>` (another file's default export), drawn at its own size and frame rate and fitted like a clip. |
| `props` | object |  |  | What the scene is called with. Left out, it is called with this element's own props, without `of` and `id`. |
| `in` | number (0..∞) \| string |  |  | Where in the nested sequence it starts, in its own seconds. |
| `out` | number (0..∞) \| string |  |  | Where in the nested sequence it ends, as `in`. |
| `loop` | true \| { iterationCount, direction } |  |  | Plays the scene pass after pass, in CSS's animation words: `true` repeats it for as long as the element lasts; `{ iterationCount, direction }` says how many passes (left out, as long as the element lasts) and which way each plays. One pass is `in` to `out` (or the scene's end). |
| `volume` | number (0..4) \| { at, value, easing }[] \| { link, scale, offset, delay } |  |  | A gain on all its sound: 1 as it is, 0 muted; keys change it over time. |

Timed, visual, audible, trims its source, transformable. Children: `mask`. [All elements](/reference/elements/)
