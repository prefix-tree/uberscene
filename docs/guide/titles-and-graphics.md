# Titles and graphics

This page covers what you draw over the footage: text, shapes, icons, images and ready-made pieces such as lower
thirds. Use it when a video needs a headline, a name card or a callout. For anything these don't cover, write
[free code](./free-code).

```tsx
<Track id="overlays">
  <Title id="title" anchor="start" offset={0.3} duration={2.2} style="h1" animation={{ type: "wordByWord" }}>
    Cut by words
  </Title>
  <Motion id="who" anchor="close" offset={0.4} duration={2.6}
    sequence={[[".name", { opacity: [0, 1], x: [-20, 0] }, { duration: 0.4 }]]}>
    <div className="name" style={{ position: "absolute", left: 64, bottom: 80, font: "700 40px Inter" }}>Bohdan Snisar</div>
  </Motion>
  <Shape id="card" anchor="close" duration={3} type="rectangle" width={720} height={180} style="card" />
</Track>
```

| To draw | Use |
|---|---|
| Text | [`<Title>`](#titles) |
| A rectangle, circle, star, polygon or path | [`<Shape>`](#shapes) |
| Vector art: an icon, a logo | [`<Svg>`](#svg) |
| An image: a PNG, SVG, WebP or GIF | [`<Sticker>`](/reference/elements/sticker) |
| A lower third, callout, counter, card… | A [ready-made component](#ready-made-components) |
| Anything else | [Free code](./free-code): a `<Motion>` sequence, a `<Three>` scene or a `<Layer>` of React |

All of them work the same way:

- They are placed in time like any overlay ([Timing](./time#overlays-anchor)).
- They take a `box` for where they sit and how big they are, a `transform` for scale, rotation and opacity, whose
  values can be [keys](./animation#keys) that change over time, and a list of `effects`.
- They take colours and fonts from the [theme](./themes), and their props show up in an editor's inspector.

## Titles

A `<Title>` draws text in the theme's type. How it looks is one prop, `style`: the name of a theme preset, or an object
of the look's fields.

```tsx
<Title id="title" start={0.3} duration={2.2} style="h1" animation={{ type: "wordByWord" }}>
  Cut by words
</Title>
<Title id="note" start={2.5} duration={2} box={{ x: 960, y: 820, width: 840, origin: "center" }}
  style={{ preset: "body", size: 40, color: "$primary", align: "left" }}>
  Every cut lands on a word
</Title>
```

| Prop | Does |
|---|---|
| `style` | A preset from the theme by name (`h1`, `h2`, `kicker`, `body`, `quote`, `label`, `note`, and any you define), or an object of the fields below. In an object, `preset` names the preset it starts from and every field written beside it wins. |
| `box` | Where the text box sits and its size. Its `width` and `height` are the text box: the lines wrap at its width, and `background`, `align` and `valign` work inside it. Left out, the box is the whole frame. |
| `animation` | Builds the text in by letter or by word, decodes it from random glyphs, or fades, slides or scales it in. |

The look's fields, each with its default when neither the element nor a preset sets it:

| Field | Does | Default |
|---|---|---|
| `font` | The family: a bundled one, one the file declares, or one from the catalogue. | `"Inter"` |
| `size` | The letters' size, in pixels. | `48` |
| `weight` | 100 to 900, or `"normal"` and `"bold"`. | `"bold"` |
| `italic` | Slanted letters. | `false` |
| `color` | The letters' colour, or a token such as `"$text"`. | `"#ffffff"` |
| `background` | A colour filling the text box. | none |
| `stroke` | An outline: `{ color, thickness }`. | none |
| `shadow` | A drop shadow: `{ color, blur, x, y }`. | none |
| `align`, `valign` | Where the lines sit in the text box, across and down. | `"center"`, `"middle"` |
| `lineHeight` | The distance between lines, as a multiple of the size. | `1.2` |
| `letterSpacing` | Extra space between letters, in pixels. | `0` |
| `decoration` | `"underline"`, `"overline"` or `"lineThrough"`. | none |

### Colour a word

A `<Mark>` inside the text draws its words in their own colour, weight or highlight, and the rest keeps the title's
look. One title, so the words stay on one line and wrap together:

```tsx
<Title id="quote" start={0} duration={3} style={{ preset: "quote", color: "$text" }}>
  wouldn't it be <Mark color="$accent">amazing</Mark>
</Title>
<Title id="claim" start={3} duration={2} style="h2">
  Ten times <Mark background="$accent" color="#000000">faster</Mark>
</Title>
```

A mark takes `color` (a colour or a theme token), `weight`, `italic` and `background`. It has no id or time of its
own, and holds text only. A typewriter types through a mark as through the rest, and word by word counts its words with
the others. Edit the title's text and a mark stays on its words while they are still in it; with the words gone, the
mark goes with them. Anything else inside a title (a `<span>`, a component) is an error that names it.

### Animate the text

`animation` is `{ type, in, out, stagger }`, its seconds in and out, and a type:

| Type | Does |
|---|---|
| `typewriter` | Types the text in over `in` seconds, letter by letter. |
| `wordByWord` | Shows one word at a time, `stagger` seconds apart (`in` shared out when left out). |
| `scramble` | Decodes the text from random glyphs. Every letter flickers through `glyphs`, a new one every `step` seconds, and letter i settles `in + i × stagger` seconds into the title; spaces never scramble. |
| `fade`, `scale`, `slideUp`, `slideDown`, `slideLeft`, `slideRight` | Fades, scales or slides it in over `in` and out over `out`. |

```tsx
<Title id="wild" start={5.64} duration={14} style={{ font: "Barlow Condensed", size: 250, weight: 800, color: "#ff2b1c" }}
  animation={{ type: "scramble", in: 0.25, stagger: 0.12, step: 1 / 15, seed: 7 }}>
  THE WILD
</Title>
```

A scramble takes three fields of its own: `glyphs` (the characters to pick from; uppercase letters and `#%&@` when
left out), `step` (1/15 s) and `seed` (a whole number for another run of glyphs; the title's id alone when left out).
The glyphs come from the time, the id and the seed, so a still shows what the video shows, and two titles never scramble
alike. Each letter keeps its settled width while it scrambles, so the word does not jitter, and once the last letter
settles the title is drawn exactly as a plain one. Tie its start to the music with `anchor` and `at="beat:N"`; the
checks read it as one title, whose read time includes the settle.
[`<ScrambleText>`](/reference/components/scramble-text) writes the same title from `settle` and `every`.

A file written before 0.6, with these fields as flat props (`size={64}`) and the text box as `width` and `height`, is
moved by `uberscene lint --fix`. [`<Title>`](/reference/elements/title) lists every prop.

## Entrances and exits

`enter` and `exit` play a ready-made move at the element's start or end. Titles, shapes, SVG, stickers and layers
take them, each as `{ type, duration, easing }`.

```tsx
<Title id="kicker" start={0.5} duration={3} enter={{ type: "slideUp", duration: 0.4 }} exit={{ type: "fade", duration: 0.3 }}>
  NEW
</Title>
```

| Type | Does |
|---|---|
| `fade` | Fades in or out. |
| `slideLeft`, `slideRight`, `slideUp`, `slideDown` | Slides by a quarter of the element's size, at most 160 px. |
| `scale`, `rotate`, `pop`, `bounce`, `elastic` | Grows, turns or springs into place. |
| `flipHorizontal`, `flipVertical` | Flips around an axis. |
| `wipeLeft`, `wipeRight`, `wipeUp`, `wipeDown`, `revealCenter`, `revealEdges` | Uncovers the element. |
| `draw` | Draws a shape's or an SVG's strokes, then fades its fills in. Other elements fade. |

## Ready-made components

Lower thirds, callouts, badges, counters and type cards come ready-made.
Each is an ordinary function, imported from `@uberscene/kit`, that returns the kit's own titles, shapes and SVG. So a
lower third is timed by a word like any title, the theme styles it, and the layout check sees its text.

<Example src="previews/components/lower-third" alt="A lower third on a card, sliding up over the coffee shot">

<<< @/../examples/showcase/components/lower-third.tsx

</Example>

Each part gets an id from the component's own (`lt-card`, `lt-name`, `lt-role`). Editing a part in the editor writes
that use out into the file as plain elements, which you then own. [Components](/reference/components/) shows them
all, each with its props.

### Cards for a talking head

`TypeCard` is made for a talking head cut into a short: a card of big type that builds line by line, with a pill
behind a line or a strike through it. For a border round the speaker under it, draw a `<Shape>` with no fill and a
`stroke`.

A card's lines each take `at="word:N"`, a word of the card's `anchor`. So they come in as the word is said,
and stay in step when the cut changes.

<Example src="previews/components/type-card" alt="Big type building line by line: a struck-out word, then its replacement on a pill">

<<< @/../examples/showcase/components/type-card.tsx

</Example>

::: details Why each line is a layer
The text of these cards is laid out by the browser inside a `<Layer>`, since only the browser knows how wide a word
is. Each line and each mark is a layer of its own on the timeline.
:::

## Shapes

A `<Shape>` draws a rectangle, circle, star, polygon or path.

| Part | Options |
|---|---|
| Fill | Solid, or a gradient: `linear` at a CSS angle, or `radial`. |
| Stroke | With dashes, caps and joins. |
| Corners | One radius, or one per corner (`cornerRadii`). |
| Shadows | Drop shadows, with `shadow` or `shadows`. |

Inset shadows and conic gradients on shapes are not drawn, and you get a warning. The composition's `background` can
be a gradient too.

## SVG

`<Svg>` draws inline `content` or an SVG asset. It draws at the size it asks for (its `width` and `height`, or its
`viewBox`), centred.

| To | Write |
|---|---|
| Scale it to the frame | `fit="contain"` or `fit="cover"` |
| Override the file's framing | The element's own `viewBox` and `preserveAspectRatio`, which win over the file's |
| Use theme colours inside it | `$name` or `var(--us-name)` in attributes and styles |
| Recolour it | `color`: `type: "replace"` paints every drawn pixel in its `tint`, `type: "tint"` keeps the shading and colours it, and `opacity` sets how much |

Text in an SVG uses one of the bundled fonts or a generic family. Any other family is drawn in sans-serif in the
export.

::: details How the SVG is cleaned up
Before it is drawn, the SVG is cleaned up the same way in the player and in the export:

- Scripts, `foreignObject`, event attributes and links to other files are removed, with one warning each. A `#id`
  link and an embedded PNG, JPEG, GIF or WebP stay.
- Ids inside it are renamed per element, so two copies of one icon never share a gradient.
:::

::: details SMIL animation
SMIL animation plays on the element's own clock, so it scrubs exactly.

- Supported: `<animate>`, `<set>`, `<animateTransform>` and `<animateColor>`, with `values`, `from`/`to`/`by`,
  `keyTimes`, `keySplines`, linear, discrete, spline and paced timing, offset `begin` and `end` (or `id.begin` and
  `id.end`), `dur`, `repeatCount`, `repeatDur`, `fill="freeze"`, `additive` and `accumulate`.
- Left out with a warning: begins on events or `indefinite`, and `<animateMotion>`.
- Removed with a warning: CSS animations inside an SVG.

For anything more, use a Layer.
:::

## Glow, outline, long shadow and bevel

Four effects shape an element by its silhouette. Write them in the `effects` of a title, a shape, a sticker or a
`<Layer>`, like any effect; they work on clips too.

```tsx
<Title id="headline" start={0} duration={4} style={{ size: 120, color: "#ffd166" }}
  effects={[{ type: "glow", radius: 8, color: "#ff9f1c", intensity: 1.5 }]}>
  Launch day
</Title>
```

| Effect | Does | Params |
|---|---|---|
| [`glow`](/reference/effects/glow) | Lights the area around the element, as a halo under it, so the element keeps its own colours. | `radius` (the blur's standard deviation, in pixels), `intensity` (up to 4), `color`, `tint` (1 is all `color`, 0 keeps the element's own colours), `threshold` |
| [`outline`](/reference/effects/outline) | Draws a band around the shape, under it, with round corners. | `thickness` (pixels, up to 64), `color`, `outlineOnly` (draws the grown silhouette alone, filled) |
| [`longShadow`](/reference/effects/longShadow) | Sweeps the shape back in a long shadow. Overlapping parts never stack. | `angle` (degrees clockwise from up; 135 falls down and right), `length` (pixels), `color`, `fade` (thins it toward the far end) |
| [`bevel`](/reference/effects/bevel) | Lights the shape as if raised. | `size` (softens the slope: the blur's standard deviation, in pixels), `angle` (where the light comes from, degrees clockwise from up), `amount` (0 to 1: how strongly edges take `highlight` or `shade`) |

`glow`'s `threshold` (0 to 1) makes only the bright parts glow, and then the glow also adds its light over them: a
bloom, which suits footage.

::: warning The preview needs a Chrome flag
These effects draw through the overlay's picture, which the preview needs Chrome's
`chrome://flags/#canvas-draw-element` flag for. Without it the preview shows `glow` as a coloured shadow and leaves
the other three out; the export always draws them. For a plain offset shadow, the CSS
[`shadow`](/reference/effects/shadow) effect needs no flag.
:::

## When nothing fits

Write it as free code: a `<Motion>` sequence, an SVG chart animated by Motion, a few lines of React in a `<Layer>`,
or a 3D scene in a `<Three>`. The [examples](/examples/) show each one next to its file, and
[Free code](./free-code) explains the tags.

## Next

- [Free code](./free-code): draw anything in React, Motion or three.js.
- [Themes and fonts](./themes): the presets and tokens these elements use.
- [Components](/reference/components/): every ready-made component and its props.
- [Elements](/reference/elements/): every element and its props.
