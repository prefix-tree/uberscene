---
"@uberscene/player": minor
"@uberscene/kit": patch
"@uberscene/render": patch
"@uberscene/editor": patch
---

The preview draws `<Composition motionBlur>`, so a fast move is judged on the picture the export makes. Paused (after
a seek or an edit), the player draws the frame with all of the file's samples, with the export's own code
(`blurredFrame` in `@uberscene/player/engine`, which the export page now calls), so it is the exported frame; the
sharp frame shows until it is ready, and any seek, play or edit takes it away at once. This needs HTML-in-Canvas, as
the export does; elsewhere the paused preview stays sharp and says so once. Playing, the canvas averages up to 3
moments of each frame itself, reusing the footage frames already decoded: footage and the overlays drawn into the
canvas blur, other overlays stay sharp until a pause.

`previewMotionBlur` (on `<Player>` and `PlayerCore`, default true) turns it off for speed; the editor's transport has
a toggle for it. The export's frames are unchanged.
