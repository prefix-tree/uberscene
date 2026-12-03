// Blurs with a shape of their own, beside the Gaussian ones (blur, regionBlur) and the zoom blur: a streak along one
// direction, as motion smears a picture, and a lens's out-of-focus disc, where the highlights bloom into bokeh. And two
// built around the Gaussian: tiltShift keeps a band sharp and blurs the rest, sharpen takes the blur away from the
// picture.
import { z } from "zod";

import { shaderDefinition } from "../jsx/shader-definition";
import { aroundGauss } from "./gauss";
import { COLOUR, glsl, UV, WARP } from "./glsl";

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

/**
 * Tilt shift: a band of the picture kept sharp and the rest blurred, as a tilted lens leaves one plane in focus, which
 * makes a wide shot read as a miniature. The band runs through `center`, `width` pixels across, turned by `angle`
 * (0 is level). Past its edges the picture fades into its Gaussian blur (`radius` the standard deviation, in pixels)
 * over `feather` pixels, eased at both ends.
 */
const TILT_SHIFT = aroundGauss({
  what: "rgba",
  after: [
    `vec4 effect(vec2 uv) {
  float a = radians(params.angle);
  float d = abs(dot((uv - params.center) * resolution, vec2(-sin(a), cos(a)))) - params.width / 2.0;
  float m = params.feather > 0.0 ? clamp(d / params.feather, 0.0, 1.0) : (d > 0.0 ? 1.0 : 0.0);
  return mix(texture(original, uv), texture(image, uv), m * m * (3.0 - 2.0 * m));
}`,
  ],
});
const tiltShift = {
  ...shaderDefinition("effect", {
    name: "tiltShift",
    params: z.object({
      /** A point the sharp band runs through, as `[x, y]` fractions of the frame from the top left. */
      center: UV.default([0.5, 0.5]),
      /** How wide the sharp band is, in pixels. */
      width: z.number().min(0).max(4000).default(80),
      /** How far past the band's edge the blur takes to reach full strength, in pixels. */
      feather: z.number().min(0).max(4000).default(120),
      /** How strong the blur is away from the band, in pixels: the Gaussian's standard deviation. */
      radius: z.number().min(0).max(200).default(8),
      /** How far the band is turned, in degrees clockwise: 0 is level, 90 runs it down the frame. */
      angle: z.number().default(0),
    }),
    passes: TILT_SHIFT.passes,
  }),
  steps: TILT_SHIFT.steps,
};

/**
 * Sharpen, by an unsharp mask: the picture plus `strength` times its difference from its own Gaussian blur (`radius`
 * the standard deviation, in pixels), so every edge gains contrast across about that many pixels. A small radius
 * sharpens fine detail; a large one lifts local contrast.
 */
const SHARPEN = aroundGauss({
  what: "rgba",
  after: [
    `vec4 effect(vec2 uv) {
  vec4 o = texture(original, uv);
  return vec4(clamp(o.rgb + params.strength * (o.rgb - texture(image, uv).rgb), 0.0, 1.0), o.a);
}`,
  ],
});
const sharpen = {
  ...shaderDefinition("effect", {
    name: "sharpen",
    params: z.object({
      /** How much contrast the edges gain, as a multiplier of the detail added; 0 leaves the picture as it was. */
      strength: z.number().min(0).max(10).default(1),
      /** How wide the edges it sharpens are, in pixels: the standard deviation of the blur it compares with. */
      radius: z.number().min(0).max(200).default(2),
    }),
    passes: SHARPEN.passes,
  }),
  steps: SHARPEN.steps,
};

export { bokehBlur, directionalBlur, sharpen, tiltShift };
