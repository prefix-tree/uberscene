---
editLink: false
---

# `emboss`

Lights the picture's brightness as a raised relief, from one side.

<Example src="previews/effects/emboss" alt="emboss">

<<< @/../examples/showcase/effects/emboss.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `angle` | number | `315` | Where the light comes from, in degrees clockwise from up: 315 is the top left. |
| `strength` | number (0..10) | `2` | How deep the relief looks, as a multiplier; 0 leaves the picture as it was (unless `grey`). |
| `distance` | number (0.5..50) | `1.5` | How far apart the brightness is compared, in pixels: wider gives broader, softer edges. |
| `grey` | boolean | `false` | Show the relief alone on mid-grey, as a stamped metal plate, instead of over the picture's colours. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
