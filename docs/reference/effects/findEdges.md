---
editLink: false
---

# `findEdges`

Keeps only the picture's outlines, light on black or dark on white.

<Example src="previews/effects/findEdges" alt="findEdges">

<<< @/../examples/showcase/effects/findEdges.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `strength` | number (0..10) | `1.5` | How bright the edges are drawn, as a multiplier. |
| `inverted` | boolean | `false` | Draw dark edges on white, as a pencil sketch, instead of light edges on black. |
| `amount` | number (0..1) | `1` | How much of the result to mix in: 0 leaves the picture as it was, 1 is edges alone. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
