// Light from the picture's own highlights: bloom spreads them into a soft haze, lightRays draws them out into shafts.
// Both keep only the bright parts first (`us_bright`), so the dark parts of the picture stay as they were.
import { z } from "zod";

import { shaderDefinition } from "../jsx/shader-definition";
import { aroundGauss } from "./gauss";
import { BRIGHT, FARTHEST, glsl, UV, WARP } from "./glsl";

/**
 * Bloom: the haze a lens draws around bright light. The picture's highlights (the share of each pixel above
 * `threshold`, by luminance) are blurred in two Gaussian passes (`radius` the standard deviation, in pixels) and laid
 * back over the picture with the screen blend (W3C "Compositing and Blending"), times `intensity`, so they only ever
 * lighten. A picture with nothing above the threshold is left as it was. It lights footage from inside the picture;
 * for a halo around a title's or a shape's outline, use `glow`.
 */
const BLOOM = aroundGauss({
  what: "rgba",
  before: [
    glsl`${BRIGHT}vec4 effect(vec2 uv) {
  vec4 c = texture(image, uv);
  return vec4(c.rgb, c.a * us_bright(c.rgb, params.threshold));
}`,
  ],
  after: [
    `vec4 effect(vec2 uv) {
  vec4 o = texture(original, uv);
  vec4 g = texture(image, uv);
  vec3 light = clamp(g.rgb * g.a * params.intensity, 0.0, 1.0);
  return vec4(o.rgb + light - o.rgb * light, o.a);
}`,
  ],
});
const bloom = {
  ...shaderDefinition("effect", {
    name: "bloom",
    params: z.object({
      /** The brightness the bloom starts from, 0 to 1: only what is brighter spreads its light. */
      threshold: z.number().min(0).max(1).default(0.6),
      /** How far the light spreads, in pixels: the blur's standard deviation. */
      radius: z.number().min(0).max(200).default(12),
      /** How strong the bloom is, as a multiplier; 0 leaves the picture as it was. */
      intensity: z.number().min(0).max(4).default(1),
    }),
    passes: BLOOM.passes,
  }),
  steps: BLOOM.steps,
};

/** Reads along each ray in each of the two passes: the second reads the first's, 256 points along a ray in all. */
const RAY_TAPS = 16;

/**
 * Light rays (god rays, crepuscular rays): shafts of light streaming out from `center`, as the sun through a window or
 * between clouds. Each pixel gathers the picture's highlights (the share of each pixel above `threshold`) along the
 * line from itself toward the centre, over `length` pixels at the corner farthest from it and less nearer in, the near
 * ones counting most, and the sum is laid over the picture with the screen blend, times `intensity`. So a bright
 * patch throws a shaft away from the centre, fading along it. Gathered in two passes of 16 reads, as the directional
 * blur: the first sums a sixteenth of the line, the second sixteen of those, fading.
 */
const lightRays = shaderDefinition("effect", {
  name: "lightRays",
  params: z.object({
    /** Where the light comes from, as `[x, y]` fractions of the frame from the top left. */
    center: UV.default([0.5, 0.5]),
    /** How long the rays are at the corner farthest from the centre, in pixels; they shorten toward it. */
    length: z.number().min(0).max(4000).default(240),
    /** The brightness the rays start from, 0 to 1: only what is brighter throws a ray. */
    threshold: z.number().min(0).max(1).default(0.6),
    /** How strong the rays are, as a multiplier; 0 leaves the picture as it was. */
    intensity: z.number().min(0).max(4).default(1),
  }),
  passes: [
    glsl`${BRIGHT}${FARTHEST}${WARP}vec4 effect(vec2 uv) {
  vec2 stride = (params.center - uv) * min(params.length / us_farthest(params.center), 1.0) / ${RAY_TAPS * RAY_TAPS}.0;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${RAY_TAPS}; i++) {
    vec4 s = us_edge(uv + stride * float(i));
    sum += s.rgb * s.a * us_bright(s.rgb, params.threshold);
  }
  return vec4(sum / ${RAY_TAPS}.0, 1.0);
}`,
    glsl`${FARTHEST}${WARP}vec4 effect(vec2 uv) {
  vec4 o = texture(original, uv);
  vec2 stride = (params.center - uv) * min(params.length / us_farthest(params.center), 1.0) / ${RAY_TAPS}.0;
  vec3 sum = vec3(0.0);
  float weights = 0.0;
  for (int i = 0; i < ${RAY_TAPS}; i++) {
    float w = 1.0 - float(i) / ${RAY_TAPS}.0;
    sum += w * us_edge(uv + stride * float(i)).rgb;
    weights += w;
  }
  vec3 light = clamp(sum / weights * params.intensity, 0.0, 1.0);
  return vec4(o.rgb + light - o.rgb * light, o.a);
}`,
  ],
});

export { bloom, lightRays };
