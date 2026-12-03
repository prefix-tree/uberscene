// Stylizers that redraw the picture from its own tones and edges: posterize cuts its tones into bands, emboss lights it
// as a relief, findEdges keeps only its outlines, and tiles lays it out as a mosaic with grout between the tiles.
// threshold and dither cut it down to two colours or a few levels, oilPaint smooths it into flat strokes, and glitch and
// vhs break it up as a failing signal or a worn tape does.
import { z } from "zod";

import { shaderDefinition } from "../jsx/shader-definition";
import { COLOUR, glsl, HEX, NOISE, WARP } from "./glsl";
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

/**
 * Glitch: a digital signal breaking up. The frame is cut into bands `blockSize` pixels tall; some slide sideways, a few
 * blocks (six bands wide, three tall) jump out of place, and red and blue split apart to either side. Which bands and
 * blocks, how far, and how hard the whole frame is hit are rolled again `evolution` times a second from a hash of the
 * band, the roll's number and `seed` (PCG, as the noise), so a frame is the same every time it is drawn. `amount`
 * scales how many bands move and how far.
 */
const glitch = shaderDefinition("effect", {
  name: "glitch",
  params: z.object({
    /** How broken the picture is: 0 leaves it as it was, 1 moves the most bands the farthest. */
    amount: z.number().min(0).max(1).default(0.5),
    /** How tall each band that slides is, in pixels. */
    blockSize: z.number().min(1).max(400).default(16),
    /** How often the glitches change, in changes per second; 0 holds one pattern. */
    evolution: z.number().min(0).max(60).default(12),
    /** Picks the pattern; the same seed draws the same glitches. */
    seed: z.number().int().min(0).default(0),
  }),
  shader: glsl`${NOISE}${WARP}float gx_roll(float a, float b, uint salt) {
  return us_hash(uvec3(uint(int(a) + 65536), uint(int(b) + 65536), uint(params.seed) * 8u + salt));
}
vec4 effect(vec2 uv) {
  vec2 p = uv * resolution;
  float tick = floor(time * params.evolution);
  // Each roll hits the frame harder or softer.
  float hit = params.amount * (0.4 + 0.6 * gx_roll(0.0, tick, 0u));
  float band = floor(p.y / params.blockSize);
  float slide = gx_roll(band, tick, 1u) < hit * 0.6 ? (gx_roll(band, tick, 2u) - 0.5) * hit * 0.3 * resolution.x : 0.0;
  vec2 cell = floor(p / (params.blockSize * vec2(6.0, 3.0)));
  float block = cell.x + cell.y * 131.0;
  vec2 jump = gx_roll(block, tick, 3u) < hit * 0.12
    ? (vec2(gx_roll(block, tick, 4u), gx_roll(block, tick, 5u)) - 0.5) * hit * params.blockSize * 10.0
    : vec2(0.0);
  vec2 at = (p + vec2(slide, 0.0) + jump) / resolution;
  vec2 split = vec2(hit * params.blockSize * (0.15 + 0.6 * gx_roll(1.0, tick, 6u)), 0.0) / resolution;
  vec4 c = us_edge(at);
  return vec4(us_edge(at - split).r, c.g, us_edge(at + split).b, c.a);
}`,
});

/**
 * VHS: the picture as a worn tape plays it. `amount` is the tape itself: every line sits a little off sideways, by a
 * slow noise down the frame and through time, and colour smears to the right of where it belongs, its chroma averaged
 * over a run of pixels while the brightness stays sharp (a tape keeps far less colour detail than brightness).
 * `tracking` is a band that climbs the frame every few seconds, its lines torn sideways and streaked with white, as
 * when the heads lose the track. `noise` is snow: grain that changes every frame, and now and then a white dropout
 * along a line. Sizes are in 360ths of the frame's height, so the look is the same at any size, and everything is a
 * hash of the place, the frame's number (30 a second) and `seed`: a frame is the same every time it is drawn.
 */
