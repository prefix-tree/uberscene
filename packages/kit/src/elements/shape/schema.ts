import { z } from "zod";

import { parseColor } from "../../color";
import { zShapeType } from "../../jsx/enums";
import type { KeyHow } from "../../jsx/key-path";
import {
  animatable,
  bezierPointSchema,
  colorSchema,
  entranceProps,
  gradientSchema,
  groundProp,
  idSchema,
  keyed,
  overlayProps,
  shadowSchema,
  themedLengthSchema,
  timedProps,
} from "../../jsx/schemas/common";

// A shape's own values that change are named `shape.<path>`, and the first key stays written as the constant, so a
// theme preset's `fill` or `stroke` never shows through a keyed one. Each says what a key's value is.
const OWN = { group: "shape", constant: "first" } as const;
const COLOUR: KeyHow = {
  ...OWN,
  blend: "color",
  says: 'a colour, such as "#ff3b30", "rgb(255 59 48)" or "tomato"',
  // A theme token in a colour is replaced before the check runs; one left (`$nope`) is the theme check's to report.
  accepts: (value) => typeof value === "string" && (value.startsWith("$") || parseColor(value) !== null),
};
const SIZE: KeyHow = { ...OWN, says: "a number of pixels above 0" };

const fillSchema = z.union([
  keyed(colorSchema, COLOUR),
  z.strictObject({
    type: z.enum(["solid", "gradient", "none"]),
    color: colorSchema.optional(),
    gradient: gradientSchema.optional(),
    opacity: z.number().min(0).max(1).optional(),
  }),
]);

const FRACTION: KeyHow = { ...OWN, says: "a fraction of the outline, from 0 to 1" };

/** How much of the outline is drawn: from `start` to `end` along it, both moved round by `offset`. */
const trimSchema = z.strictObject({
  /** Where the drawn part begins, as a fraction of the outline from its first point; left out, 0. Takes keys. */
  start: animatable(z.number().min(0).max(1), { ...FRACTION, missing: 0 }).optional(),
  /** Where the drawn part ends, as a fraction of the outline; left out, 1. Keys from 0 to 1 draw the outline on. */
  end: animatable(z.number().min(0).max(1), { ...FRACTION, missing: 1 }).optional(),
  /** Turns the drawn part round the outline, in whole outlines (1 is once round, back where it began); left out, 0. */
  offset: animatable(z.number(), { ...OWN, missing: 0, says: "a number of turns round the outline" }).optional(),
});

const strokeSchema = z
  .strictObject({
    /** The outline's colour, or keys to change it (moved in OKLab). */
    color: keyed(colorSchema, COLOUR),
    /** The outline's thickness in pixels, or keys or a generator. */
    // A thickness must be written: a wobble with no `base` is around 0.
    thickness: animatable(z.number().nonnegative(), {
      ...OWN,
      missing: 0,
      required: true,
      says: "a number of pixels, 0 or more",
    }),
    opacity: z.number().min(0).max(1).optional(),
    dashArray: z.array(z.number().nonnegative()).optional(),
    /** How far along the dashes start, in pixels, or keys: from the dash length to 0 draws a line on. */
    dashOffset: animatable(z.number(), { ...OWN, says: "a number of pixels" }).optional(),
    lineCap: z.enum(["butt", "round", "square"]).optional(),
    lineJoin: z.enum(["miter", "round", "bevel"]).optional(),
    gradient: gradientSchema.optional(),
    /** Draws only part of the outline, `{ start, end, offset }` as fractions of it, each a constant or keys. */
    trim: trimSchema.optional(),
  })
  .superRefine((stroke, ctx) => {
    if (stroke.trim && stroke.dashArray?.length)
      ctx.addIssue({
        code: "custom",
        path: ["trim"],
        message: "an outline is trimmed or dashed, not both: remove dashArray, or remove trim",
      });
  });

export const shapeSchema = z
  .strictObject({
    ...timedProps,
    ...overlayProps,
    ...groundProp,
    ...entranceProps,
    /** A theme preset for shapes. */
    style: idSchema.optional(),
    /** Which shape it draws. */
    type: zShapeType,
    /** The shape's box width, in pixels, or keys or a generator; left out, 200. */
    width: animatable(z.number().positive(), SIZE).optional(),
    /** The shape's box height, in pixels, or keys or a generator; left out, 200. */
    height: animatable(z.number().positive(), SIZE).optional(),
    /** A colour, or keys of colours (moved in OKLab), or `{ type, color, gradient, opacity }` for a gradient or no fill. */
    fill: fillSchema.optional(),
    /**
     * A polygon's or path's points, as fractions of the box from its top left, or keys of such lists. A point may
     * have `handleIn` and `handleOut`, positions in the same units, to curve the line through it. Two keys move point
     * by point, handles too (a morph); when one has fewer points, its longest sides gain points first, where its line
     * runs.
     */
    points: keyed(z.array(bezierPointSchema), {
      ...OWN,
      blend: "points",
      // A polygon closes unless `closed` is false; a path only when it is true (as the player draws them).
      closes: (props) => props.closed === true || (props.type === "polygon" && props.closed !== false),
      says: "a list of points, each { x, y } as fractions of the box, with optional handleIn and handleOut",
    }).optional(),
    /** Joins a path's last point back to its first. Left out, a path is open and a polygon closed. */
    closed: z.boolean().optional(),
    /** The outline: colour, thickness in pixels, opacity, dashes, caps and joins. */
    stroke: strokeSchema.optional(),
    /** A drop shadow: colour, blur and offset in pixels. */
    shadow: shadowSchema.optional(),
    /** Several shadows, drawn in order, for layered or inner shadows. */
    shadows: z.array(shadowSchema).optional(),
    /** A rectangle's rounded corners, in pixels or a theme token such as `$radius`. */
    cornerRadius: themedLengthSchema.optional(),
    /** A rectangle's corners rounded one by one, in pixels. */
    cornerRadii: z
      .strictObject({ topLeft: z.number(), topRight: z.number(), bottomRight: z.number(), bottomLeft: z.number() })
      .optional(),
    /** How many points a star has; left out, 5. */
    starPoints: z.number().int().min(3).optional(),
    /** A star's inner corners, as a fraction of its outer radius; left out, 0.5. */
    innerRadius: z.number().min(0).max(1).optional(),
  })
  .superRefine((shape, ctx) => {
    if (shape.stroke?.trim && shape.enter?.type === "draw")
      ctx.addIssue({
        code: "custom",
        path: ["stroke", "trim"],
        message: 'both trim and enter "draw" draw the outline on: key trim.end from 0 to 1, or remove trim',
      });
  });
