---
"@uberscene/player": patch
"@uberscene/editor": patch
---

The shadcn editor moves, scales and turns the selected overlay on the picture: a frame drawn where it is shown (turned, scaled, under the camera and what it follows), dragged inside to move its `box`, by a corner to scale it (Shift: one axis) and by the grip above it to turn it (Shift: by 15°). Each drag is one undoable edit. An Auto-key toggle above the picture (and the K key) makes a drag write a key at the playhead; a value that already has keys is always keyed. Grips that would write a locked or bound value, or one a generator moves, are hidden. New registry item `editor-handles`.

- `@uberscene/player/engine` exports `overlayPlacement(state, id, t)`: where an overlay is drawn at a moment, as the DOM layer draws it (its box size, its matrix, the camera and follow over it, and the frame its box is read in), for a tool that draws over the picture.
