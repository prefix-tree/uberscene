---
"@uberscene/kit": minor
"@uberscene/sdk": minor
"@uberscene/player": minor
"@uberscene/render": minor
"@uberscene/editor": minor
---

Slides, for carousels. `<Slides>` in a composition holds `<Slide id>`s, and each slide holds tracks. A slide is a
stretch of the video (a second, or the `duration` that `<Slides>` or the slide gives), and each starts where the last
ends. What a slide holds is timed to it: with no `start` an element starts with its slide, with no `duration` it
lasts to the slide's end, and a written `start` counts seconds into the slide. An element that ends after its slide
is an error that names the fix. Tracks beside `<Slides>` show on every slide.

- The resolved state lists the slides (`state.slides`: `id`, `number`, `range`) and a track says its `slide`.
  `slideStillTime(slide, rate)` gives the moment to take a slide's still, and `slideOfTrack(state, trackId)` the slide
  a track is in.
- Free code reads its slide with `useSlide()`, or `useLayer().slide`: `{ id, number, count }`.
- Three actions: `slide/add`, `slide/remove` and `slide/reorder`. `track/add` and `track/restore` take a `slide`, and
  the other track actions keep a slide's track in its slide. Actions that place an element take times of the video
  and write a `start` counted from the slide.
- `uberscene inspect` lists the slides, and the rows carry them (`rows.slides`, and `slide` on a track's row).
- The shadcn editor's layers panel lists each slide with its tracks under it.
