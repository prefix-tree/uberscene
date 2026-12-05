import { z } from "zod";

import { titleSchema } from "../elements/title/schema";
import { Title } from "../jsx/elements";
import { h, parse, timing, timingOf, timingSchema } from "./shared";

export const scrambleTextSchema = timingSchema.extend({
  /** The title's id: the one title it makes takes it as it is. */
  id: z.string(),
  /** The words it settles on. */
  text: z.string(),
  /** Seconds after its start before the first letter settles (the animation's `in`). 0.5 when left out. */
  settle: z.number().nonnegative().optional(),
  /** Seconds between one letter settling and the next (the animation's `stagger`). 0.06 when left out. */
  every: z.number().nonnegative().optional(),
  /** Seconds each glyph shows before the next, snapped to frames. 1/15 when left out. */
  step: z.number().positive().optional(),
  /** The characters an unsettled letter shows. Uppercase letters and `#%&@` when left out. */
  glyphs: z.string().min(1).optional(),
  /** A whole number that picks another run of glyphs. The id alone when left out. */
  seed: z.number().int().optional(),
  /** How the letters look, as a title's `style`. */
  style: titleSchema.shape.style.optional(),
  /**
   * Where the text sits, as a title's `box`, but with `x` and `y` its centre unless it names another `origin`, as every
   * component's box. Left out, the whole frame, the text centred in it.
   */
  box: titleSchema.shape.box,
});

/**
 * A title that decodes from random glyphs: every letter flickers through `glyphs` and settles, one `every` seconds,
 * from `settle` seconds after it starts. One `<Title>` with a `scramble` animation, so it is timed, checked and edited
 * as one.
 */
export function ScrambleText(props: z.input<typeof scrambleTextSchema>) {
  const p = parse("ScrambleText", scrambleTextSchema, props);
  const animation = {
    type: "scramble",
    ...(p.settle !== undefined ? { in: p.settle } : {}),
    ...(p.every !== undefined ? { stagger: p.every } : {}),
    ...(p.step !== undefined ? { step: p.step } : {}),
    ...(p.glyphs !== undefined ? { glyphs: p.glyphs } : {}),
    ...(p.seed !== undefined ? { seed: p.seed } : {}),
  };
  // The style and box as written: a theme preset named in the style is the title's to read, with its own defaults.
  return h(
    Title,
    {
      id: p.id,
      ...timing(timingOf(p)),
      ...(props.style !== undefined ? { style: props.style } : {}),
      ...(props.box !== undefined ? { box: { origin: "center", ...props.box } } : {}),
      animation,
    },
    p.text,
  );
}
