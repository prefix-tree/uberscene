---
"@uberscene/kit": minor
"@uberscene/sdk": minor
"@uberscene/player": minor
---

`<Nested>` plays its scene as a source, and can loop it.

- `loop` plays the scene pass after pass, in CSS's animation words. `loop` alone repeats it for as long as the element
  lasts; `loop={{ iterationCount: 3, direction: "alternate" }}` sets how many passes (the element is then that long)
  and which way each plays: `normal`, `reverse`, `alternate` or `alternateReverse`. A 1 s walk cycle with
  `duration={6} loop` plays six times, the same in the preview, the export and the frame cache, and its sound is heard
  on every pass (backward on a backward pass).
- A nested scene is now heard: its sound was never played before.
- `in` and `out` are read, as on a clip. A `<Nested>` with no `duration` now lasts as long as its scene (or `out - in`),
  not 5 s, and a `duration` past the scene's end is an error, as past a file's end, unless it loops.
- The sdk exports `loopedSeconds`, `loopPasses` and `loopOf`, which fold a time into a pass in whole ticks, and
  an element kind can declare a source made for it (`SdkElement.madeSource`). A looped scene cannot be written out
  with `nested/extract`.
