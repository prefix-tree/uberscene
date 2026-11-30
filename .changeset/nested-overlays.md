---
"@uberscene/player": patch
"@uberscene/kit": patch
"@uberscene/editor": patch
---

Overlays inside a nested scene are drawn: a title, shape, SVG, sticker or layer inside `<Nested of={Scene}>` shows
over the scene's footage, where the Nested places it, in the preview and the export. Footage on a higher track draws
over them, and a crop on the Nested now crops its scene. The Nested reference says what stays with the footage: a
mask, feather, vignette, grain, shader effect or shader transition on the Nested applies to its footage, not its
overlays. In the editor, a click on one of them selects the Nested.
