---
editLink: false
---

# What renders

What the player and the export draw, out of what the schemas accept. Generated from `packages/kit/src/jsx/rendering.ts` by `pnpm docs:gen`; do not edit by hand.

The check's `not-rendered` warning reports everything outside these lists, so a file that checks clean renders as written.

## Values that render

- A `<Mask>` on an element other than `<Clip>`, `<Title>`, `<Shape>`, `<Svg>`, `<Sticker>`, `<Nested>`, `<Layer>` is ignored: masks render on footage and overlays only, the element shows unmasked; a second `<Mask>` is ignored: only the first `<Mask>` on an element renders.
- An overlay with a `blend` other than `normal`, a `<Mask>`, a `vignette` or `grain` is drawn into the canvas of its track, as footage is; a browser without HTML-in-Canvas (Chrome before 157, or without its CanvasDrawElement feature) draws it as a plain overlay, unblended, unmasked and without them, and says so once in the console.

## Accepted but not rendered

No value means any value except one that asks for nothing (`false`, `0`, `"none"`, `"all"`).

| element | prop | value | what happens |
|---|---|---|---|
| `<Composition>` | `background.type` | `blur` | draws as the plain colour when an overlay sits beneath the footage |
| `<Captions>` | `animation` | `typewriter` | types out only cues without word timings; cues with words show as karaoke |
