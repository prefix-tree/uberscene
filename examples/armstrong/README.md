# 30 seconds

Neil Armstrong's landing as one camera move through one room: a dark studio, a wooden desk under one lamp, NASA
photographs lying on it, and a model of the Gemini 8 capsule. The camera never cuts, and nothing is wiped by a wash:
each change of place is carried by an object crossing the lens or by a pull of focus.

| File | What it holds |
|---|---|
| `film.tsx` | The film: one `<Three>` for the picture and one layer for the type. |
| `move.ts` | The chapters in order, the phrases and the labels. |
| `opening.ts` | 0 to 11 s: the helmet print, the desk, the model that becomes Gemini 8 and crosses the lens. |
| `desk.ts` | 11 to 22 s: the trainer lifting off its print, the calendar page, night, the year. |
| `moon.ts` | 22 to 34 s: the Moon's disc lifting off its print, the lander standing up out of its photograph, in at its hull to the computer's alarm. |
| `descent.ts` | 34 to 48 s: through the alarm's first figure to the ground, the fuel ring, his pulse, the horizon. |
| `home.ts` | 48 to 58 s: the horizon becomes a photograph of a television on the desk; his face; the name. |
| `set.ts` | The room: desk, cutting mat, prints, the capsule model, the lights. |
| `lens.ts` | The lens: depth of field and motion blur in one pass, the path between keys, a point's place in the frame. |
| `label.tsx` | The type: captions, and bracket labels on a leader line that follow what they name. |

It is silent so far: the voice and the score come next.

```sh
pnpm --filter @uberscene/example-armstrong pictures   # the photographs, models and textures, into media/
npx uberscene film.tsx --props '{"review":true}' --out out/film.mp4 --tabs 4 --frame-timeout 600
```

A frame is drawn 24 times for its blur, and takes about 26 s without a graphics card. `review` draws the film at two
thirds the size with 12 draws a frame, about 8 s a frame; `--from` and `--to` render it in pieces.

The pictures, models and textures are credited in [CREDITS.md](CREDITS.md).
