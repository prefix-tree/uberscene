---
editLink: false
---

# `oilPaint`

Smooths the picture into flat strokes with crisp edges, as oil paint.

<Example src="previews/effects/oilPaint" alt="oilPaint">

<<< @/../examples/showcase/effects/oilPaint.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `radius` | number (0..40) | `4` | How big the strokes are, in pixels: the side of the squares each pixel is smoothed over. |
| `sharpness` | number (0..1) | `0.8` | How crisp the strokes' edges are: 1 keeps every edge hard, 0 blurs across them. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
