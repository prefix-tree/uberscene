// The nature film's music: a synthesised electric-piano arpeggio, a soft triangle bass, and a 909 kick and clap that come
// in only near the end, for the drop. One cycle is one 4/4 bar of 1.9632 s (about 122 BPM), so beat N is at
// N × 0.4908 s. 12.5 bars, 24.5 s.
//
// The arpeggio is ten sixteenths a phrase (5/8 of a bar) over the 4/4 bar, so it turns against the bar and meets it
// again every five bars. Its phrases are laid twice (opening, variation, opening), then once more short, ending on
// `ending` on the film's last half bar.
//
// The piano is synthesised, as a DX7-style FM electric piano: a sine whose modulator (ratio 1) starts bright and decays
// to a soft tone, and a quiet tine on top (ratio 14) that is only the attack's ping.
//
//   bars 0–3    the piano alone: the first shot, the collage, the title card
//   bars 4–8    the bass joins under the band
//   bars 9–11   the drop: the 909 kick and clap
//   bar 12      the piano's ending alone, on the fire pit
//
// `scripts/prepare.ts` renders it with renderStrudel and adds it on its grid. Strudel is AGPL-3.0-or-later and not part
// of UberScene; it is fetched on first use, with the drum samples the score plays. Every voice is named (`.voice`), so
// the breakdown can show it.

const opening = `note("a4 f5 d5 f5 a4 d5 f5 a5 f5 d5")
  .gain("0.9 0.85 0.8 0.82 0.88 0.9 0.92 0.86 0.95 0.88")`;
const variation = `note("e5 a4 f5 a4 e5 f5 a5 e6 a5 f5")
  .gain("0.85 0.95 0.88 0.86 0.84 0.95 0.87 0.82 0.9 0.88")`;
const ending = `note("a4 f5 d5 f5 ~ ~ ~ ~ ~ ~")
  .gain("0.9 0.85 0.78 0.65 ~ ~ ~ ~ ~ ~")`;

/** Eight phrases of 5/8 of a bar are five bars. */
const round = `[2, ${opening}], [2, ${variation}], [4, ${opening}]`;

const notes = `arrange(${round}, ${round}, [2, ${opening}], [1, ${variation}], [1, ${ending}]).slow(5/8)`;

/** The electric piano: the body, a sine with a decaying FM brightness, and the tine's ping on top. */
const arpeggio = `stack(
  ${notes}.s("sine").fm(2.2).fmh(1).fmattack(0.001).fmdecay(0.35).fmsustain(0.15)
    .attack(0.003).decay(0.9).sustain(0.25).release(0.35).postgain(0.8),
  ${notes}.s("sine").fm(1.4).fmh(14).fmattack(0.001).fmdecay(0.06).fmsustain(0)
    .attack(0.001).decay(0.12).sustain(0).postgain(0.18)
)
  .lpf(4200)
  .delay(0.28).delaytime(0.1875).delayfeedback(0.35)
  .room(0.35)
  .gain(0.85)
  .voice("piano")`;

/** Where the drums play, a bar a step: only the drop. The bass, from the band to the drop's end. */
const DRUMS = `"<0 0 0 0 0 0 0 0 0 1 1 1 0>"`;
const BASS = `"<0 0 0 0 1 1 1 1 1 1 1 1 0>"`;

const kick = `s("bd*4").bank("RolandTR909").gain(0.7).mask(${DRUMS}).voice("kick")`;
const clap = `s("~ cp ~ cp").gain(0.5).mask(${DRUMS}).voice("clap")`;
const bass = `note("<d2 d2 bb1 f2>").s("triangle")
  .lpf(280).decay(0.12).sustain(0.4).gain(0.45).mask(${BASS}).voice("bass")`;

/** Seconds a bar lasts. */
export const BAR = 1.9632;
/** Bars the film lasts: twenty phrases of the arpeggio. */
export const BARS = 12.5;

export const SCORE = {
  // Nothing new starts after the last bar; the tail is what still rings.
  code: `stack(${arpeggio}, ${kick}, ${clap}, ${bass}).mask("<${"1 ".repeat(Math.floor(BARS))}[1 0] 0>")`,
  cps: 1 / BAR,
  /** The bars and the delay's and room's tail. */
  seconds: BARS * BAR + 1.5,
  bpm: 240 / BAR,
  samples: [
    "github:tidalcycles/dirt-samples",
    "https://raw.githubusercontent.com/felixroos/dough-samples/main/tidal-drum-machines.json",
  ],
} as const;
