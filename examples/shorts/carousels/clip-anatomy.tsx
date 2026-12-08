// Carousel: "Anatomy of a viral podcast clip". Five slides that take the clip band (`../clip-band.tsx`) apart: the
// band, the headline, the two voices of type, the grade, the timing. Each slide draws a phone with the format on it from
// the clip band's own pieces (its band, headline, captions and grade), so a change there shows here.
//
// Export with `pnpm carousels clip-anatomy`.
import { Clip, Composition, Layer, Slide, Slides, Track } from "@uberscene/kit";

import { BAND, GRADE, Headline, SHOW, Words } from "../clip-band";
import {
  ACCENT,
  type Box,
  boxClip,
  Frame,
  INK,
  inView,
  MARGIN,
  MONO,
  Outline,
  PAGE,
  PAPER,
  Page,
  Phone,
  SANS,
  SOFT,
  type View,
  viewBox,
  WIDE,
} from "./parts";

export { sans, serif } from "./parts";

const POST = "anatomy of a clip";

/** The phone's frame, which the clip band is laid out in. */
const SCREEN = { width: 1080, height: 1920 };
const BAND_TOP = BAND.y - BAND.height / 2;
const BAND_BOX: Box = { x: 0, y: BAND_TOP, width: SCREEN.width, height: BAND.height };
// Where the clip band's headline sits in its frame (as `Headline` sets it), for the outline round it.
const HEADLINE_BOX: Box = { x: 40, y: BAND_TOP - 106, width: SCREEN.width - 80, height: 80 };
// Round a caption on the band: a stack of big words, or a line of small ones.
const BIG_BOX: Box = { x: 290, y: BAND.y - 140, width: 500, height: 280 };
const SMALL_BOX: Box = { x: 250, y: BAND.y - 46, width: 580, height: 92 };

// What of the phone each slide shows: the band and the black round it, as wide as the page allows.
const WIDTH = PAGE.width - 2 * MARGIN;
const HOOK_VIEW: View = { x: MARGIN, y: 340, width: WIDTH, from: 380, to: 1240 };
const VIEW: View = { x: MARGIN, y: 250, width: WIDTH, from: 360, to: 1260 };
const TIMING_VIEW: View = { x: MARGIN, y: 250, width: WIDTH, from: 400, to: 1200 };
const PAIR_WIDTH = (WIDTH - 36) / 2;
const RAW_VIEW: View = { x: MARGIN, y: 330, width: PAIR_WIDTH, from: 300, to: 1500 };
const GRADED_VIEW: View = { x: MARGIN + PAIR_WIDTH + 36, y: 330, width: PAIR_WIDTH, from: 300, to: 1500 };

/** Under a view, where a note starts. */
const below = (view: View, gap = 44) => viewBox(view).y + viewBox(view).height + gap;

// The moments of the excerpt each view shows, and the phrase on it.
const MOMENTS = {
  hook: { at: 7.0, text: "a hundred videos", big: true },
  headline: { at: 4.2, text: "and backgrounds", big: false },
  voices: { at: 13.95, text: "how do you", big: true },
  grade: { at: 18.5, text: "the script", big: true },
  timing: { at: 13.1, text: "is the tricky one", big: false },
} as const;

/** The phone's words over its band: the headline and one phrase. */
function Screen({ text, big }: { text: string; big: boolean }) {
  return (
    <>
      <Headline headline={SHOW.headline} highlight={SHOW.highlight} />
      <Words text={text} big={big} />
    </>
  );
}

/** The grade as numbers, under a view. */
function Numbers({ view, lines }: { view: View; lines: readonly string[] }) {
  return (
    <div
      style={{
        position: "absolute",
        left: view.x,
        top: below(view, 28),
        width: view.width,
        fontFamily: MONO,
        fontSize: 22,
        lineHeight: 1.6,
        color: SOFT,
        whiteSpace: "pre",
      }}
    >
      {lines.join("\n")}
    </div>
  );
}

