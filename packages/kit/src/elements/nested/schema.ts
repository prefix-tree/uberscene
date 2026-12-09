import { z } from "zod";

import { timedProps, timeRefSchema, visualProps, volumeSchema } from "../../jsx/schemas/common";

export const nestedSchema = z.strictObject({
  ...timedProps,
  ...visualProps,
  /**
   * The scene: a component that returns tracks, drawn in this composition's frame, or one that returns a whole
   * `<Composition>` (another file's default export), drawn at its own size and frame rate and fitted like a clip.
   */
  // Typed to take any component, whatever props it asks for (another file's `Video(props: z.infer<typeof schema>)`).
  of: z.custom<(props: never) => unknown>((v) => typeof v === "function", {
    error: (issue) =>
      typeof issue.input === "string" && issue.input.startsWith("file:")
        ? `of="${issue.input}" is not read: import the file's default export and write of={Name}`
        : "of takes a component: write of={Scene}, or import another file's default export and write of={Name}",
  }),
  /** What the scene is called with. Left out, it is called with this element's own props, without `of` and `id`. */
  props: z.record(z.string(), z.unknown()).optional(),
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
