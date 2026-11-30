// The ocean film's music at 125 BPM: a warm deep-house hook and build, then a drop in the high-tech minimal manner of
// Boris Brejcha. One cycle is one 4/4 bar of 1.92 s, so beat N is at N × 0.48 s. 12.5 bars, 24 s.
//
// A short film is decided in its first seconds, so the hook is there from the first frame: a plucked lead riff over the
// keys, no drum before it. Then a part joins every two bars, a roll builds into a beat of silence, and the drop lands on
// bar 8, the start of a phrase:
//
//   bars 0–1    the hook: the pluck riff and the keys' ninth chords off the beat
//   bars 2–3    the sub bass and a rim pattern
//   bars 4–5    a pad
//   bars 6–7    a snare roll, eighths then sixteenths, rising; the keys' filter opens all the way; the bass drops out
//               for bar 7, and its last beat is silent
//   bars 8–12   the drop, high-tech minimal: the kick, clap and open hats; a rolling bass in sixteenths that skips
//               each downbeat and jumps an octave on the last; a quirky detuned lead answering the riff every other
//               bar; a vowel "voice" on the and of four; pitched tom blips left and right. The keys and the pluck step
//               back to give them room, and everything on orbit 2 is ducked on every kick
//
// It has no ending: it stops dead half way through bar 12.
//
// The keys are a Rhodes-like FM electric piano (a sine whose modulator at ratio 1 decays from bright to warm, and a
// quiet tine at ratio 14); the pluck is FM too, a bell-like ratio 2 that dies in a fifth of a second, echoed on the
// dotted eighth. `scripts/music.ts` renders it with renderStrudel. Strudel is AGPL-3.0-or-later and not part of
// UberScene; it is fetched on first use, with the drum samples the score plays. Every voice is named (`.voice`), so the
// breakdown can show it.

/** The echo's time: a dotted eighth, three sixteenths of the bar. */
const DOTTED_EIGHTH = (3 * 240) / 125 / 16;

/** Am9, Fmaj9, Cmaj9, G6/9: a bar each. */
const CHORDS = `"<[a3,c4,e4,g4,b4] [f3,a3,c4,e4,g4] [c4,e4,g4,b4,d5] [g3,b3,d4,e4,a4]>"`;
/** The stab's rhythm: off the beat, pushed once. */
const STABS = `"~ x ~ [~ x] ~ x ~ ~"`;
/** The hook, a bar a chord: it starts on the downbeat. */
const RIFF = `"<[a4 ~ e5 ~ c5 a4 ~ g4] [a4 ~ e5 ~ c5 ~ g5 e5] [g4 ~ e5 ~ d5 c5 ~ b4] [a4 ~ d5 ~ b4 ~ e5 d5]>"`;

/** Bars where each part plays, a bar a step. */
const BASS = `"<0 0 1 1 1 1 1 0 0 0 0 0 0>"`;
const RIM = `"<0 0 1 1 1 1 1 1 1 1 1 1 1>"`;
const PAD = `"<0 0 0 0 1 1 1 1 1 1 1 1 1>"`;
const DRUMS = `"<0 0 0 0 0 0 0 0 1 1 1 1 1>"`;
/** The keys' and the pluck's levels, a bar a step: lower in the drop, where the lead and the rolling bass need room. */
const KEYS_LEVEL = `"<0.26 0.26 0.26 0.26 0.26 0.26 0.26 0.26 0.17 0.17 0.17 0.17 0.17>"`;
const PLUCK_LEVEL = `"<0.5 0.5 0.5 0.5 0.5 0.5 0.5 0.5 0.36 0.36 0.36 0.36 0.36>"`;
/** The keys' low-pass, a bar a step: warm at the start, opening through the roll, open in the drop. */
const KEYS_FILTER = `"<1300 1300 1500 1500 1800 1800 2400 3400 3400 3400 3400 3400 3400>"`;

/** The keys: the body and the tine, the chords stabbed off the beat; delay and room; on orbit 2, which the kick ducks. */
const keys = `stack(
  note(${CHORDS}).struct(${STABS}).s("sine").fm(1.6).fmh(1).fmattack(0.002).fmdecay(0.3).fmsustain(0.2)
    .attack(0.005).decay(0.5).sustain(0.15).release(0.3).postgain(0.8),
  note(${CHORDS}).struct(${STABS}).s("sine").fm(1.2).fmh(14).fmattack(0.001).fmdecay(0.05).fmsustain(0)
    .attack(0.001).decay(0.1).sustain(0).postgain(0.12)
)
  // A modulator at the carrier's own frequency puts one sideband at 0 Hz: a thump on every stab, cut here.
  .hpf(140).lpf(${KEYS_FILTER}).lpq(2)
  .room(0.35).roomsize(0.6)
  .gain(${KEYS_LEVEL})
  .orbit(2)
  .voice("keys")`;

/** The pluck: the riff, bell-like and short, its echo on the dotted eighth, a little to the right. Ducked with the keys. */
const pluck = `note(${RIFF}).s("sine").fm(2.5).fmh(2).fmattack(0.001).fmdecay(0.12).fmsustain(0)
  .attack(0.002).decay(0.2).sustain(0).release(0.1)
  .hpf(300).delay(0.3).delaytime(${DOTTED_EIGHTH}).delayfeedback(0.4).pan(0.6)
  .gain(${PLUCK_LEVEL}).orbit(2).voice("pluck")`;

