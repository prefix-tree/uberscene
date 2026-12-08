// The SDK's part of a `<Slide>`: its actions (adding, removing and moving a slide) are in `../slide/actions.ts`.
import type { SdkElement } from "../element";

export const slide: SdkElement<"slide"> = { kind: "slide" };
