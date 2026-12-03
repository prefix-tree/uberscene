---
editLink: false
---

# `<Mask>`

Shows only a shape of its element, with a feathered edge or inverted. Several on one element join in file order by their `mode`, and a drawn outline, its feather and its opacity take keys.

<Example src="previews/elements/mask" alt="<Mask>">

<<< @/../examples/showcase/docs/mask.tsx

</Example>

The coffee footage is Pixabay videos [209419](https://pixabay.com/videos/id-209419/), [209424](https://pixabay.com/videos/id-209424/), [46989](https://pixabay.com/videos/id-46989/) and [251](https://pixabay.com/videos/id-251/), under the Pixabay Content License. The maker of the machine in the red cup shot has nothing to do with this project.

## Props

| prop | type | default | required | description |
|---|---|---|---|---|
| `id` | string |  | yes | The mask's name. |
| `type` | "shape" \| "drawn" | `"shape"` |  | `shape` for a rectangle, ellipse or polygon; `drawn` for a bezier `path`. |
| `mode` | "add" \| "subtract" \| "intersect" | `"add"` |  | How it joins the masks before it on the element, in file order: `add` unites its area with theirs, `subtract` takes it away, `intersect` keeps only where both are. The area starts empty when the first mask adds, and as the whole element when it subtracts or intersects: a lone `intersect` shows its region, a lone `subtract` the rest. |
| `shape` | { rect } \| { ellipse } \| { polygon } |  |  | The region it shows: `{ rect }`, `{ ellipse }` or `{ polygon }`, as fractions of the element's box from its top left (`{ rect: { x: 0, y: 0, width: 0.5, height: 1 } }` is the left half). It does not take keys: a drawn `path` does. |
| `path` | { points, closed } |  |  | A drawn mask's outline: `{ points, closed }`, its points in pixels; `points` takes keys, so the outline moves. |
| `feather` | number (0..100) \| { at, value, easing }[] \| { type, base, amount, frequency, seed } \| { type, base, speed } \| { type, keys, direction, iterationCount } |  |  | Softens the mask's edge, in pixels, or keys or a generator; left out, 0 (a hard edge). |
| `inverted` | boolean | `false` |  | Shows everything outside the region instead of inside. |
| `opacity` | number (0..1) \| { at, value, easing }[] \| { type, base, amount, frequency, seed } \| { type, base, speed } \| { type, keys, direction, iterationCount } |  |  | How much of the region it lets through: 1 all of it, 0.5 half, 0 none; or keys or a generator. Left out, 1. |

No children. [All elements](/reference/elements/)
