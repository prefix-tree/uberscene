// LIFTOFF in 24 seconds: launches on the beat, the third film the sound-breakdown post shows above its own timeline.
// 1080x880 (the band a breakdown post gives its film), on the score's grid: 125 BPM, a bar of 1.92 s, so beat N is at
// N × 0.48 s; 50 beats. Two scores fit it, melodic techno and ambient (`score` picks one).
//
//   beats 0–1    a Falcon Heavy lighting at sunrise, full frame, on the hook's first note
//   beats 1–4    six tall strips slide in over it, one every half beat, a whoosh on each
//   beats 8–10   the collage closes into a thin band, then black
//   beats 10–12  LIFTOFF in engine orange, its letters settling one a sixteenth, a hit on the last
//   beats 12–32  launches in a band behind the title, a cut every two beats, the band widening; the title leaves on
//                beat 28
//   beats 32–50  the band opens to full frame on the drop, a boom on its first shot, a cut every two beats: the climb,
//                Starship's booster falling back, the side boosters separating and landing, and the booster caught by
//                the tower last
//
// It ends on a hard stop: picture and sound cut together on beat 50. The footage plays silent; the only sounds laid
// over the score are the whooshes and hits, made by UberScene's sound kit. Media: scripts/prepare.ts (sources.ts,
// CREDITS.md).
import { z } from "zod";

import { Audio, Clip, Composition, googleFont, Marker, Shape, Title, Track } from "@uberscene/kit";

export const schema = z.object({
  /** Which score plays: melodic techno or ambient, on the same grid. */
  score: z.enum(["techno", "ambient"]).default("techno"),
});

export const defaults: z.infer<typeof schema> = { score: "techno" };

const W = 1080;
const H = 880;
/** Seconds a bar lasts at 125 BPM, and a beat. */
const BAR = 240 / 125;
const BEAT = BAR / 4;
const at = (beat: number) => beat * BEAT;
/** The cues under the music, set by the mix check: the whooshes at a seventh, the hits at a fifth to a third. */
const CUE = 0.15;

const condensed = googleFont("Barlow Condensed", { weights: [800] });
const ORANGE = "#ff6a1a";

/** The six strips, left to right, landing one every half beat from beat 1. `in` is where each starts in its clip. */
const STRIPS = [
  { src: "heavy-lift", in: 2 },
  { src: "return", in: 15 },
  { src: "heavy-climb", in: 6 },
  { src: "catch", in: 2 },
  { src: "heavy-land", in: 4 },
  { src: "return", in: 40 },
] as const;
const STRIP_W = W / STRIPS.length;
const LANDS = 1;
/** The collage starts closing on beat 8 and is gone on beat 10. */
const CLOSE = 8;
const BLACK = 10;
/** The word's letters scramble from beat 10.5 and settle one a sixteenth from beat 11. */
const WORD = "LIFTOFF";
const SCRAMBLE = 10.5;
const SETTLE = 11;
/** The band from beat 12, a cut every two beats; the title leaves on beat 28; the band opens on the drop (beat 32). */
const BAND = 12;
const CUT = 2;
const TITLE_OUT = 28;
const DROP = 32;
const LAST = 46;
const END = 50;

/** The band's shots, two beats each: the tower cleared, the climb, the booster's trail. */
const BAND_SHOTS = [
  { src: "heavy-lift", in: 5 },
  { src: "roman", in: 14 },
  { src: "heavy-climb", in: 8 },
  { src: "return", in: 5 },
  { src: "heavy-lift", in: 9 },
  { src: "heavy-climb", in: 12 },
  { src: "roman", in: 17 },
  { src: "return", in: 20 },
  { src: "heavy-climb", in: 16 },
  { src: "heavy-land", in: 3 },
] as const;

/** The full-frame shots from the drop, a cut every two beats; the catch holds to the end. */
const DROP_SHOTS = [
  { id: "roman-drop", src: "roman", beat: DROP, in: 18 },
  { id: "climb-drop", src: "heavy-climb", beat: 34, in: 14 },
  { id: "descent-drop", src: "return", beat: 36, in: 33 },
  { id: "staging-drop", src: "heavy-climb", beat: 38, in: 23 },
  { id: "boosters-drop", src: "heavy-climb", beat: 40, in: 26 },
  { id: "landing-drop", src: "heavy-land", beat: 42, in: 11 },
  { id: "return-drop", src: "return", beat: 44, in: 47 },
  { id: "catch-last", src: "catch", beat: LAST, in: 12.5 },
] as const;

/** The letters a settling letter shows before it settles. */
const GLYPHS = "ABCDEFGHJKLMNOPQRSTUVWXYZ#%&@";
/** Steps of the scramble, one every two frames at 30 fps. */
const STEP = 1 / 15;

/**
 * LIFTOFF as it decodes: from beat 10.5 every letter shows a random glyph each step, and letter k settles on the k-th
 * sixteenth from beat 11. Seeded, so every render shows the same letters.
 */
function scrambleSteps(): { from: number; text: string }[] {
  let seed = 7;
  const random = () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return seed / 2_147_483_648;
  };
  const start = at(SCRAMBLE);
  const settled = at(SETTLE) + (WORD.length - 1) * (BEAT / 4);
  const steps: { from: number; text: string }[] = [];
  for (let k = 0; start + k * STEP < settled; k++) {
    const t = start + k * STEP;
    const text = [...WORD]
      .map((ch, i) => (t >= at(SETTLE) + i * (BEAT / 4) - 1e-9 ? ch : GLYPHS[Math.floor(random() * GLYPHS.length)]))
      .join("");
    steps.push({ from: t, text });
  }
  steps.push({ from: settled, text: WORD });
  return steps;
}
const STEPS = scrambleSteps();

