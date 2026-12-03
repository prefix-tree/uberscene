---
editLink: false
---

# `glitch`

Breaks the picture up as a failing digital signal does: bands slide, blocks jump, colours split.

<Example src="previews/effects/glitch" alt="glitch">

<<< @/../examples/showcase/effects/glitch.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `amount` | number (0..1) | `0.5` | How broken the picture is: 0 leaves it as it was, 1 moves the most bands the farthest. |
| `blockSize` | number (1..400) | `16` | How tall each band that slides is, in pixels. |
| `evolution` | number (0..60) | `12` | How often the glitches change, in changes per second; 0 holds one pattern. |
| `seed` | integer (0..∞) | `0` | Picks the pattern; the same seed draws the same glitches. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
