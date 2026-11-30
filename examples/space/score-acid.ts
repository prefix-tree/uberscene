// LIFTOFF's first score: dark, minimal acid techno at 125 BPM in A Phrygian, in the manner of Charlotte de Witte. One
// cycle is one 4/4 bar of 1.92 s, so beat N is at N × 0.48 s: 12.5 bars, 24 s, the drop on bar 8 (beat 32), the same
// grid as the ambient score's, so one film fits both.
//
// Few parts, each repeated: the tension is in the acid line's filter, not in new notes.
//
//   bars 0–1    the hook: a 303-style acid line, a saw through a screaming resonant filter, accented, dry and dark
//   bars 2–3    a rumble under it: low noise and a sub on the root
//   bars 4–5    a dark stab off the beat, a minor chord in a long room
//   bars 6–7    a noise riser; the acid filter opens and bites harder; the rumble drops out for bar 7, and its last
//               beat is silent
//   bars 8–12   the drop: a hard, driven kick with its rumbling tail, a clap on two and four, an open hat off every
//               beat, sixteenth rides; the acid line opening and closing on a slow sweep over all of it
//
// No drum plays before the drop. Every voice is named (`.voice`), so the breakdown can show it.

/** The acid line: sixteenths on a low A, the Phrygian flat second and minor third pulling at it. */
const ACID = `"<[a1 a1 a2 a1 ~ a1 c2 a1 a1 bb1 a1 g1 a1 a2 ~ eb2] [a1 a1 a2 a1 ~ a1 c2 a1 a1 bb1 a1 g1 c2 bb1 a1 g1]>"`;
/** Its accents: louder steps, which open the filter more. */
const ACCENT = `"1 0.6 1 0.6 0 0.6 0.9 0.6 1 0.7 0.6 0.8 1 0.9 0 0.9"`;
/** The filter's cutoff, a bar a step: closed and dark, opening through the build, then a slow sweep in the drop. */
const CUTOFF = `"<380 420 500 560 700 800 1100 1700 900 1300 1800 1300 2100>"`;

const RUMBLE = `"<0 0 1 1 1 1 1 0 0 0 0 0 0>"`;
const STAB = `"<0 0 0 0 1 1 1 1 1 1 1 1 1>"`;
const RISER = `"<0 0 0 0 0 0 1 [1 1 1 0] 0 0 0 0 0>"`;
const DROP = `"<0 0 0 0 0 0 0 0 1 1 1 1 1>"`;

/** The acid line: a saw, a resonant low-pass snapping open on each note, more on the accents, driven a little. */
const acid = `note(${ACID}).s("sawtooth").velocity(${ACCENT})
  .lpf(${CUTOFF}).lpq(16).lpenv(perlin.range(2.5, 4.5)).lpa(0.002).lpd(0.13).lps(0.1)
  .decay(0.14).sustain(0.25).release(0.04).hpf(45).shape(0.35)
  .gain(0.32).orbit(2).voice("acid")`;

/** The rumble: low noise through a closed filter and a sub on the root, the dark floor of the build. */
const rumble = `stack(
  s("brown").lpf(140).attack(0.4).release(0.6).gain(0.5),
  note("a0").s("sine").attack(0.2).release(0.4).gain(0.35)
).mask(${RUMBLE}).voice("rumble")`;

/** The stab: an A minor chord with the flat second on top, off the beat once a bar, in a long dark room. */
const stab = `note("[a2,c3,e3,bb3]").struct("~ ~ ~ x ~ ~ ~ ~").s("sawtooth")
  .decay(0.18).sustain(0).release(0.1).lpf(1400).hpf(200).room(0.85).roomsize(0.95)
  .gain(0.13).mask(${STAB}).orbit(2).voice("stab")`;

/** The riser: noise opening upward over two bars, its last beat cut. */
const riser = `s("white").hpf(saw.range(300, 7000).slow(2)).lpf(10000).attack(0.01).release(0.02)
  .gain(saw.range(0.0, 0.15).slow(2)).mask(${RISER}).voice("riser")`;

/** The kick: a 909, driven, ducking orbit 2; its rumble, a low sine tail off the beat through a long room. */
const kick = `s("bd*4").bank("RolandTR909").shape(0.45).gain(0.8).lpf(4000)
  .duck(2).duckattack(0.12).duckdepth(0.8).mask(${DROP}).voice("kick")`;
const tail = `note("a0*4").s("sine").late(0.125).decay(0.18).sustain(0).lpf(120).room(0.5).roomsize(0.9)
  .gain(0.5).mask(${DROP}).voice("kicktail")`;

/** The top: a clap on two and four, an open hat off every beat, sixteenth rides, all dry and quiet. */
const clap = `s("~ cp ~ cp").bank("RolandTR909").gain(0.3).room(0.3).mask(${DROP}).voice("clap")`;
const openHat = `s("[~ oh]*4").bank("RolandTR909").gain(0.11).hpf(7000).mask(${DROP}).voice("openhat")`;
const ride = `s("rd*16").bank("RolandTR909").gain("0.05 0.03 0.04 0.03").hpf(8000).mask(${DROP}).voice("ride")`;

const BAR = 240 / 125;
const BARS = 12.5;

export const ACID_SCORE = {
  code: `stack(${acid}, ${rumble}, ${stab}, ${riser}, ${kick}, ${tail}, ${clap}, ${openHat}, ${ride}).mask("<${"1 ".repeat(Math.floor(BARS))}[1 0] 0>")`,
  cps: 1 / BAR,
  seconds: BARS * BAR + 1.5,
  bpm: 240 / BAR,
  samples: [
    "github:tidalcycles/dirt-samples",
    "https://raw.githubusercontent.com/felixroos/dough-samples/main/tidal-drum-machines.json",
  ],
} as const;
