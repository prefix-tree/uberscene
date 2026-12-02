// Distortions: each moves the picture's pixels rather than changing their colour. A pixel of the result reads the
// picture at another point, worked out in frame pixels so a circle stays round on any frame; a point past the frame's
// edge reads the edge (`us_edge`). They work on a clip, a title or an <Adjustment> alike.
import { z } from "zod";

import { shaderDefinition } from "../jsx/shader-definition";
import { glsl, UV, WARP } from "./glsl";

const TAU = "6.28318530718";

/**
 * Ripple: rings that travel out from `center`, as from a stone dropped in water. Each pixel reads the picture
 * `amplitude` pixels nearer to or farther from the centre by a sine of its distance, one cycle every `wavelength`
 * pixels, the rings moving outward `speed` pixels a second (inward when it is negative).
 */
const ripple = shaderDefinition("effect", {
  name: "ripple",
  params: z.object({
    /** How far the rings push the picture in and out, in pixels. */
    amplitude: z.number().min(0).max(200).default(8),
    /** The distance from one ring to the next, in pixels. */
    wavelength: z.number().min(2).max(2000).default(60),
    /** How fast the rings travel outward, in pixels per second; negative moves them inward. */
    speed: z.number().min(-2000).max(2000).default(60),
    /** Where the rings start from, as `[x, y]` fractions of the frame from the top left. */
    center: UV.default([0.5, 0.5]),
  }),
  shader: glsl`${WARP}vec4 effect(vec2 uv) {
  vec2 p = uv * resolution;
  vec2 d = p - params.center * resolution;
  float r = length(d);
  if (r < 1e-4) return us_edge(uv);
  float wave = params.amplitude * sin(${TAU} * (r - time * params.speed) / params.wavelength);
  return us_edge((p + d / r * wave) / resolution);
}`,
});

/**
 * Twirl: the picture turned about `center` by `angle` degrees (clockwise; negative turns it the other way) at the
 * centre, the turn easing off with the square of the distance to nothing at `radius` pixels. Outside the radius the
 * picture stays as it was.
 */
const twirl = shaderDefinition("effect", {
  name: "twirl",
  params: z.object({
    /** How far the picture turns at the centre, in degrees clockwise; negative turns it the other way. */
    angle: z.number().min(-3600).max(3600).default(120),
    /** How far from the centre the twirl reaches, in pixels. */
    radius: z.number().min(0).max(4000).default(300),
    /** The point the picture turns about, as `[x, y]` fractions of the frame from the top left. */
    center: UV.default([0.5, 0.5]),
  }),
  shader: glsl`${WARP}vec4 effect(vec2 uv) {
  vec2 c = params.center * resolution;
  vec2 d = uv * resolution - c;
  float f = max(1.0 - length(d) / max(params.radius, 1e-4), 0.0);
  // y runs down, so turning the point read by minus the angle turns the picture clockwise by it.
  float a = -radians(params.angle) * f * f;
  float s = sin(a), co = cos(a);
  return us_edge((c + vec2(co * d.x - s * d.y, s * d.x + co * d.y)) / resolution);
}`,
});

/**
 * Bulge: the picture inside `radius` pixels of `center` swells toward the viewer, as through a lens, or with a negative
 * `amount` pinches away. A pixel at a share `t` of the radius reads the picture at `t^k` of it, `k` being `1 + amount`
 * for a bulge and `1 / (1 - amount)` for a pinch, so the centre grows (or shrinks) most and the rim stays put.
 */
const bulge = shaderDefinition("effect", {
  name: "bulge",
  params: z.object({
    /** How much the centre swells: 1 the most, negative pinches it instead, 0 leaves the picture as it was. */
    amount: z.number().min(-1).max(1).default(0.5),
    /** How far from the centre the bulge reaches, in pixels. */
    radius: z.number().min(0).max(4000).default(200),
    /** The middle of the bulge, as `[x, y]` fractions of the frame from the top left. */
    center: UV.default([0.5, 0.5]),
  }),
  shader: glsl`${WARP}vec4 effect(vec2 uv) {
  vec2 c = params.center * resolution;
  vec2 d = uv * resolution - c;
  float r = length(d);
  float big = max(params.radius, 1e-4);
  if (r >= big || r < 1e-4) return us_edge(uv);
  float k = params.amount >= 0.0 ? 1.0 + params.amount : 1.0 / (1.0 - params.amount);
  return us_edge((c + d / r * big * pow(r / big, k)) / resolution);
}`,
});

/**
 * Wave warp: waves that run across the picture along `angle` (degrees clockwise from up: 90 runs them left to right),
 * each pixel pushed sideways to the waves' travel by a sine of its place along it, `amplitude` pixels at most, one wave
 * every `wavelength` pixels, travelling `speed` pixels a second, as a flag or a heat haze.
 */