/** A label on a tab over a phone. */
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
        fontSize: 30,
      }}
    >
      {children}
    </div>
  );
}

/** The words of a stretch as a row of chips, the ones a phrase spans lit: what the caption shows, and when. */
function WordLine() {
  const words = ["the", "improve", "something", "each", "time", "is", "the", "tricky", "one", "how", "do", "you"];
  const lit = [5, 6, 7, 8];
  return (
    <div
      style={{
        position: "absolute",
        left: MARGIN,
        top: below(TIMING_VIEW, 40),
        width: WIDTH,
        display: "flex",
        flexWrap: "wrap",
        gap: 10,
      }}
    >
      {words.map((word, i) => (
        <div
          key={i}
          style={{
            padding: "6px 12px",
            borderRadius: 6,
            fontFamily: MONO,
            fontSize: 26,
            background: lit.includes(i) ? ACCENT : "rgba(242, 240, 234, 0.1)",
            color: lit.includes(i) ? INK : SOFT,
          }}
        >
          {word}
        </div>
      ))}
    </div>
  );
}

export default function Video() {
  return (
    <Composition fps={30} width={PAGE.width} height={PAGE.height} background={{ type: "color", color: INK }}>
      {/* A slide is a second of the video. On each: the dark cards its pictures sit on, the footage, then its words. */}
      <Slides duration={1}>
        <Slide id="hook">
          <Track id="hook-ground" layout="free">
            <Layer id="hook-screen" ground>
              <Frame box={viewBox(HOOK_VIEW)} />
            </Layer>
          </Track>
          <Track id="hook-footage" layout="free">
            <Clip
              id="hook-band"
              src="asset:hundred-videos"
              in={MOMENTS.hook.at}
              volume={0}
              effects={GRADE}
              {...boxClip(inView(HOOK_VIEW, BAND_BOX), WIDE, 0)}
            />
          </Track>
          <Track id="hook-text" layout="free">
            <Layer id="hook-page">
              <Phone view={HOOK_VIEW}>
                <Screen {...MOMENTS.hook} />
              </Phone>
              <Page
                post={POST}
                title="Why every podcast clip looks like *this*."
                titleY={130}
                titleSize={80}
                note="Four choices make it. Swipe for each."
                noteY={below(HOOK_VIEW)}
              />
            </Layer>
          </Track>
        </Slide>
        <Slide id="headline">
          <Track id="headline-ground" layout="free">
            <Layer id="headline-screen" ground>
              <Frame box={viewBox(VIEW)} />
            </Layer>
          </Track>
          <Track id="headline-footage" layout="free">
            <Clip
              id="headline-band"
              src="asset:hundred-videos"
              in={MOMENTS.headline.at}
              volume={0}
              effects={GRADE}
              {...boxClip(inView(VIEW, BAND_BOX), WIDE, 0)}
            />
          </Track>
          <Track id="headline-text" layout="free">
            <Layer id="headline-page">
              <Phone view={VIEW}>
                <Screen {...MOMENTS.headline} />
              </Phone>
              <Page
                post={POST}
                title="1 · The *headline*"
                titleY={130}
                titleSize={72}
                note="Who, then what. The what is bold and underlined: it's the promise, why you'd keep watching."
                noteY={below(VIEW)}
              >
                <Outline box={inView(VIEW, HEADLINE_BOX)} label="WHO + WHAT" radius={6} />
              </Page>
            </Layer>
          </Track>
        </Slide>
        <Slide id="voices">
          <Track id="voices-ground" layout="free">
            <Layer id="voices-screen" ground>
              <Frame box={viewBox(VIEW)} />
            </Layer>
          </Track>
          <Track id="voices-footage" layout="free">
            <Clip
              id="voices-band"
              src="asset:hundred-videos"
              in={MOMENTS.voices.at}
              volume={0}
              effects={GRADE}
              {...boxClip(inView(VIEW, BAND_BOX), WIDE, 0)}
            />
          </Track>
          <Track id="voices-text" layout="free">
            <Layer id="voices-page">
              <Phone view={VIEW}>
                <Screen {...MOMENTS.voices} />
              </Phone>
              <Page
                post={POST}
                title="2 · Two *voices*"
                titleY={130}
                titleSize={72}
                note="The point in big serif capitals, a word a line. Everything else small, light, lowercase."
                noteY={below(VIEW)}
              >
                <Outline box={inView(VIEW, BIG_BOX)} label="THE POINT" radius={6} />
              </Page>
            </Layer>
          </Track>
        </Slide>
        <Slide id="grade">
          <Track id="grade-ground" layout="free">
            <Layer id="grade-screens" ground>
              <Frame box={viewBox(RAW_VIEW)} />
              <Frame box={viewBox(GRADED_VIEW)} />
            </Layer>
          </Track>
          <Track id="grade-footage" layout="free">
            <Clip
              id="raw-band"
              src="asset:hundred-videos"
              in={MOMENTS.grade.at}
              volume={0}
              {...boxClip(inView(RAW_VIEW, BAND_BOX), WIDE, 0)}
            />
            <Clip
              id="graded-band"
              src="asset:hundred-videos"
              in={MOMENTS.grade.at}
              volume={0}
              effects={GRADE}
              {...boxClip(inView(GRADED_VIEW, BAND_BOX), WIDE, 0)}
            />
          </Track>
          <Track id="grade-text" layout="free">
            <Layer id="grade-page">
              <Phone view={RAW_VIEW}>
                <Screen {...MOMENTS.grade} />
              </Phone>
              <Phone view={GRADED_VIEW}>
                <Screen {...MOMENTS.grade} />
              </Phone>
              <Page
                post={POST}
                title="3 · The *grade*"
                titleY={130}
                titleSize={72}
                note="Darker, less colour, the edges falling off: white type reads, and it looks like a film."
                noteY={below(RAW_VIEW, 210)}
              >
                <Tag x={RAW_VIEW.x} y={RAW_VIEW.y - 66}>
                  As shot
                </Tag>
                <Tag x={GRADED_VIEW.x} y={GRADED_VIEW.y - 66} lit>
                  Graded
                </Tag>
                <Numbers view={RAW_VIEW} lines={["the camera's own colour"]} />
                <Numbers
                  view={GRADED_VIEW}
                  lines={["brightness  −0.18", "contrast    +0.12", "saturation  −0.25", "vignette     0.5"]}
                />
              </Page>
            </Layer>
          </Track>
        </Slide>
        <Slide id="timing">
          <Track id="timing-ground" layout="free">
            <Layer id="timing-screen" ground>
              <Frame box={viewBox(TIMING_VIEW)} />
            </Layer>
          </Track>
          <Track id="timing-footage" layout="free">
            <Clip
              id="timing-band"
              src="asset:hundred-videos"
              in={MOMENTS.timing.at}
              volume={0}
              effects={GRADE}
              {...boxClip(inView(TIMING_VIEW, BAND_BOX), WIDE, 0)}
            />
          </Track>
          <Track id="timing-text" layout="free">
            <Layer id="timing-page">
              <Phone view={TIMING_VIEW}>
                <Screen {...MOMENTS.timing} />
              </Phone>
              <Page
                post={POST}
                title="4 · *Timing*"
                titleY={130}
                titleSize={72}
                note="Each phrase shows only while it's said. It's one file: *make yours.*"
                noteY={below(TIMING_VIEW, 200)}
              >
                <Outline box={inView(TIMING_VIEW, SMALL_BOX)} label="WHILE IT'S SAID" radius={6} />
                <WordLine />
              </Page>
            </Layer>
          </Track>
        </Slide>
      </Slides>
    </Composition>
  );
}
