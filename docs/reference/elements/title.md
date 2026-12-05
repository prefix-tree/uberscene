---
editLink: false
---

# `<Title>`

Text over the picture in the theme's type, with entrances by letter or by word.

<Example src="previews/elements/title" alt="<Title>">

<<< @/../examples/showcase/docs/title.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

**Used in:** [An edit](/examples/edit) · [Captions and key points](/examples/captions) · [the walkthrough](/guide/writing-files) · [Brand spot in any theme](/recipes/brand-spot) · [Multicam highlights](/recipes/highlights) · [Product demo with zoom-ins](/recipes/product-demo) · [Slideshow with motion](/recipes/slideshow) · [Stats with handles](/recipes/stats) · [Talking-head cut](/recipes/talking-head) · [Variants from one file](/recipes/variants) · [Vertical clip from a podcast](/recipes/vertical-podcast)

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
| `follow` | string |  |  | Another overlay's id: this one moves with it. Its `box` is then read in that element's box (pixels from its top left, centred in it when `x` or `y` is left out), and that element's transform, entrance and exit carry it, up the chain. Its opacity, crop and corners stay its own. |
| `blend` | "normal" \| "multiply" \| "screen" \| "overlay" \| "darken" \| … 13 more |  |  | How it mixes with what is under it, as CSS `mix-blend-mode` does. |
| `effects` | { type, enabled }[] |  |  | Effects drawn on it, in order: each `{ type, ...params }`, a param written as keys to animate it. |
| `enter` | { type, duration, easing } |  |  | How it comes in: a fade, slide, scale or wipe over its first seconds, with an easing. |
| `exit` | { type, duration, easing } |  |  | How it goes out, over its last seconds, as `enter`. |
| `style` | string \| { preset, font, size, weight, italic, color, background, stroke, shadow, align, valign, lineHeight, letterSpacing, decoration } | `{}` |  | How the letters look: a theme title preset by name (`"h1"`), or an object of `font`, `size`, `weight`, `italic`, `color`, `background`, `stroke`, `shadow`, `align`, `valign`, `lineHeight`, `letterSpacing` and `decoration`, with `preset` naming the preset it starts from. Without a preset, the theme's `default` title preset applies. The text box is the title's `box`: its `width` and `height`, the whole frame when left out, so background, align and valign work inside it. |
| `animation` | { type, in, out, stagger, glyphs, step, seed } |  |  | An entrance and exit: its type, its seconds in and out, and for wordByWord the delay between words. A `scramble` decodes the text from random glyphs: letter i settles `in + i × stagger` seconds into the title, and until then shows one of `glyphs`, changing every `step` seconds. |

### `style`

A theme preset's name, or an object of these fields. `preset` names the preset the object starts from; the fields written beside it win.

| field | type | default | description |
|---|---|---|---|
| `preset` | string |  | A theme title preset this look starts from; the fields written beside it win. |
| `font` | string | `"Inter"` | The font family: a bundled one, one the file declares, or one from the font catalogue. A theme preset may set it instead. |
| `size` | number (1..1000) | `48` | The letters' size, in pixels. |
| `weight` | integer (100..900) \| "normal" \| "bold" | `"bold"` | How heavy the letters are: 100 to 900, or `normal` and `bold`. |
| `italic` | boolean | `false` | Slanted letters. |
| `color` | string | `"#ffffff"` | The letters' colour, or a theme token such as `$text`. |
| `background` | string |  | A colour filling the text box behind the letters. |
| `stroke` | { color, thickness } |  | An outline around the letters: its colour and thickness in pixels. |
| `shadow` | { color, blur, x, y } |  | A drop shadow under the letters: colour, blur and offset in pixels. |
| `align` | "left" \| "center" \| "right" \| "justify" | `"center"` | Which side of the text box the lines sit against. |
| `valign` | "top" \| "middle" \| "bottom" | `"middle"` | Where in the text box's height the text sits. |
| `lineHeight` | number (0.1..10) | `1.2` | The distance between lines, as a multiple of the letters' size. |
| `letterSpacing` | number (-100..100) | `0` | Extra space between letters, in pixels. |
| `decoration` | "none" \| "underline" \| "lineThrough" \| "overline" |  | A line under, over or through the letters. |

### Coloured words: `<Mark>`

Words inside a title drawn their own way, as part of its text:

```tsx
<Title id="q" style={{ color: "$text" }}>into the <Mark color="$accent">stars</Mark></Title>
```

| prop | type | description |
|---|---|---|
| `color` | string | The words' colour: a colour, or a theme token such as `"$accent"`. |
| `weight` | number, `"normal"` or `"bold"` | Their weight. |
| `italic` | boolean | Set them in italics. |
| `background` | string | A colour behind them: a highlight. |

A `<Mark>` has no id and no time of its own, and holds text only (marks do not nest). Typewriter and word-by-word animations count its words with the rest. Editing the title's text keeps a mark on its words while they are still there.

Timed, visual, transformable. Children: `mask`. [All elements](/reference/elements/)
