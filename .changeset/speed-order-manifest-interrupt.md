---
"@uberscene/sdk": patch
"@uberscene/player": patch
"@uberscene/render": patch
---

Five fixes:

- A clip's speed edited while it plays is decoded by its new speed: going from 1x to 8x switches to fetching single
  frames instead of streaming behind, and back again, without a reload.
- Undoing a ripple delete puts the element back between its siblings, not first on its track, in the editor and in
  the saved file.
- An element put after a sibling that is later removed stays where it was put in the editor, as the saved file writes
  it, instead of jumping to the front of its track.
- `uberscene add` and `uberscene matte` read the manifest again just before writing it, and write it whole beside it
  before renaming it over: two runs at once keep both entries, and a crash never leaves half a manifest.
- Ctrl-C or a kill during a CLI export stops it, removes its partial file and closes Chrome and the codec processes,
  then exits 130 (143 for SIGTERM); a second Ctrl-C quits at once. `RenderOptions.ownSignals` lets other callers that
  handle the signals themselves do the same.
