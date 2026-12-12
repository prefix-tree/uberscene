# @uberscene/graphics

## 0.8.0

### Patch Changes

- Updated dependencies [77058d6]
- Updated dependencies [e16c41d]
  - @uberscene/kit@0.8.0

## 0.7.0

### Minor Changes

- 61a4901: A clip can play a 3D scene: `<Clip src={crossing} times={{ reveal: "marker:reveal" }} />`, where `crossing` is a plain JavaScript scene file that exports `length`, `stage` (where things stand and how they move, as data) and `build` (three.js, once), and optionally `sample`. The clip treats it as footage: trims, speed, holds, transitions and the export work as they do for a file, in the scene's own seconds. A key's `at` may name a time the clip hands in, so a pose lands on a beat wherever the clip or the marker moves. `editStage` in `@uberscene/sdk` writes a viewport change into the scene file's `stage`. `installFreeCodeLibraries` installs the three.js scene source (`installSceneSource` in the kit). Video files may import plain `.js` modules.
- bb5cdbc: A 3D scene's lights are stage data: an entry with a `type` of `ambient`, `directional`, `point` or `spot` in a scene file's `stage` is a light the engine makes and poses on every frame, so its `color`, `intensity`, `position`, `lookAt`, `distance`, `decay`, `angle` and `penumbra` take constants or keys like any other channel (colour keys blend through OKLab), and `editStage` writes them. The kit exports `LIGHT_TYPES`, `LIGHT_SCHEMAS`, `isLightEntry` and `lightProblems`; the resolver reports a light's unknown type, a channel its type does not take, a value of the wrong shape, a keyed type or a light named `camera` on the clip. The crossing example's sun and fill moved into its stage, with the sun keyed to warm and dim over the shot.

### Patch Changes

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

### Patch Changes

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

## 0.5.0

### Minor Changes

- 24a2570: CutCraft is now UberScene. The packages are `uberscene` (the CLI, run as `npx uberscene`) and `@uberscene/kit`, `@uberscene/player`, `@uberscene/render` and `@uberscene/graphics`; change your imports from `@cutcraft/*`. The manifest is `uberscene.json`, and a `cutcraft.json` is still found. The environment variables are `UBERSCENE_*` instead of `CUTCRAFT_*`, and the caches move to `~/.cache/uberscene`.

### Patch Changes

- Updated dependencies [546f81a]
- Updated dependencies [4fac602]
- Updated dependencies [933fa0c]
- Updated dependencies [97d54f4]
- Updated dependencies [24a2570]
- Updated dependencies [a8f1cd3]
- Updated dependencies [34c8b8a]
  - @uberscene/kit@0.5.0

## 0.4.0

### Patch Changes

- Updated dependencies [96799e4]
- Updated dependencies [12fbb4e]
- Updated dependencies [22d44a7]
- Updated dependencies [b0f2630]
- Updated dependencies [98d38b7]
- Updated dependencies [1f5e897]
- Updated dependencies [9b27e92]
- Updated dependencies [06ad6a4]
- Updated dependencies [a12dd56]
- Updated dependencies [8cf667b]
- Updated dependencies [96b43b4]
- Updated dependencies [ad357a2]
- Updated dependencies [4dbdc56]
- Updated dependencies [4fb0ebb]
- Updated dependencies [fd5c06c]
- Updated dependencies [c425d5c]
- Updated dependencies [f22acb1]
- Updated dependencies [3da2e2a]
  - @cutcraft/kit@0.4.0

## 0.3.0

### Minor Changes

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

### Patch Changes

- Updated dependencies [e1e5bdb]
- Updated dependencies [ee3a1e9]
- Updated dependencies [6ac1d41]
- Updated dependencies [ab5cec4]
- Updated dependencies [4756002]
- Updated dependencies [1fdf930]
- Updated dependencies [bedea28]
- Updated dependencies [5b492f0]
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

## 0.2.0

### Minor Changes

