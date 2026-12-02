// LIFTOFF in 24 seconds, up beside down: a launch climbing in the left half while a booster comes home in the right. The
// third film the sound-breakdown post shows above its own timeline: 1080x1080, the top of the post from its edge, on
// the score's grid (125 BPM, a bar of 1.92 s, so beat N is at N × 0.48 s; 50 beats). Two scores fit it, dark acid
// techno and ambient (`score` picks one).
//
//   beats 0–8    up | down: the left half rises in from below on beat 0, the Falcon Heavy lighting; the right half
//                drops in from above on beat 1, a booster falling back; both cut every two beats, an orange line
//                between them
//   beats 8–12   the halves slide apart, out of the frame; LIFTOFF settles in the black between them, a hit on its
//                last letter
//   beats 12–31  the halves come back with the title across them, both cutting every two beats; the title leaves on
//                beat 28, and the halves squeeze into the line, black on the silent beat before the drop
//   beats 32–40  the drop, a boom: a 2x2 grid, one cell changing on each beat in turn, round the grid with the kick
//   beats 40–46  up | down again: the side boosters separating beside them landing
//   beats 46–50  the catch, full frame, a hit; a hard stop on beat 50
//
// The footage plays silent; the only sounds laid over the score are the whooshes and hits, made by UberScene's sound
// kit. Media: scripts/prepare.ts (sources.ts, CREDITS.md).
import { z } from "zod";

import { Audio, Clip, Composition, googleFont, Marker, Shape, Title, Track } from "@uberscene/kit";

export const schema = z.object({
  /** Which score plays: dark acid techno or ambient, on the same grid. */
  score: z.enum(["acid", "ambient"]).default("acid"),
});

export const defaults: z.infer<typeof schema> = { score: "acid" };

const W = 1080;
const H = 1080;
const HALF = W / 2;
/** Seconds a bar lasts at 125 BPM, and a beat. */
const BAR = 240 / 125;
const BEAT = BAR / 4;
const at = (beat: number) => beat * BEAT;
/** The cues under the music, set by the mix check. */
const CUE = 0.15;
/** How long a half takes to slide in or out. */
const SLIDE = 0.25;

const condensed = googleFont("Barlow Condensed", { weights: [800] });
const ORANGE = "#ff6a1a";

/** The halves part on beat 8 and are gone on beat 9.5; the title settles between them; they come back on beat 12. */
const PART = 8;
const WORD = "LIFTOFF";
const SCRAMBLE = 10.5;
const SETTLE = 11;
const BACK = 12;
/** The title leaves on beat 28; the halves squeeze into the line from beat 28 and are gone on beat 31. */
const TITLE_OUT = 28;
const SQUEEZE = 28;
const GONE = 31;
const DROP = 32;
const SPLIT_AGAIN = 40;
const LAST = 46;
const END = 50;

/**
 * Where to look in each source when a half or a cell crops it: the left part of a frame whose rocket is off to the left
 * (`crop` as fractions of the source). The rest are framed on their centre.
 */
const LOOK: Readonly<Record<string, { x: number; width: number }>> = { roman: { x: 0, width: 0.55 } };
const look = (src: string) => (LOOK[src] ? { crop: LOOK[src] } : undefined);

/** A shot in a half: where it starts in its clip. Up is a launch climbing; down is a booster coming home. */
interface Shot {
  readonly src: string;
  readonly in: number;
}

