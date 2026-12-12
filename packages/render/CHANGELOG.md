# @uberscene/render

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
- 3dc50fd: `uberscene file.tsx --slides` writes one image per slide, as `<name>-<n>.png` in `out` or the `--out` folder, and
  `--format jpg` writes JPEGs. `--asset <id>=<file>` gives the file for one asset over the media folder, for any
  export. `renderSlides` does the same from a script.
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

- 5bf76e9: `uberscene --help` no longer says the native codecs must be built with `pnpm native:build`: the first native export
  downloads them.
- 36d4736: Native H.264 encoding (`UBERSCENE_CODECS=native-encode`) is about a fifth faster. The page converts each picture to
  I420 on the GPU and sends 1.5 bytes a pixel instead of 4, and the export server streams each upload into the encoder
  as it arrives instead of holding a copy, which cuts the server's own work per frame by about two thirds. This needs
  the `uberscene-codec` built from this version, which reads I420 pictures (`UBI1`) as well as RGBA.
- bfe538d: Five small fixes:
  
  - Pressing play on an empty composition now does nothing. Before, it ran the frame loop and the audio timer forever and left the play button on.
  - An export no longer stops the whole process when a media file is deleted or moved while it runs. The page's decoder is told that the file failed.
  - An asset named like `constructor` or `toString` no longer reads a built-in JavaScript property as a file path.
  - A native-encode piece that fails now stops its encoder process right away.
  - When the native soundtrack falls back to the page, it stops the native decoders it had started.
- Updated dependencies [77058d6]
- Updated dependencies [bfe538d]
- Updated dependencies [b4b6c0e]
- Updated dependencies [e16c41d]
  - @uberscene/kit@0.8.0
  - @uberscene/sdk@0.8.0
  - @uberscene/player@0.8.0
  - @uberscene/graphics@0.8.0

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
- 19c1a11: A `<Camera>` moves the tracks written inside it as one: `<Camera id="cam" x={…} zoom={…}><Track>…</Track></Camera>`. `x` and `y` say where the view has moved in pixels, `zoom` how close it is about the frame's centre, `rotation` how far it is turned; each is a number, or keys on the video's clock. Footage, titles, shapes, layers and nested sequences on those tracks move, zoom and turn together, each keeping its own place and entrance; tracks outside the camera, captions and the background stay fixed to the screen, and tracks still draw in the order the file writes them. A file without a camera draws as before, and a composition has at most one.
  
  - The layout check measures after the camera and gives its fix in the element's own numbers; `inspect` gives the camera's values at a moment and marks the elements under it; timeline rows say which tracks the camera holds.
  - New actions `camera/add`, `camera/update` and `camera/remove`; the key actions take a camera's `x`, `y`, `zoom` and `rotation`.
  - `track/add`, `track/reorder`, `track/duplicate` and `track/restore` count a camera's tracks in the camera's place, and take `camera: true | false` to decide at its edge. In a file without a camera their positions mean what they did.
  - The shadcn editor lists the camera in the layers panel and edits its values in the inspector.
- 018a6c6: `uberscene video.tsx --check-motion` reports every stretch where nothing on screen moves for a second or more (`--min`), with what is on screen in it: small frames every 0.2 s (`--step`), drawn as the export draws them, each compared with the next by the share of pixels that changed. A contact sheet of stills cannot show a frozen video; this can. It exits 3 when it finds one, like `--check-layout`, and keeps its frames in the cache.
- f87a2f0: An overlay can move with another one: `<Shape id="hand" follow="arm" ... />`. Titles, shapes, SVG, stickers and layers take `follow`, and any of them can be followed. The follower's `box` is then read in that element's box (pixels from its top left, centred in it when `x` or `y` is left out), and that element's place, rotation, scale and `enter`/`exit` carry it, up the chain. Opacity, crop and corner rounding stay the follower's own. An element places its followers even outside its own start and duration: before it, where its entrance leaves it; after it, where it stood before its exit.
  
  - The resolver names a `follow` that does not exist, one that is not an overlay, an SVG read from a file (its size is only known once drawn), two elements on different sides of a `<Camera>`, and a circle of follows (every element in it).
  - Removing an element others follow hands them to what it followed, or to none, in the same undoable edit, with their numbers written again so they stay where they were drawn.
  - A camera `push` makes room for a following element where it really stands.
  - `uberscene inspect` says what an element follows and where it lands, and its rows carry `follow`; the layout check measures after the chain and gives its fix in the follower's own numbers; the frame cache redraws a follower when only what it follows changed.
  - Every overlay takes its size from one place (`overlaySize`), so where it is placed and how it is drawn agree; `spacesAt` and `spaceOf` (the frame and matrix an overlay is placed in) are exported from `@uberscene/player/engine`.
- b3efb1e: `--check-layout` reports a title on screen for less than 0.5 s plus 0.3 s a word (rule `read-time`), plus the time its words take to type in or appear one by one. It is worked out from the resolved timeline, points at the title's `duration`, and gives the seconds it has and the seconds it needs. `checkReadTime(state)` runs it alone. Kit exports `titleWords` and `readTimeNeeded`, and the player counts a word-by-word title's words with the same split.
- e33d671: `uberscene queue jobs.json` exports several videos in order and prints one summary at the end. A job is
  `{ file, out }` with any of `props`, `from`, `to`, `codec`, `quality`, `bitrate`, `manifest`, `draft` and `silent`,
  paths relative to the queue file. Every job is checked before the first renders. The first failure stops the queue
  unless `--continue-on-error`; the command exits 1 unless every job rendered, and `--json` prints the summary.
- 3647965: The sound kit: `uberscene sound` lists cues (tick, click, pop, snap, whoosh, swish, suck, riser, downer, thud, hit,
  boom, chime, shimmer) and beds (wind, rain, crackle, water, rumble, air) made in code, the same bytes on every
  machine, and `uberscene sound <name> [--duration <s>] [--seed <n>]` writes one into the project and adds it.
  `makeSound` and `soundWav` do the same from a script.
- 3647965: `renderStrudel` says more about each note it played: its `duration`, its `gain`, and its `voice`, the name a score
  gives a voice with `.voice("kick")`. A picture can now be drawn from the notes of one part, each on the moment it
  sounds. The Strudel page built into the cache is named by its content, so a new version of it is built instead of an
  older build being reused.
