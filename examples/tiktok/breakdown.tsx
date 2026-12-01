// The sound-breakdown post, 1080x1920: a title, the film, and under it the film's own timeline as an editor shows it,
// its playhead on the film's clock, so every sound is seen as it is heard. The timeline is the film's resolved timeline
// (`timelineLanes` of @uberscene/sdk), drawn by `<TimelineView>`: each block on screen is an element of the film's file.
// `render.ts` renders the film first, hands it in as an asset, and passes its lanes with a frame for each picture clip.
//
// The panel can show code for stretches, `pages`: the film's own file, each element's line lit while it is on screen. A page fades in over the timeline on its first second and cuts
// back to it on its last, so the timeline (still on the film's clock under it) returns on a beat, the drop.
import { z } from "zod";

import { Clip, Composition, googleFont, Layer, TimelineView, Title, Track, useLayer } from "@uberscene/kit";

import { CodeView } from "./code-view";

const display = googleFont("Inter Tight", { weights: [800] });
const mono = googleFont("JetBrains Mono", { weights: [500] });

const clip = z.object({
  id: z.string(),
  kind: z.string(),
  from: z.number(),
  to: z.number(),
  label: z.string(),
  title: z.string().optional(),
  fade: z.object({ in: z.number(), out: z.number() }).optional(),
  level: z.array(z.number()).optional(),
  thumbs: z.array(z.string()).optional(),
});

export const schema = z.object({
  /** The rendered film's asset id, its size and length. */
  film: z.string(),
  width: z.number(),
  height: z.number(),
  length: z.number(),
  /** The film's lanes and markers, from its resolved timeline. */
  lanes: z.array(
    z.object({
      id: z.string(),
      track: z.string().optional(),
      role: z.string(),
      kind: z.enum(["picture", "sound"]),
      clips: z.array(clip),
    }),
  ),
  markers: z.array(z.object({ time: z.number(), label: z.string(), color: z.string().optional() })),
  /** Stretches where the panel shows code instead of the timeline. */
  pages: z
    .array(
      z.object({
        file: z.string(),
        /** What the file plays, shown beside its name: "the music", "the pictures". */
        label: z.string(),
        code: z.string(),
        /** The lines lit while what they write plays, in seconds of the film. */
        lit: z.array(
          z.object({
            line: z.number(),
            from: z.number(),
            to: z.number(),
            cols: z.tuple([z.number(), z.number()]).optional(),
          }),
        ),
        from: z.number(),
        to: z.number(),
      }),
    )
    .default([]),
  /** Where the film starts, in pixels from the top, when there is no heading: under the app's buttons by default; 0
   * draws it from the top edge, as an editor's screen recording does. */
  filmTop: z.number().default(140),
  /** Pixels left free under the timeline (the app's caption). */
  bottom: z.number().default(120),
  /** Seconds of the film across the timeline: left out, the whole film; with it, the view scrolls with the playhead and
   * its clips are wide enough to read. */
  window: z.number().positive().optional(),
  /** A heading above the film, and a line under it; left empty, no heading, and the film moves up. */
  title: z.string().default(""),
  subtitle: z.string().default(""),
});

export const defaults: z.infer<typeof schema> = {
  film: "film",
  width: 1080,
  height: 880,
  length: 4,
  lanes: [],
  markers: [],
  pages: [],
  filmTop: 140,
  bottom: 120,
  title: "",
  subtitle: "",
};

const W = 1080;
const H = 1920;
/** The heading, when there is one, then the film, then the timeline. Without a heading the film starts under the
 * band the app's own buttons take at the top. */
const FILM_TOP_UNDER_HEADING = 270;
const GAP = 24;
/** How long a page of code takes to fade in over the timeline. */
const FADE_IN = 0.15;

type Page = z.infer<typeof schema>["pages"][number];

/** A page of code in the panel, on the film's clock, fading in as its layer starts. */
function CodePage(props: { page: Page; top: number; height: number; length: number }) {
  const { elapsed } = useLayer();
  const { page } = props;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: props.top,
        height: props.height,
        background: "#0b0d12",
        opacity: Math.min(1, elapsed / FADE_IN),
      }}
    >
      <CodeView
        code={page.code}
        lit={page.lit}
        t={page.from + elapsed}
        length={props.length}
        file={`${page.file} · ${page.label}`}
        x={24}
        y={0}
        w={W - 48}
        h={props.height}
        size={26}
        hold={0.3}
        fade={120}
        strong
      />
    </div>
  );
}

export default function Breakdown(props: z.infer<typeof schema>) {
  const { film, width, height, length, lanes, markers, pages, filmTop, bottom, window, title, subtitle } = props;
  const filmH = Math.round((W * height) / width);
  const FILM_TOP = title ? FILM_TOP_UNDER_HEADING : filmTop;
  const timelineTop = FILM_TOP + filmH + GAP;
  const panelH = H - timelineTop - bottom;
  return (
    <Composition fps={30} width={W} height={H} background={{ type: "color", color: "#000000" }}>
      {title ? (
        <Track id="heading" layout="free">
          <Title
            id="title"
            start={0}
            duration={length}
            style={{ font: display, size: 72, weight: 800, color: "#ffffff", align: "center" }}
            box={{ x: W / 2, y: 150, width: 900, height: 90, origin: "center" }}
          >
            {title}
          </Title>
          <Title
            id="subtitle"
            start={0}
            duration={length}
            style={{ font: mono, size: 26, weight: 500, color: "#8a93a6", align: "center" }}
            box={{ x: W / 2, y: 218, width: 900, height: 40, origin: "center" }}
          >
            {subtitle}
          </Title>
        </Track>
      ) : null}
      <Track id="film" layout="free">
        <Clip
          id="the-film"
          src={`asset:${film}`}
          start={0}
          in={0}
          duration={length}
          fit="cover"
          box={{ x: 0, y: FILM_TOP, width: W, height: filmH, origin: "topLeft" }}
        />
      </Track>
      <Track id="timeline" layout="free">
        <TimelineView
          id="timeline"
          start={0}
          duration={length}
          length={length}
          lanes={lanes}
          markers={markers}
          box={{ x: 24, y: timelineTop }}
          width={W - 48}
          height={panelH}
          {...(window !== undefined ? { window } : {})}
          // A scrolling view numbers its seconds, as an editor's ruler does; the whole film needs no numbers.
          ruler={window !== undefined}
          ground
        />
      </Track>
      {pages.length > 0 ? (
        <Track id="code" layout="free">
          {pages.map((page, i) => (
            <Layer key={`code-${i}`} id={`code-${i + 1}`} start={page.from} duration={page.to - page.from} ground>
              <CodePage page={page} top={timelineTop} height={panelH} length={length} />
            </Layer>
          ))}
        </Track>
      ) : null}
    </Composition>
  );
}
