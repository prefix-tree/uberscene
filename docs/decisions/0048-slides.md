# 0048. Slides: a slide is a stretch of the video

> Status: accepted and built. `<Slides>` holds `<Slide>`s, a slide holds tracks, and what a slide holds is timed to
> the slide. The resolver turns that into the tracks and placements every tool already reads. Builds on
> [0046](./0046-how-the-vocabulary-grows.md) (a kind is a folder in each package) and
> [0045](./0045-time-as-a-class.md) (time is whole ticks).

## Context

A carousel is a post of several pages, each a still. The three in `examples/shorts/carousels` were written as one
video in which page N fills the second from N to N + 1, and the export took a frame from the middle of each second.
That worked, and it cost the file three things.

- Every element wrote its page as a time: `start={at(2)} duration={SLIDE}`, and on a clip `out={in + SLIDE}` too.
- A page was spread over the file. Its card was on one track, its footage on a second, its words on a third, each
  among the same parts of the other pages.
- The page number was kept by hand (`n={3} of={5}`), so adding a page meant renumbering the rest.

The export also had to know the convention: how long a page is, and that the still is its middle.

## Decision

**Two kinds, `slides` and `slide`.** `<Slides>` is written straight in `<Composition>`, at most once, and not inside
a `<Camera>`. It holds `<Slide>`s only. A `<Slide>` has an `id` and holds `<Track>`s only. Both are containers like
the camera: they draw nothing.

**A slide is a stretch of time.** `<Slides duration>` is the length of every slide, one second when left out. A
`<Slide duration>` is that slide's own length. Slide `i` starts where slide `i - 1` ends, and the first starts at 0.
The lengths are added as ticks, so a slide's start is exact at any frame rate. The composition is at least as long
as its slides.

**What a slide holds is timed to it.**

- An element with no `start` starts at the slide's start. A written `start` is seconds into the slide.
- An element with no `duration` lasts to the slide's end. A clip shows its source from `in` and is cut there.
- A sequence track starts at the slide's start.
- An anchor reads as it does anywhere. It may name an element of another slide.
- An element that ends after its slide is an error. The message names the element, the slide and the two fixes.

**Tracks beside `<Slides>` are ordinary.** They are timed to the video and show on every slide. Tracks draw in file
order across the edge of `<Slides>`, as they do across a camera's.

**The resolver gives ordinary output.** A slide's track is a `ResolvedTrack` with a `slide`, and its elements are
placements with the video's times. `state.slides` lists each slide's `id`, `number` (from 1) and `range`. The
player, the export, the lint rules and the editor's timeline read tracks and placements, so they needed no change to
show a carousel. The two kinds are placed too, over the time they fill, so an action can target them.

**The still's moment is a helper.** `slideStillTime(slide, rate)` is the start of the frame in the middle of the
slide, counted in ticks. An export asks it for each of `state.slides`.

**Free code asks for its slide.** A `<Layer>` on a slide's track gets `slide: { id, number, count }` on its clock.
`useSlide()` reads it. A page number is then written once.

**`<Slides>` has a default id.** Every element has an id, and a composition has one `<Slides>`, so its id is
`slides` unless the file writes one. A kind says this with `defaultId` in its kit folder.

**Three actions.** `slide/add`, `slide/remove` and `slide/reorder`. `slide/add` makes the `<Slides>` when the file
has none, and `slide/remove` of the only slide removes it, so each undoes the other exactly. `track/add` and
`track/restore` take a `slide`. `track/remove`, `track/duplicate`, `track/reorder` and `track/setLayout` keep a
slide's track in its slide.

**An action takes times of the video.** A move, a split, a trim or an added element says where on the video it
lands, as it does outside the slides. The handler writes the `start` as seconds into the slide. One helper does that
for every handler (`writtenStart` in `packages/sdk/src/actions/handler-kit.ts`). An edit that would run an element
past its slide gives the overflow error, so it is refused and the file is left as it was.

## How the resolver does it

The slides are laid out first, from the tree and the two kinds' props alone: each slide's range, and the slide of
each track. That code is in the kinds' own folders (`packages/sdk/src/elements/slides/layout.ts`), so the resolver
names neither kind.

A track is then placed as before, with one more input: its slide's range. The track's cursor starts at the slide's
start. On a free track a written `start` is added to it. An element with no length takes what is left of the slide.
An anchored element with no length takes it once its start is known.

An element's own length (its source, its `in` and `out`, its speed) does not depend on the slide, so the cache of
those is as it was. A settled track is kept with the range of its slide, and is placed again when that range
changes. A change to one slide's `duration` therefore places again only that slide's tracks and the tracks of the
slides after it. The cached resolve is held to the fresh one by tests after a duration change, a reorder, an add and
a remove.

## Consequences

- A carousel's file reads page by page, and most elements on a page write no time at all.
- Adding, removing or moving a slide moves the later slides, with no time to rewrite in them.
- An export needs `state.slides` and `slideStillTime`, and no convention of its own.
- A slide may be longer than a frame and may move, so a carousel can also be played or exported as a video.

## What it does not do

- The editor has no page view. Its layers panel lists each slide with its tracks under it, and nothing else changed.
- `track/reorder` does not move a track to another slide, or into or out of the slides.
- `duration="fill"`, `anchor="start"`, captions and a multicam keep their meaning over the whole video inside a
  slide. A `fill` on a slide before the last is therefore the overflow error.
- A slide's track is placed over the whole video as a row, not only over its slide. Its elements are in the slide.

## Alternatives set aside

- **A slide as a nested composition.** Each page its own small video, placed like a clip. It gives the page its own
  clock for free, and it hides the page's elements from the timeline, the editor and every action. A carousel is
  edited as often as a video.
- **A `slide` prop on every element.** No new nesting, but a page is still spread over the file, and a page with no
  elements does not exist.
- **Stills with no time.** A page as a frame and nothing more. It needs a second model beside the timeline in the
  player, the export and the editor, and a page could never move.
