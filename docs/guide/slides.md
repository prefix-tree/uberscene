# Slides

A carousel is a row of pages: a post of five pictures, a deck, a set of cards. Each page is a still, so no time
passes on it. Written as one video, every element of page three needs a start that says "page three", and every
start moves when a page is added before it. `<Slides>` writes the pages once, and each element says only which page
it is on.

```tsx
import { Composition, Layer, Slide, Slides, Title, Track } from "@uberscene/kit";

export default function Carousel() {
  return (
    <Composition fps={30} width={1080} height={1350}>
      <Slides>
        <Slide id="advice">
          <Track id="advice-words" layout="free">
            <Title id="advice-title">Make a hundred videos</Title>
          </Track>
        </Slide>
        <Slide id="list">
          <Track id="list-words" layout="free">
            <Title id="list-title">Improve one thing each time</Title>
          </Track>
        </Slide>
      </Slides>
    </Composition>
  );
}
```

## A slide is a stretch of time

A slide is a second of the video, unless it says another length. The first slide starts at 0. Each slide starts
where the one before it ends. The file above is a two second video: `advice` from 0 to 1, `list` from 1 to 2.

| Prop | On | What it does |
|---|---|---|
| `duration` | `<Slides>` | How long each slide is, in seconds. `1` when left out. |
| `id` | `<Slide>` | The slide's name. Every slide has one. |
| `duration` | `<Slide>` | How long this slide is, when it differs from the others. |

A still does not need a long slide. A longer one is for a slide that moves, when the carousel is also played as a
video.

`<Slides>` is written straight in `<Composition>`, and a composition has one. It holds `<Slide>`s only, and a
`<Slide>` holds `<Track>`s only. It cannot go inside a `<Camera>`.

## What a slide's elements are timed to

Inside a slide, an element is timed to the slide and not to the video.

- With no `start` it starts when the slide starts.
- With no `duration` it lasts until the slide ends. A clip shows its source from `in`, and is cut at the slide's end.
- A written `start` counts seconds into the slide. `start={0.5}` on the third slide of a carousel of one second
  slides is 2.5 s into the video.
- A track with no `layout` is still a sequence: its first element starts at the slide's start, and each one follows
  the last.
- An anchor works as it does anywhere, also to an element of another slide.

So most elements on a slide write neither `start` nor `duration`:

```tsx
<Slide id="result">
  <Track id="result-footage" layout="free">
    <Clip id="result-shot" src="asset:interview" in={9} volume={0} />
  </Track>
  <Track id="result-words" layout="free">
    <Title id="result-title">The cut</Title>
  </Track>
</Slide>
```

An element may not run past its slide. One that does is an error that names the element, the slide and the fix:
shorten the element, or give the slide a longer `duration`.

## Tracks beside the slides

A track written beside `<Slides>` is an ordinary track over the whole video, so it shows on every slide: a logo, a
ground, a frame. Tracks draw in the order the file writes them, across the edge of `<Slides>`. A track written
before it is under every slide, and one written after it is over every slide.

```tsx
<Composition fps={30} width={1080} height={1350}>
  <Track id="ground" layout="free">
    <Shape id="paper" type="rectangle" width={1080} height={1350} fill="#f2f0ea" start={0} duration="fill" />
  </Track>
  <Slides>
    <Slide id="one">...</Slide>
    <Slide id="two">...</Slide>
  </Slides>
  <Track id="mark" layout="free">
    <Title id="handle" start={0} duration="fill">@uberscene</Title>
  </Track>
</Composition>
```

## The page number

Free code in a `<Layer>` on a slide can ask which slide it is on. `useSlide()` gives the slide's `id`, its `number`
from 1, and the `count` of slides. A page number and "swipe" on every slide but the last then need no numbers kept by
hand, and stay right when slides are added or moved.

```tsx
import { useSlide } from "@uberscene/kit";

function PageNumber() {
  const slide = useSlide();
  if (!slide) return null;
  return (
    <div>
      {slide.number} / {slide.count}
    </div>
  );
}
```

`useSlide()` gives nothing in a layer on a track beside the slides. The same value is `useLayer().slide`.

## Exporting the pages

`--slides` writes one image per slide:

```sh
npx uberscene carousel.tsx --slides
```

The images are `out/carousel-1.png`, `out/carousel-2.png` and so on: the file's name, then the slide's number.
`--out <folder>` names another folder, and `--format jpg` writes JPEGs. Each image is the frame in the middle of its
slide, at the composition's size.

A slide that plays a file made elsewhere, such as a video another export rendered, takes it with `--asset`:

```sh
npx uberscene carousel.tsx --slides --asset demo-short=renders/demo.webm
```

`--asset <id>=<file>` gives the file for one asset over the media folder. It works with every export, and may be
written more than once.

From a script, `renderSlides` does the same with one browser for all the slides:

```ts
import { directoryResolver, loadVideo, renderSlides } from "@uberscene/render";

const video = await loadVideo("carousel.tsx");
await renderSlides({
  state: video.state,
  source: video.source,
  media: directoryResolver("media", video.manifest, { "demo-short": "renders/demo.webm" }),
  dir: "out",
  name: "page",
});
```

After a file resolves, `state.slides` lists the slides in order: each one's `id`, its `number`, and the `range` of
the video it fills. `slideStillTime` (from `@uberscene/sdk`) gives the moment a slide's still is taken: the start of
the frame in the middle of the slide.

`uberscene inspect` lists the slides with the seconds each fills, its still's moment and its tracks. In its JSON, a
track's row says its `slide`.

## Editing slides

Three actions change the slides, and each is undone and written back to the file like any other.

| Action | What it does |
|---|---|
| `slide/add` | Adds an empty slide named `slideId`, last or at `position`. Makes the `<Slides>` when the file has none. |
| `slide/remove` | Removes a slide with its tracks. |
| `slide/reorder` | Moves a slide to `position`, with everything on it. |

The slides after a change start earlier or later, and what they hold moves with them, since nothing on a slide
writes a time of the video.

The track actions work inside a slide. `track/add` takes a `slide` to add the track to. `track/remove`,
`track/duplicate`, `track/reorder` and `track/setLayout` keep a slide's track in its slide. `track/reorder` moves a
track among the tracks of its own slide. It does not move a track to another slide.

The other actions take times of the video, as they do outside the slides: `clip/move` to 3 s puts the element at 3 s
of the video, and the file writes its `start` as seconds into the slide. An edit that would run an element past its
slide is refused, and the file is left as it was.
