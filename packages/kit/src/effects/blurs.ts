// Blurs with a shape of their own, beside the Gaussian ones (blur, regionBlur) and the zoom blur: a streak along one
// direction, as motion smears a picture, and a lens's out-of-focus disc, where the highlights bloom into bokeh.
import { z } from "zod";

import { shaderDefinition } from "../jsx/shader-definition";
import { COLOUR, glsl, WARP } from "./glsl";

/** Taps of each pass of the directional blur: the second reads the first's at 16 points, a box of 16² taps in all. */
const STREAK_TAPS = 16;

/**
 * A directional blur, the streak of motion along a line: each pixel the average of the picture over `length` pixels
 * centred on it, along `angle` (degrees clockwise from up: 90 smears sideways). A box of that length is drawn in two
 * passes of 16 reads: the first averages a sixteenth of the length, the second sixteen of those, side by side, which is
 * exactly the whole box at 256 points. Colour is averaged premultiplied, so transparent pixels add none.
 */
const directionalBlur = shaderDefinition("effect", {
  name: "directionalBlur",
  params: z.object({
    /** The direction of the streaks, in degrees clockwise from up: 90 smears sideways, 0 up and down. */
    angle: z.number().default(90),
    /** How long the streaks are, in pixels. */
    length: z.number().min(0).max(1000).default(30),
  }),
  passes: [
    glsl`${WARP}vec4 effect(vec2 uv) {
  vec2 stride = us_dir(params.angle) * params.length / ${STREAK_TAPS * STREAK_TAPS}.0 / resolution;
  vec4 sum = vec4(0.0);
  for (int i = 0; i < ${STREAK_TAPS}; i++) {
    vec4 s = us_edge(uv + stride * (float(i) - ${(STREAK_TAPS - 1) / 2}));
    sum += vec4(s.rgb * s.a, s.a);
  }
  return sum / ${STREAK_TAPS}.0;
}`,
    glsl`${WARP}vec4 effect(vec2 uv) {
  vec2 stride = us_dir(params.angle) * params.length / ${STREAK_TAPS}.0 / resolution;
  vec4 sum = vec4(0.0);
  for (int i = 0; i < ${STREAK_TAPS}; i++) sum += us_edge(uv + stride * (float(i) - ${(STREAK_TAPS - 1) / 2}));
  sum /= ${STREAK_TAPS}.0;
  return sum.a > 0.0 ? vec4(sum.rgb / sum.a, sum.a) : vec4(0.0);
}`,
  ],
});

/**
 * One pass of the lens blur: a disc of `share` of the radius gathered at `taps` points on Vogel's sunflower spiral
 * (golden-angle steps, radii by the square root, so they cover the disc evenly), in linear light and premultiplied.
 * Each tap counts more the brighter it is, by `highlights` times the eighth power of its luminance, so a small light
 * spreads into a bright disc instead of a faint one.
 */
const disc = (share: number, taps: number) => glsl`${COLOUR}${WARP}vec4 effect(vec2 uv) {
  float big = params.radius * ${share};
  vec4 sum = vec4(0.0);
  float weights = 0.0;
  for (int i = 0; i < ${taps}; i++) {
    float r = big * sqrt((float(i) + 0.5) / ${taps}.0);
    float a = float(i) * 2.39996323;
    vec4 s = us_edge(uv + r * vec2(cos(a), sin(a)) / resolution);
    vec3 lin = us_linear(s.rgb);
    float w = 1.0 + params.highlights * 24.0 * pow(us_luma(lin), 8.0);
    sum += vec4(lin * s.a, s.a) * w;
    weights += w;
  }
  sum /= weights;
  return sum.a > 0.0 ? vec4(us_srgb(sum.rgb / sum.a), sum.a) : vec4(0.0);
}`;

/**
 * A lens blur (bokeh): the picture out of focus as a lens draws it, each point spread over a disc of `radius` pixels
 * with an even edge, rather than the Gaussian's soft fall. Highlights bloom into bright discs, as lights do in a
 * defocused shot, by `highlights`. The disc is gathered in two passes, a small disc (0.15 of the radius, 24 taps) and a
 * large one (0.85, 96 taps) over it: together they cover the full disc with no gaps between the large one's taps.
 */
const bokehBlur = shaderDefinition("effect", {
  name: "bokehBlur",
  params: z.object({
    /** How far each point spreads: the radius of the lens's disc, in pixels. */
    radius: z.number().min(0).max(200).default(12),
    /** How much the bright parts bloom into discs: 0 weighs every point alike, 1 the most. */
    highlights: z.number().min(0).max(1).default(0.5),
  }),
  passes: [disc(0.15, 24), disc(0.85, 96)],
});

export { bokehBlur, directionalBlur };
