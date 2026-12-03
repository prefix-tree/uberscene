---
editLink: false
---

# `bokehBlur`

Throws the picture out of focus as a lens does, its highlights blooming into discs.

<Example src="previews/effects/bokehBlur" alt="bokehBlur">

<<< @/../examples/showcase/effects/bokehBlur.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `radius` | number (0..200) | `12` | How far each point spreads: the radius of the lens's disc, in pixels. |
| `highlights` | number (0..1) | `0.5` | How much the bright parts bloom into discs: 0 weighs every point alike, 1 the most. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
