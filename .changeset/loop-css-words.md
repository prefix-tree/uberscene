---
"@uberscene/kit": minor
"@uberscene/sdk": minor
"@uberscene/player": patch
---

Breaking: a loop generator takes CSS's animation words. `{ type: "loop", keys, mode }` is now
`{ type: "loop", keys, direction?, iterationCount? }`. `direction` is `normal` (the default), `reverse`, `alternate` or
`alternateReverse`, as CSS's `animation-direction`; `mode: "repeat"` is `normal` and `mode: "pingpong"` is
`alternate`. `iterationCount` plays that many passes, then holds where the last one ended; left out, the loop goes on
for as long as the element lasts. `mode` is now a schema error that names `direction`, and `uberscene lint --fix`
moves a file: the new `loop-direction` rule finds a loop at any path (a rotation, a box axis, an effect's param, a
camera's value), drops `mode: "repeat"` and writes `mode: "pingpong"` as `direction: "alternate"`. The player plays
each direction and holds after the last pass.
