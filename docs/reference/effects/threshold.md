---
editLink: false
---

# `threshold`

Cuts the picture to two colours, by brightness.

<Example src="previews/effects/threshold" alt="threshold">

<<< @/../examples/showcase/effects/threshold.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `level` | number (0..1) | `0.5` | The brightness that divides the two colours, 0 to 1: brighter pixels turn `light`, darker ones `dark`. |
| `softness` | number (0..1) | `0` | How much brightness the fade between the two colours covers, about the level; 0 is a hard cut. |
| `dark` | string | `"#000000"` | The colour of the pixels darker than the level. |
| `light` | string | `"#ffffff"` | The colour of the pixels brighter than the level. |
| `amount` | number (0..1) | `1` | How much of the effect to mix in: 0 leaves the picture as it was, 1 is the full effect. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
