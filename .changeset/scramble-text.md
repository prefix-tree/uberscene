---
"@uberscene/kit": minor
"@uberscene/player": minor
"@uberscene/render": patch
---

A title can decode from random glyphs: `animation={{ type: "scramble", in, stagger, step, glyphs, seed }}`. Every
letter flickers through `glyphs`, a new one every `step` seconds (1/15 by default), and letter i settles `in + i ×
stagger` seconds into the title (0.06 s apart by default); spaces never scramble. The glyphs come from the time, the
title's id and the seed, so a still shows what the video shows. Each letter keeps its settled width while it scrambles,
and a glyph wider than its letter is squeezed across to the letter's width, so it never covers the next one; the
settled title is drawn exactly as a plain one. `in` keeps the 0.5 s every title animation defaults to. `glyphs`, `step` and `seed` on another animation are an error
that names them. `<ScrambleText>` in the kit writes the same title from `text`, `settle` and `every`.

`--check-layout` counts the settle in a scramble title's read time and names it in the message. The nature, ocean and
space examples draw their decoding titles as one scramble title each, instead of a title per step, so the checks no
longer report each step. Their settle order skips the space, so the letters after it settle a sixteenth earlier than
the steps did (the nature title is settled on beat 13.5, not 13.75).
