---
editLink: false
---

# `dither`

Cuts each channel to a few levels and mixes them in a pattern, as early computer graphics did.

<Example src="previews/effects/dither" alt="dither">

<<< @/../examples/showcase/effects/dither.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `levels` | integer (2..256) | `2` | How many levels each channel keeps, black and full included; 2 gives eight colours in all. |
| `size` | number (1..64) | `2` | How big each cell of the pattern is, in pixels. |
| `pattern` | "bayer" \| "noise" | `"bayer"` | Where the thresholds come from: `bayer` is the regular ordered pattern, `noise` an even grain. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
