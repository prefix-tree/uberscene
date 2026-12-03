---
editLink: false
---

# `offset`

Moves the picture, what leaves one edge coming back in at the other.

<Example src="previews/effects/offset" alt="offset">

<<< @/../examples/showcase/effects/offset.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `x` | number (-10000..10000) | `0` | How far the picture moves right, in pixels; negative moves it left. |
| `y` | number (-10000..10000) | `0` | How far the picture moves down, in pixels; negative moves it up. |
| `wrap` | boolean | `true` | Bring what leaves one edge back in at the opposite edge, instead of holding the edge's pixels. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
