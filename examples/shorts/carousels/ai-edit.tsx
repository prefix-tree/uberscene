// Carousel: "Make 100 videos". Five slides from the MrBeast excerpt of the Lex Fridman Podcast: what he advises
// (make a hundred videos, improve something each time, his list of what to improve), then what an AI edit takes off
// that list's way, from the short cut from the excerpt (`../hundred-videos.tsx`). The quotes are the transcript's words
// (`uberscene.json`); the crop and the parts are the short's own (`../hundred-videos-framing.ts`).
//
// The short is played as rendered (`hundred-videos-short`), so run `pnpm render hundred-videos` first. Export with
// `pnpm carousels ai-edit`.
import { Clip, Composition, Layer, Slide, Slides, Track } from "@uberscene/kit";

import { END, PARTS } from "../hundred-videos-framing";
import {
  ACCENT,
  boxClip,
  Frame,
  INK,
  MARGIN,
  MONO,
  PAGE,
  PAPER,
  Page,
  SANS,
  SERIF,
  SOFT,
  TALL,
  tallBox,
  WIDE,
  wideBox,
} from "./parts";

export { sans, serif } from "./parts";

const POST = "make 100 videos";
/** The short starts this far into the excerpt: a time in the short is the excerpt's less this. */
const SHORT_FROM = 0.44;
const WIDTH = PAGE.width - 2 * MARGIN;

// Slides 1 and 5: a frame of the conversation under the headline.
const QUOTE_FRAME = wideBox(MARGIN, 420, WIDTH);
// Slide 2: his list on the left, a frame of the short on the right.
const LIST_FRAME = tallBox(PAGE.width - MARGIN - (640 * 9) / 16, 320, 640);
const LIST = { x: MARGIN, y: 320, width: LIST_FRAME.x - MARGIN - 40 };
// Slide 3: the parts as a strip, and a frame of the short from three of them.
const STRIP = { x: MARGIN, y: 330, width: WIDTH, height: 56 };
const THUMB_HEIGHT = 520;
const THUMB_WIDTH = (THUMB_HEIGHT * 9) / 16;
const THUMB_GAP = (WIDTH - 3 * THUMB_WIDTH) / 2;
const thumb = (i: number) => tallBox(MARGIN + i * (THUMB_WIDTH + THUMB_GAP), 520, THUMB_HEIGHT);
const THUMBS = [thumb(0), thumb(1), thumb(2)] as const;
/** The parts the three frames are from (by index in `PARTS`), and the moment of the excerpt each shows. */
const THUMB_PARTS = [0, 3, 4] as const;
const THUMB_AT = [1.6, 19, 33] as const;
/** The name of the part a frame is from. */
const thumbLabel = (i: number) => PARTS[THUMB_PARTS[i] ?? 0]?.label ?? "";
// Slide 4: the raw footage small, the short large.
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

