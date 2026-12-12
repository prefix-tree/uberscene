# @uberscene/sdk

## 0.8.0

### Minor Changes

- 77058d6: `<Nested>` places a whole file. Import another file's default export and write `of={Band}`: when the scene returns
  a `<Composition>`, it is drawn at its own width, height and frame rate, and fitted into the nested element's `box`
  like a clip of that size (`fit`, `transform`, and `transform.crop` for a part of it). `in`, `out` and its length are
  in the other file's seconds. A scene that returns tracks is drawn in the outer frame as before.
  
  The new prop `props` is an object the scene is called with, such as the other file's `music` switch. Without it
  the scene is called with the nested element's own props, without `of` and `id`, as before.
  
  `of="file:..."` never had a loader. It is now an error that names the fix: import the file's default export and
  write `of={Name}`. `nested/extract` refuses a scene that is a whole composition and says why.
- b4b6c0e: Elements written once in a `.map` over a list the file declares at the top as `const LIST = [ … ] as const` are now
  elements the editor edits. Each entry is a literal object, and the element's id is read from a field of the entry
  (`id={shot.id}`, or a template literal of fields). The source index gives each entry a site of its own under that id.
  An edit to a prop that reads the entry (`in={shot.at}`) writes that entry of the list. Any other edit writes the map
  out as one element per entry first, then makes the edit there. The new `source/unroll` action does that on purpose.
  `literal-ids` now warns about any other `.map` in the default export that makes elements, and says what it lacks;
  `unique-ids` checks the ids the entries give.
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
- Updated dependencies [e16c41d]
  - @uberscene/kit@0.8.0

## 0.7.0

### Minor Changes

- 3647965: `uberscene add` measures anything with sound: its `waveform` (peak and RMS per 10 ms) and, for a sound file, its
  `onset` (where it first reaches half its loudest). WAV is decoded in Node; AAC, Opus and MP3 are read with ffmpeg when
  it is on the PATH, and left unmeasured with a warning when it is not. `--no-waveform` skips it.
- 3647965: `<Audio align="onset">` places a sound by its attack: its start moves earlier by the time to the onset `uberscene add`
  measured, so a hit with a quiet lead-in lands on the frame (`NO_ONSET` when the onset is not measured). The sync check
  also lists each sound on an `effects` track against its nearest cut, and reports one a few frames off it
  (`sound-off-cut`), with the fix.
