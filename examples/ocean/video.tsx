// The swell in 24 seconds, every sound laid by hand: the ocean film the sound-breakdown post shows above its own
// timeline. 1080x880 (the band a breakdown post gives its film), on the score's grid: 125 BPM, a bar of 1.92 s, so beat
// N is at N × 0.48 s; 50 beats.
//
//   beats 0–1    a surfer under a breaking wave, full frame, on the hook's first note
//   beats 1–4    six tall strips slide in over it, one every half beat, each with a whoosh and its own place's sound
//   beats 8–10   the collage closes into a thin band, then black (the bass comes in)
//   beats 10–12  THE SWELL in red, its letters settling one a sixteenth
//   beats 12–32  footage in a band behind the title, a cut every two beats, the band widening through the roll; the
//                title leaves on beat 28
//   beats 32–50  the band opens to full frame on the drop, a cut every two beats, the barrel again last
//
// It ends on a hard stop: picture and sound cut together on beat 50, in the middle of the drop, with no fade.
//
// The music leads: the footage plays silent, and its sound is laid as sound elements of its own, far under the score
// (the nature film's scripts/mix.ts checks by how much), so each one is a lane in the breakdown and can start before
// its picture. Media: scripts/prepare.ts, from Pixabay and Freesound (sources.ts, CREDITS.md).
import { Audio, Clip, Composition, googleFont, Marker, Shape, Title, Track } from "@uberscene/kit";

import { BAR } from "./score";

const W = 1080;
const H = 880;
/** Seconds a beat lasts: a quarter of the score's bar. */
const BEAT = BAR / 4;
const at = (beat: number) => beat * BEAT;
/** How early a sound comes in before its picture: the ear is led into the next shot. */
const LEAD = 0.25;
/** The recordings sit far under the music: the places' sounds, and the cues a little higher. Set by the mix check. */
const UNDER = 0.035;
const CUE = 0.15;

const condensed = googleFont("Barlow Condensed", { weights: [800] });
const RED = "#ff2b1c";

/** The six strips, left to right, landing one every half beat from beat 1, each with its own place's sound. */
const STRIPS = [
  { src: "turn", sound: "surf-near", in: 0.5 },
  { src: "reef-fish", sound: "underwater", in: 0.5 },
  { src: "gulls", sound: "gull-cries", in: 1 },
  { src: "foam-aerial", sound: "surf-far", in: 1 },
  { src: "rock-spray", sound: "rocks", in: 1.5 },
  { src: "turtle", sound: "underwater", in: 1 },
] as const;
const STRIP_W = W / STRIPS.length;
const LANDS = 1;
/** The collage starts closing on beat 8 and is gone on beat 10. */
const CLOSE = 8;
const BLACK = 10;
/** The words: the line on beat 10, the word's letters settling from beat 10.5, one a sixteenth from beat 11. */
const WORDS = 10;
const WORD = "THE SWELL";
const SCRAMBLE = 10.5;
const SETTLE = 11;
/** The band from beat 12, a cut every two beats; the title leaves on beat 28; the band opens on the drop (beat 32). */
const BAND = 12;
const CUT = 2;
const TITLE_OUT = 28;
const DROP = 32;
const LAST = 46;
const END = 50;

/** The band's shots, two beats each, each with its sound. */
const BAND_SHOTS = [
  { src: "point", sound: "surf-far" },
  { src: "topdown", sound: "surf-near" },
  { src: "big-wave", sound: "big-waves" },
  { src: "under-surface", sound: "underwater" },
  { src: "shore-aerial", sound: "surf-far" },
  { src: "lip", sound: "big-waves" },
  { src: "paddlers", sound: "surf-near" },
  { src: "sunset-wave", sound: "wind" },
  { src: "night-foam", sound: "surf-far" },
  { src: "dark-wave", sound: "big-waves" },
] as const;

/** The full-frame shots from the drop, a cut every two beats; the barrel holds to the end. */
const DROP_SHOTS = [
  { id: "crash-wide", src: "crash", beat: DROP, sound: "big-waves" },
  { id: "turn-wide", src: "turn", beat: 34, sound: "surf-near" },
  { id: "rocks-wide", src: "rocks-close", beat: 36, sound: "rocks" },
  { id: "topdown-wide", src: "topdown", beat: 38, sound: "surf-near" },
  { id: "big-wave-wide", src: "big-wave", beat: 40, sound: "big-waves" },
  { id: "splash-wide", src: "rocks-splash", beat: 42, sound: "rocks" },
  { id: "paddlers-wide", src: "paddlers", beat: 44, sound: "surf-far" },
  { id: "barrel-last", src: "barrel", beat: LAST, sound: "big-waves" },
] as const;

/** The letters a settling letter shows before it settles. */
const GLYPHS = "ABCDEFGHJKLMNOPQRSTUVWXYZ#%&@";
/** Steps of the scramble, one every two frames at 30 fps. */
const STEP = 1 / 15;

/**
 * THE SWELL as it decodes: from beat 10.5 every letter shows a random glyph each step, and letter k settles on the
 * k-th sixteenth from beat 11. Seeded, so every render shows the same letters.
 */
