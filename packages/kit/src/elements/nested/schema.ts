import { z } from "zod";

import { timedProps, timeRefSchema, visualProps, volumeSchema } from "../../jsx/schemas/common";

export const nestedSchema = z.strictObject({
  ...timedProps,
  ...visualProps,
  /** A pure helper component returning tracks, or a file reference. Validated at collect time. */
  of: z.union([
    z.custom<(props: Record<string, unknown>) => unknown>((v) => typeof v === "function"),
    z.string().startsWith("file:"),
  ]),
  /** Where in the nested sequence it starts, in its own seconds. */
  in: timeRefSchema.optional(),
  /** Where in the nested sequence it ends, as `in`. */
  out: timeRefSchema.optional(),
  /**
   * Plays the scene pass after pass, in CSS's animation words: `true` repeats it for as long as the element lasts;
   * `{ iterationCount, direction }` says how many passes (left out, as long as the element lasts) and which way each
   * plays. One pass is `in` to `out` (or the scene's end).
   */
  loop: z
    .union([
      z.literal(true),
      z.strictObject({
        /** How many passes, as CSS's `animation-iteration-count`; left out, as many as the element's length holds. */
        iterationCount: z.number().positive().optional(),
        /** Which way each pass plays, as CSS's `animation-direction`; left out, `normal`. */
        direction: z.enum(["normal", "reverse", "alternate", "alternateReverse"]).optional(),
      }),
    ])
    .optional(),
  /** A gain on all its sound: 1 as it is, 0 muted; keys change it over time. */
  volume: volumeSchema.default(1),
});
