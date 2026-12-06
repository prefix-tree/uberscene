---
"@uberscene/kit": minor
"@uberscene/player": minor
---

A shape's outline can be trimmed: `stroke.trim` takes `start` and `end`, fractions of the outline, and `offset`, in
turns round it, each a constant, keys, a generator or a link. Keying `trim.end` from 0 to 1 draws a line on without
measuring its length. An outline is trimmed or dashed, not both, and `trim` takes the place of the `draw` entrance.