- 3647965: `renderStrudel({ code, cps, seconds })` renders a Strudel score to sound, offline in the export's Chrome, each event on the time its pattern gives it; `masterGain` and `writeStrudelWav` master it to a loudness under a ceiling and write it as a WAV (decision 0042). Strudel is AGPL-3.0-or-later and is not a dependency: the first render shows its licence and, once accepted (or with `UBERSCENE_ACCEPT_LICENCE=strudel`), installs the pinned packages (core, mini, tonal for `chord()` and `.voicing()`, transpiler, superdough) into `~/.cache/uberscene/strudel` and bundles them there.
- 3647965: A Strudel score can play samples and the General MIDI soundfonts: `samples` names the sample maps it plays from
  (`STRUDEL_SAMPLES` are the ones strudel.cc loads, for `.bank()` drum machines and the Dirt samples), and `soundfonts`
  loads the `gm_*` sounds. The render's page never reaches the network: Node answers each file it asks for from a cache,
  fetching it once.
  
  Node fetches only `https:` URLs on the sample hosts (raw.githubusercontent.com, felixroos.github.io, and the hosts of
  the score's own maps), so a score cannot have the render reach anything else.
- 0e76c23: The music against the picture, as data, with no browser:
  
  - `uberscene inspect` shows each track's role and, for music whose asset has beats, its tempo and the beats it plays; `--json` has them as `music` and `beats` rows, and `tracks[].role`.
  - `uberscene inspect --events [--in <stretch>] [--kinds <kinds>] [--json]` lists every moment of the video in time order: beats, words, cuts, elements starting and ending, markers, shots and silences. A cut, a start or an end says which beat it is nearest, in milliseconds and frames.
  - `uberscene <file> --check-sync [--json]` lists each cut and each start on screen against its nearest beat (`on`, `near`, `off`), reports the near misses (`near-beat`) and music that stops mid-beat with no fade (`music-cut-off`) with the fix, and exits 3 on issues.
  - `lint` gains `numeric-on-beat`: a numeric `in` or `out` of the music that is a beat's own time.
  - The SDK exports `timelineBeats`, `timelineEntries`, `timelineEvents`, `syncReport`, `musicRows`, `beatRows` and `nearestBeat`; the render package exports `checkSync`, `formatSync` and `formatEvents`.
- bf37a29: `--check-layout` checks titles against each other and against their box. `text-over-text` reports a title whose ink overlaps another title's, once per pair, on the one drawn over it, with a move or "start it after" as the fix. `text-fit` reports a title whose whole text (as it is once every word shows) spills out of its box, across or down, or wraps in a box the file gives a width, with the box size or font size that fixes it. A wrap in a title laid out across the frame, or at a line break the text writes, is not reported.
- 2658022: `uberscene matte talk.mp4` makes the matte `cutout` reads: it runs a matting model on every frame in headless Chrome (ONNX Runtime for the web, an optional peer dependency: `npm i -D onnxruntime-web`), writes `talk.matte.webm` beside the footage, one grey frame for each of its frames, adds it to the manifest as `talk.matte`, and sets `matte`, `matteModel` and `subjects` on the footage. It prints seconds a frame, soft edge, change between frames and how much of the picture is the subject. The default model is RobustVideoMatting ResNet-50 (GPL-3.0); `matte models` lists the others (`rvm-mobilenet`, `u2net-human`, Apache-2.0). UberScene lists models and does not ship them: the first use of one shows its licence and downloads it from its own source into `~/.cache/uberscene/models`, checked against its SHA-256 (`--accept-licence` for scripts and agents). `UBERSCENE_MODEL_REGISTRY` adds your own. The manifest type gains `matteModel`.

### Patch Changes

- 3647965: `uberscene add --bpm` and `--first-beat` work again: they crashed with "Cannot read properties of undefined", as the
  two flags were missing from the number checks.
- e03018f: `UBERSCENE_ANY_CHROME=1` lets the export run on a Chrome of another milestone, named by `UBERSCENE_CHROMIUM`, where Chrome 157 cannot be downloaded (a sandbox with a fixed Chromium). The export warns and draws; text may differ a little from the tests and from other machines. Without it, another milestone is refused as before, and the refusal now names this way out.
- 018a6c6: Beat detection puts the beats on the kick, not on a brighter hat between beats (low-frequency onsets count once more on their own), places each beat between analysis steps instead of on one, and no longer counts beats on into silence. The lint's `repeated-source` rule reads a clip with `in` and a `duration` as that long, not as playing to the end of its source, so shots cut from one long take are not warned about. The motion catalog gains a spring damping card, and the examples a film cut on the beat.
- 3647965: `inspect` and `--check-sync` tell exact beats from found ones: a music row's `grid` is `"grid"` when every beat is the same length to the millisecond (set with `uberscene add --bpm`, or music made on a clock) and `"detected"` when the beats were found in the sound. The text says "beats on a grid" or "beats found in the sound".
- 1c0cc34: Tracks under a camera can sit at a depth, for parallax: `<Track id="sky" depth={3}>` inside a `<Camera>`. The camera's `x` and `y` reach the track multiplied by `1 / (1 + depth)` and its `zoom` is pulled toward 1 by the same factor, so a far track (depth 3) moves a quarter as much, and a near one (depth -0.5) twice as much. `rotation` turns every track alike, tracks still draw in file order, and a track with no `depth` moves exactly with the camera: a file written before this renders as it did.
  
  - `depth` must be above -1 and belongs to a track inside a camera; the resolver reports either mistake with the fix.
  - A camera's `push` holds each element through its own track's view: a card on a far track gets the longer pan it needs.
  - `depthFactor` and `depthView` are exported from `@uberscene/kit/schema`; `ResolvedTrack` and the timeline rows carry `depth`.
  - `uberscene inspect` lists a track's depth, and at a moment the camera as it reaches each element on such a track. The layout check's fixes are in that track's own numbers.
  - `track/reorder`, `track/duplicate` and `camera/remove` take the `depth` off a track that ends outside the camera, and their undo puts it back (`track/reorder` takes a `depth`, `camera/add` takes `depths`).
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
- d6009d9: Times worked out by adding and subtracting seconds now land on the frame they mean. A sequence sums lengths in seconds, so 0.1 + 0.2 is 0.30000000000000004, and 0.4 minus that is 0.09999999999999998: a key, freeze, follower, step or word at 0.1 s into an element came a frame late, and a loop restarted a frame late. The time since an element started is now counted in ticks (`elapsedSeconds`), as are `stepAt`, `progress` and `loop` generators. Also fixed:
  
  - `duration={{ until }}` and generated caption words no longer round to the ms, which made them outlive a clip that ends off the ms grid (121 frames at 24 fps) by a frame and could add a frame to the export.
  - A transition as long as a clip whose length is a difference of seconds (in 1.1, out 1.3, a 0.2 s transition) is no longer refused, in the file or by `transition/add`.
  - Split, trim, move and the other edits write times without float noise, and a frame-exact time stays exact (`tidySeconds`): from 10 s up, twelve significant digits moved a split a frame late. Splitting no longer puts a key or freeze that sits right at the cut on the wrong half.
  - A partial export (`--from`, `--to`) starts and ends its sound on the frames it draws; the mixer no longer leaves out the sample at a cut; `inspect --at` and `look` describe the frame they name; `--still` picks the nearest frame, as `look` does, and never one past the end.
  - `inspect` frame numbers are the first frame that shows an element, word or cut.
  - Reverse playback no longer shows a frame twice when the container's timestamps are rounded to the ms.
  - The editor's arrow-key nudge and timeline drag put a clip on its frame's exact start.
- 3647965: The frame cache now notices changes to the code a video loads: an edit to a package it imports (a kit component in a checkout, or a new version of an installed package) draws the frames again instead of returning old ones from the cache.
- 4e51947: An image used by more than one clip no longer fails with "The image source is detached": every clip of a still image was handed the same frame, and the first clip to end closed the picture for the rest. Each clip now gets a view of its own, and the picture is closed with its source.
- 5997681: The other element kinds have folders of their own in each package, as titles and shapes do: what each is (its
  schema, its traits, its drawing, its sound) is said in one place per package, and a kind is named only there. Files
  draw and sound as before. `@uberscene/kit/schema` exports the kit's part of each kind (`ClipElement`, `AudioElement`,
  `NestedElement` and the rest).
