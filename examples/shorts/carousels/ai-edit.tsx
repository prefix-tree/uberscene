// Carousel: "Make 100 videos". Eight slides from the MrBeast excerpt of the Lex Fridman Podcast: what he advises
// (make a hundred videos, improve something each time, his list of what to improve), then what an AI edit takes off
// that list's way, from the short cut from the excerpt (`../hundred-videos.tsx`). The quotes are the transcript's words
// (`uberscene.json`); the crop and the parts are the short's own (`../hundred-videos-framing.ts`).
//
// The short is played as rendered (`hundred-videos-short`), so run `pnpm render hundred-videos` first. Export with
// `pnpm carousels ai-edit`.
import { Clip, Composition, Layer, Track } from "@uberscene/kit";

import { BEAST_FULL, END, PARTS, TO_LEX } from "../hundred-videos-framing";
import {
  ACCENT,
  boxClip,
  Frame,
  INK,
  MARGIN,
  MONO,
  Outline,
  PAGE,
  PAPER,
  SANS,
  SERIF,
  SLIDE,
  Slide,
  SOFT,
  TALL,
  tallBox,
  WIDE,
  wideBox,
} from "./parts";

export { sans, serif } from "./parts";

const POST = "make 100 videos";
const OF = 8;
/** The short starts this far into the excerpt: a time in the short is the excerpt's less this. */
const SHORT_FROM = 0.44;
const WIDTH = PAGE.width - 2 * MARGIN;

// Slides 1, 2 and 8: a frame of the conversation under the headline.
const QUOTE_FRAME = wideBox(MARGIN, 420, WIDTH);
const CATCH_FRAME = wideBox(MARGIN, 450, WIDTH);
// Slide 3: his list on the left, a frame of the short on the right.
const LIST_FRAME = tallBox(PAGE.width - MARGIN - (640 * 9) / 16, 320, 640);
const LIST = { x: MARGIN, y: 320, width: LIST_FRAME.x - MARGIN - 40 };
// Slide 4: the things he names, then a frame.
const INFINITE_FRAME = wideBox(MARGIN, 560, WIDTH);
// Slide 5: the raw frame, with the 9:16 the short keeps of it.
const RAW = wideBox(MARGIN, 330, WIDTH);
const CROP = {
  x: RAW.x + BEAST_FULL.crop.x * RAW.width,
  y: RAW.y,
  width: BEAST_FULL.crop.width * RAW.width,
  height: RAW.height,
};
// Slide 6: the parts as a strip, and a frame of the short from three of them.
const STRIP = { x: MARGIN, y: 330, width: WIDTH, height: 56 };
const THUMB_HEIGHT = 520;
const THUMB_WIDTH = (THUMB_HEIGHT * 9) / 16;
const THUMB_GAP = (WIDTH - 3 * THUMB_WIDTH) / 2;
const THUMBS = [0, 1, 2].map((i) => tallBox(MARGIN + i * (THUMB_WIDTH + THUMB_GAP), 520, THUMB_HEIGHT));
/** The parts the three frames are from (by index in `PARTS`), and the moment of the excerpt each shows. */
const THUMB_PARTS = [0, 3, 4];
const THUMB_AT = [1.6, 19, 33];
// Slide 7: the raw footage small, the short large.
const RESULT_RAW = wideBox(MARGIN, 600, 430);
const RESULT_SHORT = tallBox(PAGE.width - MARGIN - (780 * 9) / 16, 300, 780);

/** What he would improve, video by video, as he counts them (he starts at the second). */
const HIS_LIST = [
  { n: 2, text: "Put more effort into the script" },
  { n: 3, text: "Learn a new editing trick" },
  { n: 4, text: "Better inflections in your voice" },
  { n: 5, text: "Study a new thumbnail tip, and use it" },
  { n: 6, text: "Figure out a new title" },
] as const;
/** What he says can be improved, in his order. */
const INFINITE = ["coloring", "frame rate", "editing", "filming", "production", "jokes", "pacing"] as const;

