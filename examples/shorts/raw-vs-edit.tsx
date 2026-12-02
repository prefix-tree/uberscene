// Raw video against the edit, as a vertical reel about making videos with AI: the podcast as it was shot, small on the
// left, and the short cut from it, larger on the right. It does not stay side by side: where the short brings in a
// graphic, the edit grows to fill the frame, and it goes back to its card where the talk turns. The edit is the
// rendered `hundred-videos.tsx` (the asset `hundred-videos-short`), so render that file first.

import { z } from "zod";

import { Clip, Composition, Layer, Track } from "@uberscene/kit";

export const schema = z.object({
  /** The label over the source. */
  before: z.string(),
  /** The label over the edit. */
  after: z.string(),
  /** The colour behind the edit's label. */
  accent: z.string(),
});
export const defaults: z.infer<typeof schema> = { before: "Raw video", after: "AI edit", accent: "#d9ff3f" };

const FRAME = { width: 1080, height: 1920 };
const PAPER = "#f3f1ea";
const INK = "#14161c";

// The edit: 9:16, the larger of the two, on the right, inside the part of the frame a phone leaves clear.
const AFTER = { x: 452, y: 560, width: 584, height: 1038, radius: 36 };
// The source: 16:9, smaller, on the left, tucked a little way under the edit.
const BEFORE = { x: 44, y: 900, width: 500, height: 281, radius: 24 };

// The edit starts 0.44 s into the excerpt and runs to its 44th second; the source plays the same stretch.
const FROM = 0.44;
const TO = 44;
/** A second of the excerpt (the transcript's) as a second of the reel. */
const T = (excerpt: number) => excerpt - FROM;

// Where it switches, in the excerpt's seconds, each between two words: `full` is the edit alone, filling the frame.
// Side by side for the set-up, Lex's question (the source cuts camera, the edit's crop follows) and the last line;
// the edit alone for the hundred cells, the five points and the chips, which are what the edit added.
const VIEWS = [
  { at: FROM, full: false }, // "for the average person like us…"
  { at: 6.06, full: true }, // "just make a hundred videos"
  { at: 11.3, full: false }, // Lex: "the improve something each time is the tricky one"
  { at: 15.6, full: true }, // "the second one, put more effort into the script"
  { at: 29.48, full: false }, // "there's infinite ways"
  { at: 33.8, full: true }, // "from the coloring to the frame rate…"
  { at: 41.28, full: false }, // "there's literally no such thing as a perfect video"
] as const;
/** How long the edit takes to grow or go back; the move is centred on the switch. */
const MOVE = 0.4;

// What each picture measures once fitted inside the frame: the source by its width; the short is the frame's shape.
const SOURCE_FITTED = { width: FRAME.width, height: (FRAME.width * 9) / 16 };
const EDIT_SCALE = AFTER.width / FRAME.width;

/** Where a clip goes: its middle on the box's middle. */
const middle = (box: typeof AFTER) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });

/** The edit's value in each view, keyed: held between switches, eased across each one (a continuous move, so plain seconds). */
function keyed(card: number, full: number) {
  return VIEWS.flatMap((view, i) => {
    const value = view.full ? full : card;
    if (i === 0) return [{ at: 0, value }];
    const before = VIEWS[i - 1]?.full ? full : card;
    return [
      { at: T(view.at) - MOVE / 2, value: before, easing: "easeInOut" as const },
      { at: T(view.at) + MOVE / 2, value },
    ];
  });
}

/** The paper, the two shadows the pictures sit on, and the two labels. */
function Card({ before, after, accent }: z.infer<typeof schema>) {
  const shadow = (box: typeof AFTER) =>
    ({
      position: "absolute",
      left: box.x,
      top: box.y,
      width: box.width,
      height: box.height,
      borderRadius: box.radius,
      background: INK,
      boxShadow: "0 30px 60px rgba(20, 22, 28, 0.28), 0 6px 16px rgba(20, 22, 28, 0.18)",
    }) as const;
  const label = {
    position: "absolute",
    fontFamily: '"Space Grotesk"',
    fontWeight: 700,
    color: INK,
    lineHeight: 1,
    whiteSpace: "nowrap",
  } as const;
  return (
    <div style={{ position: "absolute", inset: 0, background: `linear-gradient(${PAPER}, #ffffff)` }}>
      <div style={shadow(BEFORE)} />
      <div style={shadow(AFTER)} />
      <div data-name="before" style={{ ...label, left: BEFORE.x + 6, top: BEFORE.y - 76, fontSize: 60 }}>
        {before}
      </div>
      <div
        data-name="after"
        style={{
          ...label,
          left: AFTER.x + AFTER.width / 2,
          top: AFTER.y - 104,
          transform: "translateX(-50%)",
          fontSize: 64,
          padding: "8px 18px 12px",
          borderRadius: 8,
          background: accent,
        }}
      >
        {after}
      </div>
    </div>
  );
}

export default function Video(props: z.infer<typeof schema>) {
  const card = middle(AFTER);
  return (
    <Composition fps={30} width={FRAME.width} height={FRAME.height} background={{ type: "color", color: PAPER }}>
      <Track id="card" layout="free">
        <Layer id="paper" anchor="edit" duration={{ until: "edit" }}>
          <Card {...props} />
        </Layer>
      </Track>
      {/* The source, with its sound. */}
      <Track id="before">
        <Clip
          id="raw"
          src="asset:hundred-videos"
          in={FROM}
          out={TO}
          volume={0.9}
          box={{ ...middle(BEFORE), origin: "center" }}
          transform={{
            scale: BEFORE.width / SOURCE_FITTED.width,
            borderRadius: BEFORE.radius / (BEFORE.width / SOURCE_FITTED.width),
          }}
        />
      </Track>
      {/* The edit, silent here: it carries the same sound. In its card, or filling the frame. */}
      <Track id="after">
        <Clip
          id="edit"
          src="asset:hundred-videos-short"
          volume={0}
          box={{ x: keyed(card.x, FRAME.width / 2), y: keyed(card.y, FRAME.height / 2), origin: "center" }}
          transform={{ scale: keyed(EDIT_SCALE, 1), borderRadius: keyed(AFTER.radius / EDIT_SCALE, 0) }}
        />
      </Track>
    </Composition>
  );
}