- 7cca155: The agent skill gains `references/motion-catalog.md`: 27 techniques of motion by name (easing, anticipation, squash and stretch, stagger, word by word, hits on the beat, push in, parallax, whip pan, rack focus, match cut, match on action, speed ramp, freeze with a label, before and after, picture in picture and more), each with what it conveys, when to use it, its values, a prompt and a complete file to copy.
- 67fd771: Speed up native H.264 and ProRes exports by keeping raw frame uploads out of Chrome's DevTools network events.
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
- 7e3c8c1: Every reference between elements is in one graph, `state.refs`: an edge for each anchor, follow, transition edge,
  matched or bounded length, camera push target, ducked track, marker and scene time, with an index each way and an
  order to work them out in. The ways to refer are entries of `REF_KINDS`, and the text of a reference is read by one
  grammar, `parseRef` and `refPattern` in `@uberscene/kit/schema`.
  
  Two error codes are new, with the messages unchanged. A `follow` onto something that cannot be followed (another
  kind, an SVG read from a file) is `WRONG_KIND`, and a `follow` across the camera's edge is `WRONG_SCOPE`; both were
  `SCHEMA`. A camera `push` that names an element not on the camera's tracks is `WRONG_SCOPE`; it was `UNKNOWN_REF`.
  Code that matches on those codes needs the new names.
- a6d3e2b: Four fixes:
  
  - Edits under a composition written with an id (`<Composition id="intro">`) are saved: before, a track added there
    was dropped on save as "cannot bake". An element's id written as `` id={`t1`} `` is read too.
  - Removing two or more style keys at once, the first among them, no longer cuts the next key in half when the keys are
    spaced or split over lines (`{ size: 64,   color: "red", weight: 700, font }` became `{ ight: 700, font }`).
  - Playback that falls behind no longer freezes the preview: a seek that takes longer than a frame (4K, long keyframe
    gaps) is left to land instead of being restarted on every frame.
  - An export whose file never yields (`for (;;) {}`) stops with an error naming the stall, and closes Chrome, instead of
    hanging until it is killed.
- aea55a7: A title can decode from random glyphs: `animation={{ type: "scramble", in, stagger, step, glyphs, seed }}`. Every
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
- 8dc1010: A second agent skill, `uberscene-setup`, teaches a coding agent to install UberScene: check Node, install the packages, fetch Chrome for Testing, prove it works with a test file, and upgrade or repair it later. `uberscene skills install` writes it beside the `uberscene` skill (in `.claude/skills/uberscene-setup`, or beside the folder `--dir` names when that folder is called `uberscene`), the Claude Code plugin carries both, and `@uberscene/render` exports `installSkills`.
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
- 2717df7: The agent skill teaches the craft, not only the API: a work loop with gates (brief, three storylines and a stop for the person to pick, a plan written at the top of the file, build, check, review, render) and six new references: `story.md` (the one thing, the shape, words, signs of autopilot), `kinds.md` (launch, explainer, interview, vertical short, numbers, music, logo sting), `look.md` (where the look comes from, adjectives turned into values, defaults to avoid), `text.md` (sizes, read times, placement, captions), `sound.md` (what sets the clock, layers, effects on actions, levels measured with `look --listen`) and `review.md` (measure, look as a stranger, rank P0 to P2, the report).
- a777595: The agent skill gains `references/interview-edit.md`: a kinetic interview edit by capability and by tool, from building one. What works (titles on words, typed lines, flash cards, a colour card under the speaker, b-roll screened onto a card, a punch-in, music under the voice), what each check misses (text over text, a title that wraps, read time), how to make and judge a cut-out of the speaker until UberScene has one, and how to handle sound an agent cannot hear. `SKILL.md` says that tracks draw in file order, footage included, and that `ground` goes on shapes too.
- 7cca155: The agent skill gains `references/motion.md`: how motion carries across a cut (same axis, same direction, same speed, cut while moving), one direction per film, planning cuts first, something for the eye to follow, cause and effect, no idling, timing, and how to check cuts with `uberscene look --around` and `--motion`.
- 018a6c6: The agent skill gets numbers for motion and sound: a table of durations and eases by kind of move, springs by damping ratio (1.0 for text, 0.8 for products, 0.5 for characters, with the `damping` that gives each), stagger, overlap and follow-through; effects one frame after their picture, -14 LUFS and at most -2 dBTP measured on the rendered file too; a hero at least 15 % of the frame's width; a check for stretches where nothing moves; a "when it goes wrong" table in `review.md`; and what "done" means.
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
- Updated dependencies [7e3c8c1]
- Updated dependencies [e636352]
- Updated dependencies [a2f8872]
- Updated dependencies [a777595]
- Updated dependencies [d32aad3]
- Updated dependencies [c3b2c68]
- Updated dependencies [a03c2eb]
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
- Updated dependencies [7e3c8c1]
- Updated dependencies [8e50c29]
- Updated dependencies [bb5cdbc]
- Updated dependencies [dc57ddf]
- Updated dependencies [0e76c23]
- Updated dependencies [163763b]
- Updated dependencies [64a3e68]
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
  - @uberscene/kit@0.7.0
  - @uberscene/player@0.7.0
  - @uberscene/graphics@0.7.0

## 0.6.1

### Patch Changes

- The first 0.6 on npm. 0.6.0 was tagged but never published: its GitHub release was published before the native codecs were attached, and the repository's releases cannot be changed once published. 0.6.1 holds everything 0.6.0 lists, with its codecs attached; the release is now kept a draft until its packages are staged.
- Updated dependencies
  - @uberscene/kit@0.6.1
  - @uberscene/sdk@0.6.1
  - @uberscene/player@0.6.1
  - @uberscene/graphics@0.6.1

## 0.6.0

### Minor Changes

