---
editLink: false
---

# `posterize`

Cuts each channel's tones into a few flat bands, as a screen print.

<Example src="previews/effects/posterize" alt="posterize">

<<< @/../examples/showcase/effects/posterize.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `levels` | integer (2..256) | `6` | How many levels each channel keeps, black and full included; 256 leaves the picture as it was. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
