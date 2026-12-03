---
editLink: false
---

# `tiles`

Lays the picture out as square tiles with grout between them.

<Example src="previews/effects/tiles" alt="tiles">

<<< @/../examples/showcase/effects/tiles.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `size` | number (1..400) | `24` | How far apart the tiles are, grout included, in pixels. |
| `gap` | number (0..100) | `2` | How wide the grout between tiles is, in pixels. |
| `color` | string | `"#1a1a1a"` | The colour of the grout. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