/** Slide N's start, in the composition's seconds. */
const at = (n: number) => n * SLIDE;
/** Under a box, where a note starts. */
const below = (box: { y: number; height: number }, gap = 44) => box.y + box.height + gap;

/** Whose words they are, in small type under a quote. */
function Source({ y }: { y: number }) {
  return (
    <div
      style={{
        position: "absolute",
        left: MARGIN,
        top: y,
        fontFamily: MONO,
        fontSize: 22,
        letterSpacing: 1,
        color: SOFT,
      }}
    >
      — MrBeast on the Lex Fridman Podcast
    </div>
  );
}

/** His list: a numeral in the accent, then the thing to improve. */
function List() {
  return (
    <div style={{ position: "absolute", left: LIST.x, top: LIST.y, width: LIST.width }}>
      {HIS_LIST.map((item) => (
        <div key={item.n} style={{ display: "flex", alignItems: "baseline", gap: 22, marginBottom: 34 }}>
          <div style={{ fontFamily: SERIF, fontWeight: 600, fontSize: 64, lineHeight: 1, color: ACCENT, width: 40 }}>
            {item.n}
          </div>
          <div style={{ fontFamily: SANS, fontWeight: 300, fontSize: 36, lineHeight: 1.2, color: PAPER }}>
            {item.text}
          </div>
        </div>
      ))}
    </div>
  );
}

/** What he names, as chips. */
function Chips() {
  return (
    <div
      style={{
        position: "absolute",
        left: MARGIN,
        top: 350,
        width: WIDTH,
        display: "flex",
        flexWrap: "wrap",
        gap: 14,
      }}
    >
      {INFINITE.map((word, i) => (
        <div
          key={word}
          style={{
            padding: "10px 20px 12px",
            borderRadius: 40,
            fontFamily: SANS,
            fontWeight: i === 2 ? 600 : 300,
            fontSize: 34,
            background: i === 2 ? ACCENT : "rgba(242, 240, 234, 0.1)",
            color: i === 2 ? INK : PAPER,
          }}
        >
          {word}
        </div>
      ))}
      <div style={{ padding: "10px 4px 12px", fontFamily: SANS, fontWeight: 300, fontSize: 34, color: SOFT }}>…</div>
    </div>
  );
}

/** The parts as a bar, each as wide as it is long; the three with a frame below are lit. */
function Parts() {
  const total = END - PARTS[0].from;
  return (
    <div style={{ position: "absolute", left: STRIP.x, top: STRIP.y, width: STRIP.width, display: "flex", gap: 6 }}>
      {PARTS.map((part, i) => {
        const to = PARTS[i + 1]?.from ?? END;
        const lit = THUMB_PARTS.includes(i);
        return (
          <div
            key={part.id}
            style={{
              flex: (to - part.from) / total,
              height: STRIP.height,
              borderRadius: 10,
              background: lit ? ACCENT : "rgba(242, 240, 234, 0.16)",
            }}
          />
        );
      })}
    </div>
  );
}

/** A label on a tab over a picture. */
function Tag({ x, y, lit, children }: { x: number; y: number; lit?: boolean; children: string }) {
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        padding: "8px 16px 10px",
        borderRadius: 8,
        background: lit ? ACCENT : "rgba(242, 240, 234, 0.14)",
        color: lit ? INK : PAPER,
        fontFamily: SANS,
        fontWeight: 600,
        fontSize: 28,
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </div>
  );
}

