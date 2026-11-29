---
"@uberscene/player": patch
---

An overlay with a fractional size or place now reaches the edge it is placed on: a black bar 290.333 high on the
bottom of an 880-high frame left the frame's last row a quarter see-through in exports. Chrome paints a box's edges on
whole pixels of its transformed space, so the fraction of an overlay's move is now laid out and only whole pixels go
in its transform; a shape also fills the root Chrome gives it.
