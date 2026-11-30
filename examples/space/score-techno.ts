// LIFTOFF's first score, melodic techno at 125 BPM in F minor. One cycle is one 4/4 bar of 1.92 s, so beat N is at
// N × 0.48 s: 12.5 bars, 24 s, the drop on bar 8 (beat 32), the same grid as the ocean film's.
//
//   bars 0–1    the hook: a sixteenth arpeggio through a filter that snaps on every note, echoing on the dotted eighth
//   bars 2–3    the sub bass, off the beat
//   bars 4–5    a pad of detuned saws
//   bars 6–7    a noise riser; the arpeggio's filter opens; the bass drops out for bar 7, and its last beat is silent
//   bars 8–12   the drop: the kick, clap and open hats; a rolling bass off every sixteenth beat; a long lead over the
//               arpeggio; everything on orbit 2 ducked on every kick
//
// No drum plays before the drop. Every voice is named (`.voice`), so the breakdown can show it.

/** The echo's time: a dotted eighth, three sixteenths of the bar. */
const DOTTED_EIGHTH = (3 * 240) / 125 / 16;

/** Fm9, Dbmaj7, Abmaj7, Eb: a bar each. */
const CHORDS = `"<[f3,ab3,c4,eb4,g4] [db3,f3,ab3,c4] [ab3,c4,eb4,g4] [eb3,g3,bb3,d4]>"`;
/** The hook: sixteen notes a bar, a pedal under a turning top line. */
const ARP = `"<[f4 c5 ab4 c5 f5 c5 ab4 c5 g4 c5 ab4 c5 eb5 c5 ab4 c5] [f4 db5 ab4 db5 f5 db5 ab4 db5 eb4 db5 ab4 db5 c5 db5 ab4 db5] [eb4 c5 ab4 c5 eb5 c5 ab4 c5 g4 c5 ab4 c5 eb5 c5 g4 c5] [eb4 bb4 g4 bb4 eb5 bb4 g4 bb4 d5 bb4 g4 bb4 f5 bb4 g4 bb4]>"`;

/** Bars where each part plays, a bar a step. */
const BASS = `"<0 0 1 1 1 1 1 0 0 0 0 0 0>"`;
const PAD = `"<0 0 0 0 1 1 1 1 1 1 1 1 1>"`;
const RISER = `"<0 0 0 0 0 0 1 [1 1 1 0] 0 0 0 0 0>"`;
const DROP = `"<0 0 0 0 0 0 0 0 1 1 1 1 1>"`;
/** The arpeggio's low-pass, a bar a step: dark at the start, opening through the riser, open in the drop. */
const ARP_FILTER = `"<1000 1000 1100 1100 1300 1300 1800 2800 2400 2400 2400 2400 2400>"`;
const ARP_LEVEL = `"<0.42 0.42 0.38 0.38 0.36 0.36 0.34 0.34 0.2 0.2 0.2 0.2 0.2>"`;

/** The arpeggio: saws, the filter snapping open on each note, the echo to the right. Ducked by the kick. */
const arp = `note(${ARP}).s("sawtooth").lpf(${ARP_FILTER}).lpenv(3).lpa(0.002).lpd(0.09).lpq(7)
  .decay(0.12).sustain(0.1).release(0.05).hpf(180)
  .delay(0.35).delaytime(${DOTTED_EIGHTH}).delayfeedback(0.45).pan(0.58)
  .gain(${ARP_LEVEL}).orbit(2).voice("arp")`;

/** The sub bass of the build: the chord's root off every beat, a round sine. */
const sub = `note("<f1 db1 ab1 eb1>").struct("~ x ~ x ~ x ~ x").s("sine").decay(0.2).sustain(0.4).release(0.05)
  .lpf(180).gain(0.4).mask(${BASS}).voice("sub")`;

/** The pad: the chords held, two saws a hair apart through a closed filter, slow in and out. Ducked by the kick. */
const pad = `note(${CHORDS}).s("sawtooth").superimpose((x) => x.add(note(0.12)))
  .attack(0.9).release(1.4).hpf(150).lpf(900).room(0.7).roomsize(0.9)
  .gain(0.05).mask(${PAD}).orbit(2).voice("pad")`;

/** The riser: noise opening upward over two bars, its last beat cut. */
const riser = `s("white").hpf(saw.range(400, 7000).slow(2)).lpf(9000).attack(0.01).release(0.02)
  .gain(saw.range(0.0, 0.16).slow(2)).mask(${RISER}).voice("riser")`;

/** The rolling bass: three sixteenths after each beat, so it pumps against the kick, its filter snapping on each. */
const bass = `note("<[~ f1 f1 f1]*4 [~ db1 db1 db1]*4 [~ ab1 ab1 ab1]*4 [~ eb1 eb1 eb1]*4>").s("sawtooth")
  .hpf(35).lpf(260).lpenv(3).lpa(0.003).lpd(0.08).lpq(5).decay(0.12).sustain(0).release(0.02)
  .gain(0.45).mask(${DROP}).orbit(2).voice("bass")`;

/** The lead: long notes over the arpeggio, detuned saws, a room and the echo. */
const lead = `note("<[c6@3 ab5] [db6@2 c6 ab5] [eb6@3 c6] [bb5@2 g5 bb5]>").s("sawtooth")
  .superimpose((x) => x.add(note(-0.1)), (x) => x.add(note(0.1)))
  .attack(0.02).decay(0.3).sustain(0.6).release(0.3).hpf(300).lpf(2600).lpq(2)
  .delay(0.3).delaytime(${DOTTED_EIGHTH}).delayfeedback(0.35).room(0.5).roomsize(0.8)
  .gain(0.06).mask(${DROP}).orbit(2).voice("lead")`;

/** The drop's drums: the kick ducks orbit 2 on every hit, the clap on two and four, an open hat off every beat. */
const kick = `s("bd*4").bank("RolandTR909").gain(0.9).duck(2).duckattack(0.16).duckdepth(0.75).mask(${DROP}).voice("kick")`;
const clap = `s("~ cp ~ cp").bank("RolandTR909").gain(0.36).room(0.25).mask(${DROP}).voice("clap")`;
const openHat = `s("[~ oh]*4").bank("RolandTR909").gain(0.12).hpf(6500).mask(${DROP}).voice("openhat")`;

/** Seconds a bar lasts: 125 beats a minute. */
const BAR = 240 / 125;
/** Bars the film lasts. */
const BARS = 12.5;

export const TECHNO = {
  code: `stack(${arp}, ${sub}, ${pad}, ${riser}, ${bass}, ${lead}, ${kick}, ${clap}, ${openHat}).mask("<${"1 ".repeat(Math.floor(BARS))}[1 0] 0>")`,
  cps: 1 / BAR,
  seconds: BARS * BAR + 1.5,
  bpm: 240 / BAR,
  samples: [
    "github:tidalcycles/dirt-samples",
    "https://raw.githubusercontent.com/felixroos/dough-samples/main/tidal-drum-machines.json",
  ],
} as const;
