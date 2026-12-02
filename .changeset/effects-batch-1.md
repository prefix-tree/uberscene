---
"@uberscene/kit": minor
"@uberscene/sdk": patch
---

Thirteen new effects. Blurs: `directionalBlur` smears the picture along a line, as fast motion does; `bokehBlur` throws it out of focus as a lens does, its highlights blooming into discs. Distortions, which bend the picture rather than recolour it, on a clip or an `<Adjustment>`: `ripple`, `twirl`, `bulge` (negative pinches), `waveWarp`, `displacementMap` (an image's red and green move each pixel, the first built-in to read an image asset), `mirror` and `kaleidoscope`. Stylizers: `posterize`, `emboss`, `findEdges` and `tiles`. They are shader effects with no CSS fallback, every param keyframes, and each has params at which the player skips it. A `displacementMap` whose `src` names a LUT is an error that says it reads an image. These names are now built in, so a file that declares its own effect under one of them needs to rename it.