/** The parts as a bar, each as wide as it is long; the three with a frame below are lit. */
function Parts() {
  const total = END - PARTS[0].from;
  return (
    <div style={{ position: "absolute", left: STRIP.x, top: STRIP.y, width: STRIP.width, display: "flex", gap: 6 }}>
      {PARTS.map((part, i) => {
        const to = PARTS[i + 1]?.from ?? END;
        const lit = (THUMB_PARTS as readonly number[]).includes(i);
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
      {/* A slide is a second of the video. On each: the dark cards its pictures sit on, the footage, then its words. */}
      <Slides duration={1}>
        <Slide id="advice">
          <Track id="advice-ground" layout="free">
            <Layer id="advice-card" ground>
              <Frame box={QUOTE_FRAME} />
            </Layer>
          </Track>
          <Track id="advice-footage" layout="free">
            <Clip id="advice-raw" src="asset:hundred-videos" in={6.6} volume={0} {...boxClip(QUOTE_FRAME, WIDE)} />
          </Track>
          <Track id="advice-text" layout="free">
            <Layer id="advice-page">
              <Page
                post={POST}
                title="MrBeast's advice: *make 100 videos*."
                titleY={130}
                titleSize={84}
                note="“Just make a hundred videos, improve something each time, and then talk to me on your hundred-first video.”"
                noteY={below(QUOTE_FRAME, 36)}
              >
                <Source y={below(QUOTE_FRAME, 214)} />
              </Page>
            </Layer>
          </Track>
        </Slide>
        <Slide id="list">
          <Track id="list-ground" layout="free">
            <Layer id="list-card" ground>
              <Frame box={LIST_FRAME} radius={26} />
            </Layer>
          </Track>
          <Track id="list-footage" layout="free">
            <Clip
              id="list-short"
              src="asset:hundred-videos-short"
              in={21 - SHORT_FROM}
              volume={0}
              {...boxClip(LIST_FRAME, TALL, 26)}
            />
          </Track>
          <Track id="list-text" layout="free">
            <Layer id="list-page">
              <Page
                post={POST}
                title="His *list*."
                note="One thing better in every video. The list never ends."
                noteY={below(LIST_FRAME, 50)}
              >
                <List />
                <Source y={below(LIST_FRAME, 120)} />
              </Page>
            </Layer>
          </Track>
        </Slide>
        <Slide id="repeat">
          <Track id="repeat-ground" layout="free">
            <Layer id="repeat-cards" ground>
              {THUMBS.map((box) => (
                <Frame key={box.x} box={box} />
              ))}
            </Layer>
          </Track>
          <Track id="repeat-footage" layout="free">
            <Clip
              id="hook-short"
              src="asset:hundred-videos-short"
              in={THUMB_AT[0] - SHORT_FROM}
              volume={0}
              {...boxClip(THUMBS[0], TALL)}
            />
            <Clip
              id="points-short"
              src="asset:hundred-videos-short"
              in={THUMB_AT[1] - SHORT_FROM}
              volume={0}
              {...boxClip(THUMBS[1], TALL)}
            />
            <Clip
              id="twist-short"
              src="asset:hundred-videos-short"
              in={THUMB_AT[2] - SHORT_FROM}
              volume={0}
              {...boxClip(THUMBS[2], TALL)}
            />
          </Track>
          <Track id="repeat-text" layout="free">
            <Layer id="repeat-page">
              <Page
                post={POST}
                title="AI does the *repeat* work."
                titleSize={80}
                note="It reframed this clip, found its six beats, cut on words and captioned it. No timeline touched."
                noteY={below(THUMBS[0], 40)}
              >
                <Parts />
                {THUMBS.map((box, i) => (
                  <Tag key={box.x} x={box.x} y={box.y - 60} lit>
                    {thumbLabel(i)}
                  </Tag>
                ))}
              </Page>
            </Layer>
          </Track>
        </Slide>
        <Slide id="result">
          <Track id="result-ground" layout="free">
            <Layer id="result-cards" ground>
              <Frame box={RESULT_RAW} />
              <Frame box={RESULT_SHORT} radius={26} />
            </Layer>
          </Track>
          <Track id="result-footage" layout="free">
            <Clip id="result-raw" src="asset:hundred-videos" in={9} volume={0} {...boxClip(RESULT_RAW, WIDE)} />
            <Clip
              id="result-short"
              src="asset:hundred-videos-short"
              in={9 - SHORT_FROM}
              volume={0}
              {...boxClip(RESULT_SHORT, TALL, 26)}
            />
          </Track>
          <Track id="result-text" layout="free">
            <Layer id="result-page">
              <Page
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
              </Page>
            </Layer>
          </Track>
        </Slide>
        <Slide id="start">
          <Track id="start-ground" layout="free">
            <Layer id="start-card" ground>
              <Frame box={QUOTE_FRAME} />
            </Layer>
          </Track>
          <Track id="start-footage" layout="free">
            <Clip
              id="start-raw"
              src="asset:hundred-videos"
              in={42}
              volume={0}
              effects={[{ type: "brightness", amount: -0.2 }]}
              {...boxClip(QUOTE_FRAME, WIDE)}
            />
          </Track>
          <Track id="start-text" layout="free">
            <Layer id="start-page">
              <Page
                post={POST}
                title="Video *1* of 100."
                titleY={130}
                titleSize={110}
                note="Start today. Follow for the next one."
                noteY={below(QUOTE_FRAME, 50)}
              />
            </Layer>
          </Track>
        </Slide>
      </Slides>
    </Composition>
  );
}
