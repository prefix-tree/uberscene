// The ocean film's music: warm deep house at 120 BPM. One cycle is one 4/4 bar of 2 s, so beat N is at N × 0.5 s.
// 12.5 bars, 25 s.
//
// A short film is decided in its first seconds, so the hook is there from the first frame: a hit on the downbeat and a
// plucked lead riff over the keys. Then a part joins every two bars, a roll builds into a beat of silence, and the drop
// lands on bar 8, the start of a phrase:
//
//   bars 0–1    the hook: a 909 kick and crash on the first beat, the pluck riff, the keys' ninth chords off the beat
//   bars 2–3    the sub bass and swung hats
//   bars 4–5    a rim pattern and a pad
//   bars 6–7    a snare roll, eighths then sixteenths, rising; the keys' filter opens all the way; the bass drops out
//               for bar 7, and its last beat is silent
//   bars 8–12   the drop: a crash, the kick, clap and open hats, the bass back, the keys ducked on every kick
//
// It has no ending: it stops dead half way through bar 12.
//
// The keys are a Rhodes-like FM electric piano (a sine whose modulator at ratio 1 decays from bright to warm, and a
// quiet tine at ratio 14); the pluck is FM too, a bell-like ratio 2 that dies in a fifth of a second, echoed on the
// dotted eighth. `scripts/music.ts` renders it with renderStrudel. Strudel is AGPL-3.0-or-later and not part of
// UberScene; it is fetched on first use, with the drum samples the score plays. Every voice is named (`.voice`), so the
// breakdown can show it.

/** Am9, Fmaj9, Cmaj9, G6/9: a bar each. */
const CHORDS = `"<[a3,c4,e4,g4,b4] [f3,a3,c4,e4,g4] [c4,e4,g4,b4,d5] [g3,b3,d4,e4,a4]>"`;
/** The stab's rhythm: off the beat, pushed once. */
const STABS = `"~ x ~ [~ x] ~ x ~ ~"`;
/** The hook, a bar a chord: it starts on the downbeat. */
const RIFF = `"<[a4 ~ e5 ~ c5 a4 ~ g4] [a4 ~ e5 ~ c5 ~ g5 e5] [g4 ~ e5 ~ d5 c5 ~ b4] [a4 ~ d5 ~ b4 ~ e5 d5]>"`;

/** Bars where each part plays, a bar a step. */
const BASS = `"<0 0 1 1 1 1 1 0 1 1 1 1 1>"`;
const HATS = `"<0 0 1 1 1 1 1 1 1 1 1 1 1>"`;
const RIM = `"<0 0 0 0 1 1 1 1 1 1 1 1 1>"`;
const PAD = `"<0 0 0 0 1 1 1 1 1 1 1 1 1>"`;
const DRUMS = `"<0 0 0 0 0 0 0 0 1 1 1 1 1>"`;
/** The hit that opens the film and the one that opens the drop. */
const HITS = `"<1 0 0 0 0 0 0 0 1 0 0 0 0>"`;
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
  .gain(0.26)
  .orbit(2)
  .voice("keys")`;

/** The pluck: the riff, bell-like and short, its echo on the dotted eighth, a little to the right. Ducked with the keys. */
const pluck = `note(${RIFF}).s("sine").fm(2.5).fmh(2).fmattack(0.001).fmdecay(0.12).fmsustain(0)
  .attack(0.002).decay(0.2).sustain(0).release(0.1)
  .hpf(300).delay(0.3).delaytime(0.375).delayfeedback(0.4).pan(0.6)
  .gain(0.5).orbit(2).voice("pluck")`;

/** The pad: the chords held, soft saws through a closed filter, slow in and out. Orbit 2, ducked with the keys. */
const pad = `note(${CHORDS}).s("sawtooth").attack(0.8).release(1.5).hpf(120).lpf(600).room(0.6).roomsize(0.8)
  .gain(0.07).mask(${PAD}).orbit(2).voice("pad")`;

/** The sub bass: the chord's root, a round sine, short notes that leave room for the kick. */
const bass = `note("<a1 f1 c2 g1>").struct("x ~ ~ x ~ ~ x ~").s("sine").decay(0.25).sustain(0.3).release(0.05)
  .lpf(200).gain(0.7).mask(${BASS}).voice("bass")`;

/** The hats: closed sixteenths swung, quiet, accented off the beat. */
const hats = `s("hh*16").bank("RolandTR909").gain("0.05 0.07 0.1 0.07").hpf(8000).swingBy(1/6, 8)
  .mask(${HATS}).voice("hats")`;

/** The rim: a syncopated figure, dry. */
const rim = `s("~ ~ ~ rim ~ ~ rim ~").bank("RolandTR909").gain(0.18).mask(${RIM}).voice("rim")`;

/** The roll: eighths in bar 6, sixteenths in bar 7 with its last beat silent, rising over both. */
const roll = `s("<~ ~ ~ ~ ~ ~ sd*8 [sd*12 ~]>").bank("RolandTR909").gain(saw.range(0.08, 0.6).slow(2)).hpf(400)
  .room(0.2).voice("roll")`;

/** The hits: a kick and a crash together on the first beat of the film and of the drop. */
const hit = `s("[bd,cr] ~ ~ ~").bank("RolandTR909").gain(0.7).mask(${HITS}).voice("hit")`;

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
  code: `stack(${keys}, ${pluck}, ${pad}, ${bass}, ${hats}, ${rim}, ${roll}, ${hit}, ${kick}, ${clap}, ${openHat}).mask("<${"1 ".repeat(Math.floor(BARS))}[1 0] 0>")`,
  cps: 1 / BAR,
  /** The bars and the delay's and room's tail. */
  seconds: BARS * BAR + 1.5,
  bpm: 240 / BAR,
  samples: [
    "github:tidalcycles/dirt-samples",
    "https://raw.githubusercontent.com/felixroos/dough-samples/main/tidal-drum-machines.json",
  ],
} as const;
