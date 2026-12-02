// Raw video against the edit, as a vertical reel about making videos with AI: the podcast as it was shot, small on the
// left, and the short cut from it, larger on the right. It does not stay side by side: where the short brings in a
// graphic, the edit grows to fill the frame, and it goes back to its card where the talk turns. The edit is the
// rendered `hundred-videos.tsx` (the asset `hundred-videos-short`), so render that file first.
//
// Three things show how the edit is built, each a prop so versions can be compared: a frame on the raw marking the
// part the edit shows (`crop`), the request that starts it (`prompt`), and the edit's parts as a timeline (`timeline`).

import { z } from "zod";

import { Audio, Clip, Composition, Layer, Track, useLayer } from "@uberscene/kit";

import { ChatReveal } from "./blocks/chat-reveal";
import { END, PARTS, MOVE as REFRAME } from "./hundred-videos-framing";

export const schema = z.object({
  /** The label over the source. */
  before: z.string(),
  /** The label over the edit. */
  after: z.string(),
  /** The colour behind the edit's label. */
  accent: z.string(),
  /** A frame on the raw marking the part of it the edit shows, moving as the edit reframes. */
  crop: z.boolean(),
  /** The request that starts it, as a chat, over the opening. */
  prompt: z.boolean(),
  /** The edit's parts as a timeline at the bottom, with a playhead. */
  timeline: z.boolean(),
  /** A quiet lo-fi loop under the voice (`score-lofi.ts`). */
  music: z.boolean(),
});
export const defaults: z.infer<typeof schema> = {
  before: "Raw video",
  after: "AI edit",
  accent: "#d9ff3f",
  crop: true,
  prompt: true,
  timeline: true,
  music: true,
};

/** The loop's level under the voice: about 20 LU under it, heard in the pauses, never over a word. */
const MUSIC = 0.06;

const FRAME = { width: 1080, height: 1920 };
const PAPER = "#f3f1ea";
const INK = "#14161c";

// The edit: 9:16, the larger of the two, on the right, inside the part of the frame a phone leaves clear.
const AFTER = { x: 452, y: 560, width: 584, height: 1038, radius: 36 };
// The source: 16:9, smaller, on the left, just short of the edit, so the crop frame is never under it.
const BEFORE = { x: 20, y: 900, width: 460, height: 259, radius: 22 };

// The edit starts 0.44 s into the excerpt and runs to its 44th second; the source plays the same stretch.
const FROM = 0.44;
const TO = END;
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

const easeInOut = (k: number) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);

/** The part of the source the edit shows at a second of the excerpt, as fractions across: from PARTS, eased the same. */
function cropAt(excerpt: number) {
  const part = [...PARTS].reverse().find((p) => excerpt >= p.from) ?? PARTS[0];
  const k = easeInOut(Math.min(1, Math.max(0, (excerpt - part.from) / REFRAME)));
  const a = part.framing.crop;
  const b = part.to.crop;
  return { x: a.x + (b.x - a.x) * k, width: a.width + (b.width - a.width) * k };
}

/** The crop frame: the part of the raw the edit shows, outlined in the accent, the rest of the raw dimmed. */
function CropFrame({ accent }: { accent: string }) {
  const { elapsed } = useLayer();
  const crop = cropAt(elapsed + FROM);
  const x = BEFORE.x + crop.x * BEFORE.width;
  const width = crop.width * BEFORE.width;
  const { y, height } = BEFORE;
  const card = `M ${BEFORE.x} ${y} h ${BEFORE.width} v ${height} h ${-BEFORE.width} Z`;
  const hole = `M ${x} ${y} v ${height} h ${width} v ${-height} Z`;
  return (
    <svg width={FRAME.width} height={FRAME.height} style={{ position: "absolute", left: 0, top: 0 }} role="img">
      <title>crop frame</title>
      <defs>
        <clipPath id="raw-card">
          <rect x={BEFORE.x} y={y} width={BEFORE.width} height={height} rx={BEFORE.radius} />
        </clipPath>
      </defs>
      <g clipPath="url(#raw-card)">
        <path d={`${card} ${hole}`} fill="rgba(10, 11, 14, 0.5)" fillRule="evenodd" />
        <rect
          data-name="crop"
          x={x + 2.5}
          y={y + 2.5}
          width={width - 5}
          height={height - 5}
          rx={10}
          fill="none"
          stroke={accent}
          strokeWidth={5}
        />
      </g>
    </svg>
  );
}

// The timeline: the edit's parts in proportion across a dark strip near the bottom, under what a phone leaves clear.
const STRIP = { x: 40, y: 1650, width: 1000, height: 126, pad: 14 };
const LENGTH = T(END);

