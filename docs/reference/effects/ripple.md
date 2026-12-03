---
editLink: false
---

# `ripple`

Sends rings out from a point across the picture, as ripples on water.

<Example src="previews/effects/ripple" alt="ripple">

<<< @/../examples/showcase/effects/ripple.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `amplitude` | number (0..200) | `8` | How far the rings push the picture in and out, in pixels. |
| `wavelength` | number (2..2000) | `60` | The distance from one ring to the next, in pixels. |
| `speed` | number (-2000..2000) | `60` | How fast the rings travel outward, in pixels per second; negative moves them inward. |
| `center` | [number, number] | `[0.5,0.5]` | Where the rings start from, as `[x, y]` fractions of the frame from the top left. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
