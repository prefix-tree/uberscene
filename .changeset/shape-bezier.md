---
"@uberscene/kit": minor
"@uberscene/player": minor
"@uberscene/sdk": patch
---

Curves on `<Shape>`: a point in `points` may have `handleIn` and `handleOut` (positions in the box's fractions, as a
drawn mask writes them), so a `path` or `polygon` draws bezier curves. `closed` joins a path's last point to its
first. Keys on `points` move the handles with the points, so a curve morphs into another of as many points. A new
lint rule, `morph-point-count`, warns when two keys of a shape's points have different counts, since the shape then
jumps at the key instead of morphing. Points with no handles draw as before.
