---
editLink: false
---

# Components

Ready-made pieces: lower thirds, callouts, counters, cards and the like. Import them from `@uberscene/kit` and write them on a track like any element. Generated from `packages/kit/src/components` by `pnpm docs:gen`.

<div class="cc-cards">
<PreviewCard code hover title="LowerThird" link="/reference/components/lower-third" src="previews/components/lower-third" text="A name and a role in the lower third, on a card or beside an accent bar." />
<PreviewCard code hover title="Callout" link="/reference/components/callout" src="previews/components/callout" text="A note in a box, with a line drawn to what it is about." />
<PreviewCard code hover title="Badge" link="/reference/components/badge" src="previews/components/badge" text="A short word on a pill that pops in." />
<PreviewCard code hover title="Counter" link="/reference/components/counter" src="previews/components/counter" text="A number that counts to its value, with a label." />
<PreviewCard code hover title="ScrambleText" link="/reference/components/scramble-text" src="previews/components/scramble-text" text="A title that decodes from random glyphs, its letters settling one after another." />
<PreviewCard code hover title="TypeCard" link="/reference/components/type-card" src="previews/components/type-card" text="A card of big type that builds line by line, with pills and struck-out lines." />
<PreviewCard code hover title="TimelineView" link="/reference/components/timeline-view" src="previews/components/timeline-view" text="A film's own timeline as an editor shows it: lanes, clips with their names, waveforms, a moving playhead." />
</div>

## Anatomy of a component

A component is an ordinary function that returns the kit's own elements: titles, shapes, SVG, and a layer where something moves every frame. So it behaves like the elements it is made of.

```tsx
<LowerThird id="name" start={0.5} duration={4} name="Maya Chen" role="Head roaster, Halvard" />
```

| Part | How it works |
|---|---|
| `id` | Names the component. Each element it makes has an id that starts with it: `name-card`, `name-bar`, `name-name`, `name-role`. |
| Timing | The same props as any element: `start`, or `anchor` with `at` and `offset`, and `duration`, including `{ until: id }`. Its parts come in and go out inside that time. |
| Position | `box`, with `x` and `y`, is the component's centre in pixels from the frame's top left, as every element's `box` measures. An axis left out is centred on the frame, whatever its size, except where a component sets a default (`LowerThird` and `Callout`), which suits a 1920x1080 frame: on another size, give those a box. |
| Look | Colours default to theme tokens (`$primary`, `$surface`, `$text`) and text to the theme's fonts, so a theme restyles every component. |
| Its own props | The words and options it draws, listed on its page: `name` and `role` for a lower third, `to` and `format` for a counter. |
| In an editor | Its props are editable in an inspector. Editing one of its parts writes that use out into the file as plain elements, and the edit applies to them. |

Any function that returns elements works the same way, so you can write your own ([Helpers](/guide/the-file#helpers)). [Anatomy of an element](/guide/elements) covers the parts every element shares.
