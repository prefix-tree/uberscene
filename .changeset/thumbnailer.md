---
"@uberscene/player": minor
---

`createThumbnailer(media)` makes small pictures of a video or an image at source times, for a timeline: decoded in the
background with mediabunny at a small height, on a grid per zoom so scrolling and small trims reuse them, kept per
asset up to a bound, with requests that leave the view dropped. Its `waveform(asset)` decodes a sound's level per
10 ms once, for media whose manifest entry has no `waveform`.
