// LIFTOFF's second score, ambient at 125 BPM in D. One cycle is one 4/4 bar of 1.92 s, so beat N is at N × 0.48 s:
// 12.5 bars, 24 s, the drop on bar 8 (beat 32), the same grid as the techno score's, so one film fits both.
//
//   bars 0–1    the hook: a bell motif over a soft pad, from the first note, its echo on the dotted eighth
//   bars 2–3    a sub drone on the chord's root
//   bars 4–5    a shimmer: the chord tones two octaves up, slow eighths, a long echo
//   bars 6–7    a swell: noise and the pad rising; the drone drops out for bar 7, and its last beat is silent
//   bars 8–12   the drop: the chords opened wide, a half-time pulse (a kick on one, a snare in a big room on three,
//               never four on the floor), the bell an octave up, the drone back; the chords ducked on the kick
//
// Every voice is named (`.voice`), so the breakdown can show it.

const DOTTED_EIGHTH = (3 * 240) / 125 / 16;

/** Dmaj9, Bm11, Gmaj9, A6/9: a bar each. */
const CHORDS = `"<[d3,a3,c#4,e4,f#4] [b2,f#3,a3,d4,e4] [g2,d3,f#3,a3,b3] [a2,e3,f#3,b3,c#4]>"`;
/** The hook, eight steps a bar. */
const MOTIF = `"<[f#5 a5 ~ e5 ~ d5 e5 ~] [d5 f#5 ~ e5 ~ b4 ~ ~] [b4 d5 ~ a5 ~ f#5 e5 ~] [c#5 e5 ~ b4 ~ a4 ~ ~]>"`;

const DRONE = `"<0 0 1 1 1 1 1 0 1 1 1 1 1>"`;
const SHIMMER = `"<0 0 0 0 1 1 1 1 1 1 1 1 1>"`;
const SWELL = `"<0 0 0 0 0 0 1 [1 1 1 0] 0 0 0 0 0>"`;
const DROP = `"<0 0 0 0 0 0 0 0 1 1 1 1 1>"`;
/** The pad's level and filter, a bar a step: soft, rising through the swell, open on the drop. */
const PAD_LEVEL = `"<0.06 0.06 0.06 0.06 0.07 0.07 0.09 0.11 0.08 0.08 0.08 0.08 0.08>"`;
const PAD_FILTER = `"<700 700 800 800 900 900 1300 1900 2600 2600 2600 2600 2600>"`;
/** The bell an octave up on the drop. */
const BELL_OCTAVE = `"<0 0 0 0 0 0 0 0 12 12 12 12 12>"`;

/** The bell: FM at an inharmonic ratio, a long ring, the echo to the left. */
const bell = `note(${MOTIF}).add(note(${BELL_OCTAVE})).s("sine").fm(2.2).fmh(3.5).fmattack(0.001).fmdecay(0.6).fmsustain(0.05)
  .attack(0.002).decay(1.2).sustain(0).release(0.6)
  .delay(0.4).delaytime(${DOTTED_EIGHTH}).delayfeedback(0.5).pan(0.4).room(0.6).roomsize(0.9)
  .gain(0.42).voice("bell")`;

/** The pad: the chords held, triangles and a quiet saw, slow in and out. Ducked by the drop's kick. */
const pad = `note(${CHORDS}).s("<triangle>").superimpose((x) => x.s("sawtooth").add(note(0.1)).gain(0.5))
  .attack(1.2).release(2).lpf(${PAD_FILTER}).room(0.8).roomsize(0.95)
  .gain(${PAD_LEVEL}).orbit(2).voice("pad")`;

/** The drone: the chord's root held all bar, a sine an octave under the bass. */
const drone = `note("<d1 b0 g1 a1>").s("sine").attack(0.3).release(0.6).lpf(160).gain(0.22).mask(${DRONE}).voice("drone")`;

/** The shimmer: the chord tones two octaves up, every eighth, a long echo across the stereo. */
const shimmer = `note("<[d6 a6 f#6 e6]*2 [b5 f#6 d6 e6]*2 [g5 d6 b5 a5]*2 [a5 e6 c#6 b5]*2>").s("triangle")
  .decay(0.25).sustain(0).release(0.3).hpf(800)
  .delay(0.55).delaytime(${DOTTED_EIGHTH}).delayfeedback(0.6).pan(sine.range(0.2, 0.8).slow(2)).room(0.7)
  .gain(0.07).mask(${SHIMMER}).orbit(2).voice("shimmer")`;

/** The swell: noise rising through a filter over two bars, its last beat cut. */
const swell = `s("white").lpf(saw.range(300, 6000).slow(2)).hpf(200).attack(0.01).release(0.02)
  .gain(saw.range(0.0, 0.12).slow(2)).room(0.6).mask(${SWELL}).voice("swell")`;

/** The drop's chords: wide detuned saws, opened, held for the bar. Ducked by the kick. */
const wide = `note(${CHORDS}).s("sawtooth").superimpose((x) => x.add(note(-0.14)).pan(0.2), (x) => x.add(note(0.14)).pan(0.8))
  .attack(0.04).release(1).hpf(160).lpf(3200).room(0.6).roomsize(0.9)
  .gain(0.035).mask(${DROP}).orbit(2).voice("chords")`;

/** The half-time pulse: a kick on one and before three's snare, which rings in a big room; the kick ducks orbit 2. */
const kick = `s("[bd ~ ~ ~] [~ ~ ~ ~] [~ ~ ~ ~] [~ ~ bd ~]").bank("RolandTR909").gain(0.85).lpf(3000)
  .duck(2).duckattack(0.3).duckdepth(0.6).mask(${DROP}).voice("kick")`;
const snare = `s("~ ~ sd ~").bank("RolandTR909").gain(0.32).room(0.8).roomsize(0.95).lpf(5000).mask(${DROP}).voice("snare")`;

const BAR = 240 / 125;
const BARS = 12.5;

export const AMBIENT = {
  code: `stack(${bell}, ${pad}, ${drone}, ${shimmer}, ${swell}, ${wide}, ${kick}, ${snare}).mask("<${"1 ".repeat(Math.floor(BARS))}[1 0] 0>")`,
  cps: 1 / BAR,
  seconds: BARS * BAR + 2.5,
  bpm: 240 / BAR,
  samples: [
    "github:tidalcycles/dirt-samples",
    "https://raw.githubusercontent.com/felixroos/dough-samples/main/tidal-drum-machines.json",
  ],
} as const;