const vhs = shaderDefinition("effect", {
  name: "vhs",
  params: z.object({
    /** How worn the tape is: how far the lines wobble and the colour smears. 0 leaves both as they were. */
    amount: z.number().min(0).max(1).default(0.5),
    /** How strong the tracking band is, the torn strip that climbs the frame: 0 is none. */
    tracking: z.number().min(0).max(1).default(0.5),
    /** How much snow and how many dropouts the tape has: 0 is none. */
    noise: z.number().min(0).max(1).default(0.3),
    /** Picks the pattern; the same seed draws the same wear. */
    seed: z.number().int().min(0).default(0),
  }),
  shader: glsl`${COLOUR}${NOISE}${WARP}vec4 effect(vec2 uv) {
  float unit = resolution.y / 360.0;
  vec2 p = uv * resolution;
  vec2 q = p / unit;
  uint seed = uint(params.seed) * 8u;
  float frame = floor(time * 30.0);
  uint f = uint(frame) * 8u + seed;
  float wobble = (us_value(vec2(q.y / 24.0, time * 6.0), seed) - 0.5) * 5.0 * params.amount;
  // The tracking band: 50 units tall, climbing the frame once every three seconds.
  float head = 360.0 - mod(time / 3.0 + us_hash(uvec3(seed, 1u, 2u)), 1.0) * 410.0;
  float tear = clamp(1.0 - abs(q.y - head - 25.0) / 25.0, 0.0, 1.0) * params.tracking;
  float shove = tear * (us_value(vec2(q.y / 3.0, frame), seed + 1u) - 0.3) * 40.0;
  vec2 at = (p + vec2((wobble + shove) * unit, 0.0)) / resolution;
  vec4 c = us_edge(at);
  vec2 run = vec2(14.0 * params.amount * unit / 8.0, 0.0) / resolution;
  vec3 smear = vec3(0.0);
  for (int i = 0; i < 8; i++) smear += us_edge(at - run * float(i)).rgb;
  smear /= 8.0;
  // The brightness of the pixel with the chroma of the smear.
  vec3 rgb = c.rgb + (smear - c.rgb) - (us_luma(smear) - us_luma(c.rgb));
  float snow = us_hash(uvec3(uint(q.x / 2.0), uint(q.y), f + 2u)) - 0.5;
  rgb += snow * 0.3 * params.noise;
  // Streaks in the tracking band: runs of white along some lines.
  float line = us_hash(uvec3(uint(q.y / 2.0), 0u, f + 3u));
  float streak = smoothstep(0.6, 0.8, us_value(vec2(q.x / 18.0 + line * 97.0, line * 31.0), seed + 4u));
  rgb = mix(rgb, vec3(0.92), 0.8 * tear * streak);
  // Dropouts: on a few lines of a frame, a short white dash.
  uint row = uint(q.y);
  if (us_hash(uvec3(row, 1u, f + 5u)) > 1.0 - 0.02 * params.noise) {
    float dash = us_hash(uvec3(row, 2u, f + 5u)) * 360.0 * resolution.x / resolution.y;
    rgb = mix(rgb, vec3(1.0), 0.75 * clamp(1.0 - abs(q.x - dash) / 30.0, 0.0, 1.0));
  }
  return vec4(clamp(rgb, 0.0, 1.0), c.a);
}`,
});

/**
 * Threshold: the picture in two colours. A pixel brighter than `level` (its Rec. 709 luminance) is `light`, one darker
 * is `dark`; `softness` fades between the two over that much brightness about the level, and at 0 the cut is hard.
 * `amount` mixes the result over the picture. It is a colour transform, so it joins a run of grades in one pass.
 */
const threshold = colorTransform({
  name: "threshold",
  params: z.object({
    /** The brightness that divides the two colours, 0 to 1: brighter pixels turn `light`, darker ones `dark`. */
    level: z.number().min(0).max(1).default(0.5),
    /** How much brightness the fade between the two colours covers, about the level; 0 is a hard cut. */
    softness: z.number().min(0).max(1).default(0),
    /** The colour of the pixels darker than the level. */
    dark: HEX.default("#000000"),
    /** The colour of the pixels brighter than the level. */
    light: HEX.default("#ffffff"),
    /** How much of the effect to mix in: 0 leaves the picture as it was, 1 is the full effect. */
    amount: z.number().min(0).max(1).default(1),
  }),
  uses: [COLOUR],
  rgb: `  float l = us_luma(c);
  float w = params.softness / 2.0;
  float t = w > 0.0 ? smoothstep(params.level - w, params.level + w, l) : step(params.level, l);
  return mix(c, mix(params.dark, params.light, t), params.amount);`,
  neutral: { amount: 0 },
});

