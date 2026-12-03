---
editLink: false
---

# `polarCoordinates`

Wraps the picture round the frame's centre, or unwraps a circle into a strip.

<Example src="previews/effects/polarCoordinates" alt="polarCoordinates">

<<< @/../examples/showcase/effects/polarCoordinates.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `direction` | "toPolar" \| "toRect" | `"toPolar"` | Which way to convert: `toPolar` wraps the picture round the centre, `toRect` unwraps a circle into a strip. |
| `amount` | number (0..1) | `1` | How far the conversion goes: 0 leaves the picture as it was, 1 is the full conversion. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