- 018a6c6: Cut on the beat: `beat:N` is a time reference like `word:N`. `uberscene add song.mp3` finds the beats and tempo of a sound file with no transcript (`--beats` for a video's sound, `--no-beats` for none, `--bpm 120 --first-beat 0.3` for a grid), writes them into the manifest, and a clip, title or sound then starts on one with `anchor="song" at="beat:16"`, or trims the music with `in="beat:0" out="beat:63.end"`. It follows the music through every trim. `inspect` and `look` take `song@beat:16` as a moment.
- 1c0cc34: Tracks under a camera can sit at a depth, for parallax: `<Track id="sky" depth={3}>` inside a `<Camera>`. The camera's `x` and `y` reach the track multiplied by `1 / (1 + depth)` and its `zoom` is pulled toward 1 by the same factor, so a far track (depth 3) moves a quarter as much, and a near one (depth -0.5) twice as much. `rotation` turns every track alike, tracks still draw in file order, and a track with no `depth` moves exactly with the camera: a file written before this renders as it did.
  
  - `depth` must be above -1 and belongs to a track inside a camera; the resolver reports either mistake with the fix.
  - A camera's `push` holds each element through its own track's view: a card on a far track gets the longer pan it needs.
  - `depthFactor` and `depthView` are exported from `@uberscene/kit/schema`; `ResolvedTrack` and the timeline rows carry `depth`.
  - `uberscene inspect` lists a track's depth, and at a moment the camera as it reaches each element on such a track. The layout check's fixes are in that track's own numbers.
  - `track/reorder`, `track/duplicate` and `camera/remove` take the `depth` off a track that ends outside the camera, and their undo puts it back (`track/reorder` takes a `depth`, `camera/add` takes `depths`).
- 5ea445c: A camera can make room by itself: `<Camera id="cam" push={{ on: ["card-a", "card-b"] }}>`. As each element in `on` starts, the view moves as little as it can to hold it with everything else on the camera's tracks that is on screen then (or only what `keep` names): it pans the shortest way, and pulls back only when all of it cannot fit. `margin`, `duration` and `easing` tune it. The moves are worked out each time the file is read, so a card that moves takes the camera's move with it; `x`, `y` and `zoom` beside a push are numbers, where the view starts.
  
  - New actions `camera/setPush` and `camera/bakePush`; the second writes the moves as keys on `x`, `y` and `zoom` and removes the push, for changing them by hand. The key actions refuse those three paths on a pushed camera and say so.
  - The box placement rule (`placeBox`, `fitRect`, `placeAxis`) now lives in `@uberscene/kit/schema`; the player uses it from there.
  - The shadcn editor's inspector offers "Turn its moves into keys" on a pushed camera.
- 19c1a11: A `<Camera>` moves the tracks written inside it as one: `<Camera id="cam" x={…} zoom={…}><Track>…</Track></Camera>`. `x` and `y` say where the view has moved in pixels, `zoom` how close it is about the frame's centre, `rotation` how far it is turned; each is a number, or keys on the video's clock. Footage, titles, shapes, layers and nested sequences on those tracks move, zoom and turn together, each keeping its own place and entrance; tracks outside the camera, captions and the background stay fixed to the screen, and tracks still draw in the order the file writes them. A file without a camera draws as before, and a composition has at most one.
  
  - The layout check measures after the camera and gives its fix in the element's own numbers; `inspect` gives the camera's values at a moment and marks the elements under it; timeline rows say which tracks the camera holds.
  - New actions `camera/add`, `camera/update` and `camera/remove`; the key actions take a camera's `x`, `y`, `zoom` and `rotation`.
  - `track/add`, `track/reorder`, `track/duplicate` and `track/restore` count a camera's tracks in the camera's place, and take `camera: true | false` to decide at its edge. In a file without a camera their positions mean what they did.
  - The shadcn editor lists the camera in the layers panel and edits its values in the inspector.
- a777595: `cutout` on a `<Clip>` cuts the subject out of its background with a matte: a greyscale video of the same frames, white where the subject is, named on the footage's manifest entry (`"matte": "talk.matte"`). Where the matte is black the clip is transparent, so what is under it shows, the same in the preview and the export. The matte follows the clip's trims, speed, freezes, crop and box, and the cut is made before `effects`. `{ shrink, feather }` pulls the edge in and softens it. A cutout with no matte is an error that says how to add one, and `uberscene lint` reports it as `cutout-without-matte`. Export caches key on the matte too.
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
- f87a2f0: An overlay can move with another one: `<Shape id="hand" follow="arm" ... />`. Titles, shapes, SVG, stickers and layers take `follow`, and any of them can be followed. The follower's `box` is then read in that element's box (pixels from its top left, centred in it when `x` or `y` is left out), and that element's place, rotation, scale and `enter`/`exit` carry it, up the chain. Opacity, crop and corner rounding stay the follower's own. An element places its followers even outside its own start and duration: before it, where its entrance leaves it; after it, where it stood before its exit.
  
  - The resolver names a `follow` that does not exist, one that is not an overlay, an SVG read from a file (its size is only known once drawn), two elements on different sides of a `<Camera>`, and a circle of follows (every element in it).
  - Removing an element others follow hands them to what it followed, or to none, in the same undoable edit, with their numbers written again so they stay where they were drawn.
  - A camera `push` makes room for a following element where it really stands.
  - `uberscene inspect` says what an element follows and where it lands, and its rows carry `follow`; the layout check measures after the chain and gives its fix in the follower's own numbers; the frame cache redraws a follower when only what it follows changed.
  - Every overlay takes its size from one place (`overlaySize`), so where it is placed and how it is drawn agree; `spacesAt` and `spaceOf` (the frame and matrix an overlay is placed in) are exported from `@uberscene/player/engine`.
- 183e12d: A value can be computed instead of keyed: in place of a number or a list of keys, a generator. `{ type: "wiggle", amount: 2, frequency: 0.6 }` adds a smooth, seeded wobble; `{ type: "drift", speed: 0.06 }` adds a steady change; both go over an optional `base` (a number or keys), so a wobble sits on top of a keyed move. `{ type: "loop", keys, mode }` plays a key list again, or back and forth. Generators work on everything keys can move in `transform` and `box`, on numeric effect params and on a camera's values (on a pushed camera, on top of the push); not on `speed`, `volume` or `pan`. A frame is the same in the preview, the export and from the cache.
  
  - New action `generator/set` writes a generator at a path or takes it off; the number or keys there become its `base`. The key actions work on the keys under a generator.
  - Timeline rows list generators (`generators`).
  - `@uberscene/kit/schema` exports `generatedValue`, `smoothNoise`, `isGenerator` and `GENERATOR_TYPES`.
- 7e3c8c1: The paths a key may sit at are one table per kind: `keyPathsOf(kind)` and `keyPathOf(kind, path)` in
  `@uberscene/kit/schema`, with `KeyPath` saying how each value moves and what stays written. The key actions
  (`key/add`, `key/setAll`, `generator/set`) now refuse a path the element's kind does not have, such as `volume` or
  `speed` on a title, where they used to write keys that nothing read. The error names the paths the kind takes.
- ef0f4d9: Breaking: a loop generator takes CSS's animation words. `{ type: "loop", keys, mode }` is now
  `{ type: "loop", keys, direction?, iterationCount? }`. `direction` is `normal` (the default), `reverse`, `alternate` or
  `alternateReverse`, as CSS's `animation-direction`; `mode: "repeat"` is `normal` and `mode: "pingpong"` is
  `alternate`. `iterationCount` plays that many passes, then holds where the last one ended; left out, the loop goes on
  for as long as the element lasts. `mode` is now a schema error that names `direction`, and `uberscene lint --fix`
  moves a file: the new `loop-direction` rule finds a loop at any path (a rotation, a box axis, an effect's param, a
  camera's value), drops `mode: "repeat"` and writes `mode: "pingpong"` as `direction: "alternate"`. The player plays
  each direction and holds after the last pass.
- 9ae6437: Several masks on one element, and masks that move. Every `<Mask>` on an element now draws, joined in file order by its
  new `mode`: `add` (the default) shows what it covers as well, `subtract` hides it, `intersect` keeps only the overlap;
  the area starts empty when the first mask adds, and whole when it subtracts or intersects, as in After Effects. A drawn mask's `path.points`, its `feather` and its
  `opacity` take keys (and the last two generators): the outline moves point by point as a shape's points do, and the
  `morph-point-count` lint warns when two keys differ in count. Key actions reach a mask's values, `mask/update` sets its
  `mode`, and the `not-rendered` lint no longer reports a second mask. A mask's `opacity` is now drawn: a mask at 0.5 lets
  half of its region through, so a file that set it looks different. The reference now says what the code does: a
  `shape` is in fractions of the element's box, a drawn `path` in its pixels.
- be3e686: Keys of points with different counts morph instead of jumping: the key with fewer points gains them on its longest
  sides, a curved side cut on its curve, so the shape at the key stays as written. A closed outline (a polygon, a path
  with `closed`, a mask) may gain points on the side back to its first point too; `blendFor(property, props)` says
  which, from the key path's new `closes` mark, and the new `outline` blend moves it. The `morph-point-count` lint is
  gone, since such keys no longer jump; give a key `easing: "hold"` to change shape at the next one.
- 8c25751: `<Nested>` plays its scene as a source, and can loop it.
  
  - `loop` plays the scene pass after pass, in CSS's animation words. `loop` alone repeats it for as long as the element
    lasts; `loop={{ iterationCount: 3, direction: "alternate" }}` sets how many passes (the element is then that long)
    and which way each plays: `normal`, `reverse`, `alternate` or `alternateReverse`. A 1 s walk cycle with
    `duration={6} loop` plays six times, the same in the preview, the export and the frame cache, and its sound is heard
    on every pass (backward on a backward pass).
  - A nested scene is now heard: its sound was never played before.
  - `in` and `out` are read, as on a clip. A `<Nested>` with no `duration` now lasts as long as its scene (or `out - in`),
    not 5 s, and a `duration` past the scene's end is an error, as past a file's end, unless it loops.
  - The sdk exports `loopedSeconds`, `loopPasses` and `loopOf`, which fold a time into a pass in whole ticks, and
    an element kind can declare a source made for it (`SdkElement.madeSource`). A looped scene cannot be written out
    with `nested/extract`.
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
- 7e3c8c1: A placement says whether its props parsed: `Placement.parsed`. When it is true, `props` are what the kind's schema
  parsed, every prop of its type and every default filled.
  
  What the schema refuses is still reported and left out, now as narrowly as the rest allows. A refused key inside an
  object prop goes alone, so `style={{ size: -1, color: "#f00" }}` keeps its colour and takes the default size; before,
  the whole element fell back to its props as written. If the object does not parse without that key, the whole prop is
  left out, as a refused prop of the element itself always was.
  
  An element that still does not parse (a prop it cannot do without is missing or wrong, such as a `<Sticker>` with no
  `src`) has `parsed: false` and its props as written. It keeps its place on the timeline, its row and its errors, and
  it is no longer drawn or played: before, the player drew what it could from the written props. Only files that
  already had a `SCHEMA` error on such an element change.
- 47cdf46: A placement's times are only its `range` now (decision 0045, step 4): the deprecated `start`, `end` and `duration`
  seconds are gone from `Placement`. Read `p.range.start`, `p.range.end` and `p.range.duration`, which are exact `Time`s,
  and turn one into seconds with `toSeconds()` only to show or write it; `startSeconds(p)`, `endSeconds(p)` and
  `lengthSeconds(p)` do the same. A placement's `source` keeps its `in` and `out` seconds beside its `range`, and
  `composition.duration` stays beside `composition.length`.
- 600c63e: The resolver places in ticks (decision 0044, phase 2). Every `Placement` has `range: TimeRange`, its start and length as whole ticks, and a clip's or audio's `source` has `range` too; `ResolvedState.composition` has `length` in ticks. A sequence's cuts are sums of whole numbers, so they no longer drift: the third of three clips of 0.1, 0.2 and 0.3 s starts at exactly 0.3 s. `start`, `end` and `duration` (and the composition's `duration`) are still there, derived from the ticks, and are deprecated: read `range`. A transition's length is checked against its clips exactly, without a slack. The new `PlacementSource` type names a placement's source.
- 25b422b: The player, render and the editor read a placement's time through its tick `range` (decision 0044, phase 4). Whether an element shows at a time, where a transition is, an element's own clock for keys, animations and effects, and the audio windows are all worked out from exact ticks, not from float seconds. The sdk exports the helpers they use, for your own code on placements: `startTicks`, `endTicks`, `lengthTicks`, `startSeconds`, `endSeconds`, `lengthSeconds` and `secondsSinceStart`. Use them instead of a placement's deprecated `start`, `end` and `duration`, which go away in a later release. `trimValue` takes a placement or an inspect row. The editor's inspector and nudge read these helpers too (re-add the `editor` registry item to pick that up).
- 7e3c8c1: A number that can change over time can be linked to another element's:
  `transform={{ rotation: { link: "logo.transform.rotation", scale: 2, offset: 10, delay: 0.25 } }}` is the logo's
  rotation at the same moment of the video, times `scale`, plus `offset`, `delay` seconds late. A link reads whatever
  is written there (a number, keys, a wiggle, a drift, a loop, another link), on `transform`, `box.x` and `box.y`, a
  shape's own numbers, a camera's values, a sound's `volume` and `pan`, and an effect's numeric params
  (`logo.effects.0.radius`).
  
  The resolver writes a link as the keys and the generator of the value it names, the way a camera's `push` becomes
  camera keys, so the preview, the export, motion blur, the frame cache and the checks read it as any keyed value. A
  link to an element that does not exist is `UNKNOWN_REF`, to a value that is not a number `WRONG_KIND`, and a circle
  of links is `CYCLE`, with the links it goes through. The key actions refuse a linked value and say where its keys
  are. Removing the element a link names leaves the motion in place, written out as keys.
- 7b4efeb: A placement's `range` is a `TimeRange` of exact `Time`s (decision 0045, step 2), and so is a source's `range`; `ResolvedState.composition.length` is a `Time`. Read a placement's times with its methods: `p.range.start`, `p.range.end`, `p.range.duration`, `p.range.contains(t)`, `p.range.start.isOnFrame(rate)`, `p.range.start.toSeconds()`. Compare with `equals`, not `===`. If you read `range.start` as a number of ticks before, read `range.start.ticks`. A time past about 9.85 hours, or a length below zero in a broken file, is held at the limit or at zero in the range, as the resolver reports it. The deprecated `start`, `end` and `duration` seconds are derived from the range as before, and `startTicks`, `startSeconds` and the other helpers keep working.
- 7e3c8c1: Every reference between elements is in one graph, `state.refs`: an edge for each anchor, follow, transition edge,
  matched or bounded length, camera push target, ducked track, marker and scene time, with an index each way and an
  order to work them out in. The ways to refer are entries of `REF_KINDS`, and the text of a reference is read by one
  grammar, `parseRef` and `refPattern` in `@uberscene/kit/schema`.
  
  Two error codes are new, with the messages unchanged. A `follow` onto something that cannot be followed (another
  kind, an SVG read from a file) is `WRONG_KIND`, and a `follow` across the camera's edge is `WRONG_SCOPE`; both were
  `SCHEMA`. A camera `push` that names an element not on the camera's tracks is `WRONG_SCOPE`; it was `UNKNOWN_REF`.
  Code that matches on those codes needs the new names.
- 7e3c8c1: A prop that names something else in the file says so in its schema, and the SDK reads references from there.
  
  `@uberscene/kit/schema` exports `ref(type, schema)`, which marks a value as a reference of one kind (`anchor`,
  `follow`, `push`...), and `refSitesIn(schema)`, every place a schema holds one: a prop, a list of them, an object of
  them by name, one way of writing a value. `RefSite` is one such place.
  
  In `@uberscene/sdk`, an entry of `REF_KINDS` no longer has `holders` and `read` (a link keeps `read`): it says how
  the text at a marked prop reads as what it names (`written`) and how its holder reads as a dependent (`dependent`).
  `RefName` is the name of a way to refer, and `RefDependent` every entry's dependent, which `Dependent` is with a
  transition `beside` a clip. An anchor, a length that matches and a time written as a marker are read only on the
  kinds whose schema has the prop.
- c0af379: Add the undoable `clip/rippleTrim` action. On a free track it holds the clip's start and shifts later elements by the change in duration. On a sequence it behaves like `clip/trim`.
- 61a4901: A clip can play a 3D scene: `<Clip src={crossing} times={{ reveal: "marker:reveal" }} />`, where `crossing` is a plain JavaScript scene file that exports `length`, `stage` (where things stand and how they move, as data) and `build` (three.js, once), and optionally `sample`. The clip treats it as footage: trims, speed, holds, transitions and the export work as they do for a file, in the scene's own seconds. A key's `at` may name a time the clip hands in, so a pose lands on a beat wherever the clip or the marker moves. `editStage` in `@uberscene/sdk` writes a viewport change into the scene file's `stage`. `installFreeCodeLibraries` installs the three.js scene source (`installSceneSource` in the kit). Video files may import plain `.js` modules.
- dab06da: A `<Shape>` takes keys on its own values, so it can grow, change colour, draw its line on and change shape.
  
  - `width`, `height`, `stroke.thickness` and `stroke.dashOffset` take keys and generators, as `transform` does.
  - `fill` (a colour) and `stroke.color` take keys of colours, moved through OKLab, so red to blue passes through a clear purple. A theme token works as a key.
  - `points` takes keys of point lists; two keys with as many points move point by point.
  - The key actions (`key/add` and the others) accept these paths on a shape and check the value. A cut (`clip/split`) through a colour or a morph keeps what is drawn there.
  - New in `@uberscene/kit/schema`: `parseColor`, `toOklab`, `fromOklab`, `formatColor`, `mixColor`, and `curveAt` takes a blend kind (`blendFor(property)` picks it). Its default is unchanged: two strings still step.
- bb5cdbc: A 3D scene's lights are stage data: an entry with a `type` of `ambient`, `directional`, `point` or `spot` in a scene file's `stage` is a light the engine makes and poses on every frame, so its `color`, `intensity`, `position`, `lookAt`, `distance`, `decay`, `angle` and `penumbra` take constants or keys like any other channel (colour keys blend through OKLab), and `editStage` writes them. The kit exports `LIGHT_TYPES`, `LIGHT_SCHEMAS`, `isLightEntry` and `lightProblems`; the resolver reports a light's unknown type, a channel its type does not take, a value of the wrong shape, a keyed type or a light named `camera` on the clip. The crossing example's sun and fill moved into its stage, with the sun keyed to warm and dim over the shot.
- 0e76c23: The music against the picture, as data, with no browser:
  
  - `uberscene inspect` shows each track's role and, for music whose asset has beats, its tempo and the beats it plays; `--json` has them as `music` and `beats` rows, and `tracks[].role`.
  - `uberscene inspect --events [--in <stretch>] [--kinds <kinds>] [--json]` lists every moment of the video in time order: beats, words, cuts, elements starting and ending, markers, shots and silences. A cut, a start or an end says which beat it is nearest, in milliseconds and frames.
  - `uberscene <file> --check-sync [--json]` lists each cut and each start on screen against its nearest beat (`on`, `near`, `off`), reports the near misses (`near-beat`) and music that stops mid-beat with no fade (`music-cut-off`) with the fix, and exits 3 on issues.
  - `lint` gains `numeric-on-beat`: a numeric `in` or `out` of the music that is a beat's own time.
  - The SDK exports `timelineBeats`, `timelineEntries`, `timelineEvents`, `syncReport`, `musicRows`, `beatRows` and `nearestBeat`; the render package exports `checkSync`, `formatSync` and `formatEvents`.
- 3647965: `<TimelineView>` draws a film's own timeline as an editor shows it: a lane for each track (overlapping clips stacked
  in more lanes), its clips as named blocks, each sound's waveform, and a playhead on the clock. `timelineLanes(state)`
  in the SDK makes its lanes from any resolved timeline, with each sound's level from the waveform `uberscene add`
  measured.
  
  It draws as an editor's timeline does: a picture clip's frames (`thumbs`), fine waveforms as thin strokes, fade
  ramps, markers in a strip on top, a thin playhead with a head, and the clip in play outlined. `timelineLanes` gives
  each clip what it plays (`title`), its `fade`, a level per 10 ms, and the file's markers.
  
  
  `ground` draws it as a background, so the layout check does not hold it to the safe zone: for a timeline that runs
  under a phone app's buttons, as in a sound-breakdown post.
