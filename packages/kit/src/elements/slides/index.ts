// A `<Slides>`: the pages of a carousel, one after another. Each `<Slide>` in it is a stretch of the video's time.
import type { KitElement } from "../element";
import { planeTraits } from "../traits";
import { SLIDES_ID, slidesSchema } from "./schema";

/** The kit's part of the slides: its schema, its row in the kind table, and a sample. */
export interface SlidesElement extends KitElement<"slides", "none"> {
  readonly schema: typeof slidesSchema;
}

export const slides: SlidesElement = {
  kind: "slides",
  summary:
    "The pages of a carousel, one after another: each `<Slide>` in it is a stretch of the video, as long as `duration` says, and what a slide holds is timed to it. Tracks written beside it show on every slide. A composition has one, or none.",
  group: "Timeline",
  schema: slidesSchema,
  traits: planeTraits("none", { childKinds: ["slide"], placementScope: "composition", spansVideo: true }),
  defaultId: SLIDES_ID,
  sample: `<Slides id="sample" duration={2}>
        <Slide id="first">
          <Track id="first-words" layout="free">
            <Title id="first-title">One</Title>
          </Track>
        </Slide>
        <Slide id="second" duration={3}>
          <Track id="second-words" layout="free">
            <Title id="second-title">Two</Title>
          </Track>
        </Slide>
      </Slides>`,
  sampleTrack: "composition",
};
