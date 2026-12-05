---
"@uberscene/sdk": patch
"@uberscene/player": patch
"@uberscene/render": patch
---

Six fixes:

- A prop or a title's text edited and then undone is left as the file writes it: a save no longer turns
  `duration={1.50}` into `1.5`, joins text written over several lines, or drops comments in an object value.
- `uberscene add` refuses a file whose name is no asset id (`Interview 1.mp4`) when it adds it, naming an `--id` that
  works, instead of every later export failing on it.
- A title's words, a freeze, and an SVG animation's repeats land on their frame: a 4th word 0.1 s apart, a freeze from
  0.1 s for 0.2 s and a 0.1 s SVG loop no longer come a frame late at frame 9.
- A fast clip, decoded frame by frame, shows the frame asked for when a seek for another time was still running, so a
  paused preview does not keep the old frame after an in point is dragged.
- A freeze moved to another `at` shows the frame at its new time, and a removed freeze's frame is let go.
- The decoded-sound cache keeps its total right when a decode fails after its entry was evicted, so its cap goes on
  working; a sound chunk that arrives after its end no longer leaves nodes connected in the audio graph.