- 28bdc58: `uberscene blocks add <name>` copies a block into the project and records it in the manifest; with `--into video.tsx --track <id> --at <moment>` it also writes the import and a `<Layer>` holding it, leaving the video as it was if that would give it errors. `uberscene blocks update` replaces copies nobody edited and prints what differs in edited ones. The kit gets `insertLayer` in `@uberscene/sdk`, an optional `blocks` record on `AssetManifest`, and a component imported from one of the file's own modules now gets the Layer's handles, as one declared in the file does.
- 0ef018c: Six more blocks ship with the CLI: `ranked-list` (rows that slide to new places when their values change),
  `bar-race` (bars that overtake each other period by period), `chat-reveal` (a question, then a reply that types in),
  `terminal-typing` (commands typed after a prompt, their output line by line), `phone-tap` (a phone screen with
  taps that ripple and select) and `quote-build` (a quote built word by word, key words stressed). `uberscene blocks`
  lists nine.
- 68c7b7c: Blocks: scene-sized pieces of motion design that ship with the CLI. `uberscene blocks` lists them by the job each does
  (`--for`, `--aspect`, `--json`) and `--sheet` pastes their previews into one image. The first three are a grid of
  cells that fills and counts, a wall of characters that changes on the beat, and a row of points lit in turn; the
  example shorts are built on them. The kit gains `themeCss` (a theme token as a CSS value, for components that take
  `$accent`) and `blockMetaSchema`.
- 8155b03: The native codecs download on first use: the first export with `UBERSCENE_CODECS` fetches `uberscene-codec` for your machine (macOS arm64 and x64, Linux x64 and arm64 with glibc, Windows x64) from the version's GitHub release into `~/.cache/uberscene/codecs` (`UBERSCENE_CODEC_CACHE` moves it), and checks it against the SHA-256 the package carries. `npx uberscene codecs install` downloads it ahead, for a Dockerfile or a CI step. Before, the binary had to be built from the repository with Rust. `UBERSCENE_CODEC_BIN` still names a binary built elsewhere.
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
- efb3f7f: `uberscene lint <file.tsx>... [--fix] [--json]` runs the kit's static checks from the command line: one line per finding with its file, line and column, exit code 1 when an error is left. The file is read, never run. `--fix` writes the fixes the findings carry.
  
  A lint `Diagnostic` can now carry a `fix` (source edits), and `fixSource(text, options)` from `@uberscene/sdk` applies them round by round. A new rule, `deprecated-props`, reports props and values spelled the way an earlier version took them, from a `DEPRECATIONS` table (empty for now) and from `lint(text, { deprecations })`; where the new spelling is certain its fix renames the prop, respells the value or moves the prop into an object prop. The helpers it uses are exported for rules of your own: `renameProp`, `renameValue`, `movePropInto`, `movePropsInto`, `jsxTags`. The `free-code-clock` rule fixes `window.requestAnimationFrame` and the like to their bare names, and takes `willReadFrequently: true` out.
