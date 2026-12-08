import { z } from "zod";

import { idSchema } from "../../jsx/schemas/common";

/** The id a `<Slides>` has when the file writes none: a composition has one. */
export const SLIDES_ID = "slides";

export const slidesSchema = z.strictObject({
  /** Its name in the file; actions refer to it by this. Left out, it is `slides`. */
  id: idSchema.default(SLIDES_ID),
  /** How long each slide is, in seconds: a slide with no `duration` of its own lasts this long. */
  duration: z.number().positive().default(1),
});
