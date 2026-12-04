---
"@uberscene/kit": minor
"@uberscene/graphics": minor
"@uberscene/player": minor
---

Free code can use the manifest's media. `<Three setup>` gets `texture("asset:portrait")`, an image as a three.js
texture; `asset(ref)`, its URL for a loader of your own (a glTF model); and `hold(promise)`, which keeps an export
from capturing until that load is done. Inside a `<Layer>`, `useAssetUrl("asset:portrait")` gives the URL for an
`<img>`, and `useAssetResolver()` the function behind it. An export waits for each, so the first frame has the picture.
