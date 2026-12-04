---
"@uberscene/sdk": patch
"@uberscene/player": patch
"@uberscene/render": patch
---

Four fixes:

- Edits under a composition written with an id (`<Composition id="intro">`) are saved: before, a track added there
  was dropped on save as "cannot bake". An element's id written as `` id={`t1`} `` is read too.
- Removing two or more style keys at once, the first among them, no longer cuts the next key in half when the keys are
  spaced or split over lines (`{ size: 64,   color: "red", weight: 700, font }` became `{ ight: 700, font }`).
- Playback that falls behind no longer freezes the preview: a seek that takes longer than a frame (4K, long keyframe
  gaps) is left to land instead of being restarted on every frame.
- An export whose file never yields (`for (;;) {}`) stops with an error naming the stall, and closes Chrome, instead of
  hanging until it is killed.
