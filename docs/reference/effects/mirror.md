---
editLink: false
---

# `mirror`

Reflects one side of the picture onto the other.

<Example src="previews/effects/mirror" alt="mirror">

<<< @/../examples/showcase/effects/mirror.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `axis` | "vertical" \| "horizontal" | `"vertical"` | Which way the mirror's line runs: `vertical` reflects left and right, `horizontal` top and bottom. |
| `position` | number (0..1) | `0.5` | Where the line sits, as a fraction across the frame (down it, for `horizontal`). |
| `flip` | boolean | `false` | Keep the right (or bottom) side and reflect it, instead of the left (or top). |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