- fd824b2: `<Mark>` colours words inside one title: `<Title>into the <Mark color="$accent">stars</Mark></Title>`. A mark takes `color` (a colour or a theme token), `weight`, `italic` and `background`, and is part of the title's text, with no id or time of its own. Typewriter and word-by-word animations count its words with the rest. The title's text stays plain for everything that reads it, with the marks as ranges of it (`runs`). `text/setContent` keeps a mark on its words when the text around them changes, or takes `runs` to set them, and the file is written back with its `<Mark>`s (and `Mark` imported). An unknown token in a mark is reported, `theme-literals` warns on a literal mark colour, and anything else inside a title is now an error that names it, instead of an empty title.
- 7e3c8c1: An element kind is a closed type, and a placement can be read as its kind.
  
  `@uberscene/kit/schema` exports `Kind` (the kinds, and nothing else), `KindProps` (each kind's props once its schema
  has parsed them) with a named interface per kind (`TitleProps`, `ShapeProps`, `ClipProps`…), the props many kinds
  share (`TimedProps`, `PlacedProps`, `OverlayProps`, `VisualProps`, `FitProps`, `EntranceProps`, `SoundProps`),
  `KindWith<"transform">` (the kinds whose props have a prop), `KINDS` and `isKind`. `capabilitiesOf`, `keyPathsOf`,
  `keyPathOf`, `isDomOverlay`, `onOverlayPlane`, `isSequenceItem` and `applyTheme` take a `Kind`, so a misspelled kind
  does not compile; `kindsWhere` and `kindsWithProp` return kinds. Code that passes a string from outside (a tag read
  from a file, an action's JSON) checks it with `isKind` first.
  
  `@uberscene/sdk` types a node's, a placement's, a node spec's, an inspect row's and an affordance's `kind` as `Kind`,
  and adds placements typed by kind: `Parsed<K>`, `Unparsed`, `Placed` and one named type per kind (`PlacedTitle`…),
  with `placed(placement, "title")`, `typed(placement)` and `hasProp(placement, "transform")` to narrow a placement
  and read its props with no cast. `propsAsWritten(placement)` gives a resolver-made element's props without the
  defaults filled in.
  
  A camera push's keys no longer carry an `id` in their props (it is the item's id), and a multicam's clips hold the
  clip schema's defaults (`speed`, `reverse`) like any other clip.
