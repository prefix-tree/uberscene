---
editLink: false
---

# `tiltShift`

Keeps a band of the picture sharp and blurs the rest, so a scene reads as a miniature.

<Example src="previews/effects/tiltShift" alt="tiltShift">

<<< @/../examples/showcase/effects/tiltShift.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `center` | [number, number] | `[0.5,0.5]` | A point the sharp band runs through, as `[x, y]` fractions of the frame from the top left. |
| `width` | number (0..4000) | `80` | How wide the sharp band is, in pixels. |
| `feather` | number (0..4000) | `120` | How far past the band's edge the blur takes to reach full strength, in pixels. |
| `radius` | number (0..200) | `8` | How strong the blur is away from the band, in pixels: the Gaussian's standard deviation. |
| `angle` | number | `0` | How far the band is turned, in degrees clockwise: 0 is level, 90 runs it down the frame. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