/** Pixels each matte bar reaches past the frame's edge. */
const BLEED = 4;

/** One black bar of the matte, its height over time as [seconds from the close, pixels]. */
function matteBar(id: string, edge: "top" | "bottom") {
  const gap = (band: number) => (H - band) / 2;
  const keys: [number, number][] = [
    [0, 1],
    [at(CLOSE + 1.5) - at(CLOSE), gap(90)],
    [at(BLACK) - at(CLOSE), H / 2 + 1],
    [at(BAND) - at(CLOSE), gap(70)],
    [at(DROP) - at(CLOSE), gap(300)],
    [at(DROP) - at(CLOSE) + 0.3, 1],
  ];
  return (
    <Shape
      id={id}
      type="rectangle"
      start={at(CLOSE)}
      duration={at(DROP + 1) - at(CLOSE)}
      width={W}
      height={keys.map(([t, value], i) => ({
        at: t,
        value: value + BLEED,
        // The close and the opening on the drop are eased; the band widens evenly.
        easing: i === 0 || i === 4 ? "easeInOutCubic" : "linear",
      }))}
      fill="#000000"
      box={{ x: 0, y: edge === "top" ? -BLEED : H + BLEED, origin: edge === "top" ? "topLeft" : "bottomLeft" }}
    />
  );
}

export default function Video(props: z.infer<typeof schema>) {
  const { score } = { ...defaults, ...props };
  return (
    <Composition fps={30} width={W} height={H} background={{ type: "color", color: "#000000" }}>
      <Marker id="collage" start={at(LANDS)} label="the collage" />
      <Marker id="close" start={at(CLOSE)} label="it closes" />
      <Marker id="words" start={at(SCRAMBLE)} label="the title" />
      <Marker id="band" start={at(BAND)} label="the band" />
      <Marker id="drop" start={at(DROP)} label="the drop" />
      <Marker id="end" start={at(LAST)} label="the catch" />
      <Track id="music" layout="free" role="music">
        <Audio id="score" src={`asset:score-${score}`} start={0} duration={at(END)} volume={1} />
      </Track>

      {/* The full-frame film: the Falcon Heavy under the strips, the band's shots, then the drop. */}
      <Track id="shots" layout="free">
        <Clip id="ignition" src="asset:roman" start={0} in={11.6} duration={at(BLACK)} volume={0} fit="cover" />
        {BAND_SHOTS.map((s, i) => (
          <Clip
            key={`band-${i}`}
            id={`band-${i + 1}`}
            src={`asset:${s.src}`}
            start={at(BAND + i * CUT)}
            in={s.in}
            duration={at(CUT)}
            volume={0}
            fit="cover"
          />
        ))}
        {DROP_SHOTS.map((s, i) => (
          <Clip
            key={s.id}
            id={s.id}
            src={`asset:${s.src}`}
            start={at(s.beat)}
            in={s.in}
            duration={at((DROP_SHOTS[i + 1]?.beat ?? END) - s.beat)}
            volume={0}
            fit="cover"
          />
        ))}
      </Track>

      {/* The strips: each drops in from above the frame in a fifth of a second and stays until the collage closes. */}
      {STRIPS.map((strip, i) => (
        <Track key={strip.src} id={`strips-${i + 1}`} layout="free">
          <Clip
            id={`strip-${i + 1}`}
            src={`asset:${strip.src}`}
            start={at(LANDS + i / 2)}
            in={strip.in}
            duration={at(BLACK) - at(LANDS + i / 2)}
            volume={0}
            fit="cover"
            box={{
              x: STRIP_W * i + STRIP_W / 2,
              y: [
                { at: 0, value: -H / 2, easing: "easeOutCubic" },
                { at: 0.2, value: H / 2 },
              ],
              width: STRIP_W + 1,
              height: H,
              origin: "center",
            }}
          />
        </Track>
      ))}

      {/* The matte: two black bars that close the collage into a band, then open the band behind the title. */}
      <Track id="matte" layout="free">
        {matteBar("matte-top", "top")}
        {matteBar("matte-bottom", "bottom")}
      </Track>

      {/* The title: the word decoding in engine orange; it leaves four beats before the drop. */}
      <Track id="title" layout="free">
        {STEPS.map((s, i, all) => (
          <Title
            key={`liftoff-${i}`}
            id={`liftoff-${i + 1}`}
            start={s.from}
            duration={(all[i + 1]?.from ?? at(TITLE_OUT)) - s.from}
            style={{ font: condensed, size: 250, weight: 800, color: ORANGE, align: "center", letterSpacing: 8 }}
            box={{ x: W / 2, y: H / 2 + 10, width: 1040, height: 300, origin: "center" }}
          >
            {s.text}
          </Title>
        ))}
      </Track>

      {/* The cues: a whoosh as each strip lands, a hit as the word settles, a boom on the drop, a hit on the catch. */}
      <Track id="cues" layout="free" role="effects">
        {STRIPS.map((_, i) => (
          <Audio
            key={`whoosh-${i}`}
            id={`whoosh-${i + 1}`}
            src="asset:whoosh"
            anchor={`strip-${i + 1}`}
            align="onset"
            duration={0.7}
            // Six in a second and a half, over the quiet hook: each at a seventh of a cue.
            volume={CUE / 7}
          />
        ))}
        <Audio id="title-hit" src="asset:hit" anchor={`liftoff-${STEPS.length}`} align="onset" volume={CUE / 5} />
        <Audio id="drop-boom" src="asset:boom" anchor="roman-drop" align="onset" volume={CUE / 3} />
        <Audio id="catch-hit" src="asset:hit" anchor="catch-last" align="onset" volume={CUE / 3} />
      </Track>
    </Composition>
  );
}
