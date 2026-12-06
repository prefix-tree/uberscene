// A `<Mask>`'s props. Kept apart from the resolver's items in `children.ts`, which ask the kind table what a key may
// name: the table reads this schema for the mask's key paths, so this file asks it nothing back.
import { z } from "zod";

import type { KeyHow } from "../key-path";
import { bezierPointSchema, idSchema, keyed, unlinked, vec2Schema } from "./common";
import { zMaskMode, zMaskType } from "./enums-local";

/** A mask's own values that change: named `mask.<path>`, and the first key stays written as the value. */
const OWN = { group: "mask", constant: "first" } as const satisfies KeyHow;

const bezierPathSchema = z.strictObject({
  /**
   * Bezier points with optional `handleIn` and `handleOut`, in the element's pixels from its top left, or keys of such
   * lists. Two keys move point by point, handles too; when one has fewer points, its longest sides gain points first.
   */
  points: keyed(z.array(bezierPointSchema).min(2), {
    ...OWN,
    // A mask's region is filled, so its outline is closed whether or not `closed` draws the last side.
    blend: "outline",
    says: "a list of at least two points, each { x, y } in pixels, with optional handleIn and handleOut",
  }),
  /** Joins the last point back to the first. */
  closed: z.boolean().default(true),
});

export const maskSchema = z.strictObject({
  /** The mask's name. */
  id: idSchema,
  /** `shape` for a rectangle, ellipse or polygon; `drawn` for a bezier `path`. */
  type: zMaskType.default("shape"),
  /**
   * How it joins the masks before it on the element, in file order: `add` unites its area with theirs, `subtract`
   * takes it away, `intersect` keeps only where both are. The area starts empty when the first mask adds, and as
   * the whole element when it subtracts or intersects: a lone `intersect` shows its region, a lone `subtract` the rest.
   */
  mode: zMaskMode.default("add"),
  /**
   * The region it shows: `{ rect }`, `{ ellipse }` or `{ polygon }`, as fractions of the element's box from its top left
   * (`{ rect: { x: 0, y: 0, width: 0.5, height: 1 } }` is the left half). It does not take keys: a drawn `path` does.
   */
  shape: z
    .union([
      z.strictObject({
        rect: z.strictObject({
          x: z.number(),
          y: z.number(),
          width: z.number().positive(),
          height: z.number().positive(),
          cornerRadius: z.number().nonnegative().optional(),
        }),
      }),
      z.strictObject({
        ellipse: z.strictObject({
          cx: z.number(),
          cy: z.number(),
          rx: z.number().positive(),
          ry: z.number().positive(),
        }),
      }),
      z.strictObject({ polygon: z.array(vec2Schema).min(3) }),
    ])
    .optional(),
  /** A drawn mask's outline: `{ points, closed }`, its points in pixels; `points` takes keys, so the outline moves. */
  path: bezierPathSchema.optional(),
  /** Softens the mask's edge, in pixels, or keys or a generator; left out, 0 (a hard edge). */
  feather: unlinked(z.number().min(0).max(100), { ...OWN, says: "a number of pixels from 0 to 100" }).default(0),
  /** Shows everything outside the region instead of inside. */
  inverted: z.boolean().default(false),
  /** How much of the region it lets through: 1 all of it, 0.5 half, 0 none; or keys or a generator. Left out, 1. */
  opacity: unlinked(z.number().min(0).max(1), { ...OWN, says: "a number from 0 to 1" }).default(1),
});
