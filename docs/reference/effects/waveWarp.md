---
editLink: false
---

# `waveWarp`

Bends the picture in travelling waves, as a flag or a heat haze.

<Example src="previews/effects/waveWarp" alt="waveWarp">

<<< @/../examples/showcase/effects/waveWarp.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `amplitude` | number (0..200) | `10` | How far the waves push the picture, in pixels. |
| `wavelength` | number (2..4000) | `120` | The distance from one wave to the next, in pixels. |
| `angle` | number | `90` | The direction the waves travel, in degrees clockwise from up: 90 runs them left to right. |
| `speed` | number (-2000..2000) | `40` | How fast the waves travel, in pixels per second; 0 holds them still. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
