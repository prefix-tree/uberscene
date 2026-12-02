// A quiet lo-fi loop for `raw-vs-edit.tsx`, in the manner of the lo-fi study streams: warm electric-piano chords
// going down a step a bar (Fmaj9, Em7, Dm9, Cmaj9), a round bass on the roots, a dusty, swung beat, and vinyl
// crackle all through. Original, written here in Strudel, so it is ours to post. 75 BPM: a bar is 3.2 s, 14 bars.
//
//   bar 0       the keys and the crackle alone
//   bars 1–12   the beat and the bass join
//   bar 13      the keys alone again, ringing out
//
// `media/music.ts` renders it to `media/lofi.mp3`.

const BAR = 240 / 75;
const BARS = 14;

const CHORDS = `"<[f3,a3,c4,e4,g4] [e3,g3,b3,d4] [d3,f3,a3,c4,e4] [c3,e3,g3,b3,d4]>"`;
const ROOTS = `"<f1 e1 d1 c1>"`;
/** The beat and the bass play from bar 1 to bar 12. */
const BEAT = `"<0 ${"1 ".repeat(12)}0>"`;

/** The keys: a soft FM electric piano, a slight wobble, struck on one and pushed on the and of two. */
const keys = `note(${CHORDS}).struct("x ~ ~ x ~ ~ ~ ~").s("sine").fm(0.7).fmh(2).fmdecay(0.6).fmsustain(0.15)
  .attack(0.01).decay(1.8).sustain(0.35).release(1.2).vib(5).vibmod(0.06)
  .hpf(140).lpf(1900).room(0.45).roomsize(0.7).gain(0.22).voice("keys")`;

/** The bass: the root, round and low, on one and a little before three. */
const bass = `note(${ROOTS}).struct("x ~ ~ ~ ~ ~ x ~").s("triangle").attack(0.01).decay(0.6).sustain(0.5).release(0.4)
  .lpf(320).gain(0.5).mask(${BEAT}).voice("bass")`;

/** The beat: a soft kick and snare, closed hats on swung eighths, everything dulled and a little crushed. */
const kick = `s("bd ~ ~ ~ ~ ~ ~ bd ~ ~ bd ~ ~ ~ ~ ~").bank("RolandTR808").lpf(1800).gain(0.85).mask(${BEAT}).voice("kick")`;
const snare = `s("~ ~ ~ ~ sd ~ ~ ~ ~ ~ ~ ~ sd ~ ~ ~").bank("RolandTR808").lpf(3200).crush(10).room(0.25).gain(0.38)
  .mask(${BEAT}).voice("snare")`;
const hats = `s("hh*8").bank("RolandTR808").swingBy(1/6, 4).gain("0.24 0.13").hpf(5000).lpf(9000).crush(9)
  .mask(${BEAT}).voice("hats")`;

/** The record: crackle the whole way through. */
const crackle = `s("crackle").density(0.03).hpf(1500).lpf(7000).gain(0.22).voice("crackle")`;

export const LOFI = {
  code: `stack(${keys}, ${bass}, ${kick}, ${snare}, ${hats}, ${crackle}).mask("<${"1 ".repeat(BARS)}0>")`,
  cps: 1 / BAR,
  seconds: BARS * BAR + 3,
  bpm: 75,
  samples: ["https://raw.githubusercontent.com/felixroos/dough-samples/main/tidal-drum-machines.json"],
} as const;
