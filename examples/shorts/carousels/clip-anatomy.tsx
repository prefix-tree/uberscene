// Carousel: "Anatomy of a viral podcast clip". Six slides that take the clip band (`../clip-band.tsx`) apart: the
// band, the headline, the two voices of type, the grade, the timing. Each slide draws a phone with the format on it from
// the clip band's own pieces (its band, headline, captions and grade), so a change there shows here.
//
// Export with `pnpm carousels clip-anatomy`.
import { Clip, Composition, Layer, Track } from "@uberscene/kit";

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
  Phone,
  SANS,
  SLIDE,
  Slide,
  SOFT,
  type View,
  viewBox,
  WIDE,
} from "./parts";

export { sans, serif } from "./parts";

const POST = "anatomy of a clip";
const OF = 6;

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
  band: { at: 9.9, text: "on your", big: false },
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

const at = (n: number) => n * SLIDE;

export default function Video() {
  return (
    <Composition fps={30} width={PAGE.width} height={PAGE.height} background={{ type: "color", color: INK }}>
      {/* Under the footage: each view's black screen. */}
      <Track id="screens" layout="free">
        <Layer id="hook-screen" start={at(0)} duration={SLIDE} ground>
          <Frame box={viewBox(HOOK_VIEW)} />
        </Layer>
        <Layer id="band-screen" start={at(1)} duration={SLIDE} ground>
          <Frame box={viewBox(VIEW)} />
        </Layer>
        <Layer id="headline-screen" start={at(2)} duration={SLIDE} ground>
          <Frame box={viewBox(VIEW)} />
        </Layer>
        <Layer id="voices-screen" start={at(3)} duration={SLIDE} ground>
          <Frame box={viewBox(VIEW)} />
        </Layer>
        <Layer id="grade-screens" start={at(4)} duration={SLIDE} ground>
          <Frame box={viewBox(RAW_VIEW)} />
          <Frame box={viewBox(GRADED_VIEW)} />
        </Layer>
        <Layer id="timing-screen" start={at(5)} duration={SLIDE} ground>
          <Frame box={viewBox(TIMING_VIEW)} />
        </Layer>
      </Track>
      {/* Each view's band: the conversation, graded as the clip band grades it (but for the one as shot). */}
      <Track id="bands" layout="free">
        <Clip
          id="hook-band"
          src="asset:hundred-videos"
          start={at(0)}
          in={MOMENTS.hook.at}
          out={MOMENTS.hook.at + SLIDE}
          volume={0}
          effects={GRADE}
          {...boxClip(inView(HOOK_VIEW, BAND_BOX), WIDE, 0)}
        />
        <Clip
          id="band-band"
          src="asset:hundred-videos"
          start={at(1)}
          in={MOMENTS.band.at}
          out={MOMENTS.band.at + SLIDE}
          volume={0}
          effects={GRADE}
          {...boxClip(inView(VIEW, BAND_BOX), WIDE, 0)}
        />
        <Clip
          id="headline-band"
          src="asset:hundred-videos"
          start={at(2)}
          in={MOMENTS.headline.at}
          out={MOMENTS.headline.at + SLIDE}
          volume={0}
          effects={GRADE}
          {...boxClip(inView(VIEW, BAND_BOX), WIDE, 0)}
        />
        <Clip
          id="voices-band"
          src="asset:hundred-videos"
          start={at(3)}
          in={MOMENTS.voices.at}
          out={MOMENTS.voices.at + SLIDE}
          volume={0}
          effects={GRADE}
          {...boxClip(inView(VIEW, BAND_BOX), WIDE, 0)}
        />
        <Clip
          id="raw-band"
          src="asset:hundred-videos"
          start={at(4)}
          in={MOMENTS.grade.at}
          out={MOMENTS.grade.at + SLIDE}
          volume={0}
          {...boxClip(inView(RAW_VIEW, BAND_BOX), WIDE, 0)}
        />
        <Clip
          id="graded-band"
          src="asset:hundred-videos"
          start={at(4)}
          in={MOMENTS.grade.at}
          out={MOMENTS.grade.at + SLIDE}
          volume={0}
          effects={GRADE}
          {...boxClip(inView(GRADED_VIEW, BAND_BOX), WIDE, 0)}
        />
        <Clip
          id="timing-band"
          src="asset:hundred-videos"
          start={at(5)}
          in={MOMENTS.timing.at}
          out={MOMENTS.timing.at + SLIDE}
          volume={0}
          effects={GRADE}
          {...boxClip(inView(TIMING_VIEW, BAND_BOX), WIDE, 0)}
        />
      </Track>
      {/* Over the footage: the views' words, then each slide's own. */}
      <Track id="slides" layout="free">
        <Layer id="hook" start={at(0)} duration={SLIDE}>
          <Phone view={HOOK_VIEW}>
            <Screen {...MOMENTS.hook} />
          </Phone>
          <Slide
            n={1}
            of={OF}
            post={POST}
            title="Why every podcast clip looks like *this*."
            titleY={130}
            titleSize={80}
            note="Five choices make it. Swipe for each."
            noteY={below(HOOK_VIEW)}
          />
        </Layer>
        <Layer id="band" start={at(1)} duration={SLIDE}>
          <Phone view={VIEW}>
            <Screen {...MOMENTS.band} />
          </Phone>
          <Slide
            n={2}
            of={OF}
            post={POST}
            title="1 · The *band*"
            titleY={130}
            titleSize={72}
            note="The podcast as it was shot, full width, a little above the middle: clear of the app's buttons."
            noteY={below(VIEW)}
          >
            <Outline box={inView(VIEW, BAND_BOX)} label="16:9" radius={4} />
          </Slide>
        </Layer>
        <Layer id="headline" start={at(2)} duration={SLIDE}>
          <Phone view={VIEW}>
            <Screen {...MOMENTS.headline} />
          </Phone>
          <Slide
            n={3}
            of={OF}
            post={POST}
            title="2 · The *headline*"
            titleY={130}
            titleSize={72}
            note="Who, then what. The what is bold and underlined: it's the promise, why you'd keep watching."
            noteY={below(VIEW)}
          >
            <Outline box={inView(VIEW, HEADLINE_BOX)} label="WHO + WHAT" radius={6} />
          </Slide>
        </Layer>
        <Layer id="voices" start={at(3)} duration={SLIDE}>
          <Phone view={VIEW}>
            <Screen {...MOMENTS.voices} />
          </Phone>
          <Slide
            n={4}
            of={OF}
            post={POST}
            title="3 · Two *voices*"
            titleY={130}
            titleSize={72}
            note="The point in big serif capitals, a word a line. Everything else small, light, lowercase."
            noteY={below(VIEW)}
          >
            <Outline box={inView(VIEW, BIG_BOX)} label="THE POINT" radius={6} />
          </Slide>
        </Layer>
        <Layer id="grade" start={at(4)} duration={SLIDE}>
          <Phone view={RAW_VIEW}>
            <Screen {...MOMENTS.grade} />
          </Phone>
          <Phone view={GRADED_VIEW}>
            <Screen {...MOMENTS.grade} />
          </Phone>
          <Slide
            n={5}
            of={OF}
            post={POST}
            title="4 · The *grade*"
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
          </Slide>
        </Layer>
        <Layer id="timing" start={at(5)} duration={SLIDE}>
          <Phone view={TIMING_VIEW}>
            <Screen {...MOMENTS.timing} />
          </Phone>
          <Slide
            n={6}
            of={OF}
            post={POST}
            title="5 · *Timing*"
            titleY={130}
            titleSize={72}
            note="Each phrase shows only while it's said. It's one file: *make yours.*"
            noteY={below(TIMING_VIEW, 200)}
            last
          >
            <Outline box={inView(TIMING_VIEW, SMALL_BOX)} label="WHILE IT'S SAID" radius={6} />
            <WordLine />
          </Slide>
        </Layer>
      </Track>
    </Composition>
  );
}
