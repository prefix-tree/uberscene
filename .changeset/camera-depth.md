---
"@uberscene/kit": minor
"@uberscene/sdk": minor
"@uberscene/player": minor
"@uberscene/render": patch
---

Tracks under a camera can sit at a depth, for parallax: `<Track id="sky" depth={3}>` inside a `<Camera>`. The camera's `x` and `y` reach the track multiplied by `1 / (1 + depth)` and its `zoom` is pulled toward 1 by the same factor, so a far track (depth 3) moves a quarter as much, and a near one (depth -0.5) twice as much. `rotation` turns every track alike, tracks still draw in file order, and a track with no `depth` moves exactly with the camera: a file written before this renders as it did.

- `depth` must be above -1 and belongs to a track inside a camera; the resolver reports either mistake with the fix.
- A camera's `push` holds each element through its own track's view: a card on a far track gets the longer pan it needs.
- `depthFactor` and `depthView` are exported from `@uberscene/kit/schema`; `ResolvedTrack` and the timeline rows carry `depth`.
- `uberscene inspect` lists a track's depth, and at a moment the camera as it reaches each element on such a track. The layout check's fixes are in that track's own numbers.
- `track/reorder`, `track/duplicate` and `camera/remove` take the `depth` off a track that ends outside the camera, and their undo puts it back (`track/reorder` takes a `depth`, `camera/add` takes `depths`).