- 217f15c: `Placement` is now typed by its kind: `Parsed<K> | Unparsed` (`PlacedTitle`, `PlacedClip`, …, or a placement whose props did not parse), and `ResolvedState.items` holds it. A placement's props are no longer a loose record, so code that read `p.props.box` on a placement of any kind no longer compiles. Read props through `placed(p, "title")` or `hasProp(p, "box")`, or after checking `p.parsed` and `p.kind`; then each prop is read as its type, with no cast:
  
  ```ts
  const title = placed(state.items.get(id), "title"); // PlacedTitle | undefined
  title?.props.style.size; // number
  
  if (hasProp(item, "transform")) item.props.transform?.rotation; // number | undefined
  ```
  
  `typed()` is gone: a `Placement` is already the typed union. An action's `targets` check (`when`) is given the element typed by the props the action names, parsed or not. An edit is also cheaper again: trimming a clip, moving a title and setting a prop cost about what they did before typed element modules.
- 7b13bb0: `duration={{ until: "talk", at: "word:54.end" }}` ends an element where another plays a word, shot, silence or beat of its source, as an anchor's `at` starts one there. It follows that element when it is trimmed, moved or sped up. A moment the element trims out is an error on `duration`. Splitting the clip moves the length to the half that plays the moment, and trimming the moment away keeps the seconds it had. Components take it too, and `inspect` prints what a length follows (`until talk word:54.end`).

### Patch Changes

- 018a6c6: Beat detection puts the beats on the kick, not on a brighter hat between beats (low-frequency onsets count once more on their own), places each beat between analysis steps instead of on one, and no longer counts beats on into silence. The lint's `repeated-source` rule reads a clip with `in` and a `duration` as that long, not as playing to the end of its source, so shots cut from one long take are not warned about. The motion catalog gains a spring damping card, and the examples a film cut on the beat.
- 3647965: `inspect` and `--check-sync` tell exact beats from found ones: a music row's `grid` is `"grid"` when every beat is the same length to the millisecond (set with `uberscene add --bpm`, or music made on a clock) and `"detected"` when the beats were found in the sound. The text says "beats on a grid" or "beats found in the sound".
- e636352: Captions made from a transcript are split into lines again when the composition's size changes in an editor. The
  cues were kept from before the change, so a video turned from wide to tall kept lines as long as the wide one's.
- 7e3c8c1: Removing a track no longer leaves a sound ducking under nothing. A `duck` that names the track by its id, or by a
  role no other track has, is dropped in the same edit; one that names a role another track still has stays. A
  camera's `push` also stops naming the elements that go with the track. Undo puts it all back. `dependentsOf` lists
  the sounds that duck under a track.
- 7e3c8c1: Removing a marker no longer breaks the times written as it. A clip's `in` or `out`, a caption cue's `start` or `end`
  and a scene's `times` that read `marker:ID` become the seconds the marker stood at, in the same edit, so nothing on
  the timeline moves. Undo puts the marker and the references back. `dependentsOf` lists what names a marker.
- 7e3c8c1: Removing an element a camera's `push` names no longer leaves the push pointing at nothing. The element leaves
  `push.on` and `push.keep` in the same edit, and a push with nothing left to make room for is taken off the camera.
  Undo puts both back. `dependentsOf` lists the camera as a `push` dependent of the element.
- e636352: An edit while dragging costs a fraction of what it did. On a 200-clip project a trim takes about 0.14 ms (0.45 ms before), a prop change or a title moved about 0.06 to 0.08 ms (0.39 ms before); on 1,000 clips, about 0.7 ms and 0.35 ms (2.1 ms and 1.7 ms before). What a resolve gives is unchanged: a test holds every cached resolve to one worked out from nothing.
  
  - The resolver keeps what an edit did not reach: a track's elements with their placements, an anchored element while the element it is anchored to is the same, and on a trim the elements after it, moved in time.
  - A patched tree's `byId` is built when it is first read, not on every edit.
  - `Time.plus`, `plusClamped` and `minus` return the time itself for a zero, and a `Time` is made without building the text of an error it rarely throws.
  - `pnpm bench:edit` prints what one edit costs, the `Time`s it makes and how many placements it makes anew.
- d32aad3: Edits and inspect rows now work out times in ticks (decision 0044, phase 3). Splitting, trimming, rippling, moving overlays and transitions, and the times `inspect` lists (rows, moments, plays, music, subtitles) read a placement's exact `range` instead of its float seconds, so a cut or a "last frame of" moment no longer lands a hair off its frame at 29.97 or 23.976 fps. Nothing a file says changes.
- c3b2c68: Thirteen new effects. Blurs: `directionalBlur` smears the picture along a line, as fast motion does; `bokehBlur` throws it out of focus as a lens does, its highlights blooming into discs. Distortions, which bend the picture rather than recolour it, on a clip or an `<Adjustment>`: `ripple`, `twirl`, `bulge` (negative pinches), `waveWarp`, `displacementMap` (an image's red and green move each pixel, the first built-in to read an image asset), `mirror` and `kaleidoscope`. Stylizers: `posterize`, `emboss`, `findEdges` and `tiles`. They are shader effects with no CSS fallback, every param keyframes, and each has params at which the player skips it. A `displacementMap` whose `src` names a LUT is an error that says it reads an image. These names are now built in, so a file that declares its own effect under one of them needs to rename it.
- 7e3c8c1: A new element kind is listed in fewer places: a registry in each package and the kit's tags, where it was eleven files.
  
  `@uberscene/kit/schema`: a `KitElement` says its `summary` (its sentence in the reference) and its `group` (the
  heading it is filed under, an `ElementGroup`). `MigratedKind` is read from `KIT_ELEMENTS`.
  
  `@uberscene/sdk`: `PlacementMap` gives a kind without a named placement type `Parsed<kind>`, so a new kind has a
  typed placement with nothing added. The named types (`PlacedTitle` and the others) are unchanged.
- d6009d9: Times worked out by adding and subtracting seconds now land on the frame they mean. A sequence sums lengths in seconds, so 0.1 + 0.2 is 0.30000000000000004, and 0.4 minus that is 0.09999999999999998: a key, freeze, follower, step or word at 0.1 s into an element came a frame late, and a loop restarted a frame late. The time since an element started is now counted in ticks (`elapsedSeconds`), as are `stepAt`, `progress` and `loop` generators. Also fixed:
  
  - `duration={{ until }}` and generated caption words no longer round to the ms, which made them outlive a clip that ends off the ms grid (121 frames at 24 fps) by a frame and could add a frame to the export.
  - A transition as long as a clip whose length is a difference of seconds (in 1.1, out 1.3, a 0.2 s transition) is no longer refused, in the file or by `transition/add`.
  - Split, trim, move and the other edits write times without float noise, and a frame-exact time stays exact (`tidySeconds`): from 10 s up, twelve significant digits moved a split a frame late. Splitting no longer puts a key or freeze that sits right at the cut on the wrong half.
  - A partial export (`--from`, `--to`) starts and ends its sound on the frames it draws; the mixer no longer leaves out the sample at a cut; `inspect --at` and `look` describe the frame they name; `--still` picks the nearest frame, as `look` does, and never one past the end.
  - `inspect` frame numbers are the first frame that shows an element, word or cut.
  - Reverse playback no longer shows a frame twice when the container's timestamps are rounded to the ms.
  - The editor's arrow-key nudge and timeline drag put a clip on its frame's exact start.
- 18a3247: `<Shape>`, `<Svg>` and `<Sticker>` take `ground`, as `<Layer>` already did: a card that a cut-out speaker sits on is marked as a ground, and the layout check leaves it out of the safe zone and the captions rules. `uberscene inspect` marks any such element `ground`.
- 5f56978: The action handlers are one typed table, keyed by action type, instead of handlers registered as each file loads. An
  action with no handler now fails the build rather than answering `UNKNOWN_ACTION` when it runs. `listHandlers` and
  `ActionHandler` are unchanged.
- 5997681: The other element kinds have folders of their own in each package, as titles and shapes do: what each is (its
  schema, its traits, its drawing, its sound) is said in one place per package, and a kind is named only there. Files
  draw and sound as before. `@uberscene/kit/schema` exports the kit's part of each kind (`ClipElement`, `AudioElement`,
  `NestedElement` and the rest).
