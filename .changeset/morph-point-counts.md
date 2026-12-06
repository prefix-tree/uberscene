---
"@uberscene/kit": minor
"@uberscene/sdk": minor
"@uberscene/player": patch
---

Keys of points with different counts morph instead of jumping: the key with fewer points gains them on its longest
sides, a curved side cut on its curve, so the shape at the key stays as written. A closed outline (a polygon, a path
with `closed`, a mask) may gain points on the side back to its first point too; `blendFor(property, props)` says
which, from the key path's new `closes` mark, and the new `outline` blend moves it. The `morph-point-count` lint is
gone, since such keys no longer jump; give a key `easing: "hold"` to change shape at the next one.