/** The edit's parts as blocks, the one playing lit, and a playhead sweeping across them. */
function Structure({ accent }: { accent: string }) {
  const { elapsed } = useLayer();
  const inner = { x: STRIP.x + STRIP.pad, width: STRIP.width - 2 * STRIP.pad };
  const top = STRIP.y + 38;
  const blockHeight = STRIP.height - 38 - STRIP.pad;
  const across = (t: number) => inner.x + (Math.max(0, t) / LENGTH) * inner.width;
  const head = across(elapsed);
  return (
    <svg width={FRAME.width} height={FRAME.height} style={{ position: "absolute", left: 0, top: 0 }} role="img">
      <title>the edit's parts</title>
      <rect x={STRIP.x} y={STRIP.y} width={STRIP.width} height={STRIP.height} rx={18} fill="rgba(20, 22, 28, 0.88)" />
      <text
        x={inner.x}
        y={STRIP.y + 25}
        fontFamily='"Space Grotesk"'
        fontWeight={700}
        fontSize={17}
        letterSpacing={3}
        fill="#9aa0ab"
      >
        THE EDIT, PART BY PART
      </text>
      {PARTS.map((part, i) => {
        const from = T(part.from);
        const to = T(PARTS[i + 1]?.from ?? END);
        const x0 = across(from) + 2;
        const x1 = across(to) - 2;
        const playing = elapsed >= from && elapsed < to;
        const played = elapsed >= to;
        return (
          <g key={part.id} data-name={`part-${part.id}`} opacity={playing ? 1 : played ? 0.7 : 0.4}>
            <rect
              x={x0}
              y={top}
              width={x1 - x0}
              height={blockHeight}
              rx={8}
              fill={part.graphic ? accent : "#3a3d46"}
              stroke={playing ? "#ffffff" : "none"}
              strokeWidth={3}
            />
            <text
              x={(x0 + x1) / 2}
              y={top + blockHeight / 2}
              fontFamily='"Space Grotesk"'
              fontWeight={700}
              fontSize={x1 - x0 < 110 ? 17 : 22}
              textAnchor="middle"
              dominantBaseline="central"
              fill={part.graphic ? INK : "#ffffff"}
            >
              {part.label}
            </text>
          </g>
        );
      })}
      <rect data-name="playhead" x={head - 2} y={top - 8} width={4} height={blockHeight + 16} rx={2} fill="#ffffff" />
    </svg>
  );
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
      {/* The source, silent here: the edit carries the same voice, with its sound cues. */}
      <Track id="before">
        <Clip
          id="raw"
          src="asset:hundred-videos"
          in={FROM}
          out={TO}
          volume={0}
          box={{ ...middle(BEFORE), origin: "center" }}
          transform={{
            scale: BEFORE.width / SOURCE_FITTED.width,
            borderRadius: BEFORE.radius / (BEFORE.width / SOURCE_FITTED.width),
          }}
        />
      </Track>
      {/* Over the raw, under the edit: the part of the raw the edit shows. */}
      {props.crop ? (
        <Track id="crop" layout="free">
          <Layer id="crop-frame" anchor="edit" duration={{ until: "edit" }}>
            <CropFrame accent={props.accent} />
          </Layer>
        </Track>
      ) : null}
      {/* The request, over the opening, until the edit first fills the frame. */}
      {props.prompt ? (
        <Track id="prompt" layout="free">
          <Layer id="ask" start={0} duration={T(VIEWS[1].at)}>
            <ChatReveal
              messages={[
                { from: "person", text: "Turn this podcast into a short", after: 0.2, name: "ask" },
                { from: "reply", text: "On it: reframe, graphics, captions.", after: 1, name: "reply" },
              ]}
              thinking={0.6}
              wordsPerSecond={6}
              label=""
              x={60}
              y={226}
              width={960}
              size={46}
              person={INK}
              onPerson="#ffffff"
              reply={props.accent}
              ink={INK}
              muted="#6b6f78"
              font='"Space Grotesk"'
            />
          </Layer>
        </Track>
      ) : null}
      {/* The edit, with its sound: the voice and its cues, a little under full scale so nothing clips. In its card, or filling the frame. */}
      <Track id="after">
        <Clip
          id="edit"
          src="asset:hundred-videos-short"
          volume={0.85}
          box={{ x: keyed(card.x, FRAME.width / 2), y: keyed(card.y, FRAME.height / 2), origin: "center" }}
          transform={{ scale: keyed(EDIT_SCALE, 1), borderRadius: keyed(AFTER.radius / EDIT_SCALE, 0) }}
        />
      </Track>
      {/* Under the voice: the lo-fi loop, faded in and out, cut to the reel's length. */}
      {props.music ? (
        <Track id="music" role="music" layout="free">
          <Audio id="lofi" src="asset:lofi" start={0} out={T(END)} volume={MUSIC} fade={{ in: 1.5, out: 2.5 }} />
        </Track>
      ) : null}
      {/* Over everything, in both views: the edit's parts and where it is in them. Under the phone's caption. */}
      {props.timeline ? (
        <Track id="structure" layout="free">
          <Layer id="parts" anchor="edit" duration={{ until: "edit" }} ground>
            <Structure accent={props.accent} />
          </Layer>
        </Track>
      ) : null}
    </Composition>
  );
}