- 7e3c8c1: `mask/create` is offered and accepted only on an element that takes a `<Mask>` as a child: footage, a nested
  sequence, a title, a shape, an SVG, a sticker. It was offered on every element that is drawn, a `<Layer>` and an
  `<Adjustment>` among them, where the mask was dropped when the file was read again; there it is now refused with
  `INVALID_PARAMS`.
- 615f15e: Edits are offered only on elements they can change. `affordances()` offered four edits on kinds that refused them
  when run, and now leaves them out there:
  
  - `effect/add` and `effect/setStack` are offered only on kinds whose schema has `effects` (not on captions).
  - `clip/trimToPlayhead` is offered only on timed kinds with a length of their own (not on captions or a multicam);
    a gap and a transition keep it.
  - `clip/move` is not offered on a kind that stands between two clips (a transition).
  - `generator/set` is offered only on kinds with a value that takes a generator (not on audio, whose level and pan
    take keys).
- 5997681: `affordances()` offers an edit that sets props only where its own test says it applies: removing, toggling or
  updating an effect needs an effect to be there, moving or removing a key needs a key, and no key or generator edit is
  offered on a kind with no value that changes over time (a gap, a transition).
- 44e35b1: Blends, masks, vignette and grain on overlays. A title, shape, SVG, sticker or layer with a `blend` other than `normal`,
  a `<Mask>`, a vignette or grain is drawn into the canvas of its track, so it mixes with the footage beneath, is cut by
  its mask and is darkened by its vignette as a clip is, in the preview and the export. Its DOM stays, laid out but not
  shown, for selection and the layout check. A browser without HTML-in-Canvas draws it as a plain overlay, as before, with
  one warning. The `not-rendered` lint no longer reports these.
- 7e3c8c1: An action that writes a prop applies to the kinds whose schema has that prop.
  
  `@uberscene/sdk`: `clip/setSpeed`, `clip/setReverse`, `audio/setFade` and `audio/setDuck` are no longer offered on a
  nested composition (`affordances()`, `can()`), which has no `speed`, `reverse`, `fade` or `duck`. Each was offered
  and then refused for breaking the file; it is now refused by name ("clip/setSpeed does not apply to <nested>").
  `audio/setVolume` on a nested composition is unchanged.
  
  `@uberscene/kit/schema` exports `kindTakes(kind, prop)`: whether a kind's schema has a prop.
- a6d3e2b: Four fixes:
  
  - Edits under a composition written with an id (`<Composition id="intro">`) are saved: before, a track added there
    was dropped on save as "cannot bake". An element's id written as `` id={`t1`} `` is read too.
  - Removing two or more style keys at once, the first among them, no longer cuts the next key in half when the keys are
    spaced or split over lines (`{ size: 64,   color: "red", weight: 700, font }` became `{ ight: 700, font }`).
  - Playback that falls behind no longer freezes the preview: a seek that takes longer than a frame (4K, long keyframe
    gaps) is left to land instead of being restarted on every frame.
  - An export whose file never yields (`for (;;) {}`) stops with an error naming the stall, and closes Chrome, instead of
    hanging until it is killed.
- 7cca155: A list of keys on `transform.scale` can give each key `{ x, y }`, for squash and stretch: `scale={[{ at: 0, value: 1 }, { at: 0.5, value: { x: 1.3, y: 0.7 } }]}`. Each axis takes its own half. Before, the file resolved without an error but each axis got the whole `{ x, y }`, and the element was drawn at the frame's top left corner.
- 7e3c8c1: What a schema says of an element kind is read from the schema, and no table writes it a second time.
  
  `@uberscene/kit/schema`:
  
  - The paths a key list may sit at are read from each kind's schema: a value written with `animatable`, `keyed` or
    `linked` is marked, and `keyPathsIn(schema)` walks a schema once. `keyPathsOf(kind)` answers as before, in the same
    order. `TRANSFORM_KEY_PATHS`, `BOX_KEY_PATHS`, `PLACED_KEY_PATHS`, `AUDIO_KEY_PATHS`, `VOLUME_KEY_PATHS`,
    `CAMERA_KEY_PATHS`, `SHAPE_KEY_PATHS` and `CAMERA_FIELDS` stay, read from the schemas.
  - A `KeyPath` has `generated`: whether the value takes a generator. A sound's level and pan are numbers that do not.
  - `capabilitiesOf(kind)` reads `transformable`, `audio`, `trimSource`, `container` and `keyPaths` from the kind's
    schema and child kinds. A kind's own row is a `KindTraits`, which has none of them.
  - A `KitElement` says its row as `traits` (it was `capabilities`).
  - A track holds every kind placed on one: a kind with a folder of its own needs no line in the track's list.
  
  No file is written differently, and nothing is drawn differently.
- ba41a3a: `clip/setAnchor` is offered only on elements whose kind takes an `anchor`, and it no longer fails with
  `BREAKS_FILE` on an element with a written `start`: anchoring replaces the start with the anchor and offset, and
  taking the anchor off writes back the start the element stood at (on a free track, which needs one).
- 84d9a6c: Curves on `<Shape>`: a point in `points` may have `handleIn` and `handleOut` (positions in the box's fractions, as a
  drawn mask writes them), so a `path` or `polygon` draws bezier curves. `closed` joins a path's last point to its
  first. Keys on `points` move the handles with the points, so a curve morphs into another of as many points. A new
  lint rule, `morph-point-count`, warns when two keys of a shape's points have different counts, since the shape then
  jumps at the key instead of morphing. Points with no handles draw as before.
- 7e3c8c1: A camera's `push` makes room for a shape with no `width` or `height` at the size it is drawn, 200 pixels, where it
  used to treat it as a point.
- 8765f82: Six fixes:
  
  - A prop or a title's text edited and then undone is left as the file writes it: a save no longer turns
    `duration={1.50}` into `1.5`, joins text written over several lines, or drops comments in an object value.
  - `uberscene add` refuses a file whose name is no asset id (`Interview 1.mp4`) when it adds it, naming an `--id` that
    works, instead of every later export failing on it.
  - A title's words, a freeze, and an SVG animation's repeats land on their frame: a 4th word 0.1 s apart, a freeze from
    0.1 s for 0.2 s and a 0.1 s SVG loop no longer come a frame late at frame 9.
  - A fast clip, decoded frame by frame, shows the frame asked for when a seek for another time was still running, so a
    paused preview does not keep the old frame after an in point is dragged.
  - A freeze moved to another `at` shows the frame at its new time, and a removed freeze's frame is let go.
  - The decoded-sound cache keeps its total right when a decode fails after its entry was evicted, so its cap goes on
    working; a sound chunk that arrives after its end no longer leaves nodes connected in the audio graph.
- 8e50c29: Five fixes:
  
  - A clip's speed edited while it plays is decoded by its new speed: going from 1x to 8x switches to fetching single
    frames instead of streaming behind, and back again, without a reload.
  - Undoing a ripple delete puts the element back between its siblings, not first on its track, in the editor and in
    the saved file.
  - An element put after a sibling that is later removed stays where it was put in the editor, as the saved file writes
    it, instead of jumping to the front of its track.
  - `uberscene add` and `uberscene matte` read the manifest again just before writing it, and write it whole beside it
    before renaming it over: two runs at once keep both entries, and a crash never leaves half a manifest.
  - Ctrl-C or a kill during a CLI export stops it, removes its partial file and closes Chrome and the codec processes,
    then exits 130 (143 for SIGTERM); a second Ctrl-C quits at once. `RenderOptions.ownSignals` lets other callers that
    handle the signals themselves do the same.
