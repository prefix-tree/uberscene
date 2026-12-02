---
editLink: false
---

# `kaleidoscope`

Repeats a wedge of the picture around a point, mirrored, as a kaleidoscope does.

<Example src="previews/effects/kaleidoscope" alt="kaleidoscope">

<<< @/../examples/showcase/effects/kaleidoscope.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `segments` | integer (1..64) | `6` | How many wedges the circle is cut into; even counts join all the way round, 1 leaves the picture as it was. |
| `angle` | number | `0` | Where the first wedge starts, in degrees clockwise from up: turning it turns the pattern. |
| `center` | [number, number] | `[0.5,0.5]` | The middle of the pattern, as `[x, y]` fractions of the frame from the top left. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
