---
editLink: false
---

# `sharpen`

Sharpens the picture's edges and detail, by an unsharp mask.

<Example src="previews/effects/sharpen" alt="sharpen">

<<< @/../examples/showcase/effects/sharpen.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `strength` | number (0..10) | `1` | How much contrast the edges gain, as a multiplier of the detail added; 0 leaves the picture as it was. |
| `radius` | number (0..200) | `2` | How wide the edges it sharpens are, in pixels: the standard deviation of the blur it compares with. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
