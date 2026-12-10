# The file

A UberScene video is one TSX module. [Anatomy of a video](./anatomy) introduces the elements inside it and
[Anatomy of an element](./elements) the props on each; this page covers the file around them: what it exports, what
it may import, and the few rules that keep it editable.

**See it in:** [A product launch](/examples/launch) and [A data story](/examples/data) (each has `schema` and `defaults`), [Variants from one file](/recipes/variants)
(one cut, many versions), and the [walkthrough](/guide/writing-files), which explains a whole file line by line.

```tsx
import { z } from "zod";
import { Clip, Composition, Title, Track, Transition } from "@uberscene/kit";

export const schema = z.object({
  product: z.string().describe("Product name on the title card"),
  accent: z.string().describe("Accent colour"),
});
export const defaults = { product: "Halvard", accent: "#ff5a1f" };

export default function Video({ product, accent }: z.infer<typeof schema>) {
  return (
    <Composition fps={30} width={1920} height={1080}>
      <Track id="main">
        <Clip id="hook" src="asset:founder" in="word:12" out="word:23.end" />
        <Transition id="x1" type="crossfade" duration={0.4} />
        <Clip id="broll" src="asset:product" in="shot:1" out="shot:1.end" fit="cover" />
      </Track>
      <Track id="overlays">
        <Title id="title" anchor="hook" at="word:14" duration={2.8} style={{ color: accent }}>{product}</Title>
      </Track>
    </Composition>
  );
}
```

The file is the whole project ([Introduction](./introduction)): the editor edits it, the player plays it and the
export renders it.

## What a file exports

| Export | Is |
|---|---|
| `default` | A component that returns a `<Composition>`: the video. |
| `schema` | Optional. A zod object of the values someone should be able to change. |
| `defaults` | Optional. The values the video renders with. |
| `manifest` | Optional. The media the file uses; the command line uses it instead of the nearest `uberscene.json`, unless given `--manifest`. |

## What a file may import