- 974c884: Clips can be written straight in `<Composition>`, with no `<Track>`: they play in the order they are written, as the video's main track, the bottom one (id `main`). `<Transition>` and `<Gap>` go between them the same way. Tracks written beside them draw on top, so adding a b-roll or title track leaves the main cut as it is. Write `<Track id="main">` around the clips when the track needs a setting of its own; the editor does that when you mute, lock or move it. A clip written after a `<Track>` gets the lint warning `main-clips-first`. `uberscene add` now prints the element to paste (`<Clip id="talk" src="asset:talk" />`), `@uberscene/sdk` gets `wrapMainTrack`, and `ResolvedTrack.implicit` marks a main track with no element. `<Composition> cannot contain <title>` now says to put it in a `<Track>`.
- 8ff4285: Experimental native codecs behind `UBERSCENE_CODECS`. `native-decode`, `native-encode` or `native` hands decoding the footage, encoding the export, or both to `uberscene-codec`, a Rust process on FilmCraft's craft-video (no FFmpeg), built from source with `pnpm native:build` or named by `UBERSCENE_CODEC_BIN`. It decodes HEVC (8 and 10 bit), ProRes and DNxHR, which Chrome cannot without hardware, alongside H.264, VP8, VP9 and AV1, falling back to the browser for an asset it cannot read. It encodes H.264 to MP4 and ProRes to `.mov` (`--codec prores`, the profile from `--quality`). The browser's codecs stay the default. `RenderResult.codecs` says which ran, and `codecModes` is exported.
- 9cfd718: The native codecs make the soundtrack too. With `UBERSCENE_CODECS=native-encode` or `native`, `uberscene-codec` encodes the sound (AAC in MP4, 24-bit PCM in `.mov`, 16-bit WAV, on FilmCraft's craft-audio); with `native`, the mix is made outside the browser from sound it decodes (AAC, Opus, MP3, AC-3, ALAC, PCM). An asset whose sound it cannot read sends the mix back to the page with a warning, and MP3 keeps the page's encoder.
- 8ff4285: The export runs on Chrome 157 only. A binary named by `UBERSCENE_CHROMIUM` (or `executablePath`) of any other version is refused when it starts, with its version and what to do instead; before, any Chrome 153 or later was taken and could draw text differently from the preview and the goldens. The downloaded Chrome for Testing is unchanged.
- 23f68a7: The mixer internals (`mixBlock`, `mixPlan`, `envelopeAt` and their types), `loadFonts` and `subjectRects` are no longer exported; the export, `inspect` and `checkLayout` use them as before. The renderer now takes its resolver and lint from `@uberscene/sdk`.
- 41f2ced: Time in ticks. Every turn of a time into a frame, a frame into a time, or a time into an audio sample now counts in ticks (1/254,016,000,000 s), which divide every frame and sample rate in use, so frame boundaries are exact and `FRAME_EPS` is gone. The kit exports the `time` module from `@uberscene/kit/schema` (`parseRate`, `frameAtSeconds`, `frameStartSeconds`, `framesUntil`, `nearestFrame`, `sampleAtSeconds`, `samplesUntil`, `timecode`, `TICKS_PER_SECOND`, `MAX_SECONDS`).
  
  `<Composition fps>` takes a whole number, an NTSC string (`"23.976"`, `"29.97"`, `"47.952"`, `"59.94"`, `"119.88"`) or `{ num, den }`. The resolved composition carries the exact `rate` beside `fps`. The player shows drop-frame timecode at 29.97 and 59.94, and the export hands the encoder the exact fraction.
  
  Breaking: `fps={29.97}` as a number is 2997/100, not NTSC, and is now an error; run `uberscene lint --fix` to write `fps="29.97"`. A composition longer than 35,459 s (about 9.85 hours), or a `sampleRate` that does not divide into ticks, is an error. Code that builds a `ResolvedState` by hand adds `composition.rate`.

### Patch Changes

- 9cfd718: A clip whose sound starts in the middle of a WebM (Opus) file now plays and exports where the file has it. It was 1 ms late, half a cycle of a 440 Hz tone, because WebM rounds block times to the millisecond and Mediabunny shifts Opus by its rounded codec delay. The preview's audio and the export's mix now decode from 120 ms before the range, so the decoder settles, and place each block on the grid its stream's blocks start on.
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
- e559ffa: A failed export no longer destroys the file it would have replaced. Videos, soundtracks, stills and contact sheets are written beside the output as a `.partial` file and renamed over it only once they are whole, so a timeout, a missing asset or a crash keeps the last good file. A still is now checked for failed media before it is written, and the partial file is removed when an export fails.
- 3d2979b: When a media fetch fails and several assets are missing, the export error names all of them, the failed one first, instead of whichever fetch happened to fail first.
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
- 3796367: Times and clamps use the kit's `round3` and `clamp01`.
- 3e4e7c5: Three export fixes:
  
  - A failed asset stops the export after the first piece it fails in, not after the last frame: a one-hour export with
    one missing image no longer renders everything before it throws. With `onAssetError: "continue"`, a missing clip
    with sound is silent, with a warning, instead of failing the soundtrack before the first frame.
  - A cancel (`signal`) stops the export at once: the browser is closed, ending the piece in flight, where before the
    piece (minutes of video in a long export) was finished first. A signal already aborted stops it before it starts.
  - The native decoder's stream (`UBERSCENE_CODECS=native-decode`) is read without copying: each picture's bytes are
    joined once, where every 64 KB chunk copied everything not yet read, about 24 times a 1080p picture.
- e410297: Three fixes:
  
  - With the native codecs on, a `uberscene-codec` process that cannot start (the binary missing, too many open files)
    fails the request or piece that asked for it, with the reason, instead of crashing the export with an unhandled
    error.
  - `uberscene skills install --force` deletes nothing it did not write. In a folder without its record it writes the
    skill beside what is there, where before it removed the folder: `--dir .claude/skills --force` deleted every other
    skill. In its own folder it replaces only the files it wrote, and keeps files you added.
  - `look` and `--still` notice a replaced file whose asset id has a dot (`asset:logo.v2`); the frame cache looked up
    `logo` instead and kept showing the old picture.
- c8d956f: Two export fixes:
  
  - An asset id can no longer name another file. The export's local server answered `/media/<id>` by joining the
    decoded id onto the media folder, so code in a file could fetch `/media/..%2F..%2F.ssh%2Fid_rsa` and read any file
    on the host. Asset ids are now only what an `asset:` reference allows (letters, digits, `_`, `-`, `.`, no `..`),
    checked in `directoryResolver`, on `/media/` and on the native codec routes.
  - A long export no longer runs out of memory. Pieces were a third of the frames per tab, so an hour at 1080p with one
    tab made pieces of about 930 MB, each held whole in the page and in Node. A piece now runs a minute at most.
- 472246e: - Number flags (`--from`, `--to`, `--step`, `--cell`, `--columns`, `--bitrate`, `--keyframe`) are checked, and a value that is not a number is an error naming the flag.
  - An export error is reported as itself; it is replaced by a missing-media error only when it is that media's fetch failing.
  - A native encode frame with an index out of range, or sent twice, is refused instead of waiting forever.
  - The frame cache is kept under 500 MB, deleting the frames used longest ago.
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
- Updated dependencies [c8d956f]
- Updated dependencies [9cfd718]
- Updated dependencies [28bdc58]
- Updated dependencies [68c7b7c]
- Updated dependencies [cf23cb8]
- Updated dependencies [327d103]
- Updated dependencies [0800d5e]
- Updated dependencies [71e136e]
- Updated dependencies [e410297]
- Updated dependencies [c8d956f]
- Updated dependencies [208c96c]
- Updated dependencies [b80a44b]
- Updated dependencies [fa69b88]
- Updated dependencies [89e5b4b]
- Updated dependencies [6e711ad]
- Updated dependencies [f654ff7]
- Updated dependencies [efb3f7f]
- Updated dependencies [974c884]
- Updated dependencies [71e136e]
- Updated dependencies [261d5b6]
- Updated dependencies [3e4e7c5]
- Updated dependencies [3796367]
- Updated dependencies [3796367]
- Updated dependencies [3796367]
- Updated dependencies [2ebd6a9]
- Updated dependencies [2daa802]
- Updated dependencies [3e4e7c5]
- Updated dependencies [23f68a7]
- Updated dependencies [49ed5eb]
- Updated dependencies [f654ff7]
- Updated dependencies [fd3e555]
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
  - @uberscene/kit@0.6.0
  - @uberscene/graphics@0.6.0

## 0.5.0

### Minor Changes

- 933fa0c: `<Layer ground>` marks a layer as a ground that other things sit on (a wall behind a game, a scrim under a title), so the layout check, `uberscene where` and `look --zones` treat it like a background. `<Three>` and `<Motion>` take it too. `uberscene inspect` prints `ground` on its line. This replaces the `data-ground` attribute on an element inside the layer, which is no longer read: a file that used it moves the marker to the `<Layer>`.
- 97d54f4: A video file may import modules of its own: `import { ChatReveal } from "./blocks/chat-reveal"`. Each is a `.ts` or `.tsx` file inside the project (the folder of the nearest `uberscene.json`), compiled and run like the file, once. `gatherLocalFiles(source, read)` collects their texts and `loadModule(source, { files })` runs them; the command line reads them from disk, refuses one outside the project, names a missing one with where it looked, passes them to the export page, and keys cached frames drawn by their code on their text.
- 24a2570: CutCraft is now UberScene. The packages are `uberscene` (the CLI, run as `npx uberscene`) and `@uberscene/kit`, `@uberscene/player`, `@uberscene/render` and `@uberscene/graphics`; change your imports from `@cutcraft/*`. The manifest is `uberscene.json`, and a `cutcraft.json` is still found. The environment variables are `UBERSCENE_*` instead of `CUTCRAFT_*`, and the caches move to `~/.cache/uberscene`.
- a8f1cd3: A file's `schema` values are knobs an editor and an agent can read. `knob.color()`, `knob.font()` and `knob.image()` mark a string that wants a colour picker, a font menu or an image picker; `.describe("…")` is the label; `z.enum` is a choice and a number's `.min()`/`.max()` bound it. `knobsOf(schema, values)` returns each with its key, kind, description, value, options and bounds. `uberscene inspect` lists them before the timeline, and `--json` has them as `knobs`. The recipes mark their colours and logos.
- 4571f15: `uberscene skills install` writes the agent skill that ships with the installed CLI into `.claude/skills/uberscene` (or `--dir`), so the skill always teaches the commands of the version you have. Run again after an upgrade, it replaces the folder it wrote; a folder with edits, or one it did not write, needs `--force`. The `@uberscene/render` package now carries the skill in `dist/skill/uberscene`, and exports `installSkill`.

### Patch Changes

- Updated dependencies [546f81a]
- Updated dependencies [4fac602]
- Updated dependencies [933fa0c]
- Updated dependencies [97d54f4]
- Updated dependencies [24a2570]
- Updated dependencies [a8f1cd3]
- Updated dependencies [34c8b8a]
  - @uberscene/kit@0.5.0
  - @uberscene/player@0.5.0
  - @uberscene/graphics@0.5.0

## 0.4.0

### Minor Changes

- 7595324: `cutcraft <file> --out video.mp4 --draft` renders the video for watching: every second frame, each shown twice as
  long, at half the width and height and the `low` quality preset. The length and the sound are unchanged. It is
  written beside `--out` as `video.draft.mp4` and never replaces the video. From code: `renderVideo({ draft: true })`
  and `draftPath(out)`.
- 09a773a: An export no longer hangs in silence. Each frame has a deadline (60 s; `--frame-timeout <s>`, or `frameTimeout` on `renderVideo`, `renderStill`, `renderLook` and `checkLayout`), and a frame that outlasts it fails the command with the frame, its time and the step it was in: `frame 412 (13.73 s) did not finish within 60 s: stuck in settle`. Any other error while a frame is drawn now names the frame too. When the browser never confirms a frame's paint and the page goes on without it, the result carries a warning with how many frames that touched.
- 19fbf0b: The manifest is found without `--manifest`: commands take the nearest `cutcraft.json` from the video file's folder upward, so videos in subfolders share one. A `manifest.json` beside the video file is still read. `cutcraft add` updates the nearest `cutcraft.json` from the current folder upward and creates one there when there is none; it used to create `manifest.json` beside the media. Without `--media`, media is looked for in the video file's folder, the manifest's folder and `media/` beside the manifest. `loadVideo` returns `manifestPath`, `directoryResolver` takes a list of folders, and `findManifest` is exported.
- 06ad6a4: A font catalogue and `cutcraft fonts`. The kit exports `FONT_CATALOG` (the bundled families and a short list from Google Fonts, each with its category, weights, roles, a line on how it looks and its pairings), `findFont`, `fontsFor`, `nearestFont` and `fontFamily`. `cutcraft fonts` prints the list, filtered with `--for` and `--category`, and `--sheet` draws the families as one image setting your words. `googleFont()` now refuses a weight or an italic a listed family does not have, and the `font-available` lint gives the declaration to write.
- 2ba9bb8: `cutcraft look` and `--still` keep the frames they draw in `.cutcraft/cache` beside the file, each under a key made from what draws it (the elements on screen with their resolved props, the media files, the composition, the fonts, the versions of CutCraft and Chrome). After an edit only the frames it changed are drawn again, and a look whose cells are all kept starts no browser. `--no-cache` draws everything again; `renderLook` and `renderStill` take a `cacheDir` and report what was `cached`. A look's sheet is now always a PNG, put together in Node from its cells: `--out sheet.jpg` is an error.
- 96b43b4: Free code runs on the video's clock in an export. The file's own `requestAnimationFrame` callbacks run once per frame with the frame's time, `performance.now()`, `Date.now()` and `new Date()` follow it, and `Math.random()` gives the same numbers in every export, so a loop written the usual way exports at the same speed on any machine. A Layer now holds CSS transitions and `element.animate()` animations at the layer's time as well as CSS animations, in the player and the export. `loadModule` takes a `scope` of names the file sees in place of globals. The `free-code-clock` lint warns about `Math.random()` (use `random(seed)`) and about `window.requestAnimationFrame`, `window.performance` and `window.Date`, which stay on the browser's clock.
- ad357a2: `cutcraft inspect video.tsx` reads a timeline back as text, with no browser: each track's elements with their seconds, the words each clip plays, effects, keyframes and cuts, or with `--json` as flat rows for `jq`. `--at` says what is on screen and heard at chosen moments, with effect values after keyframes. A moment is written the way the file is (`hook.end`, `x1`, `word:14`, `hook@word:14`, `shot:1`, `marker:intro`) or as time (`4.5`, `90f`, `2..6/0.5`). The kit exports what it is built from: `timelineRows`, `parseMoments`, `resolveMoments`, `playsOf` and `spokenWords`; `@cutcraft/render` exports `inspect` and `describeAt`.
- 4dbdc56: `cutcraft look --listen <stretch>` shows the sound of a stretch under the sheet's cells: the mix an export would write, as its level over time on a decibel scale, with a time scale, the words of the transcript where the cut says them, and silent stretches shaded. The stretch is `all`, a range such as `2..6` or `60f..180f`, or an element's id. The legend gains `listen`: the stretch, `peakDb` and `rmsDb` in dBFS (null for silence), `silences` (at least 0.3 s below -50 dBFS) and the words. The strip is kept in the frame cache under a key of the whole file and its media. `renderLook` takes `listen`, and the kit exports `listenRange`.
- 4fb0ebb: `cutcraft look --motion <stretch>` draws a short stretch as a strip of small frames at even steps, each labelled
  with its time, so a move, an entrance or a transition can be read left to right without a render. The stretch is a
  range or an element's id; `--step` sets the seconds between frames, twelve frames without it.
- d43b815: `cutcraft look --zones <zone>` draws a safe zone over every cell of a sheet: what is outside it is shaded, and each
  overlay, the captions and each named part is outlined, lime inside the zone and red where it leaves the zone or the
  frame. The legend's cells gain `things`, the rows `cutcraft where` gives for that moment. From code: the `zones`
  option of `renderLook`, and `describeThings` and `zoneRect`.
- fd5c06c: `cutcraft look video.tsx` draws many frames in one browser start, on one contact sheet with a JSON legend that says what each cell is. With no moments it skims the cut as an editor does (each clip's first frame, both sides of every cut, each overlay); `--at` takes the moments `inspect` takes, `--around <id>` follows a transition or an element coming in and going out, and `--without <id>` draws each frame with and without an effect, an adjustment or an overlay, side by side. The kit exports `aroundMoments` and `skimMoments`; `@cutcraft/render` exports `renderLook`.
- 12bdf63: The soundtrack is measured before it is clamped to full scale. `look --listen` reports `lufs` (integrated loudness, ITU-R BS.1770), `truePeakDb`, `clipped` (samples above full scale) and `clippedAt` (the time of the first), and its `peakDb` can now be above 0. `look` and `render` warn when the mix clips. The exported sound is as before: nothing limits it.
- 1a535f5: `cutcraft where <file> --at <moments>` prints where each overlay, the captions and each named part is at a moment:
  its ink as a box in pixels, whether it is in the frame and in each safe zone, and what it overlaps. An element
  inside a `<Layer>` that carries `data-name` is a named part: `where` lists it as `<layer id>/<name>`, and
  `--check-layout` now checks it on its own and reports it at the line that names it. From code: `whereThings` and
  `formatWhere`.

### Patch Changes

- 12fbb4e: Captions can be placed exactly: `x` and `y` on `<Captions>` are the middle of the captions in pixels from the
  frame's centre, `width` is the widest a line may be, and `align` is the side the lines sit against. `y` takes the
  place of `style.position`, which stays as the short form. The layout check's advice for captions names these.
- 8b3bb93: An export no longer draws the odd frame one step behind when the file sets React state from its own `requestAnimationFrame` loop. The update was left to React's scheduler and about one frame in fifty was captured before it was committed; the export page now has React commit it before the frame is painted.
- 8cf667b: `audio/setDuck` takes a track role in `duck.under`, as a file does; it used to refuse anything but a track id. `<Multicam activeAngle>` and the `multicam/setActiveAngle` action are removed: nothing in the player or the export read the prop, so it changed nothing. A file that sets it now fails with an unrecognized key. `cutcraft inspect` names the element and the edge of a transition written with `on` and `edge`, where it printed `undefined → undefined`.
- 6526cb1: A `<Layer>` can mark itself as a ground with `data-ground` on an element inside it (a scrim over the footage that titles and captions sit on). The layout check, `cutcraft where` and `look --zones` then treat it like a background beneath the footage: it is not held to the safe zone and is not reported as covering the captions.
- b4d81bb: `cutcraft --check-layout` no longer stops with "No cached paint record for element" on a video whose captions have a pause between two lines. An overlay that draws nothing at the moment measured is now counted as having no ink, which is what it has.
- Updated dependencies [96799e4]
- Updated dependencies [12fbb4e]
- Updated dependencies [22d44a7]
- Updated dependencies [b0f2630]
- Updated dependencies [98d38b7]
- Updated dependencies [1f5e897]
- Updated dependencies [9b27e92]
- Updated dependencies [06ad6a4]
- Updated dependencies [d597a1e]
- Updated dependencies [a12dd56]
- Updated dependencies [8cf667b]
- Updated dependencies [96b43b4]
- Updated dependencies [ad357a2]
- Updated dependencies [4dbdc56]
- Updated dependencies [4fb0ebb]
- Updated dependencies [fd5c06c]
- Updated dependencies [c425d5c]
- Updated dependencies [0760cb9]
- Updated dependencies [f22acb1]
- Updated dependencies [3da2e2a]
  - @cutcraft/kit@0.4.0
  - @cutcraft/player@0.4.0
  - @cutcraft/graphics@0.4.0

## 0.3.0

### Minor Changes

- bedea28: Grade with a LUT: `<Effect type="lut" params={{ src: "asset:look", amount }} />` reads a 3D `.cube` file, a new manifest asset kind `lut` that `cutcraft add look.cube` checks and lists. An effect param that names an asset is read by the shader as a texture (a LUT as a `sampler3D`, an image as a `sampler2D`), loaded before the frame that needs it. `parseCube` reads the format.

### Patch Changes

- c37a87f: In the workspace, where the export page is served from source, the exports in one process share one Vite server and close it a few seconds after the last one. A Vite server closed after each export kept about 40 MB, so a process that exported many times ran out of memory. Published packages serve the built page and are unaffected.
- fa7c303: `<Graphic>` and its 34 kinds are removed (decision 0024), with the `graphic/*` actions, the `graphic-props` and
  `deprecated-graphic` lint rules and `graphicControls`. A file that still uses `<Graphic>` gets an error naming what
  replaces it. Use the components in `@cutcraft/kit`:
  
  | Was | Now |
  |---|---|
  | `kind="lower-third"`, `-card`, `-split` | `<LowerThird>` |
  | `callout`, `speech-bubble` | `<Callout>` |
  | `badge`, `pill` | `<Badge>` |
  | `counter` | `<Counter>` |
  | `progress-bar` | `<ProgressBar>` |
  | `arrow`, `curved-arrow`, `hand-arrow` | `<Arrow>` |
  | `underline`, `marker`, `circle-scribble`, `strike` | `<Highlight>` |
  | `gradient-`, `dots-`, `grid-background` | `<Background>` |
  
  The other kinds have no component: draw them as free code (`<Svg>`, `<Motion>`, a `<Layer>`).
  
  `<Sticker src>` takes an image asset; `icon:` stickers are removed, and Lucide with them (about 0.7 MB out of every
  bundle). Draw an icon as an `<Svg>`. `@cutcraft/graphics` now holds only the free-code libraries
  (`installFreeCodeLibraries`, `/three`, `/motion`), and the kit and the player no longer depend on it.
  `GRAPHIC_ANIMATIONS` is renamed `ENTRANCE_ANIMATIONS`: they are every overlay's entrances and exits.
  
  The export also waits for an overlay's image or SVG file before it captures a frame, so a still of a sticker shows
  the image rather than nothing.
- e1e5bdb: A frame is captured only once the faces its text uses have loaded. A bundled face is fetched when text first uses it,
  so text that appeared after the first frame could be drawn in the fallback face, in stills most of all.
- Updated dependencies [e1e5bdb]
- Updated dependencies [ee3a1e9]
- Updated dependencies [6ac1d41]
- Updated dependencies [ab5cec4]
- Updated dependencies [4756002]
- Updated dependencies [1fdf930]
- Updated dependencies [bedea28]
- Updated dependencies [5b492f0]
- Updated dependencies [4b3d65d]
- Updated dependencies [7e411a0]
- Updated dependencies [7db2452]
- Updated dependencies [e7301f9]
- Updated dependencies [4e5e3cb]
- Updated dependencies [ac13aea]
- Updated dependencies [5d99f1b]
- Updated dependencies [40b5a9f]
- Updated dependencies [3847609]
- Updated dependencies [fa7c303]
- Updated dependencies [e9107f6]
- Updated dependencies [41e9b6b]
- Updated dependencies [8a0f302]
  - @cutcraft/kit@0.3.0
  - @cutcraft/player@0.3.0
  - @cutcraft/graphics@0.3.0

## 0.2.0

### Minor Changes

- [#13](https://github.com/prefix-tree/cutcraft/pull/13) [`f9ecdb4`](https://github.com/prefix-tree/cutcraft/commit/f9ecdb40e0cd3897fac4ba138b86aab700b9d28f) Thanks [@bsnisar](https://github.com/bsnisar)! - The kit's `holdLayerFrame` lets an engine layer (three.js, Motion) hold a frame until it has drawn it, so an export
  never captures a frame half drawn. `loadVideo` returns the file's `source`, which the export page loads.

- [#18](https://github.com/prefix-tree/cutcraft/pull/18) [`a7965d3`](https://github.com/prefix-tree/cutcraft/commit/a7965d3b766a4570026d7cde47f5e6525895dc3a) Thanks [@bsnisar](https://github.com/bsnisar)! - Fonts are declared in the file: `font({ family, src: "asset:brand" })` for a font file and `googleFont("Titan One")` for a Google Fonts family, each returning the family to pass as a `font` prop, a theme font or a CSS `fontFamily`. The player and the export load every declared face (`state.fonts`), WOFF2 included; the export downloads Google faces once into `~/.cache/cutcraft/fonts`, so later exports need no network. The `declaration` lint checks the calls, and `font-available` takes declared families as available.

- [#20](https://github.com/prefix-tree/cutcraft/pull/20) [`83664f3`](https://github.com/prefix-tree/cutcraft/commit/83664f327df1e106685132199f2d0506b42609ad) Thanks [@bsnisar](https://github.com/bsnisar)! - `<Composition motionBlur={{ shutterAngle: 180, samples: 8 }}>` gives the export a film camera's motion blur: the export draws each frame `samples` times across the open shutter and averages them, for footage, titles, Motion, three.js and free code alike. The preview stays sharp. The player's `exactTime` option re-renders overlays for every change of time, which the export uses for the moments inside a frame.

- [#26](https://github.com/prefix-tree/cutcraft/pull/26) [`7130e8c`](https://github.com/prefix-tree/cutcraft/commit/7130e8cf75b2c8e026f3e8950400f8106adbe98c) Thanks [@bsnisar](https://github.com/bsnisar)! - The export runs the real player in headless Chrome, so it draws everything the preview draws: any CSS in a `<Layer>`,
  three.js, Motion, declared shaders and motion blur. The first export downloads Chrome for Testing into
  `~/.cache/cutcraft/browsers`; `cutcraft browser install` does it ahead of time, and `CUTCRAFT_CHROMIUM` names your own.
  The Node renderer is gone, and with it `skia-canvas`, `satori` and `node-av`: there is no native module to install.
  
  - Formats: MP4 (H.264 or AV1, with AAC), WebM (VP9 or AV1, with Opus), MP3, WAV, and PNG or JPEG stills. `.mov`
    (ProRes), HEVC and VP8 are no longer written.
  - The soundtrack is mixed and encoded in the page; the layout check measures each overlay as the export draws it.
  - `renderVideo`, `renderStill` and `checkLayout` take `source` (from `loadVideo`), which is required; `interiors`,
    `parallel`, `speed` and `hardware` are removed, and `tabs` renders pieces on several browser pages.
    `loadVideo` no longer returns `interiors`, and `OverlayFont` is now `FontFile`.
  - CLI: `--workers`, `--speed` and `--software` are removed; `--tabs` and `cutcraft browser install` are new;
    `--codec` takes `avc`, `vp9` or `av1`.
  - `@cutcraft/player` no longer exports `@cutcraft/player/overlays`, which only the Node renderer used.

- [#7](https://github.com/prefix-tree/cutcraft/pull/7) [`0803ecf`](https://github.com/prefix-tree/cutcraft/commit/0803ecfd09d9e75c61ac504955ef7e9c7e177acd) Thanks [@bsnisar](https://github.com/bsnisar)! - The export loads a cut file the way the editor does: it may import `react`, `zod` and `@cutcraft/kit`, plus what the
  host offers (`loadVideo(file, { imports })`, `cutcraft --import`). A file that imports anything else now fails in the
  export with the editor's message. `--tsconfig` and `LoadOptions.tsconfig` are gone.

- [#21](https://github.com/prefix-tree/cutcraft/pull/21) [`0a6b41a`](https://github.com/prefix-tree/cutcraft/commit/0a6b41a6703b784288cadfbbb3e963d3b9723c22) Thanks [@bsnisar](https://github.com/bsnisar)! - Effects and transitions of your own: `defineEffect({ name, params, shader })` and `defineTransition({ name, params, shader })` declare a GLSL function and a zod schema for its params, and return the name to use as an `<Effect>` or `<Transition>` type. Params are validated and given defaults by the schema, keyframable, and passed to the shader as uniforms; transitions get both pictures and their progress. The player draws them with WebGL 2 in any browser, in the preview and the export. The `declaration` lint checks that they sit at the top of the file with a literal `name` and `shader`.

- [#19](https://github.com/prefix-tree/cutcraft/pull/19) [`47b40b0`](https://github.com/prefix-tree/cutcraft/commit/47b40b0fc69a3c338ef44c252bcc193fc505abad) Thanks [@bsnisar](https://github.com/bsnisar)! - `cutcraft add talk.mp4` writes a media file's manifest entry, probed from the file, with its words from the transcript beside it (`talk.json` from Whisper or ElevenLabs, `talk.vtt`, `talk.srt`). `parseTranscript()` reads the same formats in code; words from subtitles are marked `estimated`. `--srt` and `--vtt` write the captions the cut plays as subtitle files, and `subtitles(state, …)` returns them in code. `<Captions breakAfter={["word:5"]}>` ends a line after the named words.

### Patch Changes

- [#27](https://github.com/prefix-tree/cutcraft/pull/27) [`e5e2ef0`](https://github.com/prefix-tree/cutcraft/commit/e5e2ef0ff232c254285dc1de074d4119af3b8cc4) Thanks [@bsnisar](https://github.com/bsnisar)! - The player drops what only the removed Node renderer used: `Frame.paintFull` and `Frame.prepare`, the
  `FrameSourceHooks` argument of `mediabunnyFrameSourceFactory`, and the `intercept` argument of `Compositor.step`. A
  `path` media handle given to the player now fails with a message asking for a URL. `cutcraft browser install` keeps a
  Chrome already in the cache and no longer contacts the network for it.

- [#8](https://github.com/prefix-tree/cutcraft/pull/8) [`80a5673`](https://github.com/prefix-tree/cutcraft/commit/80a5673db211290f52e058630664af27b2327c6e) Thanks [@bsnisar](https://github.com/bsnisar)! - Every package has a README written for its users, with links to the documentation site that work on npm.
  The graphics README leads with three.js and Motion, its deprecated `<Graphic>` kinds below.
- Updated dependencies [[`f9ecdb4`](https://github.com/prefix-tree/cutcraft/commit/f9ecdb40e0cd3897fac4ba138b86aab700b9d28f), [`80a5673`](https://github.com/prefix-tree/cutcraft/commit/80a5673db211290f52e058630664af27b2327c6e), [`a7965d3`](https://github.com/prefix-tree/cutcraft/commit/a7965d3b766a4570026d7cde47f5e6525895dc3a), [`57f969f`](https://github.com/prefix-tree/cutcraft/commit/57f969fe2a316d3c70b76738eaf1eada043b3d7a), [`83664f3`](https://github.com/prefix-tree/cutcraft/commit/83664f327df1e106685132199f2d0506b42609ad), [`7130e8c`](https://github.com/prefix-tree/cutcraft/commit/7130e8cf75b2c8e026f3e8950400f8106adbe98c), [`f5cd9c7`](https://github.com/prefix-tree/cutcraft/commit/f5cd9c7b7dd1433bb1eff2e2346594baacc9d01e), [`e5e2ef0`](https://github.com/prefix-tree/cutcraft/commit/e5e2ef0ff232c254285dc1de074d4119af3b8cc4), [`0a6b41a`](https://github.com/prefix-tree/cutcraft/commit/0a6b41a6703b784288cadfbbb3e963d3b9723c22), [`0803ecf`](https://github.com/prefix-tree/cutcraft/commit/0803ecfd09d9e75c61ac504955ef7e9c7e177acd), [`47b40b0`](https://github.com/prefix-tree/cutcraft/commit/47b40b0fc69a3c338ef44c252bcc193fc505abad)]:
  - @cutcraft/kit@0.2.0
  - @cutcraft/graphics@0.2.0
  - @cutcraft/player@0.2.0
