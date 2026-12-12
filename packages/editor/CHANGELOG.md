# @uberscene/editor

## 0.8.0

### Minor Changes

- e16c41d: Slides, for carousels. `<Slides>` in a composition holds `<Slide id>`s, and each slide holds tracks. A slide is a
  stretch of the video (a second, or the `duration` that `<Slides>` or the slide gives), and each starts where the last
  ends. What a slide holds is timed to it: with no `start` an element starts with its slide, with no `duration` it
  lasts to the slide's end, and a written `start` counts seconds into the slide. An element that ends after its slide
  is an error that names the fix. Tracks beside `<Slides>` show on every slide.
  
  - The resolved state lists the slides (`state.slides`: `id`, `number`, `range`) and a track says its `slide`.
    `slideStillTime(slide, rate)` gives the moment to take a slide's still, and `slideOfTrack(state, trackId)` the slide
    a track is in.
  - Free code reads its slide with `useSlide()`, or `useLayer().slide`: `{ id, number, count }`.
  - Three actions: `slide/add`, `slide/remove` and `slide/reorder`. `track/add` and `track/restore` take a `slide`, and
    the other track actions keep a slide's track in its slide. Actions that place an element take times of the video
    and write a `start` counted from the slide.
  - `uberscene inspect` lists the slides, and the rows carry them (`rows.slides`, and `slide` on a track's row).
  - The shadcn editor's layers panel lists each slide with its tracks under it.

### Patch Changes

- Updated dependencies [77058d6]
- Updated dependencies [bfe538d]
- Updated dependencies [b4b6c0e]
- Updated dependencies [e16c41d]
  - @uberscene/sdk@0.8.0
  - @uberscene/player@0.8.0

## 0.7.0

### Patch Changes

- 163763b: The shadcn timeline (`editor-timeline`) shows a filmstrip on video and image bars, of the stretch each plays (its in,
  out, speed and reverse), and a waveform on bars with sound, drawn on one canvas per row behind the bars, for the part
  in view.
- 5ea445c: A camera can make room by itself: `<Camera id="cam" push={{ on: ["card-a", "card-b"] }}>`. As each element in `on` starts, the view moves as little as it can to hold it with everything else on the camera's tracks that is on screen then (or only what `keep` names): it pans the shortest way, and pulls back only when all of it cannot fit. `margin`, `duration` and `easing` tune it. The moves are worked out each time the file is read, so a card that moves takes the camera's move with it; `x`, `y` and `zoom` beside a push are numbers, where the view starts.
  
  - New actions `camera/setPush` and `camera/bakePush`; the second writes the moves as keys on `x`, `y` and `zoom` and removes the push, for changing them by hand. The key actions refuse those three paths on a pushed camera and say so.
  - The box placement rule (`placeBox`, `fitRect`, `placeAxis`) now lives in `@uberscene/kit/schema`; the player uses it from there.
  - The shadcn editor's inspector offers "Turn its moves into keys" on a pushed camera.
- 19c1a11: A `<Camera>` moves the tracks written inside it as one: `<Camera id="cam" x={…} zoom={…}><Track>…</Track></Camera>`. `x` and `y` say where the view has moved in pixels, `zoom` how close it is about the frame's centre, `rotation` how far it is turned; each is a number, or keys on the video's clock. Footage, titles, shapes, layers and nested sequences on those tracks move, zoom and turn together, each keeping its own place and entrance; tracks outside the camera, captions and the background stay fixed to the screen, and tracks still draw in the order the file writes them. A file without a camera draws as before, and a composition has at most one.
  
  - The layout check measures after the camera and gives its fix in the element's own numbers; `inspect` gives the camera's values at a moment and marks the elements under it; timeline rows say which tracks the camera holds.
  - New actions `camera/add`, `camera/update` and `camera/remove`; the key actions take a camera's `x`, `y`, `zoom` and `rotation`.
  - `track/add`, `track/reorder`, `track/duplicate` and `track/restore` count a camera's tracks in the camera's place, and take `camera: true | false` to decide at its edge. In a file without a camera their positions mean what they did.
  - The shadcn editor lists the camera in the layers panel and edits its values in the inspector.
- a962380: The shadcn editor moves, scales and turns the selected overlay on the picture: a frame drawn where it is shown (turned, scaled, under the camera and what it follows), dragged inside to move its `box`, by a corner to scale it (Shift: one axis) and by the grip above it to turn it (Shift: by 15°). Each drag is one undoable edit. An Auto-key toggle above the picture (and the K key) makes a drag write a key at the playhead; a value that already has keys is always keyed. Grips that would write a locked or bound value, or one a generator moves, are hidden. New registry item `editor-handles`.
  
  - `@uberscene/player/engine` exports `overlayPlacement(state, id, t)`: where an overlay is drawn at a moment, as the DOM layer draws it (its box size, its matrix, the camera and follow over it, and the frame its box is read in), for a tool that draws over the picture.
- 7e3c8c1: A title and a shape each have a folder of their own in every package, and the packages are typed against them.
  
  `@uberscene/kit/schema` exports `KitElement` (what the kit says of one kind: its schema, its row in the kind table, a
  sample), `KIT_ELEMENTS` (the kinds that have a folder, by kind), `MigratedKind`, `isMigratedKind`, `kitElement`, and
  `PlaneOf`. It also exports `TITLE_LOOK_KEYS` (the fields of a title's look), `shapeSize` and `SHAPE_SIZE` (the size a
  shape draws at when it writes none) and `PLACED_KEY_PATHS`.
  
  `@uberscene/sdk` exports `SdkElement`, `SDK_ELEMENTS`, `sdkElement` and `restSizeOf`. A placement of a title holds its
  words: `placement.text` and `placement.runs` (typed as required on `PlacedTitle`, listed in `PlacementFacts`), so
  tools read them from the placement in place of the file's tree. An inspect row's `text` and the editor's text field
  read them there.
  
  No file is written differently, and nothing is drawn differently.
- d6009d9: Times worked out by adding and subtracting seconds now land on the frame they mean. A sequence sums lengths in seconds, so 0.1 + 0.2 is 0.30000000000000004, and 0.4 minus that is 0.09999999999999998: a key, freeze, follower, step or word at 0.1 s into an element came a frame late, and a loop restarted a frame late. The time since an element started is now counted in ticks (`elapsedSeconds`), as are `stepAt`, `progress` and `loop` generators. Also fixed:
  
  - `duration={{ until }}` and generated caption words no longer round to the ms, which made them outlive a clip that ends off the ms grid (121 frames at 24 fps) by a frame and could add a frame to the export.
  - A transition as long as a clip whose length is a difference of seconds (in 1.1, out 1.3, a 0.2 s transition) is no longer refused, in the file or by `transition/add`.
  - Split, trim, move and the other edits write times without float noise, and a frame-exact time stays exact (`tidySeconds`): from 10 s up, twelve significant digits moved a split a frame late. Splitting no longer puts a key or freeze that sits right at the cut on the wrong half.
  - A partial export (`--from`, `--to`) starts and ends its sound on the frames it draws; the mixer no longer leaves out the sample at a cut; `inspect --at` and `look` describe the frame they name; `--still` picks the nearest frame, as `look` does, and never one past the end.
  - `inspect` frame numbers are the first frame that shows an element, word or cut.
  - Reverse playback no longer shows a frame twice when the container's timestamps are rounded to the ms.
  - The editor's arrow-key nudge and timeline drag put a clip on its frame's exact start.
- fcf8638: The shadcn editor's timeline shows the selected element's keys: a lane per keyed value, a diamond per key. Drag a key to move it, press + to add one at the playhead holding the value there, pick one to change its value and easing in the inspector, and Delete to remove it. "Key a value" starts a lane on a value with no keys yet. A value a generator moves shows as a marked lane, its params edited in the inspector. Each is one undoable edit written into the file. The editor package itself is unchanged; take the new parts with `npx shadcn add https://uberscene.prefixtree.xyz/r/editor.json`.
- 4053ff3: The shadcn timeline (`editor-timeline`) shows the keys of a selected element's masks: a lane per keyed value of each
  `<Mask>` it holds (`m1 · opacity`, `m1 · points`), under its own lanes. Drag a key to move it, press + to add one at
  the playhead, pick one to change its value and easing in the inspector, and press Delete to remove it, as on any
  other lane; a mask's keys are written on its element's clock.
- 275fc45: Overlays inside a nested scene are drawn: a title, shape, SVG, sticker or layer inside `<Nested of={Scene}>` shows
  over the scene's footage, where the Nested places it, in the preview and the export. Footage on a higher track draws
  over them, and a crop on the Nested now crops its scene. The Nested reference says what stays with the footage: a
  mask, feather, vignette, grain, shader effect or shader transition on the Nested applies to its footage, not its
  overlays. In the editor, a click on one of them selects the Nested.
- 7e3c8c1: An SVG, a sticker, a layer and an adjustment each have a folder of their own in every package, as a title and a
  shape do.
  
  `@uberscene/kit/schema` exports `schemaFor(kind, props)`: the schema an element as written is checked against, which
  for a `<Three>` or `<Motion>` layer is its engine's. `ENGINE_SCHEMAS` stays and is deprecated for it. It also exports
  `keepsInterior(kind)` (whether a kind's children are free code and not elements: a layer's), and the element types
  `SvgElement`, `StickerElement`, `LayerElement` and `AdjustmentElement`. A `KitElement` may say `variants` (the schemas
  of a kind that more than one tag writes), `interior` and `sampleBeneath`.
  
  `@uberscene/sdk`: an `SdkElement` may say `cannotBeFollowed`, which is where "an SVG read from a file can't be
  followed yet" now comes from.
  
  No file is written differently, and nothing is drawn differently.
- 25b422b: The player, render and the editor read a placement's time through its tick `range` (decision 0044, phase 4). Whether an element shows at a time, where a transition is, an element's own clock for keys, animations and effects, and the audio windows are all worked out from exact ticks, not from float seconds. The sdk exports the helpers they use, for your own code on placements: `startTicks`, `endTicks`, `lengthTicks`, `startSeconds`, `endSeconds`, `lengthSeconds` and `secondsSinceStart`. Use them instead of a placement's deprecated `start`, `end` and `duration`, which go away in a later release. `trimValue` takes a placement or an inspect row. The editor's inspector and nudge read these helpers too (re-add the `editor` registry item to pick that up).
- e9095c0: The preview draws `<Composition motionBlur>`, so a fast move is judged on the picture the export makes. Paused (after
  a seek or an edit), the player draws the frame with all of the file's samples, with the export's own code
  (`blurredFrame` in `@uberscene/player/engine`, which the export page now calls), so it is the exported frame; the
  sharp frame shows until it is ready, and any seek, play or edit takes it away at once. This needs HTML-in-Canvas, as
  the export does; elsewhere the paused preview stays sharp and says so once. Playing, the canvas averages up to 3
  moments of each frame itself, reusing the footage frames already decoded: footage and the overlays drawn into the
  canvas blur, other overlays stay sharp until a pause.
  
  `previewMotionBlur` (on `<Player>` and `PlayerCore`, default true) turns it off for speed; the editor's transport has
  a toggle for it. The export's frames are unchanged.
- Updated dependencies [3647965]
- Updated dependencies [3647965]
- Updated dependencies [018a6c6]
- Updated dependencies [018a6c6]
- Updated dependencies [3647965]
- Updated dependencies [1c0cc34]
- Updated dependencies [5ea445c]
- Updated dependencies [19c1a11]
- Updated dependencies [a962380]
- Updated dependencies [e636352]
- Updated dependencies [7e3c8c1]
- Updated dependencies [7e3c8c1]
- Updated dependencies [7e3c8c1]
- Updated dependencies [e636352]
- Updated dependencies [a2f8872]
- Updated dependencies [a777595]
- Updated dependencies [d32aad3]
- Updated dependencies [c3b2c68]
- Updated dependencies [7e3c8c1]
- Updated dependencies [7e3c8c1]
- Updated dependencies [d6009d9]
- Updated dependencies [f87a2f0]
- Updated dependencies [183e12d]
- Updated dependencies [18a3247]
- Updated dependencies [5f56978]
- Updated dependencies [4e51947]
- Updated dependencies [7e3c8c1]
- Updated dependencies [5997681]
- Updated dependencies [ef0f4d9]
- Updated dependencies [7e3c8c1]
- Updated dependencies [9ae6437]
- Updated dependencies [be3e686]
- Updated dependencies [8c25751]
- Updated dependencies [275fc45]
- Updated dependencies [615f15e]
- Updated dependencies [5997681]
- Updated dependencies [44e35b1]
- Updated dependencies [7e3c8c1]
- Updated dependencies [3647965]
- Updated dependencies [7e3c8c1]
- Updated dependencies [47cdf46]
- Updated dependencies [600c63e]
- Updated dependencies [25b422b]
- Updated dependencies [e9095c0]
- Updated dependencies [7e3c8c1]
- Updated dependencies [7e3c8c1]
- Updated dependencies [7b4efeb]
- Updated dependencies [b3efb1e]
- Updated dependencies [7e3c8c1]
- Updated dependencies [7e3c8c1]
- Updated dependencies [c0af379]
- Updated dependencies [a6d3e2b]
- Updated dependencies [7cca155]
- Updated dependencies [61a4901]
- Updated dependencies [7e3c8c1]
- Updated dependencies [aea55a7]
- Updated dependencies [ba41a3a]
- Updated dependencies [84d9a6c]
- Updated dependencies [dab06da]
- Updated dependencies [7e3c8c1]
- Updated dependencies [8765f82]
- Updated dependencies [8e50c29]
- Updated dependencies [bb5cdbc]
- Updated dependencies [dc57ddf]
- Updated dependencies [0e76c23]
- Updated dependencies [163763b]
- Updated dependencies [0aa03bc]
- Updated dependencies [278300a]
- Updated dependencies [3647965]
- Updated dependencies [fd824b2]
- Updated dependencies [53dd4bc]
- Updated dependencies [5997681]
- Updated dependencies [6c64111]
- Updated dependencies [7e3c8c1]
- Updated dependencies [217f15c]
- Updated dependencies [2658022]
- Updated dependencies [7b13bb0]
  - @uberscene/sdk@0.7.0
  - @uberscene/player@0.7.0

## 0.6.1

### Patch Changes

- The first 0.6 on npm. 0.6.0 was tagged but never published: its GitHub release was published before the native codecs were attached, and the repository's releases cannot be changed once published. 0.6.1 holds everything 0.6.0 lists, with its codecs attached; the release is now kept a draft until its packages are staged.
- Updated dependencies
  - @uberscene/sdk@0.6.1
  - @uberscene/player@0.6.1

## 0.6.0

### Minor Changes

- b80a44b: New package `@uberscene/editor`: editor parts that share one player and can sit anywhere in a page:
  `<Editor.Root>`, `<Editor.Preview>`, `<Editor.Controls>`, `<Editor.Layers>` and `<Editor.Timeline>`, with
  `useSelection()` and `useEdit()` for undoable edits through the sdk's `Executor`. The player splits `<Player>` into
  `<PlayerProvider>` (the core) and `<PlayerView>` (the picture); `<Player>` is unchanged.

### Patch Changes

- 6e711ad: The shadcn editor's Source tab shows why the edits could not be written when the fold fails, instead of the error
  taking the whole editor down.
- 208c96c: A shadcn editor built on these parts: `npx shadcn add https://uberscene.prefixtree.xyz/r/editor.json` copies a whole
  editor into your app (layers, transport, a schema-driven inspector, a timeline you drag to move and trim, and the file
  with every edit written in), each part also its own registry item. The parts themselves are unchanged.
- 472246e: The shadcn editor's arrow and Delete shortcuts no longer fire while a tab, resize handle, list or toggle has focus.
- e410297: `trimValue(item, at)` gives the value `clip/trim` takes for an edge moved to timeline time `at`: the edge's time in the
  source file for footage, at the clip's speed, and `at` itself for anything else. The shadcn editor's inspector typed a
  duration as a timeline time even for footage, so a clip starting at 10 with `in={2}` given a duration of 3 became 11 s
  long; its Duration field and the timeline's edge drags now both go through `trimValue`.
- Updated dependencies [c8d956f]
- Updated dependencies [9cfd718]
- Updated dependencies [cf23cb8]
- Updated dependencies [e410297]
- Updated dependencies [208c96c]
- Updated dependencies [b80a44b]
- Updated dependencies [fa69b88]
- Updated dependencies [6e711ad]
- Updated dependencies [f654ff7]
- Updated dependencies [974c884]
- Updated dependencies [71e136e]
- Updated dependencies [261d5b6]
- Updated dependencies [3796367]
- Updated dependencies [3796367]
- Updated dependencies [2daa802]
- Updated dependencies [3e4e7c5]
- Updated dependencies [23f68a7]
- Updated dependencies [49ed5eb]
- Updated dependencies [7dee501]
- Updated dependencies [23f68a7]
- Updated dependencies [472246e]
- Updated dependencies [472246e]
- Updated dependencies [f81b912]
- Updated dependencies [45aabbd]
- Updated dependencies [6e711ad]
- Updated dependencies [41f2ced]
- Updated dependencies [e410297]
  - @uberscene/sdk@0.6.0
  - @uberscene/player@0.6.0
