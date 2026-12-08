import { z } from "zod";

import { idSchema } from "../../jsx/schemas/common";

export const slideSchema = z.strictObject({
  /** The slide's name in the file; actions refer to it by this. */
  id: idSchema,
  /** How long this slide is, in seconds. Left out, it is as long as its `<Slides>` says. */
  duration: z.number().positive().optional(),
});
