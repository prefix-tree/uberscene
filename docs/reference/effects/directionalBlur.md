---
editLink: false
---

# `directionalBlur`

Smears the picture along one direction, as fast motion does. For a radial blur, use `zoomBlur`.

<Example src="previews/effects/directionalBlur" alt="directionalBlur">

<<< @/../examples/showcase/effects/directionalBlur.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `angle` | number | `90` | The direction of the streaks, in degrees clockwise from up: 90 smears sideways, 0 up and down. |
| `length` | number (0..1000) | `30` | How long the streaks are, in pixels. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
