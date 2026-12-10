// Carousel: "Code is the new edit". Five slides on editing as code, from post 1's point (MrBeast: improve something in
// every video): a cut on words, a grade that is four numbers, a show that is data, and an agent that writes the file.
// The code on the slides is quoted from `../clip-band.tsx` as it is, and the phones are drawn from its own pieces.
//
// Export with `pnpm carousels code-edit`.
import { Clip, Composition, Layer, Slide, Slides, Track } from "@uberscene/kit";

import { BAND, GRADE, Headline, Words } from "../clip-band";
import {
  ACCENT,
  type Box,
  boxClip,
  CodeCard,
  Frame,
  INK,
  inView,
  MARGIN,
  MONO,
  PAGE,
  PAPER,
  Page,
  Phone,
  SANS,
  SOFT,
  type View,
  viewBox,
  WIDE,
  wideBox,
} from "./parts";

export { sans, serif } from "./parts";

const POST = "code is the new edit";
const WIDTH = PAGE.width - 2 * MARGIN;

/** The clip band's frame, and where its band sits in it. */
const SCREEN_WIDTH = 1080;
const BAND_BOX: Box = { x: 0, y: BAND.y - BAND.height / 2, width: SCREEN_WIDTH, height: BAND.height };

// Slide 1: the show, as the file writes it.
const SHOW_CODE: Box = { x: MARGIN, y: 360, width: WIDTH, height: 500 };
// Slide 2: an editor's timeline above, the clip as code below.
const TIMELINE: Box = { x: MARGIN, y: 410, width: WIDTH, height: 290 };
const CLIP_CODE: Box = { x: MARGIN, y: 810, width: WIDTH, height: 316 };
// Slide 3: the grade as code, then the frame before and after it.
const GRADE_CODE: Box = { x: MARGIN, y: 340, width: WIDTH, height: 356 };
const PAIR_WIDTH = (WIDTH - 36) / 2;
const AS_SHOT = wideBox(MARGIN, 780, PAIR_WIDTH);
const GRADED = wideBox(MARGIN + PAIR_WIDTH + 36, 780, PAIR_WIDTH);
// Slide 4: two shows' data, and a phone of each.
const DATA_CODE: Box = { x: MARGIN, y: 340, width: WIDTH, height: 316 };
const BEAST_VIEW: View = { x: MARGIN, y: 700, width: PAIR_WIDTH, from: 360, to: 1300 };
const LEX_VIEW: View = { x: MARGIN + PAIR_WIDTH + 36, y: 700, width: PAIR_WIDTH, from: 360, to: 1300 };
// Slide 5: what is asked, what is written, and what it makes.
const RESULT_VIEW: View = { x: (PAGE.width - 700) / 2, y: 640, width: 700, from: 400, to: 1200 };

/**
 * Slide 4's two bands, side by side, and the moment of the excerpt each is from: MrBeast saying "a hundred videos",
 * Lex "is the tricky one". Slide 5 plays MrBeast's again.
 */
const DATA_BANDS = [
  { id: "beast-band", at: 7.0 },
  { id: "lex-band", at: 13.1 },
] as const;
const DATA_VIEWS = [BEAST_VIEW, LEX_VIEW] as const;
const BEAST_AT = DATA_BANDS[0].at;

const below = (box: Box, gap = 44) => box.y + box.height + gap;

