// The SDK's part of a `<Slides>`: its actions (adding, removing and moving a slide) are in `../slide/actions.ts`.
import type { SdkElement } from "../element";

export const slides: SdkElement<"slides"> = { kind: "slides" };
