---
editLink: false
---

# `displacementMap`

Moves the picture's pixels by the colours of a map image: glass, water or heat.

<Example src="previews/effects/displacementMap" alt="displacementMap">

<<< @/../examples/showcase/effects/displacementMap.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `src` | string |  | The map, as `"asset:<id>"`: an image in the manifest. Its red moves the picture sideways, its green up and down. |
| `x` | number (-1000..1000) | `20` | How far full red (right) or no red (left) moves the picture, in pixels. |
| `y` | number (-1000..1000) | `20` | How far full green (down) or no green (up) moves the picture, in pixels. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
