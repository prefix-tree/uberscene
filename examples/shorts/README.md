# Shorts

Short vertical explainers. Each is one file, and each answers one "how does that work?" question in 20 seconds to
two minutes, at 1080x1920, with its words kept inside the area TikTok, Reels and Shorts leave clear.

Three are pure animation with no footage: everything on screen is drawn by code on the video's clock. One is a talking
head cut out of a real interview, with captions and cards timed by the words of its transcript.

| File | What it explains |
|---|---|
| `game-lighting.tsx` | How game lighting fakes it: a small room with no lighting, then direct light, shadows, bounce light, ambient occlusion and bloom switched on one at a time. |
| `lunar-eclipse.tsx` | Why there is no lunar eclipse every month, and why the Moon turns red: five cuts from a NASA interview, with word-timed captions, type cards, badges and a quotation. Footage credit in `media/CREDITS.md`. |
| `one-pixel.tsx` | How a game lights a room, told by following one dot of the screen: why real light is too slow to copy, then five cheats (facing the lamp, the shadow, the bounce, the corners, the glow). Two stages: a 3D room, and the same room cut in half as a diagram with a brightness number on every dot. Subtitles only, timed word by word for a voice to be added, with sound cues on the picture's beats. A first cut. |
| `snake-heart.tsx` | No explanation, a small film: a game of snake played on a wall of Chinese characters. The snake eats the characters of one phrase (我爱你), every character of the wall changes at its own pace, and it curls up into a heart made of the phrase, with a pop for every character eaten and a chime as the heart closes. The game is written out in the file as a list of steps; the phrase and the colour are props. |
| `notes-to-cut.tsx` | A product explainer built from blocks: a request for a launch video, the reply that plans it, a terminal that checks and renders it, a ranking of which scene holds people, and a closing quote. Five placements of four blocks (`quote-build` twice), each placed with `uberscene blocks add --into` and given its words as props; timed by `narrate()`, with sound cues. |
| `lighting-explained.tsx` | Every lighting trick a game uses, one at a time, each on the same small stage shown twice: without the trick on top, with it underneath. The opening and the first three so far: direct light, the shadow map, ambient light. |
| `raw-vs-edit.tsx` | Making videos with AI, as a reel: the MrBeast podcast excerpt as it was shot, small on the left under "Raw video", and the short cut from it (`hundred-videos.tsx`) larger on the right under "AI edit". Where the short brings in a graphic, the edit grows to fill the frame; where the talk turns, it goes back beside the raw. Two elements show how the edit is built, each a prop: `crop`, a frame on the raw marking the part the edit shows, moving as it reframes (the framings are shared with the short in `hundred-videos-framing.ts`), and `timeline`, the edit's parts as blocks with a playhead. Its sound is the edit's (the voice with its cues), with `music`, a quiet lo-fi loop of our own about 20 LU under the voice (`score-lofi.ts`, rendered to `media/lofi.mp3` by `UBERSCENE_ACCEPT_LICENCE=strudel pnpm music`). The labels and the accent are props too (`--props '{"after":"Claude edit"}'`). `pnpm variants` renders versions to compare into `out/` (plain, each element alone, both, and both without the music). It plays the rendered short, so render `hundred-videos` first: `pnpm --filter @uberscene/example-shorts render hundred-videos raw-vs-edit`. |
| `clip-band.tsx` | A podcast clip as a "clip band": the 16:9 conversation across the middle of a black frame, graded dark, a headline above it with its key phrase bold and underlined, and captions on the picture timed to the words, the ones that carry the point in big serif capitals stacked a word a line, the rest in small lowercase. The show is the `SHOW` constant at its top (the clip, its first and last word, the headline, and the phrases with the words each spans); another show is a copy of the file with its own `SHOW`. This one cuts the MrBeast excerpt: `npx tsx ../../packages/cli/cli.js clip-band.tsx --out out/clip-band.mp4` (the repository's own CLI; `npx uberscene` runs the published one). |

## Carousels

Slide posts for a feed, at 1080x1350, in `carousels/`: one composition each, a `<Slide>` a page inside `<Slides>` (a second each), exported as PNGs with
`pnpm carousels` (or `pnpm carousels ai-edit`) into `out/carousel-<post>-<n>.png`. The pieces they share (the page,
its type, frames, outlines, an editor window) are in `carousels/parts.tsx`.

| File | What it is |
|---|---|
| `carousels/ai-edit.tsx` | "Make 100 videos": MrBeast's advice on the Lex Fridman Podcast in his words (make a hundred videos, improve something each time, his list), then what the AI edit of that clip did, so the time goes to his list. Five slides. Plays the rendered short, so run `pnpm render hundred-videos` first. |
| `carousels/code-edit.tsx` | "Code is the new edit": a cut on words, a look that is four numbers, a show that is data, and an agent that writes the file, quoting `clip-band.tsx` as it is. |
| `carousels/clip-anatomy.tsx` | "Anatomy of a viral podcast clip": the clip band taken apart in five slides (the headline, the two voices of type, the grade, the timing). Each slide nests `clip-band.tsx` itself (`<Nested of={ClipBand}>`), at a moment of its own. |

## On the documentation site

`game-lighting.tsx` is on the [examples page](https://uberscene.prefixtree.xyz/examples#how-game-lighting-fakes-it).
Its video and poster in `docs/public/shorts` are made by:

```sh
pnpm --filter @uberscene/example-shorts render
```

`one-pixel.tsx` is there as well, [under its own heading](https://uberscene.prefixtree.xyz/examples#one-pixel).
`lunar-eclipse.tsx` is there too, [with its sound](https://uberscene.prefixtree.xyz/examples#a-talking-head-with-cards).

## Render one

Every short reads what it plays from `media/`: the interviews their clips, and `one-pixel.tsx`, `snake-heart.tsx`
and `hundred-videos.tsx` their sound cues, made by `media/sounds.ts` (`pnpm sounds` writes any that are missing).
`game-lighting.tsx` needs nothing:

```sh
npx uberscene lunar-eclipse.tsx --out out/lunar-eclipse.mp4
```

```sh
npx uberscene game-lighting.tsx --out out/game-lighting.mp4
```

Look at it without rendering the whole film:

```sh
npx uberscene look game-lighting.tsx --at 1.5,8,12.5,17,21.5,25.5 --out look.png
```

The words and the two wall colours are props, so a variant needs no edit:

```sh
npx uberscene game-lighting.tsx \
  --props '{"hook":"Your favourite game is lying to you.","warmWall":"#7a4fd6","coolWall":"#e0a526"}' \
  --out out/game-lighting-purple.mp4
```

## How game-lighting.tsx is made

- The room is a `<Three>` scene: plain three.js in `setup`, and a function of the layer's time that sets every light
  and the camera for each frame.
- Each trick is a number from 0 to 1 worked out from the time. Direct light, shadows and bounce light are the
  strengths of lights. Ambient occlusion is baked into the vertices once, in `setup`, and faded in.
- Bloom is not in the scene: it is a `glow` `<Effect>` on the `<Three>` tag, with keyframes.
- The words are ordinary subtitles at the top: a `<Captions>` element with one `<Caption>` per line, each with its
  start and end, so an editor can retime or reword them. They say only how each trick works.
- The row of chips at the bottom is one `<Layer>` with a small React component that reads the video's time.

## How lunar-eclipse.tsx is made

- Every cut is made on a word: `<Clip in="word:5" out="word:19.end">`. The clip is 79 seconds of an interview and
  the film plays five pieces of it.
- The captions come from the transcript (`<Captions src="asset:eclipse">`), with a box behind the word being said.
- Each card line, badge and highlight names the word it comes in on (`at="word:15"`) and lasts until its clip ends
  (`duration={{ until: "why" }}`). No time is typed as seconds, so trimming a clip moves everything said over it.
- The speaker is shown two ways from one square source: filling the frame, and in a box under a card with a `Shape` border
  drawn round it. Both are a `transform` on the clip.
- The accent colour and the opening lines are props.
