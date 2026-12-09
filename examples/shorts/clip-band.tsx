// A podcast clip as a "clip band": the 16:9 conversation across the middle of a black 9:16 frame, graded dark, with a
// headline above it (its key phrase bold and underlined) and captions on the picture that change type with the
// words: the ones that carry the point in big thin serif capitals, stacked; the rest in small lowercase.
//
// The show is `SHOW`, at the top: the clip, its first and last word, the headline, and the phrases with the words each
// spans. This one cuts the MrBeast excerpt (`media/hundred-videos.webm`); another show is a copy of this file with its
// own `SHOW` (a constant, not props, so the editor can name every phrase). The carousel about the format
// (`carousels/clip-anatomy.tsx`) nests this file on its slides; `carousels/code-edit.tsx` draws its pieces from here.
// A phrase is timed by its words
// (`anchor="band" at="word:N"`, until `word:M.end`), so it shows exactly while they are said.

import { z } from "zod";

import { Audio, Clip, Composition, fontFamily, googleFont, Layer, Track } from "@uberscene/kit";

/** One caption: what it says, the first and last word it spans (by number in the clip's transcript), and whether it
 * carries the point (big serif capitals, a word a line). */
interface Phrase {
  readonly text: string;
  readonly from: number;
  readonly to: number;
  readonly big: boolean;
}

export const SHOW = {
  src: "asset:hundred-videos",
  from: 1,
  to: 97,
  headline: "MrBeast on",
  highlight: "Making 100 Videos",
  phrases: [
    { text: "for the average person", from: 1, to: 4, big: false },
    { text: "like us", from: 5, to: 6, big: true },
    { text: "who don't have these", from: 9, to: 12, big: false },
    { text: "exceptional personalities", from: 13, to: 14, big: true },
    { text: "and backgrounds", from: 15, to: 18, big: false },
    { text: "in filmmaking", from: 19, to: 20, big: false },
    { text: "just make", from: 21, to: 22, big: true },
    { text: "a hundred videos", from: 23, to: 25, big: true },
    { text: "improve something", from: 26, to: 27, big: false },
    { text: "each time", from: 28, to: 29, big: false },
    { text: "and then talk to me", from: 30, to: 34, big: false },
    { text: "on your", from: 35, to: 36, big: false },
    { text: "hundred first video", from: 37, to: 39, big: true },
    { text: "the improve something each time", from: 41, to: 45, big: false },
    { text: "is the tricky one", from: 46, to: 49, big: false },
    { text: "how do you", from: 50, to: 52, big: true },
    { text: "improve something each time", from: 53, to: 56, big: false },
    { text: "the second one", from: 57, to: 59, big: false },
    { text: "put more effort into", from: 64, to: 67, big: false },
    { text: "the script", from: 68, to: 69, big: true },
    { text: "the third one", from: 70, to: 72, big: false },
    { text: "try to learn", from: 73, to: 75, big: false },
    { text: "a new editing trick", from: 76, to: 79, big: true },
    { text: "the fourth one", from: 80, to: 82, big: false },
    { text: "try to figure out a way", from: 83, to: 88, big: false },
    { text: "that you can have", from: 89, to: 92, big: false },
    { text: "better inflections", from: 93, to: 94, big: true },
    { text: "in your voice", from: 95, to: 97, big: false },
  ] satisfies readonly Phrase[],
} as const;

export const schema = z.object({
  /** A quiet lo-fi loop under the voice (`score-lofi.ts`). */
  music: z.boolean(),
});
export const defaults: z.infer<typeof schema> = { music: true };

const FRAME = { width: 1080, height: 1920 };
// The picture: full width, 16:9, its middle a little above the frame's, as the clip accounts set it.
export const BAND = { y: 840, height: (FRAME.width * 9) / 16 };
const BAND_TOP = BAND.y - BAND.height / 2;

export const serif = googleFont("Cormorant Garamond", { weights: [500] });
export const sans = googleFont("Outfit", { weights: [300, 600, 800] });
const SERIF = fontFamily(serif, "serif");
const SANS = fontFamily(sans, "sans-serif");