/** A small label over a part of a slide. */
function Label({ x, y, lit, children }: { x: number; y: number; lit?: boolean; children: string }) {
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        padding: "6px 14px 8px",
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

/** An editor's timeline, drawn: a ruler of timecodes, two picture tracks and a sound track, and the playhead. */
function Timeline() {
  const rows = [
    {
      name: "V2",
      bars: [
        [0.08, 0.3],
        [0.52, 0.7],
      ],
    },
    {
      name: "V1",
      bars: [
        [0, 0.37],
        [0.39, 0.62],
        [0.64, 1],
      ],
    },
    {
      name: "A1",
      bars: [
        [0, 0.62],
        [0.64, 1],
      ],
    },
  ] as const;
  const head = 0.39;
  const track = { x: 70, width: TIMELINE.width - 90 };
  return (
    <div
      style={{
        position: "absolute",
        left: TIMELINE.x,
        top: TIMELINE.y,
        width: TIMELINE.width,
        height: TIMELINE.height,
        borderRadius: 18,
        background: "#111318",
        boxShadow: "0 0 0 2px rgba(242, 240, 234, 0.1)",
        overflow: "hidden",
        fontFamily: MONO,
        fontSize: 18,
        color: SOFT,
      }}
    >
      {["00:00:10:00", "00:00:11:00", "00:00:12:00", "00:00:13:00", "00:00:14:00"].map((tc, i) => (
        <div key={tc} style={{ position: "absolute", left: track.x + (i * track.width) / 4 - 4, top: 18 }}>
          {i < 4 ? tc : ""}
        </div>
      ))}
      {rows.map((row, r) => (
        <div key={row.name}>
          <div style={{ position: "absolute", left: 22, top: 80 + r * 66, lineHeight: "52px" }}>{row.name}</div>
          {row.bars.map(([from, to]) => (
            <div
              key={from}
              style={{
                position: "absolute",
                left: track.x + from * track.width,
                width: (to - from) * track.width - 4,
                top: 80 + r * 66,
                height: 52,
                borderRadius: 6,
                background: row.name === "A1" ? "rgba(130, 170, 255, 0.28)" : "rgba(242, 240, 234, 0.2)",
              }}
            />
          ))}
        </div>
      ))}
      <div
        style={{
          position: "absolute",
          left: track.x + head * track.width - 2,
          top: 50,
          width: 4,
          height: TIMELINE.height - 50,
          background: ACCENT,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: track.x + head * track.width + 12,
          top: 46,
          padding: "2px 8px",
          borderRadius: 4,
          background: ACCENT,
          color: INK,
          fontWeight: 700,
        }}
      >
        00:00:12:14
      </div>
    </div>
  );
}

/** A prompt, as a chat bubble on the right. */
function Bubble() {
  return (
    <div
      style={{
        position: "absolute",
        right: MARGIN,
        top: 340,
        width: 720,
        padding: "24px 30px",
        borderRadius: "28px 28px 6px 28px",
        background: "rgba(242, 240, 234, 0.12)",
        fontFamily: SANS,
        fontWeight: 300,
        fontSize: 34,
        lineHeight: 1.3,
        color: PAPER,
      }}
    >
      Cut MrBeast's best 20 seconds as a clip band. Serif capitals on the key words.
    </div>
  );
}

export default function Video() {
  return (
    <Composition fps={30} width={PAGE.width} height={PAGE.height} background={{ type: "color", color: INK }}>
      {/* A slide is a second of the video. On each: the dark cards its pictures sit on, the footage, then its words. */}
      <Slides duration={1}>
        <Slide id="hook">
          <Track id="hook-text" layout="free">
            <Layer id="hook-page">
              <Page
                post={POST}
                title="In code, *improving* is one line."
                titleY={130}
                titleSize={84}
                note="MrBeast: “improve something each time.” Here's what that looks like when the video is a file →"
                noteY={below(SHOW_CODE)}
              >
                <CodeCard
                  box={SHOW_CODE}
                  file="clip-band.tsx"
                  size={28}
                  lit={[4, 5]}
                  lines={[
                    "export const SHOW = {",
                    '  src: "asset:hundred-videos",',
                    "  from: 1,",
                    "  to: 97,",
                    '  headline: "MrBeast on",',
                    '  highlight: "Making 100 Videos",',
                    "  phrases: [",
                    '    { text: "like us", from: 5, to: 6, big: true },',
                  ]}
                />
              </Page>
            </Layer>
          </Track>
        </Slide>
        <Slide id="words">
          <Track id="words-text" layout="free">
            <Layer id="words-page">
              <Page
                post={POST}
                title="Cuts land on *words*, not timecodes."
                titleY={130}
                titleSize={80}
                note="Trim the talk, and the cut moves with the words."
                noteY={below(CLIP_CODE, 36)}
              >
                <Label x={TIMELINE.x} y={TIMELINE.y - 58}>
                  Then: drag to 00:00:12:14
                </Label>
                <Timeline />
                <Label x={CLIP_CODE.x} y={CLIP_CODE.y - 58} lit>
                  Now: cut on the words
                </Label>
                <CodeCard
                  box={CLIP_CODE}
                  file="clip-band.tsx"
                  size={28}
                  lit={[2, 3]}
                  lines={[
                    "<Clip",
                    "  src={SHOW.src}",
                    "  in={`word:${SHOW.from}`}",
                    "  out={`word:${SHOW.to}.end`}",
                    "/>",
                  ]}
                />
              </Page>
            </Layer>
          </Track>
        </Slide>
        <Slide id="grade">
          <Track id="grade-ground" layout="free">
            <Layer id="grade-cards" ground>
              <Frame box={AS_SHOT} />
              <Frame box={GRADED} />
            </Layer>
          </Track>
          <Track id="grade-footage" layout="free">
            <Clip id="as-shot" src="asset:hundred-videos" in={18.5} volume={0} {...boxClip(AS_SHOT, WIDE)} />
            <Clip
              id="graded"
              src="asset:hundred-videos"
              in={18.5}
              volume={0}
              effects={GRADE}
              {...boxClip(GRADED, WIDE)}
            />
          </Track>
          <Track id="grade-text" layout="free">
            <Layer id="grade-page">
              <Page
                post={POST}
                title="Change a line, *re‑render*."
                titleY={130}
                titleSize={80}
                note="The look is four numbers. Change one, and every clip that uses it follows."
                noteY={below(AS_SHOT, 40)}
              >
                <CodeCard
                  box={GRADE_CODE}
                  file="clip-band.tsx"
                  size={28}
                  lit={[1, 2, 3, 4]}
                  lines={[
                    "export const GRADE = [",
                    '  { type: "brightness", amount: -0.18 },',
                    '  { type: "contrast", amount: 0.12 },',
                    '  { type: "saturation", amount: -0.25 },',
                    '  { type: "vignette", amount: 0.5 },',
                    "] as const;",
                  ]}
                />
                <Label x={AS_SHOT.x} y={AS_SHOT.y - 58}>
                  As shot
                </Label>
                <Label x={GRADED.x} y={GRADED.y - 58} lit>
                  Graded
                </Label>
              </Page>
            </Layer>
          </Track>
        </Slide>
        <Slide id="data">
          <Track id="data-ground" layout="free">
            <Layer id="data-screens" ground>
              <Frame box={viewBox(BEAST_VIEW)} />
              <Frame box={viewBox(LEX_VIEW)} />
            </Layer>
          </Track>
          <Track id="data-footage" layout="free">
            {DATA_BANDS.map((band, i) => (
              <Clip
                key={band.id}
                id={band.id}
                src="asset:hundred-videos"
                in={band.at}
                volume={0}
                effects={GRADE}
                {...boxClip(inView(DATA_VIEWS[i]!, BAND_BOX), WIDE, 0)}
              />
            ))}
          </Track>
          <Track id="data-text" layout="free">
            <Layer id="data-page">
              <Phone view={BEAST_VIEW}>
                <Headline headline="MrBeast on" highlight="Making 100 Videos" />
                <Words text="a hundred videos" big />
              </Phone>
              <Phone view={LEX_VIEW}>
                <Headline headline="Lex Fridman on" highlight="The Tricky Part" />
                <Words text="is the tricky one" big={false} />
              </Phone>
              <Page
                post={POST}
                title="Swap the data, get a *new video*."
                titleY={130}
                titleSize={80}
                note="One file, any show."
                noteY={below(viewBox(BEAST_VIEW), 36)}
              >
                <CodeCard
                  box={DATA_CODE}
                  file="clip-band.tsx"
                  size={28}
                  lit={[3, 4]}
                  lines={[
                    '  headline: "MrBeast on",',
                    '  highlight: "Making 100 Videos",',
                    "  // another show, the same file:",
                    '  headline: "Lex Fridman on",',
                    '  highlight: "The Tricky Part",',
                  ]}
                />
              </Page>
            </Layer>
          </Track>
        </Slide>
        <Slide id="agent">
          <Track id="agent-ground" layout="free">
            <Layer id="result-screen" ground>
              <Frame box={viewBox(RESULT_VIEW)} />
            </Layer>
          </Track>
          <Track id="agent-footage" layout="free">
            <Clip
              id="result-band"
              src="asset:hundred-videos"
              in={BEAST_AT}
              volume={0}
              effects={GRADE}
              {...boxClip(inView(RESULT_VIEW, BAND_BOX), WIDE, 0)}
            />
          </Track>
          <Track id="agent-text" layout="free">
            <Layer id="agent-page">
              <Phone view={RESULT_VIEW}>
                <Headline headline="MrBeast on" highlight="Making 100 Videos" />
                <Words text="a hundred videos" big />
              </Phone>
              <Page
                post={POST}
                title="You say it. *The agent writes it.*"
                titleY={130}
                titleSize={80}
                note="Open source: *uberscene*. Follow for more."
                noteY={below(viewBox(RESULT_VIEW), 36)}
              >
                <Bubble />
                <div
                  style={{
                    position: "absolute",
                    left: MARGIN,
                    top: 560,
                    fontFamily: MONO,
                    fontSize: 26,
                    color: ACCENT,
                  }}
                >
                  → clip-band.tsx · 28 phrases timed to words
                </div>
              </Page>
            </Layer>
          </Track>
        </Slide>
      </Slides>
    </Composition>
  );
}
