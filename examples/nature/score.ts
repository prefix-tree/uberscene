// The nature film's music: a synthesised electric-piano arpeggio, a soft triangle bass, and a 909 kick and clap that come
// in only near the end, for the drop. One cycle is one 4/4 bar of 1.9632 s (about 122 BPM), so beat N is at
// N × 0.4908 s. 12.5 bars, 24.5 s.
//
// The arpeggio is ten sixteenths a phrase (5/8 of a bar) over the 4/4 bar, so it turns against the bar and meets it
// again every five bars. Its phrases are laid twice (opening, variation, opening), then once more short.
//
// It has no ending: everything plays at full tilt to the film's last frame and stops dead in the middle of bar 12, a
// beat before the kick the ear is waiting for, with nothing ringing after it. The track is cut, not finished.
//
// The piano is synthesised, as a DX7-style FM electric piano: a sine whose modulator (ratio 1) starts bright and decays
// to a soft tone, and a quiet tine on top (ratio 14) that is only the attack's ping.
//
//   bars 0–3    the piano alone: the first shot, the collage, the title card
//   bars 4–8    the bass joins under the band
//   bars 9–12   the drop: the 909 kick and clap, to the cut at bar 12.5
//
// `scripts/prepare.ts` renders it with renderStrudel and adds it on its grid. Strudel is AGPL-3.0-or-later and not part
// of UberScene; it is fetched on first use, with the drum samples the score plays. Every voice is named (`.voice`), so
// the breakdown can show it.

const opening = `note("a4 f5 d5 f5 a4 d5 f5 a5 f5 d5")
  .gain("0.9 0.85 0.8 0.82 0.88 0.9 0.92 0.86 0.95 0.88")`;
const variation = `note("e5 a4 f5 a4 e5 f5 a5 e6 a5 f5")
  .gain("0.85 0.95 0.88 0.86 0.84 0.95 0.87 0.82 0.9 0.88")`;
/** Eight phrases of 5/8 of a bar are five bars. */
const round = `[2, ${opening}], [2, ${variation}], [4, ${opening}]`;

const notes = `arrange(${round}, ${round}, [2, ${opening}], [2, ${variation}]).slow(5/8)`;

/**
 * The electric piano: the body, a sine with a decaying FM brightness, and the tine's ping on top; a copy a twentieth of
 * a semitone sharp for thickness. A filter envelope on each note, and the filter's own centre sweeping slowly over the
 * film; a slow pan. On orbit 2, which the kick ducks.
 */
const arpeggio = `stack(
  ${notes}.s("sine").fm(2.2).fmh(1).fmattack(0.001).fmdecay(0.35).fmsustain(0.15)
    .attack(0.003).decay(0.9).sustain(0.25).release(0.35).postgain(0.8),
  ${notes}.s("sine").fm(1.4).fmh(14).fmattack(0.001).fmdecay(0.06).fmsustain(0)
    .attack(0.001).decay(0.12).sustain(0).postgain(0.18)
)
  .lpf(sine.range(900, 2800).slow(8)).lpenv(3).lpa(0.05).lpd(0.3).lpq(5)
  .delay(0.25).delaytime(0.1875).delayfeedback(0.4)
  .room(0.4).roomsize(0.8)
  .pan(sine.range(0.35, 0.65).slow(6))
  .gain(0.8)
  .superimpose((x) => x.add(note(0.05)).gain(0.45))
  .orbit(2)
  .voice("piano")`;

/** Bars where each part plays, a bar a step. The drums only in the drop. */
const PAD = `"<0 0 0 1 1 1 1 1 1 1 1 1 1>"`;
const HATS = `"<0 0 0 0 1 1 1 1 1 1 1 1 1>"`;
const DRUMS = `"<0 0 0 0 0 0 0 0 0 1 1 1 1>"`;
const BASS = `"<0 0 0 0 1 1 1 1 1 1 1 1 1>"`;

/** The pad: two chords a bar each, slow in and out, detuned saws through a closed filter. Orbit 2, ducked with the piano. */
const pad = `note("<[a3,c4,e4] [f3,a3,c4]>").s("supersaw").unison(5).spread(0.6).detune(0.15)
  .attack(1).release(2).lpf(800).room(0.7).roomsize(0.8).gain(0.22).mask(${PAD}).orbit(2).voice("pad")`;

/** The hats: eighths, quiet, high, a few played faster (higher and shorter). From the band on. */
const hats = `s("hh*8").gain(0.12).hpf(7000).sometimesBy(0.3, (x) => x.speed(1.5)).mask(${HATS}).voice("hats")`;

/** The kick, which ducks orbit 2 (the piano and the pad) on every hit, so they breathe with it. */
const kick = `s("bd*4").bank("RolandTR909").gain(0.8).duck(2).duckattack(0.2).duckdepth(0.85).mask(${DRUMS}).voice("kick")`;
const clap = `s("~ cp ~ cp").gain(0.45).mask(${DRUMS}).voice("clap")`;
const bass = `note("<d2 d2 bb1 f2>").s("triangle")
  .lpf(280).decay(0.15).sustain(0.4).gain(0.5).mask(${BASS}).voice("bass")`;

/** Seconds a bar lasts. */
export const BAR = 1.9632;
/** Bars the film lasts: twenty phrases of the arpeggio. */
export const BARS = 12.5;

export const SCORE = {
  // Nothing new starts after the last bar; the tail is what still rings.
  code: `stack(${arpeggio}, ${pad}, ${hats}, ${kick}, ${clap}, ${bass}).mask("<${"1 ".repeat(Math.floor(BARS))}[1 0] 0>")`,
  cps: 1 / BAR,
  /** The bars and the delay's and room's tail. */
  seconds: BARS * BAR + 1.5,
  bpm: 240 / BAR,
  samples: [
    "github:tidalcycles/dirt-samples",
    "https://raw.githubusercontent.com/felixroos/dough-samples/main/tidal-drum-machines.json",
  ],
} as const;
