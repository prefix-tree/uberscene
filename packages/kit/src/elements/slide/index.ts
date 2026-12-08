// A `<Slide>`: one page of a `<Slides>`. Its tracks are timed to it.
import type { KitElement } from "../element";
import { planeTraits } from "../traits";
import { slideSchema } from "./schema";

/** The kit's part of a slide: its schema, its row in the kind table, and a sample. */
export interface SlideElement extends KitElement<"slide", "none"> {
  readonly schema: typeof slideSchema;
}

export const slide: SlideElement = {
  kind: "slide",
  summary:
    "One page of a `<Slides>`: it starts where the slide before it ends. An element on its tracks with no `start` starts with the slide, and with no `duration` lasts to the slide's end; a `start` is seconds into the slide. Its number is its place among the slides.",
  group: "Timeline",
  schema: slideSchema,
  traits: planeTraits("none", { childKinds: ["track"] }),
  sample: `<Slides>
        <Slide id="sample">
          <Track id="page" layout="free">
            <Title id="page-title">A page</Title>
          </Track>
        </Slide>
      </Slides>`,
  sampleTrack: "composition",
};