A file may import `react`, `zod` and `@uberscene/kit`. The app that loads it can offer more, such as three.js (see
[Free code](./free-code#libraries)). An import the app doesn't offer fails with a message that lists what it does
offer.

It may also import modules of its own, by a path that starts with `./` or `../`: a component it uses in several
videos, a scene kept in a file of its own, a list of data.

```tsx
import { ChatReveal } from "./blocks/chat-reveal";
import { STATS } from "../data/stats";
```

Each is a `.ts` or `.tsx` file inside the project (the folder of the nearest `uberscene.json`, or the file's folder
without one), and the path may leave out the extension or name a folder with an `index.tsx`. It may import the same
things the file may, its own modules included. The command line reads them from disk, the export takes them with the
file, and a cached frame drawn by their code is drawn again when one of them changes. An app that loads files itself
gathers them with `gatherLocalFiles` and passes them to `loadModule` as `files`.

To an editor, a component from one of these modules is like any component in a `<Layer>`: its props where the file
uses it are the handles, and its inside is code.

## The lint

The rules on this page are checked by the **lint**: `lint()` from `@uberscene/sdk`. An editor runs it on the
file as you type and shows its findings like a compiler's warnings, each naming its rule (`literal-ids`). The command
line doesn't run it yet. [Lint](./editing#lint) lists every rule.

## `schema` and `defaults` are the knobs

`schema` describes the values someone should be able to change: a product name, a colour, a call to action. An
inspector shows a control for each field, using its description as the label. Changing one renders the video with the
new value, and saving rewrites the `defaults` literal and nothing else.

```tsx
import { z } from "zod";
import { knob } from "@uberscene/kit";

export const schema = z.object({
  product: z.string().describe("Product name in the title"),
  accent: knob.color().describe("Colour of the title and the rule under it"),
  heading: knob.font().describe("Font of the title"),
  logo: knob.image().describe("Logo on the closing card"),
  look: z.enum(["dark", "light"]).describe("Background of the closing card"),
  cards: z.number().int().min(1).max(6).describe("How many feature cards"),
});
export const defaults = {
  product: "Halvard", accent: "#ff5a1f", heading: "Inter", logo: "asset:logo", look: "dark", cards: 3,
};
```

The control follows the kind. Strings, numbers and booleans get a text field, a number field (bounded by `min` and
`max`) and a switch; a `z.enum` gets a menu. Three strings want more than a text field, and the kit marks them:

| Helper | Holds | Control |
|---|---|---|
| `knob.color()` | Any CSS colour, or a theme token such as `$primary` | A colour picker |
| `knob.font()` | A family the file can use: bundled, or declared with `font()` or `googleFont()` | A font menu |
| `knob.image()` | An asset reference (`asset:logo`) or a URL | An image picker |

Describe each value by what it means in the video, not by its type: "Colour of the title", not "accent colour".
`uberscene inspect` lists the knobs before the timeline, and `knobsOf(schema, defaults)` returns them to an app that
builds its own controls.

How an editor treats a prop depends on what it is written as:

| Written as | In the editor |
|---|---|
| A literal, `out={9}` | Editable: a drag rewrites the value. |
| A schema value, `color={accent}` | Bound: a drag changes the value in `defaults`, and every element that reads it follows. |
| An expression, `out={start + 2}` | Locked: nothing says what a new value should become. The editor offers to replace it with a literal first, and the lint warns (`expression-locked`). |

## Timeline elements and free code

`<Composition>`, `<Track>`, `<Clip>`, `<Audio>`, `<Transition>`, `<Captions>` and the other timeline elements render
nothing themselves. UberScene reads their props to place footage and sound in time, and an editor edits those props
from its timeline. That only works for elements it knows, so a `<div>` placed straight in a track draws nothing and
the lint warns about it.

Everything drawn over the footage can be free code: put it in a `<Layer>` and any React, CSS, canvas or WebGL renders
([Free code](./free-code)). The ready-made `<Title>`, `<Shape>`, `<Svg>` and the rest, and components like
`LowerThird` built from them, cover the common cases with props an inspector can edit
([Elements, components and free code](./elements#elements-components-and-free-code)).

## Every element has a literal id

`hook`, `broll`, `title`. A drag on the timeline finds its element by id, and the edit it makes names the same id.
The player puts `data-el="hook"` on what it draws, so an editor can select things in the preview too.

- An id written as an expression, like ``id={"clip-" + n}``, can't be found that way, so the lint reports it
  (`literal-ids`). Inside a [helper](#helpers) that makes several elements, a generated pattern is fine.
- Ids must be unique among timeline elements. An `id` on a `<div>` inside a Layer is ordinary HTML and doesn't count.
- Elements that differ only by data can be written once, in a `.map` over a list of literals
  ([Repeated elements](#repeated-elements)).

### Repeated elements

Three clips that differ only in id, source time and box can be written once. Declare the list at the top of the file
as `const` with `as const`, each entry an object of literals, and read the id from a field of the entry:

```tsx
const THUMBS = [
  { id: "hook-short", at: 1.6 },
  { id: "points-short", at: 19 },
  { id: "twist-short", at: 33 },
] as const;

// in the default export:
<Track id="thumbs" layout="free">
  {THUMBS.map((thumb, i) => (
    <Clip key={thumb.id} id={thumb.id} src="asset:short" in={thumb.at} volume={0} box={BOXES[i]} />
  ))}
</Track>
```

Each entry makes an element the editor finds by its id, as if it were written out. The id is a field
(`id={thumb.id}`) or a template literal of fields (``id={`thumb-${thumb.key}`}``), and each field it reads is a
string or a number in every entry. Other props may read anything, the index too.

The lint warns about any other `.map` in the default export that makes elements, and says what it lacks: a list that
is not `as const`, one declared inside a function or imported, an entry that is not literal, an id from the index
`i` or from a computed value, a field one entry lacks. Those elements play, but the editor can't address them. Two
entries that give the same id are a `unique-ids` error at the second entry.

An edit writes into the list when it can: a trim of `in={thumb.at}` changes that entry's `at`. Anything else (a
prop the map writes once for every entry, a computed prop, a delete, a move, a split) first writes the map out as
one element per entry, then makes the edit there ([Editing](./editing#elements-a-map-makes)).

## Everything about an element is a prop

What an element is, how it moves and what it looks like are its props. A value that changes over time is a list of
keys in place of the value; effects are a list; a clip's speed ramp is keys on `speed`, its held frames `freezes`.

```tsx
<Clip id="broll" src="asset:product" in="shot:1" out="shot:1.end" fit="cover"
  transform={{ scale: [{ at: 0, value: 1, easing: "easeInOutSine" }, { at: 6, value: 1.08 }] }}
  effects={[{ type: "vibrance", amount: 0.2 }]} />
```

An editor finds a key by the element's id, the prop's path and the key's time, and an effect by its place in the list,
so nothing inside needs an id of its own ([Keys, effects and speed](./animation)). Things with a time and shape of
their own, such as masks and hand-written captions, are children
([What it holds](./elements#_7-what-it-holds-children)).

## Helpers

A function that returns timeline elements is a helper. Use one to write a group of elements once, such as a name card:

```tsx
function NameCard({ who, what }: { who: string; what: string }) {
  return <>
    <Shape id="lt-bg" anchor="close" offset={0.5} duration={3.2} type="rectangle" width={760} height={150} />
    <Title id="lt-who" anchor="lt-bg" duration={3.2}>{who}</Title>
    <Title id="lt-what" anchor="lt-bg" offset={0.2} duration={3}>{what}</Title>
  </>;
}
```

| Used | In the editor |
|---|---|
| Once | Fully editable: its elements resolve to plain values, and the editor edits them directly. |
| Twice or more | Its elements are marked as generated. The first edit to one copy writes that helper's output into the file as literals, then applies the change. |

::: warning Helpers must be pure
UberScene calls a helper like a plain function to find its elements, so a helper that makes timeline elements must be
pure: no state or effects, and no hooks other than `useT()` and `useLayer()`. The lint checks this (`pure-helpers`).
Components that only draw, inside a `<Layer>`, can use any hooks they like.
:::

## A whole file inside another {#nested-file}

A helper returns elements for this file's frame. Another file is a whole video: its own frame size, its own frame
rate, its own props. `<Nested>` places either. Import the other file's default export and give it as `of`:

<Example src="previews/guide/nested-file" alt="Two rounded pictures of the same vertical short on a dark page: the whole short on the left with amber type, and the middle of it on the right with teal type, a moment later">

<<< @/../examples/showcase/guide/nested-file.tsx

</Example>

- **Its own size.** The other file is drawn at the width and height its `<Composition>` says, footage and overlays
  alike, and the result is placed like a clip of that size: `box` says where, `fit` how it fills the box (`contain`
  when left out), `transform` turns it, rounds its corners and fades it.
- **A part of it.** `transform.crop` shows a part of its frame, in fractions of its width and height from its top
  left, as it does for a clip. A crop of the middle half of a 9:16 short fits a box nearly square.
- **Its own rate.** `in`, `out` and its length are in the other file's seconds. A file at 24 frames a second inside
  one at 60 holds each of its frames, as a 24 frame clip does.
- **Its props.** `props` is what the other file's function is called with. The file's `defaults` are not added:
  write every prop it needs. Without `props`, the function is called with the nested element's own props, without
  `of` and `id`, as a helper given to `of` always was.
- **Its sound.** It plays, under the nested element's `volume`. Write `volume={0}` for a silent picture.
- **Its media.** Its assets are read from this file's manifest, so they must be in it under the same ids.

When `of` returns tracks and no `<Composition>`, nothing changes: the tracks are drawn in this file's frame, at its
rate.

What does not work:

- `of="file:..."`. A path is not read. The resolver says so and names the fix: import the default export.
- `nested/extract` on a whole file. Its elements are placed in another frame, so the action is refused and says why.
- Fonts the other file declares with `font()` or `googleFont()` are found among a file's exports, and `of` takes
  only the default one. Export them from the file that nests it too: `export { serif } from "./band"`.
- The layout check does not look inside a nested element.

Its `theme` and `background` are its own and stay inside it.

## Next

- [Timing](./time): every way to say when.
- [Free code](./free-code): what a layer can draw.
- [Editing](./editing): how an editor changes the file, and every lint rule.
- [Variants from one file](/recipes/variants): one cut, many versions from `schema`.
