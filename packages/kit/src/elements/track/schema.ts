import { z } from "zod";

import { zTrackLayout, zTrackRole } from "../../jsx/enums";
import { idSchema } from "../../jsx/schemas/common";

export const trackSchema = z.strictObject({
  /** The track's name in the file; ducking and actions refer to it by this. */
  id: idSchema,
  /** `sequence` plays its children back to back; `free` places each at its own `start` or anchor. */
  layout: zTrackLayout.default("sequence"),
  /** A label for the editor's track header. */
  name: z.string().optional(),
  /** What the track holds; a `duck` with `under: "dialogue"` turns sound down under every track of that role. */
  role: zTrackRole.default("general"),
  /** The editor will not change it. */
  locked: z.boolean().default(false),
  /** Not drawn and not heard. */
  hidden: z.boolean().default(false),
  /** Drawn but not heard. */
  muted: z.boolean().default(false),
  /** When any track is solo, only solo tracks are heard. */
  solo: z.boolean().default(false),
  /** Tracks with the same group move together in the editor. */
  group: idSchema.optional(),
  /**
   * For a track inside a `<Camera>`: how far behind the camera's focal plane the track sits, in focal lengths, for
   * parallax. The camera's `x` and `y` reach the track multiplied by `1 / (1 + depth)`, and its `zoom` is pulled
   * toward 1 by the same factor: at 1 the track moves half as much, at 3 a quarter, and at -0.5, in front of the
   * plane, twice as much. 0 moves exactly with the camera. It must be above -1, and it does not change what draws
   * over what: that is still the file's order.
   */
  depth: z.number().default(0),
});

/**
 * `<Camera>`: one view over the tracks written inside it. Every element on those tracks moves, scales and turns
 * together; tracks outside it stay fixed to the screen, and file order still says what draws over what. A track with
 * a `depth` takes less of the move, or more in front of the focal plane: parallax. A key's `at` is seconds from the
 * start of the video.
 */
// A camera's values are named `camera.<field>`, stay written as a number when keyed, and run on the video's clock.
