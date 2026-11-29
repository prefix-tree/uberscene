---
"@uberscene/kit": minor
"@uberscene/sdk": minor
"@uberscene/player": minor
---

`loop` on `<Nested>`: `loop` plays its scene again for as long as the element lasts, and `loop={{ mode: "pingpong" }}`
plays it forward then backward. A 1 s walk cycle with `duration={6} loop` plays six times, the same in the preview,
the export and the frame cache. The sdk exports `loopedSeconds` and `loopModeOf`, which fold a time into a pass in whole
ticks. A looped scene cannot be written out with `nested/extract`.
