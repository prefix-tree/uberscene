---
"@uberscene/kit": minor
"@uberscene/sdk": minor
"@uberscene/player": minor
"@uberscene/render": patch
---

Sound is heard where it was recorded, in the preview and the export alike. An MP3 with a LAME header played 25 ms late; Ogg (Opus or Vorbis) and Vorbis in WebM played 6 to 21 ms early once trimmed or past 30 seconds, and Opus in an MP4 always did. If you nudged a sound to make up for it, take the nudge out.

- `muted` on `<Audio>` and `<Clip>`, and the action `audio/setMuted`: silences one sound and keeps its volume, keys and fades.
- An edit made while the player plays is heard at once. Before, a sound already playing kept its old volume, place or trim until the next seek.
- `<Audio>` of an image or a video with no sound is the error `NO_SOUND`; it played nothing and said nothing. An export warns when a file's sound cannot be decoded.
- A fade in and a fade out that overlap no longer silence the whole sound, and nothing ducks under a muted or hidden track.
