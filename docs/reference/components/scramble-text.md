---
editLink: false
---

# `ScrambleText`

A title that decodes from random glyphs, its letters settling one after another.

<Example src="previews/components/scramble-text" alt="ScrambleText">

<<< @/../examples/showcase/components/scramble-text.tsx

</Example>

## Props

Besides the timing props (`start`, `anchor`, `at`, `offset`, `duration`):

| param | type | default | description |
|---|---|---|---|
| `id` | string |  | The title's id: the one title it makes takes it as it is. |
| `text` | string |  | The words it settles on. |
| `settle` | number (0..∞) |  | Seconds after its start before the first letter settles (the animation's `in`). 0.5 when left out. |
| `every` | number (0..∞) |  | Seconds between one letter settling and the next (the animation's `stagger`). 0.06 when left out. |
| `step` | number (> 0) |  | Seconds each glyph shows before the next, snapped to frames. 1/15 when left out. |
| `glyphs` | string |  | The characters an unsettled letter shows. Uppercase letters and `#%&@` when left out. |
| `seed` | integer |  | A whole number that picks another run of glyphs. The id alone when left out. |
| `style` | string \| { preset, font, size, weight, italic, color, background, stroke, shadow, align, valign, lineHeight, letterSpacing, decoration } | `{}` | How the letters look, as a title's `style`. |
| `box` | { x, y, width, height, origin } |  | Where the text sits, as a title's `box`, but with `x` and `y` its centre unless it names another `origin`, as every component's box. Left out, the whole frame, the text centred in it. |

[All components](/reference/components/)