/** The opening pairs, two beats each from beat 0 (down's first from beat 1); the last holds while the halves part. */
const OPEN_UP: readonly Shot[] = [
  { src: "roman", in: 11.6 },
  { src: "heavy-lift", in: 2 },
  { src: "heavy-climb", in: 6 },
  { src: "roman", in: 14 },
];
const OPEN_DOWN: readonly Shot[] = [
  { src: "return", in: 31 },
  { src: "heavy-land", in: 4 },
  { src: "catch", in: 2 },
  { src: "return", in: 40 },
];
/** The pairs behind the title, two beats each from beat 12; the last holds while the halves squeeze. */
const MID_UP: readonly Shot[] = [
  { src: "heavy-lift", in: 6 },
  { src: "roman", in: 17 },
  { src: "heavy-climb", in: 9 },
  { src: "heavy-lift", in: 9 },
  { src: "heavy-climb", in: 13 },
  { src: "roman", in: 20 },
  { src: "heavy-climb", in: 16 },
  { src: "heavy-climb", in: 19 },
];
const MID_DOWN: readonly Shot[] = [
  { src: "return", in: 34 },
  { src: "catch", in: 5 },
  { src: "heavy-land", in: 7 },
  { src: "return", in: 44 },
  { src: "catch", in: 8 },
  { src: "heavy-land", in: 10 },
  { src: "return", in: 48 },
  { src: "heavy-land", in: 13 },
];
/** The pairs after the grid, two beats each from beat 40: the boosters separating beside them landing. */
const LATE_UP: readonly Shot[] = [
  { src: "heavy-climb", in: 23 },
  { src: "heavy-climb", in: 25 },
  { src: "roman", in: 21 },
];
const LATE_DOWN: readonly Shot[] = [
  { src: "heavy-land", in: 11 },
  { src: "heavy-land", in: 15 },
  { src: "return", in: 51 },
];

/** The grid's cells, clockwise from the top left, and the shots each shows in turn. 6 px of black between them. */
const GUTTER = 6;
const CELL = (W - GUTTER) / 2;
const CELLS = [
  { x: CELL / 2, y: CELL / 2 },
  { x: W - CELL / 2, y: CELL / 2 },
  { x: W - CELL / 2, y: H - CELL / 2 },
  { x: CELL / 2, y: H - CELL / 2 },
] as const;
const GRID: readonly (readonly Shot[])[] = [
  [
    { src: "roman", in: 18 },
    { src: "heavy-climb", in: 11 },
  ],
  [
    { src: "return", in: 36 },
    { src: "catch", in: 10 },
  ],
  [
    { src: "heavy-lift", in: 8 },
    { src: "heavy-climb", in: 21 },
  ],
  [
    { src: "heavy-land", in: 6 },
    { src: "return", in: 46 },
  ],
];
/** Cell k first changes on beat 33 + k, then every four beats, until the grid ends on beat 40. */
const changes = (k: number) => [DROP, DROP + 1 + k, DROP + 5 + k].filter((b) => b < SPLIT_AGAIN);

/** The letters a settling letter shows before it settles. */
const GLYPHS = "ABCDEFGHJKLMNOPQRSTUVWXYZ#%&@";
/** Steps of the scramble, one every two frames at 30 fps. */
const STEP = 1 / 15;

/**
 * LIFTOFF as it decodes: from beat 10.5 every letter shows a random glyph each step, and letter k settles on the k-th
 * sixteenth from beat 11. Seeded, so every render shows the same letters.
 */
function scrambleSteps(): { from: number; text: string }[] {
  let seed = 7;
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
      .map((ch, i) => (t >= at(SETTLE) + i * (BEAT / 4) - 1e-9 ? ch : GLYPHS[Math.floor(random() * GLYPHS.length)]))
      .join("");
    steps.push({ from: t, text });
  }
  steps.push({ from: settled, text: WORD });
  return steps;
}
const STEPS = scrambleSteps();

type Key = { at: number; value: number; easing?: "easeOutCubic" | "easeInCubic" | "easeInOutCubic" };

/**
 * One half's box over a shot's own time: its centre, keyed when it slides in (`enter`) or parts (`part`, the seconds
 * into the shot it starts going).
 */
