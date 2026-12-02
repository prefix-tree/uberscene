---
editLink: false
---

# `bulge`

Swells the picture around a point, as through a lens, or pinches it inward.

<Example src="previews/effects/bulge" alt="bulge">

<<< @/../examples/showcase/effects/bulge.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `amount` | number (-1..1) | `0.5` | How much the centre swells: 1 the most, negative pinches it instead, 0 leaves the picture as it was. |
| `radius` | number (0..4000) | `200` | How far from the centre the bulge reaches, in pixels. |
| `center` | [number, number] | `[0.5,0.5]` | The middle of the bulge, as `[x, y]` fractions of the frame from the top left. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