- [#13](https://github.com/prefix-tree/cutcraft/pull/13) [`f9ecdb4`](https://github.com/prefix-tree/cutcraft/commit/f9ecdb40e0cd3897fac4ba138b86aab700b9d28f) Thanks [@bsnisar](https://github.com/bsnisar)! - The kit's `holdLayerFrame` lets an engine layer (three.js, Motion) hold a frame until it has drawn it, so an export
  never captures a frame half drawn. `loadVideo` returns the file's `source`, which the export page loads.

- [#14](https://github.com/prefix-tree/cutcraft/pull/14) [`57f969f`](https://github.com/prefix-tree/cutcraft/commit/57f969fe2a316d3c70b76738eaf1eada043b3d7a) Thanks [@bsnisar](https://github.com/bsnisar)! - `<Graphic>` and its kinds are deprecated and will be removed in a later release. The lint warns on each one with the
  new `deprecated-graphic` rule, and `Graphic`, `GRAPHIC_KINDS` and `graphicControls` are marked `@deprecated`. Draw the
  same things with `<Motion>`, `<Three>` or a `<Layer>`; the examples and the brand-spot recipe show how.

- [#7](https://github.com/prefix-tree/cutcraft/pull/7) [`0803ecf`](https://github.com/prefix-tree/cutcraft/commit/0803ecfd09d9e75c61ac504955ef7e9c7e177acd) Thanks [@bsnisar](https://github.com/bsnisar)! - `<Three>` and `<Motion>`: a Layer can hold a three.js scene (through React Three Fiber, or plain three.js in `setup`)
  or a Motion sequence, both on the video's clock, so they scrub both ways. `@cutcraft/graphics/libraries`
  (`installFreeCodeLibraries`), `@cutcraft/graphics/three` and `@cutcraft/graphics/motion` offer them to a cut file's
  free code. The export draws them as the player does. CSS animations inside a `<Layer>` are held at the layer's time:
  they count from the layer's start, pause with the video and scrub both ways.

### Patch Changes

- [#8](https://github.com/prefix-tree/cutcraft/pull/8) [`80a5673`](https://github.com/prefix-tree/cutcraft/commit/80a5673db211290f52e058630664af27b2327c6e) Thanks [@bsnisar](https://github.com/bsnisar)! - The `comparison` graphic's example labels its second bar "With CutCraft".

- [#8](https://github.com/prefix-tree/cutcraft/pull/8) [`80a5673`](https://github.com/prefix-tree/cutcraft/commit/80a5673db211290f52e058630664af27b2327c6e) Thanks [@bsnisar](https://github.com/bsnisar)! - Every package has a README written for its users, with links to the documentation site that work on npm.
  The graphics README leads with three.js and Motion, its deprecated `<Graphic>` kinds below.
- Updated dependencies [[`f9ecdb4`](https://github.com/prefix-tree/cutcraft/commit/f9ecdb40e0cd3897fac4ba138b86aab700b9d28f), [`a7965d3`](https://github.com/prefix-tree/cutcraft/commit/a7965d3b766a4570026d7cde47f5e6525895dc3a), [`57f969f`](https://github.com/prefix-tree/cutcraft/commit/57f969fe2a316d3c70b76738eaf1eada043b3d7a), [`83664f3`](https://github.com/prefix-tree/cutcraft/commit/83664f327df1e106685132199f2d0506b42609ad), [`7130e8c`](https://github.com/prefix-tree/cutcraft/commit/7130e8cf75b2c8e026f3e8950400f8106adbe98c), [`f5cd9c7`](https://github.com/prefix-tree/cutcraft/commit/f5cd9c7b7dd1433bb1eff2e2346594baacc9d01e), [`0a6b41a`](https://github.com/prefix-tree/cutcraft/commit/0a6b41a6703b784288cadfbbb3e963d3b9723c22), [`0803ecf`](https://github.com/prefix-tree/cutcraft/commit/0803ecfd09d9e75c61ac504955ef7e9c7e177acd), [`47b40b0`](https://github.com/prefix-tree/cutcraft/commit/47b40b0fc69a3c338ef44c252bcc193fc505abad), [`80a5673`](https://github.com/prefix-tree/cutcraft/commit/80a5673db211290f52e058630664af27b2327c6e)]:
  - @cutcraft/kit@0.2.0