/** The pad: the chords held, soft saws through a closed filter, slow in and out. Orbit 2, ducked with the keys. */
const pad = `note(${CHORDS}).s("sawtooth").attack(0.8).release(1.5).hpf(120).lpf(600).room(0.6).roomsize(0.8)
  .gain(0.07).mask(${PAD}).orbit(2).voice("pad")`;

/** The sub bass of the build: the chord's root, a round sine, short notes. The drop has the rolling bass instead. */
const bass = `note("<a1 f1 c2 g1>").struct("x ~ ~ x ~ ~ x ~").s("sine").decay(0.25).sustain(0.3).release(0.05)
  .lpf(200).gain(0.7).mask(${BASS}).voice("bass")`;

/** The rim: a syncopated figure, dry. */
const rim = `s("~ ~ ~ rim ~ ~ rim ~").bank("RolandTR909").gain(0.18).mask(${RIM}).voice("rim")`;

/** The roll: eighths in bar 6, sixteenths in bar 7 with its last beat silent, rising over both. */
const roll = `s("<~ ~ ~ ~ ~ ~ sd*8 [sd*12 ~]>").bank("RolandTR909").gain(saw.range(0.08, 0.6).slow(2)).hpf(400)
  .room(0.2).voice("roll")`;

/**
 * The rolling bass: sixteenths that skip each beat, so it bounces against the kick, and an octave up on the last; a saw
 * whose filter snaps open and shut on every note. On orbit 2, ducked by the kick.
 */
const rolling = `note("<[~ a1 a1 a2]*4 [~ f1 f1 f2]*4 [~ c2 c2 c3]*4 [~ g1 g1 g2]*4>").s("sawtooth")
  .hpf(35).lpf(300).lpenv(2.5).lpa(0.003).lpd(0.07).lpq(6).decay(0.11).sustain(0).release(0.02)
  .gain(0.42).mask(${DRUMS}).orbit(2).voice("rollbass")`;

/**
 * The lead: a short playful figure in the bars between the riff's turns, leaps and quick grace notes up; a square and a
 * saw a hair apart, through a resonant filter that opens on each note.
 */
const lead = `note("<~ [~ a5 ~ [g5 a5] ~ c6 a5 ~ ~ e5 ~ g5 [f5 g5] ~ e5 ~]>")
  .s("square").superimpose((x) => x.s("sawtooth").add(note(0.08)))
  .hpf(200).lpf(900).lpenv(4).lpa(0.004).lpd(0.15).lpq(8).decay(0.16).sustain(0.2).release(0.05)
  .delay(0.2).delaytime(${DOTTED_EIGHTH}).delayfeedback(0.3)
  .gain(0.16).mask(${DRUMS}).orbit(2).voice("lead")`;

/** The voice: a saw through a vowel filter, one short syllable on the and of four, a new vowel each bar. */
const voice = `note("<a4 f4 c5 g4>").struct("~ ~ ~ ~ ~ ~ ~ x").s("sawtooth").vowel("<o a e i>").lpf(2400)
  .decay(0.18).sustain(0).release(0.05).room(0.3).gain(0.3).mask(${DRUMS}).voice("voice")`;

/** The blips: two 909 toms pitched up, short and syncopated, the first half bar left and the second right. */
const blips = `s("~ ~ mt ~ ~ lt ~ ~ ~ ~ mt ~ ~ ~ lt ~").bank("RolandTR909").speed(2).hpf(500).pan("0.25 0.75")
  .gain(0.2).mask(${DRUMS}).voice("blips")`;

/** The drop's drums: the kick ducks orbit 2 on every hit, the clap on two and four, an open hat off every beat. */
const kick = `s("bd*4").bank("RolandTR909").gain(0.85).duck(2).duckattack(0.15).duckdepth(0.7).mask(${DRUMS}).voice("kick")`;
const clap = `s("~ cp ~ cp").bank("RolandTR909").gain(0.4).room(0.2).mask(${DRUMS}).voice("clap")`;
const openHat = `s("[~ oh]*4").bank("RolandTR909").gain(0.14).hpf(6000).mask(${DRUMS}).voice("openhat")`;

/** Seconds a bar lasts: 125 beats a minute. */
export const BAR = 240 / 125;
/** Bars the film lasts. */
const BARS = 12.5;

export const SCORE = {
  // Nothing new starts after the last half bar; the score is cut, and the render's tail is silence.
  code: `stack(${keys}, ${pluck}, ${pad}, ${bass}, ${rim}, ${roll}, ${rolling}, ${lead}, ${voice}, ${blips}, ${kick}, ${clap}, ${openHat}).mask("<${"1 ".repeat(Math.floor(BARS))}[1 0] 0>")`,
  cps: 1 / BAR,
  /** The bars and the delay's and room's tail. */
  seconds: BARS * BAR + 1.5,
  bpm: 240 / BAR,
  samples: [
    "github:tidalcycles/dirt-samples",
    "https://raw.githubusercontent.com/felixroos/dough-samples/main/tidal-drum-machines.json",
  ],
} as const;
