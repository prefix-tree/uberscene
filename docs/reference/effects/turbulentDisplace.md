---
editLink: false
---

# `turbulentDisplace`

Pushes the picture about with churning noise, as through water or hot air.

<Example src="previews/effects/turbulentDisplace" alt="turbulentDisplace">

<<< @/../examples/showcase/effects/turbulentDisplace.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Params

Drawn as a shader.

| param | type | default | description |
|---|---|---|---|
| `amplitude` | number (0..500) | `20` | How far the turbulence pushes the picture at most, in pixels. |
| `size` | number (2..2000) | `120` | How big the turbulence's swirls are, in pixels. |
| `evolution` | number (0..10) | `0.5` | How fast the turbulence churns in place, in changes per second; 0 holds it still. |
| `seed` | integer (0..∞) | `0` | Picks the pattern; the same seed draws the same turbulence. |

[All effects and transitions](/reference/effects/) · [Units](/reference/effects/#units)
