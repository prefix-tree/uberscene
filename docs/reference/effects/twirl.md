---
editLink: false
---

# `twirl`

Turns the middle of the picture about a point, less and less toward the edge of its reach.

<Example src="previews/effects/twirl" alt="twirl">

<<< @/../examples/showcase/effects/twirl.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `angle` | number (-3600..3600) | `120` | How far the picture turns at the centre, in degrees clockwise; negative turns it the other way. |
| `radius` | number (0..4000) | `300` | How far from the centre the twirl reaches, in pixels. |
| `center` | [number, number] | `[0.5,0.5]` | The point the picture turns about, as `[x, y]` fractions of the frame from the top left. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