const waveWarp = shaderDefinition("effect", {
  name: "waveWarp",
  params: z.object({
    /** How far the waves push the picture, in pixels. */
    amplitude: z.number().min(0).max(200).default(10),
    /** The distance from one wave to the next, in pixels. */
    wavelength: z.number().min(2).max(4000).default(120),
    /** The direction the waves travel, in degrees clockwise from up: 90 runs them left to right. */
    angle: z.number().default(90),
    /** How fast the waves travel, in pixels per second; 0 holds them still. */
    speed: z.number().min(-2000).max(2000).default(40),
  }),
  shader: glsl`${WARP}vec4 effect(vec2 uv) {
  vec2 p = uv * resolution;
  vec2 along = us_dir(params.angle);
  float wave = params.amplitude * sin(${TAU} * (dot(p, along) - time * params.speed) / params.wavelength);
  return us_edge((p + vec2(-along.y, along.x) * wave) / resolution);
}`,
});

/**
 * Displacement map: an image in the manifest, stretched over the frame, moves each pixel of the picture by its colour.
 * Red above mid-grey moves the picture right, below it left, by up to `x` pixels at full red or none; green does the
 * same downward and upward, by up to `y`. A blurred noise or a ripple picture gives glass, water or heat.
 */
const displacementMap = shaderDefinition("effect", {
  name: "displacementMap",
  params: z.object({
    /** The map, as `"asset:<id>"`: an image in the manifest. Its red moves the picture sideways, its green up and down. */
    src: z.string().regex(/^asset:/, 'the map, as "asset:ID": an image in the manifest'),
    /** How far full red (right) or no red (left) moves the picture, in pixels. */
    x: z.number().min(-1000).max(1000).default(20),
    /** How far full green (down) or no green (up) moves the picture, in pixels. */
    y: z.number().min(-1000).max(1000).default(20),
  }),
  shader: glsl`${WARP}vec4 effect(vec2 uv) {
  vec2 push = (texture(params.src, uv).rg - 0.5) * 2.0 * vec2(params.x, params.y);
  return us_edge(uv - push / resolution);
}`,
});

/**
 * Mirror: one side of a line reflected onto the other. With `axis` `vertical` the line runs down the frame at
 * `position` across it, and the left side shows on the right too (the right side on the left with `flip`); with
 * `horizontal` it runs across at `position` down it, and the top shows on the bottom (the bottom on the top with `flip`).
 */
const mirror = shaderDefinition("effect", {
  name: "mirror",
  params: z.object({
    /** Which way the mirror's line runs: `vertical` reflects left and right, `horizontal` top and bottom. */
    axis: z.enum(["vertical", "horizontal"]).default("vertical"),
    /** Where the line sits, as a fraction across the frame (down it, for `horizontal`). */
    position: z.number().min(0).max(1).default(0.5),
    /** Keep the right (or bottom) side and reflect it, instead of the left (or top). */
    flip: z.boolean().default(false),
  }),
  shader: glsl`${WARP}vec4 effect(vec2 uv) {
  vec2 p = uv;
  float at = params.position;
  if (params.axis == params.axis.vertical) {
    if (params.flip ? p.x < at : p.x > at) p.x = 2.0 * at - p.x;
  } else if (params.flip ? p.y < at : p.y > at) {
    p.y = 2.0 * at - p.y;
  }
  return us_edge(p);
}`,
});

/**
 * Kaleidoscope: the circle about `center` cut into `segments` wedges, every wedge showing the first (the one that
 * starts at `angle`, degrees clockwise from up), every other one mirrored so neighbours meet without a seam. An even
 * count joins all the way round; 1 leaves the picture as it was.
 */
const kaleidoscope = shaderDefinition("effect", {
  name: "kaleidoscope",
  params: z.object({
    /** How many wedges the circle is cut into; even counts join all the way round, 1 leaves the picture as it was. */
    segments: z.number().int().min(1).max(64).default(6),
    /** Where the first wedge starts, in degrees clockwise from up: turning it turns the pattern. */
    angle: z.number().default(0),
    /** The middle of the pattern, as `[x, y]` fractions of the frame from the top left. */
    center: UV.default([0.5, 0.5]),
  }),
  shader: glsl`${WARP}vec4 effect(vec2 uv) {
  vec2 c = params.center * resolution;
  vec2 d = uv * resolution - c;
  float w = ${TAU} / max(params.segments, 1.0);
  float start = radians(params.angle);
  // The angle clockwise from up, from the first wedge's start.
  float t = mod(atan(d.x, -d.y) - start, ${TAU});
  float k = floor(t / w);
  float local = t - k * w;
  if (mod(k, 2.0) >= 1.0) local = w - local;
  float a = start + local;
  return us_edge((c + length(d) * vec2(sin(a), -cos(a))) / resolution);
}`,
});

export { bulge, displacementMap, kaleidoscope, mirror, ripple, twirl, waveWarp };