function scrambleSteps(): { from: number; text: string }[] {
  let seed = 11;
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
      .map((ch, i) =>
        ch === " " || t >= at(SETTLE) + i * (BEAT / 4) - 1e-9 ? ch : GLYPHS[Math.floor(random() * GLYPHS.length)],
      )
      .join("");
    steps.push({ from: t, text });
  }
  steps.push({ from: settled, text: WORD });
  return steps;
}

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
        // Each bar reaches past the frame's edge, so no row of the picture behind shows at the edge.
        value: value + BLEED,
        // The close and the opening on the drop are eased; the band widens evenly.
        easing: i === 0 || i === 4 ? "easeInOutCubic" : "linear",
      }))}
      fill="#000000"
      box={{ x: 0, y: edge === "top" ? -BLEED : H + BLEED, origin: edge === "top" ? "topLeft" : "bottomLeft" }}
    />
  );
}

export default function Video() {
  return (
    <Composition fps={30} width={W} height={H} background={{ type: "color", color: "#000000" }}>
      <Marker id="collage" start={at(LANDS)} label="the collage" />
      <Marker id="close" start={at(CLOSE)} label="it closes" />
      <Marker id="words" start={at(WORDS)} label="the title" />
      <Marker id="band" start={at(BAND)} label="the band" />
      <Marker id="drop" start={at(DROP)} label="the drop" />
      <Marker id="end" start={at(LAST)} label="the barrel" />
      <Track id="music" layout="free" role="music">
        <Audio id="score" src="asset:score" start={0} duration={at(END)} volume={1} />
      </Track>

      {/* The full-frame film: the barrel under the strips, the band's shots, then the drop. */}
      <Track id="shots" layout="free">
        <Clip id="barrel-open" src="asset:barrel" start={0} in={1.5} duration={at(BLACK)} volume={0} fit="cover" />
        {BAND_SHOTS.map((s, i) => (
          <Clip
            key={`band-${i}`}
            id={`band-${i + 1}`}
            src={`asset:${s.src}`}
            start={at(BAND + i * CUT)}
            in={1.5 + i * 0.3}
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
            in={s.src === "barrel" ? 4 : 1}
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

      {/* The title: the word decoding in red; it leaves four beats before the drop. */}
      <Track id="title" layout="free">
        {scrambleSteps().map((s, i, all) => (
          <Title
            key={`swell-${i}`}
            id={`the-swell-${i + 1}`}
            start={s.from}
            duration={(all[i + 1]?.from ?? at(TITLE_OUT)) - s.from}
            style={{ font: condensed, size: 210, weight: 800, color: RED, align: "center", letterSpacing: 4 }}
            box={{ x: W / 2, y: H / 2 + 10, width: 1040, height: 260, origin: "center" }}
          >
            {s.text}
          </Title>
        ))}
      </Track>

      {/* The places' own sounds, each in a little before its picture. */}
      <Track id="places" layout="free" role="ambience">
        <Audio
          id="barrel-open-sound"
          src="asset:big-waves"
          start={0}
          in={0.5}
          duration={at(LANDS + 1)}
          volume={UNDER}
          fade={{ out: 0.3 }}
        />
        {STRIPS.map((strip, i) => (
          <Audio
            key={`${strip.src}-near`}
            id={`${strip.src}-near`}
            src={`asset:${strip.sound}`}
            start={at(LANDS + i / 2) - LEAD}
            in={1 + i * 0.4}
            // A beat each, so two at most sound together.
            duration={BEAT + LEAD}
            volume={UNDER}
            fade={{ in: 0.08, out: 0.25 }}
          />
        ))}
        {BAND_SHOTS.map((s, i) => (
          <Audio
            key={`band-sound-${i}`}
            id={`band-${i + 1}-sound`}
            src={`asset:${s.sound}`}
            start={at(BAND + i * CUT) - LEAD}
            in={0.8 + (i % 3) * 1.2}
            duration={at(CUT) + LEAD}
            volume={UNDER}
            fade={{ in: 0.1, out: 0.3 }}
          />
        ))}
        {DROP_SHOTS.map((s, i) => (
          <Audio
            key={`${s.id}-sound`}
            id={`${s.id}-sound`}
            src={`asset:${s.sound}`}
            start={at(s.beat) - (s.beat === DROP ? 0 : LEAD)}
            in={0.5 + (i % 3) * 1.5}
            duration={at((DROP_SHOTS[i + 1]?.beat ?? END) - s.beat) + (s.beat === DROP ? 0.2 : LEAD + 0.2)}
            volume={UNDER}
            fade={{ in: s.beat === DROP ? 0 : 0.15, out: s.beat === LAST ? 0 : 0.3 }}
          />
        ))}
      </Track>

      {/* The cues on the picture: a whoosh as each strip lands, a splash on the drop, a paddle stroke from above. */}
      <Track id="cues" layout="free" role="effects">
        {STRIPS.map((_, i) => (
          <Audio
            key={`whoosh-${i}`}
            id={`whoosh-${i + 1}`}
            src="asset:whoosh"
            anchor={`strip-${i + 1}`}
            align="onset"
            duration={1}
            // Six in a second and a half: each at a quarter of a cue, so together they stay under the bed's rule.
            volume={CUE / 4}
            fade={{ out: 0.3 }}
          />
        ))}
        <Audio id="drop-splash" src="asset:splash" anchor="crash-wide" align="onset" volume={CUE / 2} />
        <Audio id="paddle-stroke" src="asset:paddle" anchor="topdown-wide" align="onset" volume={CUE / 2} />
      </Track>
    </Composition>
  );
}
