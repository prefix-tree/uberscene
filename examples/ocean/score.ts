// The ocean film's music: warm deep house at 120 BPM. FM keys play ninth chords on the off-beats over a round sub bass
// and swung hats; the 909 kick and clap come in only for the drop. One cycle is one 4/4 bar of 2 s, so beat N is at
// N × 0.5 s. 12.5 bars, 25 s.
//
// It moves in phrases of four bars, and every change lands on a phrase's first bar:
//
//   bars 0–3    warm-up: the keys behind a closed filter, the pad under them; the strips and the title
//   bars 4–7    build: the hats and the sub bass come in, and the keys' filter opens a step a bar; the bass drops out
//               for the last bar, so the drop's kick and bass arrive together
//   bars 8–12   the drop: kick, clap and open hats, the bass back, the keys ducked on every kick, to the cut at 12.5
//
// One effect moves at a time: the keys' filter, through the build. The drop stays clean.
//
// It has no ending: it stops dead half way through bar 12, with nothing ringing after it.
//
// The keys are synthesised, a Rhodes-like FM electric piano: a sine body whose modulator (ratio 1) decays from bright
// to warm, and a quiet tine (ratio 14) for the attack. `scripts/prepare.ts` renders it with renderStrudel. Strudel is
// AGPL-3.0-or-later and not part of UberScene; it is fetched on first use, with the drum samples the score plays.
// Every voice is named (`.voice`), so the breakdown can show it.

/** Am9, Fmaj9, Cmaj9, G6/9: a bar each. */
const CHORDS = `"<[a3,c4,e4,g4,b4] [f3,a3,c4,e4,g4] [c4,e4,g4,b4,d5] [g3,b3,d4,e4,a4]>"`;
/** The stab's rhythm: off the beat, pushed once. */
const STABS = `"~ x ~ [~ x] ~ x ~ ~"`;
/** The keys' low-pass, a bar a step: closed in the warm-up, open through the build, held in the drop. */
const KEYS_FILTER = `"<700 750 800 850 1000 1400 1900 2600 3200 3200 3200 3200 3200>"`;

/** The keys' level, a bar a step: low in the warm-up, rising through the build. */
const KEYS_LEVEL = `"<0.18 0.19 0.2 0.21 0.24 0.26 0.28 0.3 0.32 0.32 0.32 0.32 0.32>"`;

/** The keys: the body and the tine, the chords stabbed off the beat; delay and room; on orbit 2, which the kick ducks. */
const keys = `stack(
  note(${CHORDS}).struct(${STABS}).s("sine").fm(1.6).fmh(1).fmattack(0.002).fmdecay(0.3).fmsustain(0.2)
    .attack(0.005).decay(0.5).sustain(0.15).release(0.3).postgain(0.8),
  note(${CHORDS}).struct(${STABS}).s("sine").fm(1.2).fmh(14).fmattack(0.001).fmdecay(0.05).fmsustain(0)
    .attack(0.001).decay(0.1).sustain(0).postgain(0.12)
)
  // A modulator at the carrier's own frequency puts one sideband at 0 Hz: a thump on every stab, cut here.
  .hpf(140).lpf(${KEYS_FILTER}).lpq(2)
  .delay(0.2).delaytime(0.375).delayfeedback(0.35)
  .room(0.35).roomsize(0.6)
  .gain(${KEYS_LEVEL})
  .orbit(2)
  .voice("keys")`;

/** Bars where each part plays, a bar a step. */
const PAD = `"<1 1 1 1 1 1 1 1 1 1 1 1 1>"`;
const HATS = `"<0 0 0 0 1 1 1 1 1 1 1 1 1>"`;
const BASS = `"<0 0 0 0 1 1 1 0 1 1 1 1 1>"`;
const DRUMS = `"<0 0 0 0 0 0 0 0 1 1 1 1 1>"`;

/** The pad: the chords held, soft saws through a closed filter, slow in and out. Orbit 2, ducked with the keys. */
const pad = `note(${CHORDS}).s("sawtooth").attack(0.8).release(1.5).hpf(120).lpf(600).room(0.6).roomsize(0.8)
  .gain(0.07).mask(${PAD}).orbit(2).voice("pad")`;

/** The sub bass: the chord's root, a round sine, short notes that leave room for the kick. */
const bass = `note("<a1 f1 c2 g1>").struct("x ~ ~ x ~ ~ x ~").s("sine").decay(0.25).sustain(0.3).release(0.05)
  .lpf(200).gain(0.7).mask(${BASS}).voice("bass")`;

/** The hats: closed sixteenths swung, quiet, accented off the beat. From the build on. */
const hats = `s("hh*16").bank("RolandTR909").gain("0.05 0.07 0.1 0.07").hpf(8000).swingBy(1/6, 8)
  .mask(${HATS}).voice("hats")`;

/** The drop's drums: the kick ducks orbit 2 on every hit, the clap on two and four, an open hat off every beat. */
const kick = `s("bd*4").bank("RolandTR909").gain(0.85).duck(2).duckattack(0.15).duckdepth(0.7).mask(${DRUMS}).voice("kick")`;
const clap = `s("~ cp ~ cp").bank("RolandTR909").gain(0.4).room(0.2).mask(${DRUMS}).voice("clap")`;
const openHat = `s("[~ oh]*4").bank("RolandTR909").gain(0.14).hpf(6000).mask(${DRUMS}).voice("openhat")`;

/** Seconds a bar lasts. */
export const BAR = 2;
/** Bars the film lasts. */
const BARS = 12.5;

export const SCORE = {
  // Nothing new starts after the last half bar; the score is cut, and the render's tail is silence.
  code: `stack(${keys}, ${pad}, ${bass}, ${hats}, ${kick}, ${clap}, ${openHat}).mask("<${"1 ".repeat(Math.floor(BARS))}[1 0] 0>")`,
  cps: 1 / BAR,
  /** The bars and the delay's and room's tail. */
  seconds: BARS * BAR + 1.5,
  bpm: 240 / BAR,
  samples: [
    "github:tidalcycles/dirt-samples",
    "https://raw.githubusercontent.com/felixroos/dough-samples/main/tidal-drum-machines.json",
  ],
} as const;