- dc57ddf: A native-encode export (`UBERSCENE_CODECS=native-encode`, or a native mix that falls back to the page) now hands the page's mix to the native encoder about 1 MiB at a time. Before, it held the whole soundtrack as a float WAV, in several copies: about 1.4 GB for an hour, and a broken file past about 3.1 hours. The shader runner keeps the programs of its 32 most recently used sources, and deletes the others with their shaders, so typing a custom effect no longer piles up WebGL programs. An edit that adds a kit element the file does not import now adds it to the file's existing kit import, not on a second import line.
- 0aa03bc: `Time` and `TimeRange`, timeline time as exact values (decision 0045). A `Time` is a whole number of ticks made from seconds or text (`Time.seconds(0.2)`, `Time.parse("0.4")`, `Time.parse("1001/30000")`, `Time.frames(n, rate)`), with all its math as methods (`plus`, `minus`, `times`, `compare`, `isBefore`, `frame`, `snap`, ...). Text is read digit by digit, so `"0.4"` is exactly 0.4 s, and `Time.seconds(0.1 + 0.2)` is the same tick as `Time.seconds(0.3)`. A `Time` can't be used as a number: `a + b` doesn't compile, and `a < b` throws. `TimeRange` is a half-open range of two `Time`s with `contains`, `overlaps`, `intersect`, `progress` and `snapOut`. The raw `{ start, duration }` interface of ticks that `Placement.range` uses is renamed from `TimeRange` to `TickRange`; a placement's range becomes a `TimeRange` in a later release.
- 278300a: The sdk does its edit and inspect time math with `Time` methods (decision 0045, step 3); edits and rows come out the
  same. `Time` gains `MAX`, `MIN` and `plusClamped`, a sum held at the limit instead of throwing past it, and `TimeRange` gains `clamped`, a range that holds a negative length at zero and an end past the limit at `MAX`. Kit's free tick
  arithmetic and range helpers (`addTicks`, `subTicks`, `maxTicks`, `minTicks`, `clampTicks`, `rangeEnd`,
  `rangeContains`, `rangeIntersect`, `TickRange` and the rest) are deprecated: use `Time` and `TimeRange`. The sdk's
  `startTicks`, `startSeconds` and the other placement helpers keep working.
- 5997681: Removing a track no longer leaves another track's elements pointing at what went with it: one anchored to an element
  of the track keeps its start, a length that matched one keeps its seconds, and one that followed one stays where it
  was drawn. Before, `track/remove` was refused as breaking the file.
- 2658022: `uberscene matte talk.mp4` makes the matte `cutout` reads: it runs a matting model on every frame in headless Chrome (ONNX Runtime for the web, an optional peer dependency: `npm i -D onnxruntime-web`), writes `talk.matte.webm` beside the footage, one grey frame for each of its frames, adds it to the manifest as `talk.matte`, and sets `matte`, `matteModel` and `subjects` on the footage. It prints seconds a frame, soft edge, change between frames and how much of the picture is the subject. The default model is RobustVideoMatting ResNet-50 (GPL-3.0); `matte models` lists the others (`rvm-mobilenet`, `u2net-human`, Apache-2.0). UberScene lists models and does not ship them: the first use of one shows its licence and downloads it from its own source into `~/.cache/uberscene/models`, checked against its SHA-256 (`--accept-licence` for scripts and agents). `UBERSCENE_MODEL_REGISTRY` adds your own. The manifest type gains `matteModel`.
- Updated dependencies [3647965]
- Updated dependencies [018a6c6]
- Updated dependencies [1c0cc34]
- Updated dependencies [5ea445c]
- Updated dependencies [19c1a11]
- Updated dependencies [7e3c8c1]
- Updated dependencies [e636352]
- Updated dependencies [a777595]
- Updated dependencies [c3b2c68]
- Updated dependencies [a03c2eb]
- Updated dependencies [7e3c8c1]
- Updated dependencies [7e3c8c1]
- Updated dependencies [d6009d9]
- Updated dependencies [f87a2f0]
- Updated dependencies [183e12d]
- Updated dependencies [18a3247]
- Updated dependencies [7e3c8c1]
- Updated dependencies [5997681]
- Updated dependencies [ef0f4d9]
- Updated dependencies [9ae6437]
- Updated dependencies [be3e686]
- Updated dependencies [8c25751]
- Updated dependencies [275fc45]
- Updated dependencies [44e35b1]
- Updated dependencies [7e3c8c1]
- Updated dependencies [e9095c0]
- Updated dependencies [7e3c8c1]
- Updated dependencies [7e3c8c1]
- Updated dependencies [b3efb1e]
- Updated dependencies [7e3c8c1]
- Updated dependencies [7e3c8c1]
- Updated dependencies [7cca155]
- Updated dependencies [61a4901]
- Updated dependencies [7e3c8c1]
- Updated dependencies [aea55a7]
- Updated dependencies [84d9a6c]
- Updated dependencies [dab06da]
- Updated dependencies [7e3c8c1]
- Updated dependencies [bb5cdbc]
- Updated dependencies [64a3e68]
- Updated dependencies [0aa03bc]
- Updated dependencies [278300a]
- Updated dependencies [3647965]
- Updated dependencies [fd824b2]
- Updated dependencies [6c64111]
- Updated dependencies [7e3c8c1]
- Updated dependencies [217f15c]
- Updated dependencies [7b13bb0]
  - @uberscene/kit@0.7.0

## 0.6.1

### Patch Changes

- The first 0.6 on npm. 0.6.0 was tagged but never published: its GitHub release was published before the native codecs were attached, and the repository's releases cannot be changed once published. 0.6.1 holds everything 0.6.0 lists, with its codecs attached; the release is now kept a draft until its packages are staged.
- Updated dependencies
  - @uberscene/kit@0.6.1

## 0.6.0

### Minor Changes

- cf23cb8: One coordinate system: every element that draws is placed by `box`, the rectangle it occupies, in pixels from the
  frame's top left as in CSS. `x` and `y` place the point `origin` names (`topLeft` by default, or `center`, `top`,
  `bottomRight` and the rest of the nine), `width` and `height` size it, and `fit` fills it as CSS `object-fit` does;
  `transform` (scale, rotation, opacity, crop, rounded corners) applies after. With no box an element fills the frame as
  before, so nothing written without a position moves. Clips, nested sequences, titles, shapes, SVG, stickers and
  layers all take `box`, and keys on `box.x` and `box.y` move it.
  
  `transform.position`, which measured from the frame's centre, is removed. Captions lose `style.position` and their
  flat `x`, `y` and `width`: they sit in their default box, the lower safe area, unless their `box` changes a field of
  it, and `style` on captions is look only. Components take `box`, with `x` and `y`, for their centre from the frame's
  top left in place of their flat `x` and `y`. An axis left out is centred on the composition's frame, whatever its
  size, as before; `LowerThird` and `Callout` keep defaults set for a 1920 by 1080 frame. A
  component called as a function takes its frame from `withFrame(size, fn)`. A new `box/update`
  action places an element or the captions, the layout check's fixes name the `box` values to write, and
  `uberscene inspect --at` prints each element's box.
  
  To move a file, run `uberscene lint --fix video.tsx`. It turns `transform.position` into a box with
  `origin: "center"` at the same point (each coordinate plus half the frame), keys on `transform.position.x` and
  `.y` into keys on `box.x` and `box.y`, the captions' `style.position`, `x`, `y` and `width` into the box that draws them where
  they were, and components' `x` and `y` into `box`. It also gives a box to a `LowerThird` or `Callout` placed by its
  default on a frame that is not 1920 by 1080, where that default was an offset from the centre. It needs the composition's width and
  height written as numbers or as top-level constants. Two things it cannot move: a
  `Callout`'s `to` written without the callout's `x` and `y` (now a point from the top left; add half the frame to it),
  and placements built in code (a transform object in a constant, a spread). The theme's `note` title preset no
  longer carries a position: a title that used it alone now sits centred, so give it a box.
