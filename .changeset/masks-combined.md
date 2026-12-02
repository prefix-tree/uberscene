---
"@uberscene/kit": minor
"@uberscene/sdk": minor
"@uberscene/player": minor
---

Several masks on one element, and masks that move. Every `<Mask>` on an element now draws, joined in file order by its
new `mode`: `add` (the default) shows what it covers as well, `subtract` hides it, `intersect` keeps only the overlap;
the area starts empty when the first mask adds, and whole when it subtracts or intersects, as in After Effects. A drawn mask's `path.points`, its `feather` and its
`opacity` take keys (and the last two generators): the outline moves point by point as a shape's points do, and the
`morph-point-count` lint warns when two keys differ in count. Key actions reach a mask's values, `mask/update` sets its
`mode`, and the `not-rendered` lint no longer reports a second mask. A mask's `opacity` is now drawn: a mask at 0.5 lets
half of its region through, so a file that set it looks different. The reference now says what the code does: a
`shape` is in fractions of the element's box, a drawn `path` in its pixels.