function halfBox(side: "up" | "down", length: number, motion: { enter?: "below" | "above" | "side"; part?: number }) {
  const home = side === "up" ? HALF / 2 : W - HALF / 2;
  const away = side === "up" ? -HALF / 2 : W + HALF / 2;
  let x: number | Key[] = home;
  let y: number | Key[] = H / 2;
  if (motion.enter === "below" || motion.enter === "above")
    y = [
      { at: 0, value: motion.enter === "below" ? H * 1.5 : -H / 2, easing: "easeOutCubic" },
      { at: SLIDE, value: H / 2 },
    ];
  if (motion.enter === "side")
    x = [
      { at: 0, value: away, easing: "easeOutCubic" },
      { at: SLIDE, value: home },
    ];
  if (motion.part !== undefined)
    x = [
      { at: 0, value: home },
      { at: motion.part, value: home, easing: "easeInCubic" },
      { at: Math.min(length, motion.part + at(1.5)), value: away },
    ];
  return { x, y, width: HALF, height: H, origin: "center" as const };
}

/** A half squeezing into the line from `from` seconds into its shot: its width scaled to nothing about its inner edge. */
function squeeze(side: "up" | "down", from: number, length: number) {
  return {
    anchor: { x: side === "up" ? 1 : 0, y: 0.5 },
    scale: {
      x: [
        { at: 0, value: 1 },
        { at: from, value: 1, easing: "easeInCubic" as const },
        { at: Math.min(length, from + at(GONE - SQUEEZE)), value: 0 },
      ],
      y: 1,
    },
  };
}

/** One half's shots from `from`, two beats each; the last lasts until `until`. */
function halfClips(
  side: "up" | "down",
  shots: readonly Shot[],
  first: number,
  from: number,
  until: number,
  motion: { enterFirst?: "below" | "above" | "side"; partLast?: number; squeezeLast?: number } = {},
) {
  return shots.map((s, i) => {
    const start = side === "down" && first === 0 && i === 0 ? from + 1 : from + i * 2;
    const end = i === shots.length - 1 ? until : from + (i + 1) * 2;
    const length = at(end) - at(start);
    const last = i === shots.length - 1;
    return (
      <Clip
        key={`${side}-${first + i}`}
        id={`${side}-${first + i + 1}`}
        src={`asset:${s.src}`}
        start={at(start)}
        in={s.in}
        duration={length}
        volume={0}
        fit="cover"
        box={halfBox(side, length, {
          ...(i === 0 && motion.enterFirst ? { enter: motion.enterFirst } : {}),
          ...(last && motion.partLast !== undefined ? { part: at(motion.partLast) - at(start) } : {}),
        })}
        {...(last && motion.squeezeLast !== undefined
          ? { transform: { ...squeeze(side, at(motion.squeezeLast) - at(start), length), ...look(s.src) } }
          : look(s.src)
            ? { transform: look(s.src) }
            : {})}
      />
    );
  });
}

/** The orange line between the halves, from `from` to `until` beats. */
function divider(id: string, from: number, until: number) {
  return (
    <Shape
      id={id}
      type="rectangle"
      start={at(from)}
      duration={at(until) - at(from)}
      width={6}
      height={H}
      fill={ORANGE}
      box={{ x: HALF, y: H / 2, origin: "center" }}
    />
  );
}