/**
 * Dither: each channel cut to `levels` even levels, as posterize cuts it, but with a pattern of thresholds deciding
 * which of the two nearest levels each pixel takes, so the levels mix by eye into the tones between them. `bayer` is
 * ordered dithering with the 8 by 8 Bayer matrix (Bayer, "An optimum method for two-level rendition of continuous-tone
 * pictures", 1973), the regular cross-hatch of early computer graphics; `noise` draws the thresholds from a hash of
 * the place, a grain that holds still. The pattern's cells are `size` pixels, each showing the picture at its centre.
 * At 256 levels and size 1 each 8-bit value is its own level, so the picture stays as it was.
 */
const dither = shaderDefinition("effect", {
  name: "dither",
  params: z.object({
    /** How many levels each channel keeps, black and full included; 2 gives eight colours in all. */
    levels: z.number().int().min(2).max(256).default(2),
    /** How big each cell of the pattern is, in pixels. */
    size: z.number().min(1).max(64).default(2),
    /** Where the thresholds come from: `bayer` is the regular ordered pattern, `noise` an even grain. */
    pattern: z.enum(["bayer", "noise"]).default("bayer"),
  }),
  shader: glsl`${NOISE}float di_bayer(ivec2 p) {
  int v = 0;
  for (int i = 0; i < 3; i++) {
    int x = (p.x >> i) & 1, y = (p.y >> i) & 1;
    v |= (((x ^ y) << 1) | y) << (2 * (2 - i));
  }
  return (float(v) + 0.5) / 64.0;
}
vec4 effect(vec2 uv) {
  vec2 cell = floor(uv * resolution / params.size);
  vec4 c = texture(image, clamp((cell + 0.5) * params.size, vec2(0.5), resolution - 0.5) / resolution);
  float t = params.pattern == params.pattern.bayer
    ? di_bayer(ivec2(cell))
    : clamp(us_hash(uvec3(uvec2(cell), 0u)), 1.0 / 128.0, 127.0 / 128.0);
  float n = params.levels - 1.0;
  return vec4(clamp(floor(c.rgb * n + t) / n, 0.0, 1.0), c.a);
}`,
});

/** The most reads along each side of a quadrant of the oil paint's filter: 49 a quadrant, 196 a pixel. */
const PAINT_TAPS = 6;

/**
 * Oil paint, by the Kuwahara filter (Kuwahara et al., 1976): each pixel looks at the four squares of `radius` pixels
 * that meet at it, one toward each corner, and takes the mean colour of the one whose colours vary least. Flat areas
 * smooth out as strokes of one colour while edges stay crisp, since the square that crosses an edge is never the
 * calmest. `sharpness` weighs the four means by their variance to the power of minus eight times it (after Papari et
 * al., "Artistic edge and corner enhancing smoothing", 2007): at 1 the calmest square all but wins outright, at 0 the
 * four are averaged and the picture just blurs. A square is read at up to seven points a side, spread over the radius.
 */
const oilPaint = shaderDefinition("effect", {
  name: "oilPaint",
  params: z.object({
    /** How big the strokes are, in pixels: the side of the squares each pixel is smoothed over. */
    radius: z.number().min(0).max(40).default(4),
    /** How crisp the strokes' edges are: 1 keeps every edge hard, 0 blurs across them. */
    sharpness: z.number().min(0).max(1).default(0.8),
  }),
  shader: glsl`${WARP}vec4 effect(vec2 uv) {
  vec4 c = texture(image, uv);
  if (params.radius <= 0.0) return c;
  int n = clamp(int(ceil(params.radius)), 1, ${PAINT_TAPS});
  vec2 stride = params.radius / float(n) / resolution;
  float count = float((n + 1) * (n + 1));
  vec3 total = vec3(0.0);
  float weights = 0.0;
  for (int q = 0; q < 4; q++) {
    vec2 side = vec2(q % 2 == 0 ? -1.0 : 1.0, q < 2 ? -1.0 : 1.0) * stride;
    vec3 sum = vec3(0.0), squares = vec3(0.0);
    for (int j = 0; j <= ${PAINT_TAPS}; j++) {
      if (j > n) break;
      for (int i = 0; i <= ${PAINT_TAPS}; i++) {
        if (i > n) break;
        vec3 s = us_edge(uv + side * vec2(float(i), float(j))).rgb;
        sum += s;
        squares += s * s;
      }
    }
    vec3 mean = sum / count;
    vec3 spread = max(squares / count - mean * mean, 0.0);
    float w = pow(spread.r + spread.g + spread.b + 1e-4, -8.0 * params.sharpness);
    total += mean * w;
    weights += w;
  }
  return vec4(total / weights, c.a);
}`,
});

export { dither, emboss, findEdges, glitch, oilPaint, posterize, threshold, tiles, vhs };
