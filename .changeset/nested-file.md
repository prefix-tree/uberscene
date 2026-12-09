---
"@uberscene/kit": minor
"@uberscene/sdk": minor
"@uberscene/player": minor
"@uberscene/render": minor
---

`<Nested>` places a whole file. Import another file's default export and write `of={Band}`: when the scene returns
a `<Composition>`, it is drawn at its own width, height and frame rate, and fitted into the nested element's `box`
like a clip of that size (`fit`, `transform`, and `transform.crop` for a part of it). `in`, `out` and its length are
in the other file's seconds. A scene that returns tracks is drawn in the outer frame as before.

The new prop `props` is an object the scene is called with, such as the other file's `music` switch. Without it
the scene is called with the nested element's own props, without `of` and `id`, as before.

`of="file:..."` never had a loader. It is now an error that names the fix: import the file's default export and
write `of={Name}`. `nested/extract` refuses a scene that is a whole composition and says why.
