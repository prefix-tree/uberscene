// Stylizers that redraw the picture from its own tones and edges: posterize cuts its tones into bands, emboss lights it
// as a relief, findEdges keeps only its outlines, and tiles lays it out as a mosaic with grout between the tiles.
import { z } from "zod";

import { shaderDefinition } from "../jsx/shader-definition";
import { COLOUR, glsl, HEX, WARP } from "./glsl";
import { colorTransform } from "./shapes";

/**
 * Posterize: each channel cut into `levels` even bands, every value in a band shown as one level from black to full,
 * as a screen print of few inks. At 256 levels each 8-bit value is its own band, so the picture stays as it was.
 */
const posterize = colorTransform({
  name: "posterize",
  params: z.object({
    /** How many levels each channel keeps, black and full included; 256 leaves the picture as it was. */
    levels: z.number().int().min(2).max(256).default(6),
  }),
  rgb: `  float n = params.levels;
  return min(floor(clamp(c, 0.0, 1.0) * n) / (n - 1.0), 1.0);`,
  neutral: { levels: 256 },
});

/**
 * Emboss: the picture's brightness read as height and lit from `angle` (degrees clockwise from up, so 315 lights it
 * from the top left), as a stamped relief. The light on each pixel is the difference in brightness `distance` pixels
 * toward the light and away from it, times `strength`, added to the picture's colours, or to mid-grey with `grey`.
 */
const emboss = shaderDefinition("effect", {
  name: "emboss",
  params: z.object({
    /** Where the light comes from, in degrees clockwise from up: 315 is the top left. */
    angle: z.number().default(315),
    /** How deep the relief looks, as a multiplier; 0 leaves the picture as it was (unless `grey`). */
    strength: z.number().min(0).max(10).default(2),
    /** How far apart the brightness is compared, in pixels: wider gives broader, softer edges. */
    distance: z.number().min(0.5).max(50).default(1.5),
    /** Show the relief alone on mid-grey, as a stamped metal plate, instead of over the picture's colours. */
    grey: z.boolean().default(false),
  }),
  shader: glsl`${COLOUR}${WARP}vec4 effect(vec2 uv) {
  vec4 c = texture(image, uv);
  vec2 toward = us_dir(params.angle) * params.distance / resolution;
  float relief = (us_luma(us_edge(uv + toward).rgb) - us_luma(us_edge(uv - toward).rgb)) * params.strength;
  vec3 base = params.grey ? vec3(0.5) : c.rgb;
  return vec4(clamp(base + relief, 0.0, 1.0), c.a);
}`,
});

/**
 * Find edges: the outlines of the picture, by the Sobel operator (Sobel and Feldman, 1968) on each channel, so an edge
 * keeps the colours it lies between. Its strength times `strength` is drawn light on black, or with `inverted` dark on
 * white, as a pencil sketch; `amount` mixes the result over the picture.
 */
const findEdges = shaderDefinition("effect", {
  name: "findEdges",
  params: z.object({
    /** How bright the edges are drawn, as a multiplier. */
    strength: z.number().min(0).max(10).default(1.5),
    /** Draw dark edges on white, as a pencil sketch, instead of light edges on black. */
    inverted: z.boolean().default(false),
    /** How much of the result to mix in: 0 leaves the picture as it was, 1 is edges alone. */
    amount: z.number().min(0).max(1).default(1),
  }),
  shader: glsl`${WARP}vec4 effect(vec2 uv) {
  vec4 c = texture(image, uv);
  vec2 px = 1.0 / resolution;
  vec3 s[9];
  for (int j = 0; j < 3; j++)
    for (int i = 0; i < 3; i++) s[j * 3 + i] = us_edge(uv + vec2(float(i - 1), float(j - 1)) * px).rgb;
  vec3 gx = (s[2] + 2.0 * s[5] + s[8]) - (s[0] + 2.0 * s[3] + s[6]);
  vec3 gy = (s[6] + 2.0 * s[7] + s[8]) - (s[0] + 2.0 * s[1] + s[2]);
  vec3 edge = clamp(sqrt(gx * gx + gy * gy) * params.strength / 4.0, 0.0, 1.0);
  if (params.inverted) edge = 1.0 - edge;
  return vec4(mix(c.rgb, edge, params.amount), c.a);
}`,
});

/**
 * Tiles: the picture as a mosaic of square tiles `size` pixels apart, each one flat in the colour at its centre, with
 * `gap` pixels of grout in `color` between them. The grout's edges are antialiased over a pixel. At `size` 1 and `gap`
 * 0 each pixel is its own tile, and the picture stays as it was.
 */
const tiles = shaderDefinition("effect", {
  name: "tiles",
  params: z.object({
    /** How far apart the tiles are, grout included, in pixels. */
    size: z.number().min(1).max(400).default(24),
    /** How wide the grout between tiles is, in pixels. */
    gap: z.number().min(0).max(100).default(2),
    /** The colour of the grout. */
    color: HEX.default("#1a1a1a"),
  }),
  shader: `vec4 effect(vec2 uv) {
  vec2 p = uv * resolution;
  vec2 cell = floor(p / params.size);
  vec2 centre = (cell + 0.5) * params.size;
  vec4 tile = texture(image, clamp(centre, vec2(0.5), resolution - 0.5) / resolution);
  if (params.gap <= 0.0) return tile;
  // The distance to the tile's nearest edge: the grout is the half of the gap on each side of an edge.
  vec2 into = params.size * (cell + 1.0) - p;
  vec2 from = p - params.size * cell;
  float d = min(min(from.x, from.y), min(into.x, into.y));
  float grout = clamp(params.gap / 2.0 - d + 0.5, 0.0, 1.0);
  return vec4(mix(tile.rgb, params.color, grout), tile.a);
}`,
});

export { emboss, findEdges, posterize, tiles };