export default function Video() {
  return (
    <Composition fps={30} width={PAGE.width} height={PAGE.height} background={{ type: "color", color: INK }}>
      {/* Under the footage: the dark cards the pictures sit on. */}
      <Track id="cards" layout="free">
        <Layer id="advice-card" start={at(0)} duration={SLIDE} ground>
          <Frame box={QUOTE_FRAME} />
        </Layer>
        <Layer id="catch-card" start={at(1)} duration={SLIDE} ground>
          <Frame box={CATCH_FRAME} />
        </Layer>
        <Layer id="list-card" start={at(2)} duration={SLIDE} ground>
          <Frame box={LIST_FRAME} radius={26} />
        </Layer>
        <Layer id="infinite-card" start={at(3)} duration={SLIDE} ground>
          <Frame box={INFINITE_FRAME} />
        </Layer>
        <Layer id="edits-card" start={at(4)} duration={SLIDE} ground>
          <Frame box={RAW} />
        </Layer>
        <Layer id="repeat-cards" start={at(5)} duration={SLIDE} ground>
          {THUMBS.map((box) => (
            <Frame key={box.x} box={box} />
          ))}
        </Layer>
        <Layer id="result-cards" start={at(6)} duration={SLIDE} ground>
          <Frame box={RESULT_RAW} />
          <Frame box={RESULT_SHORT} radius={26} />
        </Layer>
        <Layer id="start-card" start={at(7)} duration={SLIDE} ground>
          <Frame box={QUOTE_FRAME} />
        </Layer>
      </Track>
      {/* The footage: a second of it on each slide, the still taken from its middle. */}
      <Track id="pictures" layout="free">
        <Clip
          id="advice-raw"
          src="asset:hundred-videos"
          start={at(0)}
          in={6.6}
          out={6.6 + SLIDE}
          volume={0}
          {...boxClip(QUOTE_FRAME, WIDE)}
        />
        {/* Lex, the moment after the cut to him. */}
        <Clip
          id="catch-raw"
          src="asset:hundred-videos"
          start={at(1)}
          in={TO_LEX + 0.4}
          out={TO_LEX + 0.4 + SLIDE}
          volume={0}
          {...boxClip(CATCH_FRAME, WIDE)}
        />
        <Clip
          id="list-short"
          src="asset:hundred-videos-short"
          start={at(2)}
          in={21 - SHORT_FROM}
          out={21 - SHORT_FROM + SLIDE}
          volume={0}
          {...boxClip(LIST_FRAME, TALL, 26)}
        />
        <Clip
          id="infinite-raw"
          src="asset:hundred-videos"
          start={at(3)}
          in={31}
          out={31 + SLIDE}
          volume={0}
          {...boxClip(INFINITE_FRAME, WIDE)}
        />
        <Clip
          id="edits-raw"
          src="asset:hundred-videos"
          start={at(4)}
          in={3}
          out={3 + SLIDE}
          volume={0}
          {...boxClip(RAW, WIDE)}
        />
        <Clip
          id="hook-short"
          src="asset:hundred-videos-short"
          start={at(5)}
          in={THUMB_AT[0] - SHORT_FROM}
          out={THUMB_AT[0] - SHORT_FROM + SLIDE}
          volume={0}
          {...boxClip(THUMBS[0], TALL)}
        />
        <Clip
          id="points-short"
          src="asset:hundred-videos-short"
          start={at(5)}
          in={THUMB_AT[1] - SHORT_FROM}
          out={THUMB_AT[1] - SHORT_FROM + SLIDE}
          volume={0}
          {...boxClip(THUMBS[1], TALL)}
        />
        <Clip
          id="twist-short"
          src="asset:hundred-videos-short"
          start={at(5)}
          in={THUMB_AT[2] - SHORT_FROM}
          out={THUMB_AT[2] - SHORT_FROM + SLIDE}
          volume={0}
          {...boxClip(THUMBS[2], TALL)}
        />
        <Clip
          id="result-raw"
          src="asset:hundred-videos"
          start={at(6)}
          in={9}
          out={9 + SLIDE}
          volume={0}
          {...boxClip(RESULT_RAW, WIDE)}
        />
        <Clip
          id="result-short"
          src="asset:hundred-videos-short"
          start={at(6)}
          in={9 - SHORT_FROM}
          out={9 - SHORT_FROM + SLIDE}
          volume={0}
          {...boxClip(RESULT_SHORT, TALL, 26)}
        />
        <Clip
          id="start-raw"
          src="asset:hundred-videos"
          start={at(7)}
          in={42}
          out={42 + SLIDE}
          volume={0}
          effects={[{ type: "brightness", amount: -0.2 }]}
          {...boxClip(QUOTE_FRAME, WIDE)}
        />
      </Track>
      {/* Over the footage: each slide's words, and what it points at. */}
      <Track id="slides" layout="free">
        <Layer id="advice" start={at(0)} duration={SLIDE}>
          <Slide
            n={1}
            of={OF}
            post={POST}
            title="MrBeast's advice: *make 100 videos*."
            titleY={130}
            titleSize={84}
            note="“Just make a hundred videos, improve something each time, and then talk to me on your hundred-first video.”"
            noteY={below(QUOTE_FRAME, 36)}
          >
            <Source y={below(QUOTE_FRAME, 214)} />
          </Slide>
        </Layer>
        <Layer id="catch" start={at(1)} duration={SLIDE}>
          <Slide
            n={2}
            of={OF}
            post={POST}
            title="“Improve something *each time*” is the tricky part."
            titleY={130}
            titleSize={76}
            note="Lex asked the obvious question: “How do you improve something each time?”"
            noteY={below(CATCH_FRAME, 40)}
          />
        </Layer>
        <Layer id="list" start={at(2)} duration={SLIDE}>
          <Slide
            n={3}
            of={OF}
            post={POST}
            title="His *list*."
            note="One thing better in every video. The list never ends."
            noteY={below(LIST_FRAME, 50)}
          >
            <List />
            <Source y={below(LIST_FRAME, 120)} />
          </Slide>
        </Layer>
        <Layer id="infinite" start={at(3)} duration={SLIDE}>
          <Slide
            n={4}
            of={OF}
            post={POST}
            title="“There's *infinite* ways.”"
            note="“There's literally no such thing as a perfect video.”"
            noteY={below(INFINITE_FRAME, 36)}
          >
            <Chips />
            <Source y={below(INFINITE_FRAME, 100)} />
          </Slide>
        </Layer>
        <Layer id="edits" start={at(4)} duration={SLIDE}>
          <Slide
            n={5}
            of={OF}
            post={POST}
            title="100 videos means 100 *edits*."
            titleSize={80}
            note="Every one needs reframing, cutting and captions before you get to improve anything."
            noteY={below(RAW, 50)}
          >
            <Outline box={CROP} label="9:16" />
          </Slide>
        </Layer>
        <Layer id="repeat" start={at(5)} duration={SLIDE}>
          <Slide
            n={6}
            of={OF}
            post={POST}
            title="AI does the *repeat* work."
            titleSize={80}
            note="It reframed this clip, found its six beats, cut on words and captioned it. No timeline touched."
            noteY={below(THUMBS[0], 40)}
          >
            <Parts />
            {THUMBS.map((box, i) => (
              <Tag key={box.x} x={box.x} y={box.y - 60} lit>
                {PARTS[THUMB_PARTS[i]].label}
              </Tag>
            ))}
          </Slide>
        </Layer>
        <Layer id="result" start={at(6)} duration={SLIDE}>
          <Slide
            n={7}
            of={OF}
            post={POST}
            title="You spend it on *his list*."
            titleSize={76}
            note="Script, voice, thumbnail, title: the parts only you can improve."
            noteY={below(RESULT_SHORT, 40)}
          >
            <Tag x={RESULT_RAW.x} y={RESULT_RAW.y - 64}>
              Raw
            </Tag>
            <Tag x={RESULT_SHORT.x + 20} y={RESULT_SHORT.y + 20} lit>
              AI edit
            </Tag>
            <div
              style={{
                position: "absolute",
                left: RESULT_RAW.x,
                top: below(RESULT_RAW, 30),
                width: RESULT_RAW.width,
                fontFamily: MONO,
                fontSize: 24,
                lineHeight: 1.5,
                color: SOFT,
              }}
            >
              16:9 · 44 s · 2 cameras
              <br />→ 9:16 · 6 beats · captions
            </div>
          </Slide>
        </Layer>
        <Layer id="start" start={at(7)} duration={SLIDE}>
          <Slide
            n={8}
            of={OF}
            post={POST}
            title="Video *1* of 100."
            titleY={130}
            titleSize={110}
            note="Start today. Follow for the next one."
            noteY={below(QUOTE_FRAME, 50)}
            last
          />
        </Layer>
      </Track>
    </Composition>
  );
}