export default function Video(props: z.infer<typeof schema>) {
  const { score } = { ...defaults, ...props };
  return (
    <Composition fps={30} width={W} height={H} background={{ type: "color", color: "#000000" }}>
      <Marker id="split" start={0} label="up | down" />
      <Marker id="parts" start={at(PART)} label="they part" />
      <Marker id="words" start={at(SCRAMBLE)} label="the title" />
      <Marker id="back" start={at(BACK)} label="they come back" />
      <Marker id="drop" start={at(DROP)} label="the grid" />
      <Marker id="again" start={at(SPLIT_AGAIN)} label="up | down" />
      <Marker id="end" start={at(LAST)} label="the catch" />
      <Track id="music" layout="free" role="music">
        <Audio id="score" src={`asset:score-${score}`} start={0} duration={at(END)} volume={1} />
      </Track>

      {/* Up: a launch climbing, in the left half. */}
      <Track id="up" layout="free">
        {halfClips("up", OPEN_UP, 0, 0, BACK - 2, { enterFirst: "below", partLast: PART })}
        {halfClips("up", MID_UP, OPEN_UP.length, BACK, GONE, { enterFirst: "side", squeezeLast: SQUEEZE })}
        {halfClips("up", LATE_UP, OPEN_UP.length + MID_UP.length, SPLIT_AGAIN, LAST)}
      </Track>

      {/* Down: a booster coming home, in the right half. */}
      <Track id="down" layout="free">
        {halfClips("down", OPEN_DOWN, 0, 0, BACK - 2, { enterFirst: "above", partLast: PART })}
        {halfClips("down", MID_DOWN, OPEN_DOWN.length, BACK, GONE, { enterFirst: "side", squeezeLast: SQUEEZE })}
        {halfClips("down", LATE_DOWN, OPEN_DOWN.length + MID_DOWN.length, SPLIT_AGAIN, LAST)}
      </Track>

      {/* The drop: four cells, each changing on its own beat, round the grid. */}
      <Track id="grid" layout="free">
        {CELLS.flatMap((cell, k) =>
          changes(k).map((beat, j, all) => {
            const shot = GRID[k]?.[Math.min(j, (GRID[k]?.length ?? 1) - 1)] as Shot;
            const n = k * 3 + j + 1;
            return (
              <Clip
                key={`grid-${n}`}
                id={`grid-${n}`}
                src={`asset:${shot.src}`}
                start={at(beat)}
                in={shot.in + (j === 2 ? 2 : 0)}
                duration={at(all[j + 1] ?? SPLIT_AGAIN) - at(beat)}
                volume={0}
                fit="cover"
                box={{ x: cell.x, y: cell.y, width: CELL, height: CELL, origin: "center" }}
                {...(look(shot.src) ? { transform: look(shot.src) } : {})}
              />
            );
          }),
        )}
        <Clip
          id="catch-last"
          src="asset:catch"
          start={at(LAST)}
          in={12.5}
          duration={at(END) - at(LAST)}
          volume={0}
          fit="cover"
        />
      </Track>

      {/* The line between the halves, while they are side by side. */}
      <Track id="line" layout="free">
        {divider("line-1", 1, PART)}
        {divider("line-2", BACK, GONE)}
        {divider("line-3", SPLIT_AGAIN, LAST)}
      </Track>

      {/* The title: the word decoding in engine orange between the parted halves, then across them until beat 28. */}
      <Track id="title" layout="free">
        {STEPS.map((s, i, all) => (
          <Title
            key={`liftoff-${i}`}
            id={`liftoff-${i + 1}`}
            start={s.from}
            duration={(all[i + 1]?.from ?? at(TITLE_OUT)) - s.from}
            style={{ font: condensed, size: 280, weight: 800, color: ORANGE, align: "center", letterSpacing: 8 }}
            box={{ x: W / 2, y: H / 2 + 10, width: 1040, height: 320, origin: "center" }}
          >
            {s.text}
          </Title>
        ))}
      </Track>

      {/* The cues: a whoosh as each half slides in, a hit as the word settles, a boom on the drop, a hit on the catch. */}
      <Track id="cues" layout="free" role="effects">
        <Audio id="whoosh-up" src="asset:whoosh" anchor="up-1" align="onset" duration={0.7} volume={CUE / 5} />
        <Audio id="whoosh-down" src="asset:whoosh" anchor="down-1" align="onset" duration={0.7} volume={CUE / 5} />
        <Audio id="title-hit" src="asset:hit" anchor={`liftoff-${STEPS.length}`} align="onset" volume={CUE / 5} />
        <Audio id="drop-boom" src="asset:boom" anchor="grid-1" align="onset" volume={CUE / 3} />
        <Audio id="catch-hit" src="asset:hit" anchor="catch-last" align="onset" volume={CUE / 3} />
      </Track>
    </Composition>
  );
}