- fa69b88: Everything about an element is a prop. A value is a constant, or a list of `{ at, value, easing? }` keys when it changes over time (`at` is seconds into the element; `easing` says how the value leaves that key, linear when left out). Effects are an ordered list on the element, a speed ramp is keys on `speed`, and held frames are a `freezes` list:
  
  ```tsx
  <Clip id="pour" src="asset:coffee" in={8} out={14}
    transform={{ scale: [{ at: 0, value: 1, easing: "easeInOut" }, { at: 3.5, value: 1.2 }] }}
    effects={[{ type: "lut", src: "asset:warm" }, { type: "blur", radius: [{ at: 0, value: 8 }, { at: 1, value: 0 }] }]}
    speed={[{ at: 0, value: 1, easing: "easeInOutQuad" }, { at: 1.6, value: 0.4 }]}
    freezes={[{ start: 4.2, duration: 1.4, source: 12.4 }]}
    volume={[{ at: 0, value: 0 }, { at: 0.5, value: 1 }]} pan={-0.3} />
  ```
  
  - Keys animate `transform.scale` (one list moves both axes, `{ x, y }` each on its own), `rotation`, `opacity`, `anchor.x` and `anchor.y`, `borderRadius`, `crop.x`, `crop.y`, `crop.width` and `crop.height`, `box.x` and `box.y`, `volume`, `pan`, `speed` and every effect param.
  - `effects` is on clips, titles, shapes, SVG, stickers, adjustments, nested sequences and layers: each entry `{ type, ...params, enabled? }`, `type` a built-in name or an `effect()` the file declares.
  - `freezes` is on clips and audio: each hold `{ start, duration, source }`, from `start` seconds into the element, for `duration`, showing the source frame at `source`. `start` follows the naming rule: the second something starts at is `start`; keys keep `at`, a moment rather than a span.
  - The `halftone` effect's `mode` param, `type` for a while on the way to 0.6, is `inks` (`"mono"` or `"cmyk"`): in an entry of `effects`, `type` names the effect.
  - `pan` is a new prop; `volume` and `pan` keys replace `automation`.
  - Masks, captions, angles, cuts and markers stay children.
  
  Errors on a key or an effect name the element and the prop path (`pour` at `effects.1.radius`). The edit actions address a key by element id, path and time (`key/add`, `key/update`, `key/move`, `key/remove`, `key/setAll`), an effect by its index (`effect/add`, `effect/remove`, `effect/update`, `effect/toggle`, `effect/setOrder`, `effect/setStack`), and the holds with `freeze/setAll`. The player and the export draw the same frames as before.
  
  Breaking: `<Keyframe>`, `<Effect>`, `<SpeedKey>`, `<Freeze>` and the `automation` prop are removed, with the `keyframe/*`, `speed/*` and `audio/setAutomation` actions. A file that still uses them fails with an error naming the fix. To move a file, run:
  
  ```sh
  uberscene lint --fix video.tsx
  ```
  
  The new `everything-is-a-prop` rule rewrites the children into props and their imports, gives the params and easings their 0.6 names on the way (a shadow's `radius` is `blur`, `"ease-in-out"` is `"easeInOut"`), and folds `automation` into `volume` keys with the same gain. The playground upgrades a shared link when it opens it.
- 974c884: Clips can be written straight in `<Composition>`, with no `<Track>`: they play in the order they are written, as the video's main track, the bottom one (id `main`). `<Transition>` and `<Gap>` go between them the same way. Tracks written beside them draw on top, so adding a b-roll or title track leaves the main cut as it is. Write `<Track id="main">` around the clips when the track needs a setting of its own; the editor does that when you mute, lock or move it. A clip written after a `<Track>` gets the lint warning `main-clips-first`. `uberscene add` now prints the element to paste (`<Clip id="talk" src="asset:talk" />`), `@uberscene/sdk` gets `wrapMainTrack`, and `ResolvedTrack.implicit` marks a main track with no element. `<Composition> cannot contain <title>` now says to put it in a `<Track>`.
- 261d5b6: One name for one idea. A kind is always `type`: a shape's `shape`, a title's `animation.preset`, a lower third's
  `variant`, the composition's `background.mode`, an svg's `color.mode` and the `halftone` effect's `mode` param are each
  `type` now. A line's thickness is `thickness`: `stroke.width` on a shape, and in a title's and the captions' `style`, is
  `stroke.thickness`, the `outline` effect's `width` param is `thickness`, and a diagram `Label`'s `lineWidth` is
  `lineThickness`. The `shadow` effect's `radius` param is `blur`, the name a shadow's softness has everywhere else (the
  blur effects keep `radius`, a Gaussian's standard deviation). The second something starts at is `start`: a `<Marker>`'s
  `at`, the diagram parts' `at` (`DrawnLine`, `Label`, `CountUp`, `progress` and `useProgress`), and the `at` of the
  hundred-cells and point-list blocks. The bar-race and quote-build blocks' `start`, seconds into their layer, is
  `after`, as it is on every other block and diagram part.
  
  Values are camelCase: the blend modes `colorDodge`, `colorBurn`, `hardLight`, `softLight` and `linearDodge`; the
  easings `easeIn`, `easeOut` and `easeInOut` (and a crossfade's `curve`); the entrances and exits `slideLeft`,
  `slideRight`, `slideUp`, `slideDown`, `wipeLeft`, `wipeRight`, `wipeUp`, `wipeDown`, `revealCenter`, `revealEdges`,
  `flipHorizontal` and `flipVertical`; a title's animations `slideUp`, `slideDown`, `slideLeft`, `slideRight` and
  `wordByWord`; the captions' `wordHighlight` and `wordByWord`; and the decoration `lineThrough`. Every frame draws as it
  did. A file written the old way is refused with an error that names the new spelling (`` `shape` is now `type` ``,
  `"ease-in-out" is now "easeInOut"`). Free code keeps working: `interpolate`, `ease`, `progress` and `useProgress` still
  take an old easing name, and `progress` an old `at`, each with one warning that names the new spelling. `style.preset`
  stays: it names a theme preset. The kit's `TEXT_ANIMATION_PRESETS` and `SVG_COLOR_MODES` are `TEXT_ANIMATION_TYPES`
  and `SVG_COLOR_TYPES`. The editor's actions follow: `marker/add` and `marker/update` take `start`, and
  `composition/setBackground` takes `type`.
  
  To move a file, run `uberscene lint --fix video.tsx`. It renames each key and respells each value where the file
  writes it on a tag, also inside object props (`animation={{ preset: "word-by-word" }}` becomes
  `animation={{ type: "wordByWord" }}`), and the effect params only on an effect of that type: `params={{ radius: 3 }}`
  on `<Effect type="shadow">` becomes `blur`, and so does a `<Keyframe param="radius">` inside it, while a blur effect's
  `radius` is left alone. A lint rule can now depend on the element's literal `type` (a `Deprecation`'s `when`). The fix
  cannot reach a value it cannot see on the tag: one in an array (a point-list block's `points`), a spread or a shared
  constant (`<Shape {...RING} />`), a theme's own presets (a shape preset's `stroke.width`), or a call in free code
  (`useProgress({ at: 2, easing: "ease-out" })`). Move those by hand; the resolver's errors and the free-code warnings
  name what is left.
- 2daa802: A param's name now always says its scale. The zoom transition's `blur`, a strength from 0 to 1, is now `smear`, and the scanlines effect's `thickness`, a share of the spacing from 0 to 1, is now `coverage`. So `blur` and `thickness` are pixels wherever they appear. An old name is an error that names the new one, and `uberscene lint --fix` renames it, as for the other 0.6 renames.
- 23f68a7: The kit is split in two. `@uberscene/kit` keeps what a video file imports, and the new `@uberscene/sdk` holds what a tool is built with.
  
  - **`@uberscene/kit`** exports the elements, components, hooks, helpers, diagram parts, knobs and theme, 105 names where it had 450. Video files need no change.
  - **`@uberscene/kit/schema`** is new: the vocabulary as data, for tools. It has the element schemas and capabilities, the effect and transition registries, enums, easings, fonts and themes.
  - **`@uberscene/sdk`** is new: the resolver, the actions and executor, the patch log, the write-back to source, the lint, the inspection rows and the manifest types. Install it next to the kit and import `collectModule`, `resolve`, `Executor`, `foldToSource`, `lint`, `loadModule` and the rest from it. `@uberscene/sdk/resolver` has the resolver and the manifest types alone, without the parser, for an app that only plays files.
  - **`@uberscene/kit/source` is removed.** Everything it exported is exported by `@uberscene/sdk`.
  - Handler-authoring helpers (`define`, `makePropHandler`, `registerHandler` and the validators) are no longer exported.
  
  The actions are smaller too:
  
  - One `element/create`, `element/update` and `element/remove` serves every overlay kind (title, shape, svg, sticker, adjustment, nested, layer); `element/create` takes the kind as `kind`. The per-kind `text/*`, `shape/*`, `svg/*`, `sticker/*`, `adjustment/*` and `nested/*` create, update and remove are removed (`text/setContent` and `nested/extract` stay).
  - `clip/remove` and `clip/restore` are now `element/remove` and `element/restore`. Every remove takes what depends on the element with it.
  - `layer/setTransform` is removed; use `transform/update`.
  
  The theme's CSS variables are `--us-*` (`var(--us-accent)`) where they were `--cc-*`. A new lint rule, `old-theme-variables`, reports the old spelling in any string, and `uberscene lint --fix` respells it.
- 45aabbd: One way to style text: a title's look is one `style`, as the captions' is. `style` is a theme preset's name
  (`style="h1"`) or an object of the look's fields, `font`, `size`, `weight`, `italic`, `color`, `background`, `stroke`,
  `shadow`, `align`, `valign`, `lineHeight`, `letterSpacing` and `decoration`, with the same defaults as before. In an
  object, `preset` names the preset it starts from and every field written beside it wins:
  `style={{ preset: "h1", size: 64, color: "$primary" }}`. Those thirteen props are no longer written flat on `<Title>`,
  and a title's text box, its flat `width` and `height`, is now its box's size, `box.width` and `box.height`. A Title
  takes `id`, its timing, `box`, `transform`, `blend`, `enter`, `exit`, `style`, `animation` and its text.
  
  The captions' `style` object takes `preset` too, where a preset's name used to replace the whole object, and their
  flat `align` is now `style.align`. A theme preset for titles or captions is a look only: the built-in `note` preset no
  longer carries a size, rounded corners or an entrance, and a field in a preset of your own that is not a look is
  reported once, on the composition's `theme`, naming the preset and the field; it reaches no element and the rest of
  the theme still applies. An unknown preset name is reported on `style.preset`.
  
  Editing keeps up: `font/use` writes `style.font` (and `style.weight`) on a title as on the captions, turning
  `style="h1"` into `{ preset: "h1", font }`, and no longer refuses captions styled by a preset name; `caption/setStyle`
  takes a preset's name or an object. A `style` object with a key that is an expression, such as a font the file
  declares (`style={{ font: brand, size: 64 }}`), locks only that key (`style.font`): the rest stays editable, and a key
  that reads one of the file's props (`color: accent`) is bound as a whole prop is. The layout check suggests a smaller
  `style.size` or a narrower `box.width` for a title.
  
  To move a file, run `uberscene lint --fix video.tsx`. It folds a title's look props, and a `style` preset name beside
  them, into one `style` object in the order the file wrote them (`style="h1" size={64}` becomes
  `style={{ preset: "h1", size: 64 }}`), moves a title's `width` and `height` into its `box` (a new one, or the one it
  has, before its `origin`), and moves the captions' `align` into their `style`. It cannot move a style built in code
  (`style={LOOK}`, a spread) or a box that already sets its own size. A title that used the `note` preset now writes the
  card's size, corners and entrance itself: `box={{ width: 840, height: 160 }}`, `transform={{ borderRadius: 28 }}` and
  `animation={{ preset: "scale", in: 0.2, out: 0.15 }}` give what `note` drew before.
- 41f2ced: Time in ticks. Every turn of a time into a frame, a frame into a time, or a time into an audio sample now counts in ticks (1/254,016,000,000 s), which divide every frame and sample rate in use, so frame boundaries are exact and `FRAME_EPS` is gone. The kit exports the `time` module from `@uberscene/kit/schema` (`parseRate`, `frameAtSeconds`, `frameStartSeconds`, `framesUntil`, `nearestFrame`, `sampleAtSeconds`, `samplesUntil`, `timecode`, `TICKS_PER_SECOND`, `MAX_SECONDS`).
  
  `<Composition fps>` takes a whole number, an NTSC string (`"23.976"`, `"29.97"`, `"47.952"`, `"59.94"`, `"119.88"`) or `{ num, den }`. The resolved composition carries the exact `rate` beside `fps`. The player shows drop-frame timecode at 29.97 and 59.94, and the export hands the encoder the exact fraction.
  
  Breaking: `fps={29.97}` as a number is 2997/100, not NTSC, and is now an error; run `uberscene lint --fix` to write `fps="29.97"`. A composition longer than 35,459 s (about 9.85 hours), or a `sampleRate` that does not divide into ticks, is an error. Code that builds a `ResolvedState` by hand adds `composition.rate`.

### Patch Changes

- c8d956f: A long anchor chain is no longer reported as a cycle. Elements timed off other elements were placed in at most 32
  passes, so 40 titles each starting where the one before ends, written last first, left the last 8 with a false `CYCLE`
  error at 0 s, and an edit that made such a chain longer was refused. The passes now run until one places nothing, at
  most one per element, so a chain of any length is placed and a real cycle is still reported.
- e410297: A composition written with an id of its own (`<Composition id="intro">`) can be edited. Its settings, fonts and markers
  are addressed as `"composition"`, but the composition took the id the file gave it, so `composition/updateSettings`,
  `font/use` and the rest were refused with `element "composition" does not exist`. The composition is now always
  `"composition"` to the resolver and the fold, and the file keeps the id it was written with.
- 208c96c: Two fixes found by the editor's end-to-end tests:
  
  - Undoing a delete writes the element back with the indent of its first line. Any element moved to a new place in the
    file lost it before.
  - A trim of an element without a source writes the edge it was given: trimming a title that starts at 3 to end at
    6.267 writes `duration={3.267}`, not `duration={3.2670000000000003}`.
- 6e711ad: Two save fixes:
  
  - Saving no longer fails after an element is edited and its track then deleted. The fold wrote the edit and the
    track's removal over the same text and threw `overlapping edits`; any edit inside removed text now goes with it.
  - A title with a line break, an entity such as `&amp;`, or spaces at either end is written in braces, so the file
    reads it back as typed. Plain JSX text joined the lines into one and decoded `&amp;` to `&`.
- 3796367: The `"move"` source edit kind is gone: nothing made one. Times are rounded by the kit's `round3`.
- 7dee501: Undoing a delete and then saving no longer writes the element into the file twice. An element put back as the file has it keeps its own text, so a Layer's component, a function prop or a binding comes back as written; one that changed before it was deleted is written once, in its new form. Elements put back after the same sibling are written in the order the timeline shows them.
  
  Saving no longer changes the edit history it saves. A save used to take a settings change (`defaults`) and the fonts a picker asked for out of the history, so a second save, or a save that first had to write out a generated element, left them out.
  
  Title text is written so the file reads it back as typed. Text with a brace or an angle bracket, such as `{50%}`, `a } b` or `x > y`, used to make the save fail or leave a file that did not compile; it is now written as a string in braces.
  
  A save with new settings and an edit to a prop bound to them, such as the colour of a title written `color={accent}`, no longer fails with overlapping edits. The edited value goes into the one rewrite of `export const defaults`.
  
  Strings with `&` are saved as they are. JSX reads HTML entities in an attribute string, so SVG content with `A &amp; B` used to come back as `A & B`. A string that an attribute cannot hold as it is, with an `&`, a quote, a backslash, a newline, a brace or an angle bracket, is now written in braces.
- 472246e: - A split must leave at least one frame on each side, and the times it writes are rounded, with no float noise.
  - Folding edits back into a file re-reads its imports only when the edits need them, which makes dragging faster on long files.
- e410297: `trimValue(item, at)` gives the value `clip/trim` takes for an edge moved to timeline time `at`: the edge's time in the
  source file for footage, at the clip's speed, and `at` itself for anything else. The shadcn editor's inspector typed a
  duration as a timeline time even for footage, so a clip starting at 10 with `in={2}` given a duration of 3 became 11 s
  long; its Duration field and the timeline's edge drags now both go through `trimValue`.
- Updated dependencies [28bdc58]
- Updated dependencies [68c7b7c]
- Updated dependencies [cf23cb8]
- Updated dependencies [327d103]
- Updated dependencies [0800d5e]
- Updated dependencies [71e136e]
- Updated dependencies [c8d956f]
- Updated dependencies [fa69b88]
- Updated dependencies [89e5b4b]
- Updated dependencies [efb3f7f]
- Updated dependencies [974c884]
- Updated dependencies [261d5b6]
- Updated dependencies [3e4e7c5]
- Updated dependencies [3796367]
- Updated dependencies [2ebd6a9]
- Updated dependencies [2daa802]
- Updated dependencies [f654ff7]
- Updated dependencies [fd3e555]
- Updated dependencies [23f68a7]
- Updated dependencies [472246e]
- Updated dependencies [f81b912]
- Updated dependencies [45aabbd]
- Updated dependencies [41f2ced]
  - @uberscene/kit@0.6.0
