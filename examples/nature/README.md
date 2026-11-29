# Nature, every sound laid by hand

About twenty-five seconds of nature, 1080x880, on the score's grid (a bar is 1.9632 s, about 122 BPM), with every
sound placed in code: the film the [sound-breakdown post](../tiktok/breakdown.tsx) shows above its own timeline
(`pnpm --filter @uberscene/example-tiktok render nature`, with `POSTS=breakdown` for that post alone).

| Beats (s) | Picture | Music |
|---|---|---|
| 0–4 (0–2) | a skier, full frame | the electric-piano arpeggio alone |
| 4–8 (2–3.9) | six tall strips slide in, one every half beat, a whoosh on each (`align="onset"`) | the arpeggio |
| 8–10 (3.9–4.9) | the collage closes into a thin band, then black | |
| 10–16 (4.9–7.9) | "moving sounds from", then THE WILD in red, its letters settling one a sixteenth | the pad comes in |
| 16–36 (7.9–17.7) | footage in a band behind the title, a cut every two beats, the band widening | bass and hats |
| 36–50 (17.7–24.5) | the band opens to full frame on the drop, a cut every two beats, the fire pit last | the 909 kick and clap, ducking the piano and pad, to a hard stop on beat 50: no fade, no ending |

The music leads. The score (`score.ts`, Strudel) is an arpeggio in 5/8 phrases over a 4/4 bar on a synthesised FM
electric piano, with a filter envelope and a slow sweep, a little detune, delay, a wide room and a slow pan; a supersaw
pad, hats and a triangle bass under it, and the drums only in the drop. The places' own sounds are laid under it, each
in a quarter second before its picture, and `scripts/mix.ts` holds them there:

```sh
pnpm --filter @uberscene/example-nature mix   # recordings 25 LU or more under the music, the film at -14 LUFS
```

## Make the media

```sh
pnpm --filter @uberscene/example-nature prepare-media
```

It fetches the stretches named in `sources.ts` with `scripts/fetch.ts`: footage from Pixabay (needs `PIXABAY_API_KEY`;
Pixabay's own sound tracks are silent, so none is used) and recordings from Freesound, CC0 (needs
`FREESOUND_API_KEY`). It levels every recording to one loudness, renders the score with Strudel (fetched on first use,
AGPL-3.0-or-later; `UBERSCENE_ACCEPT_LICENCE=strudel` accepts it), adds everything with its waveform and onset, and
writes `CREDITS.md`. Nothing fetched is committed.

## Check and render

```sh
npx uberscene examples/nature/video.tsx --check-sync     # every cut on the beat (the title's scramble steps fall between beats on purpose)
npx uberscene examples/nature/video.tsx --quality very-high --out examples/nature/out/nature.mp4
```
