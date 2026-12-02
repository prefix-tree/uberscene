# LIFTOFF, up beside down

Twenty-four seconds of SpaceX launches, 1080x1080, on the score's grid (125 BPM, a bar of 1.92 s), cut as a split
screen: a launch climbing in the left half while a booster comes home in the right. The third film the
[sound-breakdown post](../tiktok/breakdown.tsx) shows above its own timeline (`pnpm --filter @uberscene/example-tiktok
render space`, with `POSTS=breakdown` for that post alone). In that post the square film fills the top from its edge,
and the timeline under it scrolls six seconds at a time, so its clips are wide enough to name; the panel shows
`video.tsx` from nine seconds until the drop.

| Beats (s) | Picture | Sound |
|---|---|---|
| 0–8 (0–3.8) | up \| down: the left half rises in from below, the Falcon Heavy lighting; the right half drops in from above on beat 1, a booster falling back; both cut every two beats, an orange line between | a whoosh on each half's entry (`align="onset"`) |
| 8–12 (3.8–5.8) | the halves slide apart, out of the frame; LIFTOFF settles in the black between them | a hit on the last letter |
| 12–31 (5.8–14.9) | the halves come back with the title across them, both cutting every two beats; the title leaves on beat 28, and the halves squeeze into the line | the build, then a riser or swell; the last beat before the drop is silent |
| 32–40 (15.4–19.2) | the drop: a 2x2 grid, one cell changing on each beat in turn, round the grid with the kick | a boom on the drop |
| 40–46 (19.2–22.1) | up \| down again: the side boosters separating beside them landing | |
| 46–50 (22.1–24) | the booster caught by the tower, full frame, to a hard stop on beat 50 | a hit on the catch |

## Two scores

Both are Strudel, on the same grid, so one film fits either. Pick one with `score`:

- `score-acid.ts` (the default), dark, minimal acid techno in A Phrygian, in the manner of Charlotte de Witte: a
  303-style acid line from the first note, its resonant filter opening over a rumble, a dark stab and a riser; the drop
  has a hard, driven kick with a rumbling tail, a clap, open hats and rides, the acid line sweeping over them.
- `score-ambient.ts`, ambient in D: a bell motif from the first note, a drone, a shimmer and a swell; the drop opens the
  chords wide over a half-time pulse, never four on the floor.

No drum plays before the drop in either. The footage plays silent, and the only sounds laid over the music are the
whooshes and hits, made by UberScene's sound kit (`uberscene sound` lists it).

```sh
npx uberscene examples/space/video.tsx --quality very-high --out examples/space/out/space-acid.mp4
npx uberscene examples/space/video.tsx --props '{"score":"ambient"}' --quality very-high --out examples/space/out/space-ambient.mp4
npx uberscene examples/space/video.tsx --check-sync     # every cut on the beat
pnpm --filter @uberscene/example-space mix              # the film at -14 LUFS
```

## Make the media

```sh
pnpm --filter @uberscene/example-space prepare-media
pnpm --filter @uberscene/example-space music      # both scores again, after a change to score-*.ts
```

It reads the Falcon Heavy stretches named in `sources.ts` from Wikimedia Commons (NASA's films, public domain) at
1080 high, one whole read per file (Commons refuses the many small reads of a seek), and needs no key. It also makes
the cues, renders both scores with Strudel (fetched on first use, AGPL-3.0-or-later; `UBERSCENE_ACCEPT_LICENCE=strudel`
accepts it) and writes `CREDITS.md`. Nothing fetched is committed.

Two clips are not on Commons: `return` and `catch`, Starship's booster coming home to the tower and caught by its arms,
filmed vertically. Put your own as `media/return.webm` and `media/catch.webm` (the liftoff film's copies are taken when
they are there). To try other shots, add a source to `sources.ts` (`file: "local"` for a clip of your own) and name its
id in `video.tsx`. Commons has more modern launches to try, all free to use:

- `NASA's SpaceX Crew-11 Isolated Launch View - Helicopter 4K 60fps (…).webm`: a Falcon 9 lifting off, from a helicopter
- `SpaceX Crew-13 High Speed Launch Footage From NASA Causeway (…).webm`: a Falcon 9 lighting, high speed
- `Falcon 9 - Starlink 10-31 Launch (1007898).webm`: a night launch and its streak
- `Starship IFT-3 Liftoff.webm` and `SpaceX Starship integrated flight test -5 - launch and catch - 13 October 2024.webm`
  (CC BY 3.0): Starship climbing, and its fifth flight's catch
