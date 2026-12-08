---
editLink: false
---

# `<Slide>`

One page of a `<Slides>`: it starts where the slide before it ends. An element on its tracks with no `start` starts with the slide, and with no `duration` lasts to the slide's end; a `start` is seconds into the slide. Its number is its place among the slides.

## Props

| prop | type | default | required | description |
|---|---|---|---|---|
| `id` | string |  | yes | The slide's name in the file; actions refer to it by this. |
| `duration` | number (> 0) |  |  | How long this slide is, in seconds. Left out, it is as long as its `<Slides>` says. |

Children: `track`. [All elements](/reference/elements/)
