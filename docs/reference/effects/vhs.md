---
editLink: false
---

# `vhs`

Plays the picture as a worn tape: smeared colour, wobbling lines, a tracking band and snow.

<Example src="previews/effects/vhs" alt="vhs">

<<< @/../examples/showcase/effects/vhs.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `amount` | number (0..1) | `0.5` | How worn the tape is: how far the lines wobble and the colour smears. 0 leaves both as they were. |
| `tracking` | number (0..1) | `0.5` | How strong the tracking band is, the torn strip that climbs the frame: 0 is none. |
| `noise` | number (0..1) | `0.3` | How much snow and how many dropouts the tape has: 0 is none. |
| `seed` | integer (0..∞) | `0` | Picks the pattern; the same seed draws the same wear. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
