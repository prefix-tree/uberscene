# The swell, every sound laid by hand

Twenty-four seconds of ocean and surf, 1080x880, on the score's grid (125 BPM, a bar of 1.92 s), with every sound
placed in code: the second film the [sound-breakdown post](../tiktok/breakdown.tsx) shows above its own timeline
(`pnpm --filter @uberscene/example-tiktok render ocean`, with `POSTS=breakdown` for that post alone). In that post
the panel under the film swaps: the timeline for the strips, `score.ts` through the band (each voice lit while it
sounds), `video.tsx` through the build (each element lit while it is on screen), and the timeline again on the drop.

| Beats (s) | Picture | Music |
|---|---|---|
| 0–1 (0–0.5) | a surfer under a breaking wave, full frame | the plucked hook, from the first note |
| 1–8 (0.5–3.8) | six tall strips slide in, one every half beat, a whoosh on each (`align="onset"`) | the hook over the keys |
| 8–10 (3.8–4.8) | the collage closes into a thin band, then black | the sub bass and a rim |
| 10–12 (4.8–5.8) | THE SWELL in red, its letters settling one a sixteenth | |
| 12–32 (5.8–15.4) | footage in a band behind the title, a cut every two beats, the band widening; the title leaves on beat 28 | the pad, then a snare roll; the bass drops out, and the last beat is silent |
| 32–50 (15.4–24) | the band opens to full frame on the drop, a splash on its first shot, a cut every two beats, the barrel last | high-tech minimal: a rolling bass, a quirky lead, a vowel voice, tom blips, the kick, clap and open hats, to a hard stop on beat 50 |

The music leads. The score (`score.ts`, Strudel) is warm deep house up to the drop: a plucked FM riff and Rhodes-like
FM keys on the off-beats, a part joining every two bars, with no drum hits. The drop goes to the high-tech minimal
manner of Boris Brejcha. The places' own sounds are laid under it, each in a quarter second before its picture, and the
nature film's mix check holds them there:

```sh
pnpm --filter @uberscene/example-ocean mix   # recordings 25 LU or more under the music, the film at -14 LUFS
```

## Make the media

```sh
pnpm --filter @uberscene/example-ocean prepare-media
pnpm --filter @uberscene/example-ocean music      # the score again, after a change to score.ts
```

It fetches the stretches named in `sources.ts` with the nature film's `scripts/fetch.ts`: footage from Pixabay (needs
`PIXABAY_API_KEY`) and recordings from Freesound, CC0 (needs `FREESOUND_API_KEY`). It levels every recording to one
loudness, renders the score with Strudel (fetched on first use, AGPL-3.0-or-later; `UBERSCENE_ACCEPT_LICENCE=strudel`
accepts it), adds everything with its waveform and onset, and writes `CREDITS.md`. Nothing fetched is committed.

## Check and render

```sh
npx uberscene examples/ocean/video.tsx --check-sync     # every cut on the beat (the title's scramble steps fall between beats on purpose)
npx uberscene examples/ocean/video.tsx --quality very-high --out examples/ocean/out/ocean.mp4
```
