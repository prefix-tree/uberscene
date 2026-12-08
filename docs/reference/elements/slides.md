---
editLink: false
---

# `<Slides>`

The pages of a carousel, one after another: each `<Slide>` in it is a stretch of the video, as long as `duration` says, and what a slide holds is timed to it. Tracks written beside it show on every slide. A composition has one, or none.

## Props

| prop | type | default | required | description |
|---|---|---|---|---|
| `id` | string | `"slides"` |  | Its name in the file; actions refer to it by this. Left out, it is `slides`. |
| `duration` | number (> 0) | `1` |  | How long each slide is, in seconds: a slide with no `duration` of its own lasts this long. |

Children: `slide`. [All elements](/reference/elements/)
