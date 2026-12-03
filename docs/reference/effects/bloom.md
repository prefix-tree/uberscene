---
editLink: false
---

# `bloom`

Spreads the picture's highlights into a soft haze. For a halo around a title or a shape, use `glow`.

<Example src="previews/effects/bloom" alt="bloom">

<<< @/../examples/showcase/effects/bloom.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `threshold` | number (0..1) | `0.6` | The brightness the bloom starts from, 0 to 1: only what is brighter spreads its light. |
| `radius` | number (0..200) | `12` | How far the light spreads, in pixels: the blur's standard deviation. |
| `intensity` | number (0..4) | `1` | How strong the bloom is, as a multiplier; 0 leaves the picture as it was. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
