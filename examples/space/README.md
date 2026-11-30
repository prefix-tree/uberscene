# LIFTOFF, scored twice

Twenty-four seconds of modern launches, 1080x880, on the score's grid (125 BPM, a bar of 1.92 s): the third film the
[sound-breakdown post](../tiktok/breakdown.tsx) shows above its own timeline (`pnpm --filter @uberscene/example-tiktok
render space`, with `POSTS=breakdown` for that post alone). It is built like [the swell](../ocean): a hook on the
first frame, a collage, a title over a band, and a drop to full frame. In the post the panel under the film shows the
timeline for nine seconds, then `video.tsx` until the drop, then the timeline to the end.

| Beats (s) | Picture | Sound |
|---|---|---|
| 0–1 (0–0.5) | a Falcon Heavy lighting at sunrise, full frame | the score's hook from the first note |
| 1–8 (0.5–3.8) | six tall strips slide in, one every half beat | a whoosh on each (`align="onset"`) |
| 8–10 (3.8–4.8) | the collage closes into a thin band, then black | |
| 10–12 (4.8–5.8) | LIFTOFF in engine orange, its letters settling one a sixteenth | a hit on the last letter |
| 12–32 (5.8–15.4) | launches in a band behind the title, a cut every two beats, the band widening; the title leaves on beat 28 | the build, then a riser or swell; the last beat before the drop is silent |
| 32–50 (15.4–24) | full frame on the drop: the climb, Starship's booster falling back, the side boosters separating and landing, and the booster caught by the tower last | a boom on the drop, a hit on the catch, to a hard stop on beat 50 |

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
