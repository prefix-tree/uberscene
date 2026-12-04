# 30 seconds

Neil Armstrong's landing as one camera move. The film has one world (`world.ts`): a desk with NASA photographs lying
on it, the Gemini 8 capsule, the Moon and the lander in the dark above. The camera never cuts. It goes into the visor
of a portrait and comes out beside the spinning capsule; the spin settles on a print, and pulling back shows the print
on the desk; from the desk it rises to the Moon, goes in through the lander's window to the computer's alarm, and
through that display to the ground coming up. The fuel left is a drawn ring, which opens into his pulse, which lies
down as the horizon.

`video.tsx` is the animatic: the whole path on estimated times, with the narration's phrases as captions and simple
shapes for the capsule and the lander.

```sh
pnpm --filter @uberscene/example-armstrong pictures   # the photographs, into media/
npx uberscene video.tsx --out out/animatic.mp4 --draft
```

The pictures are credited in [CREDITS.md](CREDITS.md).
