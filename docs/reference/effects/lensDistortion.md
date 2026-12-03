---
editLink: false
---

# `lensDistortion`

Bends the picture as a lens does: a barrel's bulge, or a pincushion's pinch.

<Example src="previews/effects/lensDistortion" alt="lensDistortion">

<<< @/../examples/showcase/effects/lensDistortion.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `amount` | number (-1..1) | `0.4` | How much the lens bends the picture: 1 the strongest barrel, negative a pincushion, 0 leaves it straight. |
| `zoom` | number (0.1..10) | `1` | How much the bent picture is magnified about the centre, as a multiplier; 1 leaves its size. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