/** Dark, a little drained, the edges falling off: the conversation as a film, so the white type sits on it. */
export const GRADE = [
  { type: "brightness", amount: -0.18 },
  { type: "contrast", amount: 0.12 },
  { type: "saturation", amount: -0.25 },
  { type: "vignette", amount: 0.5 },
] as const;

/** The loop's level under the voice, as in `raw-vs-edit.tsx`. */
const MUSIC = 0.06;

/** The headline: white, centred above the picture, its key phrase heavier and underlined. */
export function Headline({ headline, highlight }: { headline: string; highlight: string }) {
  return (
    <div
      data-name="headline"
      style={{
        position: "absolute",
        left: 60,
        width: FRAME.width - 120,
        top: BAND_TOP - 92,
        textAlign: "center",
        fontFamily: SANS,
        fontWeight: 600,
        fontSize: 44,
        lineHeight: 1.2,
        color: "#ffffff",
      }}
    >
      {headline}{" "}
      <span
        style={{
          fontWeight: 800,
          textDecoration: "underline",
          textDecorationThickness: 4,
          textUnderlineOffset: 10,
        }}
      >
        {highlight}
      </span>
    </div>
  );
}

/** One phrase on the picture: big serif capitals a word a line, staggered, or a line of small lowercase. */
export function Words({ text, big }: { text: string; big: boolean }) {
  const shadow = "0 2px 18px rgba(0, 0, 0, 0.55)";
  const box = {
    position: "absolute",
    left: 0,
    width: FRAME.width,
    top: BAND.y,
    transform: "translateY(-50%)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    color: "#ffffff",
    textShadow: shadow,
  } as const;
  if (!big)
    return (
      <div data-name="caption" style={box}>
        <div style={{ fontFamily: SANS, fontWeight: 300, fontSize: 50, letterSpacing: 0.5 }}>{text}</div>
      </div>
    );
  const words = text.toUpperCase().split(" ");
  // Each line steps across a little, as hand-set type does: left, centre, right.
  const step = words.length > 1 ? 70 / (words.length - 1) : 0;
  return (
    <div data-name="caption" style={box}>
      {words.map((word, i) => (
        <div
          key={i}
          style={{
            fontFamily: SERIF,
            fontWeight: 500,
            fontSize: 84,
            lineHeight: 0.98,
            letterSpacing: 1,
            transform: `translateX(${-35 + i * step}px)`,
          }}
        >
          {word}
        </div>
      ))}
    </div>
  );
}

export default function Video(props: z.infer<typeof schema>) {
  return (
    <Composition fps={30} width={FRAME.width} height={FRAME.height} background={{ type: "color", color: "#000000" }}>
      <Track id="picture">
        <Clip
          id="band"
          src={SHOW.src}
          in={`word:${SHOW.from}`}
          out={`word:${SHOW.to}.end`}
          volume={0.85}
          box={{ y: BAND.y, origin: "center" }}
          effects={GRADE}
        />
      </Track>
      <Track id="headline" layout="free">
        <Layer id="title" anchor="band" duration={{ until: "band" }}>
          <Headline headline={SHOW.headline} highlight={SHOW.highlight} />
        </Layer>
      </Track>
      <Track id="captions" layout="free">
        {SHOW.phrases.map((p) => (
          <Layer
            key={`${p.from}-${p.to}`}
            id={`phrase-${p.from}`}
            anchor="band"
            at={`word:${p.from}`}
            duration={{ until: "band", at: `word:${p.to}.end` }}
          >
            <Words text={p.text} big={p.big} />
          </Layer>
        ))}
      </Track>
      <Track id="music" hidden={!props.music} role="music" layout="free">
        <Audio
          id="lofi"
          src="asset:lofi"
          start={0}
          duration={{ until: "band" }}
          volume={MUSIC}
          fade={{ in: 1.5, out: 2 }}
        />
      </Track>
    </Composition>
  );
}
