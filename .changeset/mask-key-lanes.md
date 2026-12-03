---
"@uberscene/editor": patch
---

The shadcn timeline (`editor-timeline`) shows the keys of a selected element's masks: a lane per keyed value of each
`<Mask>` it holds (`m1 · opacity`, `m1 · points`), under its own lanes. Drag a key to move it, press + to add one at
the playhead, pick one to change its value and easing in the inspector, and press Delete to remove it, as on any
other lane; a mask's keys are written on its element's clock.
