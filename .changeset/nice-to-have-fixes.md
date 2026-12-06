---
"@uberscene/player": patch
"@uberscene/render": patch
---

Five small fixes:

- Pressing play on an empty composition now does nothing. Before, it ran the frame loop and the audio timer forever and left the play button on.
- An export no longer stops the whole process when a media file is deleted or moved while it runs. The page's decoder is told that the file failed.
- An asset named like `constructor` or `toString` no longer reads a built-in JavaScript property as a file path.
- A native-encode piece that fails now stops its encoder process right away.
- When the native soundtrack falls back to the page, it stops the native decoders it had started.
