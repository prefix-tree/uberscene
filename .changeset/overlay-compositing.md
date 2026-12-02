---
"@uberscene/kit": minor
"@uberscene/player": minor
"@uberscene/sdk": patch
---

Blends, masks, vignette and grain on overlays. A title, shape, SVG, sticker or layer with a `blend` other than `normal`,
a `<Mask>`, a vignette or grain is drawn into the canvas of its track, so it mixes with the footage beneath, is cut by
its mask and is darkened by its vignette as a clip is, in the preview and the export. Its DOM stays, laid out but not
shown, for selection and the layout check. A browser without HTML-in-Canvas draws it as a plain overlay, as before, with
one warning. The `not-rendered` lint no longer reports these.
